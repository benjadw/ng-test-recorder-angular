/*
 * ng-test-recorder · anfitrión de la UX (antes, la extensión de Chrome)
 * -----------------------------------------------------------------------
 * La UX, el grabador y el reproductor son los de la extensión. Aquí se les da lo que les daba
 * Chrome, pero desde Node y por CDP:
 *   · «service worker»: host/background.js se ejecuta en un contexto vm con un objeto `chrome`
 *     (storage, tabs, scripting, runtime, i18n…) implementado sobre CDP;
 *   · «content scripts»: Page.addScriptToEvaluateOnNewDocument en el mundo de la página
 *     (grabador, reproductor) o en un mundo aislado «ngtr» (puente y panel), en el documento
 *     principal y en los iframes (también los de otro origen, con Target.setAutoAttach);
 *   · mensajería: Runtime.addBinding (página → Node) y Runtime.evaluate (Node → página).
 * Sin límite de 64 MB por mensaje, sin permisos ni tienda.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const WORLD = 'ngtr';
const BINDING = '__ngtrSend';
const TAB = 1;

/** Código del objeto `chrome` dentro del mundo aislado de cada frame. */
function pageShim(messages, lang) {
  return `(function(){
  if (window.__ngtrChrome) return;
  var M = ${JSON.stringify(messages)};
  var seq = 0, waits = new Map(), listeners = [];
  function post(o){ ${BINDING}(JSON.stringify(o)); }
  function call(k, extra){ return new Promise(function(res, rej){ var id = 'p' + (++seq); waits.set(id, { res: res, rej: rej }); post(Object.assign({ k: k, id: id }, extra)); }); }
  window.__ngtrDeliver = function (o) {
    if (o.k === 'reply') { var w = waits.get(o.id); if (w) { waits.delete(o.id); if (o.err) w.rej(new Error(o.err)); else w.res(o.data); } return; }
    if (o.k === 'msg') {
      var done = false, async = false;
      var respond = function (d) { if (done) return; done = true; post({ k: 'resp', id: o.id, data: d === undefined ? null : d }); };
      var ls = listeners.slice();
      for (var i = 0; i < ls.length; i++) { try { if (ls[i](o.msg, { id: 'ngtr' }, respond) === true) async = true; } catch (e) { console.error(e); } }
      if (!async && !done) respond(undefined);
    }
  };
  var chrome = window.chrome = window.__ngtrChrome = {
    runtime: {
      id: 'ngtr',
      sendMessage: function (msg) { return call('send', { msg: msg }); },
      onMessage: { addListener: function (f) { listeners.push(f); }, removeListener: function (f) { listeners = listeners.filter(function (x) { return x !== f; }); } },
      getURL: function (p) { return 'ngtr-ext://' + p; }
    },
    i18n: {
      getMessage: function (k) { var m = M[k]; return m ? String(m.message).replace(/\\$\\$/g, '$') : ''; },
      getUILanguage: function () { return ${JSON.stringify(lang)}; }
    },
    storage: { local: {
      get: function (keys) { return call('storage', { op: 'get', arg: keys }); },
      set: function (obj) { return call('storage', { op: 'set', arg: obj }); }
    } }
  };
  // este es el mundo aislado de ng-test-recorder en este documento (Chrome puede crear otros
  // con el mismo nombre, p. ej. al cargar un iframe srcdoc: esos no tienen nada)
  post({ k: 'hello' });
})();`;
}

class ExtensionHost {
  /**
   * @param {object} o
   * @param {import('./cdp').Cdp} o.cdp conexión con el navegador
   * @param {string} o.browserDir carpeta con los recursos de la UX (shared/, content/, panel/, _locales/)
   * @param {string} o.backgroundFile host/background.js
   * @param {string} o.lang idioma de la UX
   * @param {string} o.stateFile dónde recordar las preferencias del panel (filtro, alcance…)
   * @param {object} o.lib funciones de la librería que usa background.js (verificación, guardado…)
   * @param {(s: string) => void} o.log
   */
  constructor(o) {
    Object.assign(this, o);
    this.sessions = new Map();      // sessionId → { targetId, mainFrameId }
    this.frames = new Map();        // cdpFrameId → { num, sessionId }
    this.frameNums = new Map();     // num → cdpFrameId
    this.nextNum = 1;
    this.contexts = new Map();      // `${sessionId}|${frameId}|main|ngtr` → contextId
    this.ctxInfo = new Map();       // `${sessionId}|${contextId}` → { frameId, world }
    this.scripts = new Map();       // id → { source, worldName, entries: [{ sessionId, identifier }] }
    this.pending = new Map();       // respuestas a tabs.sendMessage
    this.seq = 0;
    this.url = 'about:blank';
    this.listeners = { message: [], updated: [], removed: [], clicked: [], installed: [], startup: [], none: [] };
    this.messages = this.loadMessages(o.lang);
    this.session = { };
    this.local = this.readLocal();
  }

  // ------------------------------------------------------------------ recursos
  file(p) { return path.join(this.browserDir, p); }
  read(p) { return fs.readFileSync(this.file(p), 'utf8'); }

  loadMessages(lang) {
    const pick = (l) => { try { return JSON.parse(fs.readFileSync(this.file(`_locales/${l}/messages.json`), 'utf8')); } catch (e) { return null; } };
    const base = pick('es') || {};
    const loc = pick(lang) || pick(String(lang).split(/[-_]/)[0]) || {};
    // textos propios de la librería (sustituyen o amplían los de la extensión)
    let extra = {};
    try { extra = JSON.parse(fs.readFileSync(this.file('lib-messages.json'), 'utf8')); } catch (e) { /* noop */ }
    const ex = Object.assign({}, extra.es || {}, extra[lang] || extra[String(lang).split(/[-_]/)[0]] || {});
    const out = Object.assign({}, base, loc);
    for (const k of Object.keys(ex)) out[k] = { message: ex[k] };
    return out;
  }

  T(key, ...args) {
    const m = this.messages[key];
    let s = m ? String(m.message).replace(/\$\$/g, '$') : key;
    args.forEach((v, i) => { s = s.split('{' + i + '}').join(String(v)); });
    return s;
  }

  readLocal() {
    try { return JSON.parse(fs.readFileSync(this.stateFile, 'utf8')); } catch (e) { return {}; }
  }
  writeLocal() {
    // solo las preferencias del panel (ngtr.*): las grabaciones a medias no se guardan en disco
    const keep = {};
    for (const k of Object.keys(this.local)) if (k.indexOf('ngtr.') === 0) keep[k] = this.local[k];
    try { fs.mkdirSync(path.dirname(this.stateFile), { recursive: true }); fs.writeFileSync(this.stateFile, JSON.stringify(keep, null, 2)); } catch (e) { /* noop */ }
  }

  // ------------------------------------------------------------------ CDP
  async start(url) {
    const cdp = this.cdp;
    cdp.on((m) => this.onCdp(m).catch((e) => this.log('[ngtr] ' + (e && e.stack || e))));
    const { targetInfos } = await cdp.send('Target.getTargets');
    let page = targetInfos.find((t) => t.type === 'page');
    if (!page) page = { targetId: (await cdp.send('Target.createTarget', { url: 'about:blank' })).targetId };
    this.pageTargetId = page.targetId;
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: page.targetId, flatten: true });
    this.pageSession = sessionId;
    await this.setupSession(sessionId, page.targetId, false);
    this.loadBackground();
    // el «service worker» registra el puente (onInstalled → syncBridge) antes de cargar la app
    await Promise.all(this.listeners.installed.map((l) => Promise.resolve(l()).catch(() => undefined)));
    for (let i = 0; i < 250 && !this.scripts.has('ngtr-bridge'); i++) await new Promise((r) => setTimeout(r, 20));
    if (this.scripts.has('ngtr-bridge')) await this.scripts.get('ngtr-bridge').ready;
    // el panel se abre solo en cuanto carga la app (antes había que pulsar el icono)
    const loaded = new Promise((resolve) => {
      const off = cdp.on((m) => { if (m.method === 'Page.loadEventFired' && m.sessionId === sessionId) { off(); resolve(); } });
      setTimeout(resolve, 60000);
    });
    await cdp.send('Page.navigate', { url }, sessionId);
    await loaded;
    this.togglePanel();
  }

  /** Foto del estado del navegador (host/snapshot.js) antes de empezar a grabar. */
  async snapshot() {
    this.loads = 0;
    await this.photo();
    if (this.code) {
      this.code.mainFrame = this.pageTargetId;
      await this.code.start(Array.from(this.sessions.keys()), new URL(this.url).origin);
    }
    return this.lastSnapshot;
  }

  async photo() {
    // en una carga nueva, el contexto de la página tarda un instante en existir
    for (let i = 0; i < 100 && !this.frameTarget(0, 'main'); i++) await new Promise((r) => setTimeout(r, 10));
    const { takeSnapshot } = require('./snapshot');
    const t = this.frameTarget(0, 'main');
    if (!t) return null;
    this.lastSnapshot = await takeSnapshot({
      cdp: this.cdp, sessionId: t.sid, url: this.url, log: this.log,
      evalMain: (expr) => this.evalIn(t.sid, t.ctx, expr)
    });
    return this.lastSnapshot;
  }

  /** Código ajeno al proyecto descargado durante la grabación (microfrontends…), comprimido. */
  async takeCode() {
    await this.retake;
    if (!this.code) return null;
    await this.code.stop(Array.from(this.sessions.keys()));
    return this.code.pack();
  }

  /**
   * Deja el navegador con el estado de la foto antes de reproducir: IndexedDB y Cache Storage del
   * origen se vacían (también con conexiones abiertas) y se recrean tal cual; las cookies, también
   * las HttpOnly, se ponen por CDP. localStorage, sessionStorage y las cookies visibles los
   * restaura el propio reproductor al cargar la página.
   */
  async restoreSnapshot(snap, fromLast) {
    if (!snap && fromLast) snap = this.lastSnapshot;
    if (!snap) return { ok: true, skipped: true };
    const { pageRestore } = require('./snapshot');
    const t = this.frameTarget(0, WORLD) || this.frameTarget(0, 'main');
    if (!t) return { error: 'No se pudo acceder a la página para restaurar el estado.' };
    const origin = new URL(this.url).origin;
    try {
      await this.cdp.send('Storage.clearDataForOrigin', { origin, storageTypes: 'indexeddb,cache_storage' }, this.pageSession);
    } catch (e) {
      return { error: 'No se pudo vaciar IndexedDB/Cache Storage antes de reproducir: ' + (e && e.message || e) };
    }
    let res = {};
    try { res = JSON.parse(await this.evalIn(t.sid, t.ctx, pageRestore(snap))); } catch (e) { return { error: 'No se pudo restaurar el estado: ' + (e && e.message || e) }; }
    // cookies: fuera las actuales del origen, dentro las de la foto (también HttpOnly)
    const sid = t.sid;
    try {
      const cur = await this.cdp.send('Network.getCookies', { urls: [this.url] }, sid);
      for (const c of cur.cookies || []) await this.cdp.send('Network.deleteCookies', { name: c.name, domain: c.domain, path: c.path }, sid);
      for (const c of snap.cookies || []) {
        const p = { name: c.name, value: c.value, domain: c.domain, path: c.path, secure: c.secure, httpOnly: c.httpOnly };
        if (c.sameSite) p.sameSite = c.sameSite;
        if (!c.session && c.expires > 0) p.expires = c.expires;
        await this.cdp.send('Network.setCookie', p, sid);
      }
    } catch (e) { (res.errors = res.errors || []).push('cookies: ' + (e && e.message || e)); }
    this.log(`Estado restaurado para reproducir: ${res.dbs || 0} bases IndexedDB (${res.records || 0} registros), ${res.caches || 0} cachés, ${(snap.cookies || []).length} cookies` + (res.errors && res.errors.length ? ` · avisos: ${res.errors.join('; ')}` : ''));
    if (res.errors && res.errors.length) return { error: 'No se pudo restaurar todo el estado: ' + res.errors.join('; ') };
    return { ok: true };
  }

  /** Especificador con el que la app importa cada módulo de node_modules (del registro del build). */
  async pkgImports() {
    const t = this.frameTarget(0, 'main');
    if (!t) return {};
    return this.evalIn(t.sid, t.ctx, `(function () { var r = window.__ngtrReg, o = {}; if (r && r.mods) for (var k in r.mods) { var m = r.mods[k]; if (m && m.i && m.f) o[m.f] = m.i; } return o; })()`);
  }

  async setupSession(sessionId, targetId, waiting) {
    const cdp = this.cdp;
    this.sessions.set(sessionId, { targetId });
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send('Runtime.addBinding', { name: BINDING, executionContextName: WORLD }, sessionId);
    const ft = await cdp.send('Page.getFrameTree', {}, sessionId);
    this.sessions.get(sessionId).mainFrameId = ft.frameTree.frame.id;
    this.noteFrame(ft.frameTree.frame.id, sessionId, !waiting && sessionId === this.pageSession);
    await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, sessionId);
    // el objeto chrome del mundo aislado va siempre primero
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: pageShim(this.messages, this.lang), worldName: WORLD }, sessionId);
    for (const s of this.scripts.values()) await this.addScriptTo(s, sessionId);
    if (this.code) await this.code.watch(sessionId);
    if (waiting) await cdp.send('Runtime.runIfWaitingForDebugger', {}, sessionId);
  }

  noteFrame(frameId, sessionId, top) {
    // el frame principal de la pestaña es siempre el 0 (su id es el de la pestaña)
    if (frameId === this.pageTargetId) top = true;
    if (this.frames.has(frameId)) {
      const f = this.frames.get(frameId);
      f.sessionId = sessionId;
      if (top && f.num !== 0) { this.frameNums.delete(f.num); f.num = 0; this.frameNums.set(0, frameId); }
      return f.num;
    }
    const num = top ? 0 : this.nextNum++;
    this.frames.set(frameId, { num, sessionId });
    this.frameNums.set(num, frameId);
    return num;
  }

  async addScriptTo(s, sessionId) {
    const params = { source: s.source };
    if (s.worldName) params.worldName = s.worldName;
    const r = await this.cdp.send('Page.addScriptToEvaluateOnNewDocument', params, sessionId);
    s.entries.push({ sessionId, identifier: r.identifier });
  }

  async onCdp(m) {
    const sid = m.sessionId;
    if (process.env.NGTR_DEBUG && m.method && !/^(Runtime\.consoleAPICalled|Page\.lifecycleEvent)$/.test(m.method)) this.log(`[cdp] ${m.method} ${sid ? sid.slice(0, 6) : '-'} ${JSON.stringify(m.params || {}).slice(0, 160)}`);
    switch (m.method) {
      case '__closed':
        this.emit('removed', TAB);
        return;
      case 'Target.attachedToTarget': {
        const ti = m.params.targetInfo;
        if (ti.type === 'iframe' || ti.type === 'page') await this.setupSession(m.params.sessionId, ti.targetId, true).catch(() => undefined);
        else await this.cdp.send('Runtime.runIfWaitingForDebugger', {}, m.params.sessionId).catch(() => undefined);
        return;
      }
      case 'Target.detachedFromTarget':
        this.sessions.delete(m.params.sessionId);
        return;
      case 'Target.targetDestroyed':
        if (m.params.targetId === this.pageTargetId) this.emit('removed', TAB);
        return;
      case 'Page.frameAttached':
        this.noteFrame(m.params.frameId, sid, false);
        return;
      case 'Page.frameNavigated': {
        const f = m.params.frame;
        this.noteFrame(f.id, sid, !f.parentId && sid === this.pageSession);
        if (!f.parentId && sid === this.pageSession) {
          this.url = f.url + (f.urlFragment || '');
          // recarga completa durante la grabación (login con SSO…): el test empezará en esta carga,
          // así que la foto tiene que ser la de ahora
          if (this.session.recordingTab != null && ++this.loads > 1) this.retake = this.photo().catch(() => undefined);
        }
        return;
      }
      case 'Page.navigatedWithinDocument':
        if (sid === this.pageSession && m.params.frameId === this.frameNums.get(0)) this.url = m.params.url;
        return;
      case 'Page.frameStartedLoading':
        if (sid === this.pageSession && m.params.frameId === this.frameNums.get(0)) this.emit('updated', TAB, { status: 'loading' }, this.tabInfo());
        return;
      case 'Runtime.executionContextCreated': {
        const c = m.params.context;
        const aux = c.auxData || {};
        if (!aux.frameId) return;
        const world = aux.isDefault ? 'main' : c.name === WORLD ? WORLD : null;
        if (!world) return;
        // el mundo aislado se da por bueno cuando su objeto chrome se anuncia (k: 'hello')
        if (world === 'main') this.contexts.set(`${sid}|${aux.frameId}|${world}`, c.id);
        this.ctxInfo.set(`${sid}|${c.id}`, { frameId: aux.frameId, world });
        return;
      }
      case 'Runtime.executionContextDestroyed': {
        const info = this.ctxInfo.get(`${sid}|${m.params.executionContextId}`);
        if (info) {
          this.ctxInfo.delete(`${sid}|${m.params.executionContextId}`);
          const key = `${sid}|${info.frameId}|${info.world}`;
          if (this.contexts.get(key) === m.params.executionContextId) this.contexts.delete(key);
        }
        return;
      }
      case 'Runtime.executionContextsCleared':
        for (const k of Array.from(this.contexts.keys())) if (k.indexOf(sid + '|') === 0) this.contexts.delete(k);
        return;
      case 'Runtime.bindingCalled':
        if (m.params.name === BINDING) await this.onPage(sid, m.params.executionContextId, m.params.payload);
        return;
      default:
    }
  }

  frameOfContext(sid, ctxId) {
    const info = this.ctxInfo.get(`${sid}|${ctxId}`);
    if (!info) return 0;
    const f = this.frames.get(info.frameId);
    return f ? f.num : 0;
  }

  async onPage(sid, ctxId, payload) {
    let o;
    try { o = JSON.parse(payload); } catch (e) { return; }
    if (process.env.NGTR_DEBUG) this.log(`[ngtr:page→host] ${o.k} ${o.msg ? o.msg.type : o.op || ''}`);
    const deliver = (data, err) => this.evalIn(sid, ctxId, `window.__ngtrDeliver(${JSON.stringify({ k: 'reply', id: o.id, data: data === undefined ? null : data, err: err || undefined })})`).catch(() => undefined);
    if (o.k === 'hello') {
      const info = this.ctxInfo.get(`${sid}|${ctxId}`);
      if (info) this.contexts.set(`${sid}|${info.frameId}|${WORLD}`, ctxId);
      return;
    }
    if (o.k === 'resp') {
      const w = this.pending.get(o.id);
      if (w) { this.pending.delete(o.id); w.resolve(o.data); }
      return;
    }
    if (o.k === 'storage') {
      if (o.op === 'get') deliver(await this.storageGet(this.local, o.arg));
      else { Object.assign(this.local, o.arg || {}); this.writeLocal(); deliver({}); }
      return;
    }
    if (o.k === 'send') {
      const sender = { tab: this.tabInfo(), frameId: this.frameOfContext(sid, ctxId), id: 'ngtr' };
      try { deliver(await this.dispatch(o.msg, sender)); } catch (e) { deliver(null, String(e && e.message || e)); }
    }
  }

  /** Como chrome.runtime.onMessage: el primer oyente que responde gana. */
  dispatch(msg, sender) {
    return new Promise((resolve) => {
      let done = false;
      const respond = (d) => { if (!done) { done = true; resolve(d); } };
      let async = false;
      for (const l of this.listeners.message) {
        if (l(msg, sender, respond) === true) async = true;
      }
      if (!async) respond(undefined);
    });
  }

  async evalIn(sid, contextId, expression) {
    const r = await this.cdp.send('Runtime.evaluate', { expression, contextId, returnByValue: true, awaitPromise: true, allowUnsafeEvalBlockedByCSP: true }, sid);
    if (r.exceptionDetails) {
      const d = r.exceptionDetails;
      throw new Error((d.exception && (d.exception.description || d.exception.value)) || d.text || 'error en la página');
    }
    return r.result ? r.result.value : undefined;
  }

  frameTarget(num, world) {
    const frameId = this.frameNums.get(num);
    const f = frameId && this.frames.get(frameId);
    if (!f) return null;
    const ctx = this.contexts.get(`${f.sessionId}|${frameId}|${world}`);
    return ctx ? { sid: f.sessionId, ctx, frameId } : null;
  }

  allFrameNums() {
    const out = [];
    for (const [frameId, f] of this.frames) {
      if (this.sessions.has(f.sessionId) && (this.contexts.has(`${f.sessionId}|${frameId}|main`) || this.contexts.has(`${f.sessionId}|${frameId}|${WORLD}`))) out.push(f.num);
    }
    return out.sort((a, b) => a - b);
  }

  tabInfo() { return { id: TAB, url: this.url, windowId: 1 }; }

  storageGet(store, keys) {
    if (keys == null) return Object.assign({}, store);
    const list = typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
    const out = {};
    for (const k of list) if (Object.prototype.hasOwnProperty.call(store, k)) out[k] = store[k];
    else if (keys && typeof keys === 'object' && !Array.isArray(keys) && keys[k] !== undefined) out[k] = keys[k];
    return out;
  }

  emit(kind, ...args) {
    for (const l of this.listeners[kind]) { try { l(...args); } catch (e) { this.log('[ngtr] ' + (e && e.stack || e)); } }
  }

  // ------------------------------------------------------------------ chrome.* para background.js
  chromeApi() {
    const host = this;
    const ev = (kind) => ({ addListener: (f) => host.listeners[kind].push(f), removeListener: (f) => { host.listeners[kind] = host.listeners[kind].filter((x) => x !== f); } });
    const area = (store, persist) => ({
      get: async (keys) => host.storageGet(store, keys),
      set: async (obj) => { Object.assign(store, obj); if (persist) host.writeLocal(); },
      remove: async (keys) => { [].concat(keys).forEach((k) => delete store[k]); if (persist) host.writeLocal(); }
    });
    const noop = async () => undefined;
    return {
      runtime: {
        id: 'ngtr',
        getURL: (p) => 'ngtr-ext://' + p,
        onMessage: ev('message'), onInstalled: ev('installed'), onStartup: ev('startup'),
        getManifest: () => ({ short_name: 'ngtr', version: require('../package.json').version })
      },
      i18n: { getMessage: (k) => { const m = host.messages[k]; return m ? String(m.message).replace(/\$\$/g, '$') : ''; }, getUILanguage: () => host.lang },
      storage: { local: area(this.local, true), session: area(this.session, false) },
      action: { onClicked: ev('clicked'), setBadgeText: noop, setBadgeBackgroundColor: noop, setIcon: noop, setTitle: noop },
      permissions: { contains: async () => true, request: async () => true, onAdded: ev('none'), onRemoved: ev('none') },
      windows: { create: noop, update: noop },
      tabs: {
        get: async (id) => { if (id !== TAB) throw new Error('No tab with id: ' + id); return host.tabInfo(); },
        reload: async () => { await host.cdp.send('Page.reload', {}, host.pageSession); },
        update: async (id, props) => { if (props && props.url) await host.cdp.send('Page.navigate', { url: props.url }, host.pageSession); return host.tabInfo(); },
        sendMessage: (id, msg, opts) => host.sendToFrame((opts && opts.frameId) || 0, msg),
        onUpdated: ev('updated'), onRemoved: ev('removed')
      },
      scripting: {
        executeScript: (spec) => host.executeScript(spec),
        registerContentScripts: async (list) => { for (const s of list) await host.registerScript(s); },
        unregisterContentScripts: async (filter) => { for (const id of (filter && filter.ids) || Array.from(host.scripts.keys())) await host.unregisterScript(id); },
        getRegisteredContentScripts: async (filter) => Array.from(host.scripts.keys()).filter((id) => !filter || !filter.ids || filter.ids.indexOf(id) >= 0).map((id) => ({ id }))
      }
    };
  }

  /** chrome.tabs.sendMessage a un frame (mundo aislado del puente). */
  sendToFrame(num, msg) {
    const t = this.frameTarget(num, WORLD);
    if (process.env.NGTR_DEBUG) this.log(`[ngtr:host→page] frame ${num} ${msg && msg.type} ${t ? 'ok' : 'SIN CONTEXTO'} ${JSON.stringify(Array.from(this.contexts.keys()))} ${JSON.stringify(Array.from(this.frames.entries()))}`);
    if (!t) return Promise.reject(new Error('Could not establish connection. Receiving end does not exist.'));
    const id = 'h' + (++this.seq);
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      if (process.env.NGTR_DEBUG) this.evalIn(t.sid, t.ctx, `typeof window.__ngtrDeliver + ' ' + typeof __ngtrSend + ' ' + typeof window.__ngtrBridge + ' ' + location.href + ' ' + document.readyState`).then((v) => this.log('   probe ctx ' + t.ctx + ': ' + v), (e) => this.log('   probe ERR ' + e.message));
      this.evalIn(t.sid, t.ctx, `window.__ngtrDeliver && window.__ngtrDeliver(${JSON.stringify({ k: 'msg', id, msg })})`)
        .catch((e) => { this.pending.delete(id); reject(e); });
    });
  }

  sourceOf(spec) {
    if (spec.files || spec.js) return (spec.files || spec.js).map((f) => this.read(f) + '\n//# sourceURL=ngtr://' + f).join('\n;\n');
    return `(${spec.func.toString()}).apply(null, ${JSON.stringify(spec.args || [])})`;
  }

  async executeScript(spec) {
    const target = spec.target || {};
    const world = spec.world === 'MAIN' ? 'main' : WORLD;
    const nums = target.allFrames ? this.allFrameNums() : (target.frameIds || [0]);
    const source = this.sourceOf(spec);
    const out = [];
    for (const num of nums) {
      const t = this.frameTarget(num, world);
      if (!t) { if (!target.allFrames) throw new Error('Cannot access contents of the page'); continue; }
      try {
        const v = await this.evalIn(t.sid, t.ctx, source);
        out.push({ frameId: num, result: spec.files ? undefined : v });
      } catch (e) {
        if (!target.allFrames) throw e;
      }
    }
    return out;
  }

  async registerScript(s) {
    let source = this.sourceOf(s);
    if (!s.allFrames) source = `if (window === window.top) {\n${source}\n}`;
    const entry = { source, worldName: s.world === 'MAIN' ? null : WORLD, entries: [] };
    this.scripts.set(s.id, entry);
    entry.ready = (async () => {
      for (const sid of Array.from(this.sessions.keys())) await this.addScriptTo(entry, sid).catch(() => undefined);
    })();
    await entry.ready;
  }

  async unregisterScript(id) {
    const s = this.scripts.get(id);
    if (!s) return;
    this.scripts.delete(id);
    for (const e of s.entries) {
      await this.cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: e.identifier }, e.sessionId).catch(() => undefined);
    }
  }

  // ------------------------------------------------------------------ «service worker»
  loadBackground() {
    const host = this;
    const ctx = {
      chrome: this.chromeApi(),
      console,
      setTimeout, clearTimeout, setInterval, clearInterval,
      URL, TextEncoder, TextDecoder,
      fetch: async (url, init) => {
        if (String(url).indexOf('ngtr-ext://') === 0) {
          const text = host.read(String(url).slice('ngtr-ext://'.length));
          return { ok: true, status: 200, text: async () => text, json: async () => JSON.parse(text) };
        }
        return fetch(url, init);
      },
      __ngtrLib: this.lib
    };
    ctx.self = ctx;
    ctx.globalThis = ctx;
    ctx.importScripts = (...files) => { for (const f of files) vm.runInContext(host.read(f), ctx, { filename: 'ngtr://' + f }); };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(this.backgroundFile, 'utf8'), ctx, { filename: this.backgroundFile });
    this.bg = ctx;
  }

  /** Detiene la grabación en curso, si la hay (Intro en la terminal). */
  stopRecording() {
    if (this.session.recordingTab == null) return false;
    this.togglePanel();
    return true;
  }

  /** Abre el panel (lo que hacía pulsar el icono de la extensión). */
  togglePanel() { this.emit('clicked', this.tabInfo()); }
}

module.exports = { ExtensionHost, TAB };
