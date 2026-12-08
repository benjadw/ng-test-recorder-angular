/*
 * ng-test-recorder · grabador (mundo MAIN, document_start, todos los frames)
 * ------------------------------------------------------------------
 * Se registra dinámicamente SOLO mientras hay una grabación en curso.
 * Graba desde el primer byte de la página:
 *   - red (XHR, fetch, WebSocket, EventSource) con cuerpos y tiempos
 *   - eventos de usuario y de agente (transiciones, carga de iframes/imágenes…)
 *   - mensajes postMessage recibidos (iframes, Keycloak, ventana padre…)
 *   - fuentes de no-determinismo (Math.random, crypto, diálogos, matchMedia,
 *     IntersectionObserver, ResizeObserver, lecturas de layout)
 *   - errores de consola
 * Además implementa el selector de elemento/componente para el resultado.
 */
(function () {
  'use strict';
  if (window.__ngtrHook) return;
  var core = window.__ngtrCore;
  if (!core) return;
  Object.defineProperty(window, '__ngtrHook', { value: true, configurable: true, enumerable: false });

  // ------------------------------------------------------------------ nativos
  var pnow = performance.now.bind(performance);
  var dnow = Date.now;
  var nativeAdd = EventTarget.prototype.addEventListener;
  var nativeDispatch = EventTarget.prototype.dispatchEvent;
  var nSetTimeout = window.setTimeout.bind(window);
  var NCustomEvent = window.CustomEvent;
  var jsonStringify = JSON.stringify;
  var jsonParse = JSON.parse;
  var nGBCR = Element.prototype.getBoundingClientRect;
  var nFetch = window.fetch ? window.fetch.bind(window) : null;
  var NFileReader = window.FileReader;
  var nQSA = Document.prototype.querySelectorAll;
  var nXhrOpen = XMLHttpRequest.prototype.open;
  var nXhrSend = XMLHttpRequest.prototype.send;

  // Tipos de evento que algún código de la página escucha (addEventListener). Se
  // instala antes que zone.js y la app, así que ve todos sus listeners. Los eventos
  // «silenciosos» (movimiento, hover, transiciones) solo se graban si alguien los
  // escucha: si nadie los escucha, reproducirlos no tiene ningún efecto.
  var listened = Object.create(null);
  (function () {
    var P = EventTarget.prototype;
    var oAdd = P.addEventListener;
    P.addEventListener = function addEventListener(type) {
      if (type != null) listened[String(type)] = 1;
      return oAdd.apply(this, arguments);
    };
  })();

  // Registro de definiciones Angular (modo componente). El código compilado asigna las
  // definiciones como propiedades estáticas (`Clase.ɵcmp = ɵɵdefineComponent(...)`): un
  // accesor en Function.prototype ve cada asignación, la convierte en propiedad propia
  // idéntica a la que habría creado la asignación y apunta la clase. Las clases cuyas
  // definiciones se crean con «define» (campos de clase nativos, p. ej. librerías en
  // ES2022) no pasan por aquí: el diagnóstico las detecta.
  var DEF_KINDS = { 'ɵcmp': 'cmp', 'ɵdir': 'dir', 'ɵprov': 'prov', 'ɵpipe': 'pipe', 'ɵmod': 'mod', 'ɵfac': 'fac' };
  var defs = { cmp: [], dir: [], prov: [], pipe: [], mod: [], fac: [] };
  var trapped = typeof WeakSet === 'function' ? new WeakSet() : null;
  Object.keys(DEF_KINDS).forEach(function (prop) {
    if (Object.getOwnPropertyDescriptor(Function.prototype, prop)) return;
    try {
      Object.defineProperty(Function.prototype, prop, {
        configurable: true,
        enumerable: false,
        get: function () { return undefined; },
        set: function (v) {
          var kind = DEF_KINDS[prop];
          var value = v;
          // la factoría se envuelve para saber qué instancia crea cada clase (modo componente)
          if (kind === 'fac' && typeof v === 'function' && typeof this === 'function') value = cmWrapFactory(this, v);
          Object.defineProperty(this, prop, { value: value, writable: true, enumerable: true, configurable: true });
          if (typeof this === 'function') {
            if (kind !== 'fac') { try { noteRemoteClass(kind, this, v); } catch (e) { /* nunca romper la app */ } }
            defs[kind].push(this);
            if (trapped && kind !== 'fac') trapped.add(this);
            if (kind !== 'fac') { try { cmOnDefined(kind, this, v); } catch (e) { /* nunca romper la app */ } }
          }
        }
      });
    } catch (e) { /* entorno que no lo permite: el diagnóstico lo dirá */ }
  });

  // Con el registro del build (librería), al terminar cada módulo se revisan sus exports: las
  // clases con definiciones Angular que no pasaron por el accesor (campos de clase nativos,
  // ES2022) se apuntan igual que las demás.
  function lateDefine(C) {
    if (typeof C !== 'function' || (trapped && trapped.has(C))) return;
    Object.keys(DEF_KINDS).forEach(function (prop) {
      var kind = DEF_KINDS[prop];
      if (!Object.prototype.hasOwnProperty.call(C, prop)) return;
      var v = C[prop];
      if (kind === 'fac') {
        if (typeof v === 'function' && !v.__ngtrOrig) {
          try { Object.defineProperty(C, prop, { value: cmWrapFactory(C, v), writable: true, enumerable: true, configurable: true }); } catch (e) { /* noop */ }
        }
        defs.fac.push(C);
        return;
      }
      defs[kind].push(C);
      if (trapped) trapped.add(C);
      try { cmOnDefined(kind, C, v); } catch (e) { /* nunca romper la app */ }
    });
  }
  // El registro lo crea aquí el grabador (va antes que el runtime de webpack, que lo completa):
  // así se engancha a la ejecución de cada módulo y a los exports de @angular/core.
  var REG = window.__ngtrReg || (window.__ngtrReg = {});
  REG.mods = REG.mods || {}; REG.stack = REG.stack || []; REG.listeners = REG.listeners || []; REG.wraps = REG.wraps || {};
  REG.listeners.push(function (exports) {
    for (var k in exports) { var v; try { v = exports[k]; } catch (e) { continue; } lateDefine(v); }
  });
  // Cada inject()/ɵɵinject/ɵɵdirectiveInject que hace la app (también en inicializadores de campo)
  // pasa por aquí con el token y el valor que devolvió el inyector: grafo de inyección exacto.
  var wrapInject = function (orig) {
    return function (token) {
      var v = orig.apply(this, arguments);
      try { onInject(token, v); } catch (e) { /* nunca romper la app */ }
      return v;
    };
  };
  REG.wraps['@angular/core'] = { 'ɵɵinject': wrapInject, 'ɵɵdirectiveInject': wrapInject, inject: wrapInject };

  // ------------------------------------------------------------------ microfrontends (Module Federation)
  // Código de un microfrontend: un script de otro origen (remoteEntry.js y sus trozos) o, en
  // modo componente, de otro contenedor webpack (otro `uniqueName`) aunque se sirva desde el
  // mismo origen. El test de Jest no carga los remotos, así que:
  //   · los elementos que pinta un remoto (sus web components, los anfitriones de sus
  //     componentes Angular, también los creados al vuelo con createElement) son «opacos»:
  //     en las huellas solo cuenta el elemento, no su interior (core.fingerprint);
  //   · en modo componente, sus componentes no son parte del subárbol probado (como un web
  //     component) y de sus clases se guarda de qué remoto vienen (para el lanzador).
  var REMOTE_TAGS = {};                                        // etiqueta → { tag, remote, url }
  var remoteClasses = typeof WeakMap === 'function' ? new WeakMap() : null; // clase → { remote, url }
  var urlRemote = {};
  var STACK_URL = /(https?:\/\/[^\s()]+?):\d+:\d+/g;

  function stackUrls() {
    var st = '';
    try { st = new Error().stack || ''; } catch (e) { return []; }
    var out = [];
    var m;
    STACK_URL.lastIndex = 0;
    while ((m = STACK_URL.exec(st))) out.push(m[1].split('?')[0]);
    return out;
  }

  /** Nombre del contenedor webpack de un script (su uniqueName), leyendo su código. Solo en modo componente. */
  function containerOf(url) {
    if (!CM.target || !headersOf(url) && !scriptLines[url]) return null;
    var lines = scriptLines[url] || [];
    var m = /^var ([\w$]+);\s*$/.exec(lines[0] || '');
    if (m) return m[1];
    for (var i = 0; i < lines.length && i < 400; i++) {
      var c = /webpackChunk([\w$]+)/.exec(lines[i]);
      if (c) return c[1];
    }
    return null;
  }
  var shellBox = null;
  function shellContainer() {
    if (shellBox) return shellBox.v;
    shellBox = { v: null };
    var list = nQSA.call(document, 'script[src]');
    for (var i = 0; i < list.length && !shellBox.v; i++) {
      if (list[i].src.indexOf(location.origin + '/') === 0) shellBox.v = containerOf(list[i].src.split('?')[0]);
    }
    return shellBox.v;
  }

  /** { remote, url } si el script es de un microfrontend; null si es de la app. */
  function remoteOfUrl(url) {
    if (!url) return null;
    if (Object.prototype.hasOwnProperty.call(urlRemote, url)) return urlRemote[url];
    var r = null;
    try {
      var u = new URL(url);
      if (u.origin !== location.origin) r = { remote: containerOf(url) || u.host, url: url };
      else if (CM.target) {
        var c = containerOf(url);
        var own = shellContainer();
        if (c && own && c !== own) r = { remote: c, url: url };
      }
    } catch (e) { r = null; }
    urlRemote[url] = r;
    return r;
  }

  /** ce: lo define con customElements.define (cuándo: `t`); ng: selector de un componente Angular suyo. */
  function noteRemoteTag(tag, r, kind) {
    tag = String(tag || '').toLowerCase();
    if (!tag || REMOTE_TAGS[tag]) return;
    REMOTE_TAGS[tag] = { tag: tag, remote: r.remote, url: r.url, kind: kind, t: pnow() };
  }

  /** Definición Angular (ɵcmp, ɵprov…) hecha por código de un remoto: se apunta la clase y su etiqueta. */
  function noteRemoteClass(kind, C, def) {
    // registro del build (ng-test-recorder como librería): si la clase se define mientras se
    // ejecuta un módulo del propio proyecto, es de la app, venga de donde venga el script
    var reg = window.__ngtrReg;
    if (reg && reg.current && reg.current()) return;
    var r = remoteOfUrl(stackUrls()[0]);
    if (!r) return;
    if (remoteClasses) remoteClasses.set(C, r);
    if (kind === 'cmp' && def && Array.isArray(def.selectors)) {
      def.selectors.forEach(function (s) { if (Array.isArray(s) && typeof s[0] === 'string' && /^[a-z][\w-]*-[\w-]*$/i.test(s[0])) noteRemoteTag(s[0], r, 'ng'); });
    }
  }
  function remoteOf(C) { return (remoteClasses && C && remoteClasses.get(C)) || null; }

  // Web components y elementos de Angular Elements que define un remoto (customElements.define):
  // basta con que el remoto aparezca en la pila (puede llamar a una librería compartida del shell).
  (function () {
    var CER = window.CustomElementRegistry;
    if (!CER || !CER.prototype || typeof CER.prototype.define !== 'function') return;
    var oDefine = CER.prototype.define;
    CER.prototype.define = function define(name) {
      try {
        var urls = stackUrls();
        for (var i = 0; i < urls.length; i++) { var r = remoteOfUrl(urls[i]); if (r) { noteRemoteTag(name, r, 'ce'); break; } }
      } catch (e) { /* nunca romper la app */ }
      return oDefine.apply(this, arguments);
    };
  })();

  /**
   * Anfitrión de microfrontend que contiene a `el` (con `self`, también el propio `el`), sin
   * pasar de `stop` (el componente probado: si es él el del remoto, lo de dentro sí está en el test).
   */
  function remoteAreaOf(el, self, stop) {
    for (var cur = el, first = true; cur && cur !== stop; first = false) {
      if ((self || !first) && cur.nodeType === 1 && REMOTE_TAGS[cur.localName]) return REMOTE_TAGS[cur.localName];
      if (cur.parentNode && cur.parentNode.nodeType === 11 && cur.parentNode.host) cur = cur.parentNode.host;
      else cur = cur.parentNode && cur.parentNode.nodeType === 1 ? cur.parentNode : null;
    }
    return null;
  }

  /** ¿Está dentro de lo que pinta un remoto (sin contar el propio elemento anfitrión)? */
  function insideRemote(node) {
    var cur = node && (node.nodeType === 1 ? node : node.parentNode);
    for (var first = true; cur; first = false) {
      if (!first && cur.nodeType === 1 && REMOTE_TAGS[cur.localName]) return true;
      if (cur.parentNode && cur.parentNode.nodeType === 11 && cur.parentNode.host) cur = cur.parentNode.host;
      else cur = cur.parentNode && cur.parentNode.nodeType === 1 ? cur.parentNode : null;
    }
    return false;
  }

  var isTop = window === window.top;
  var mode = 'buffer'; // buffer | record | frozen | off
  var shield = false;
  var picking = null;
  var userEventCount = 0;

  function recOn() { return mode === 'buffer' || mode === 'record' || mode === 'frozen'; }
  function userOn() { return mode === 'buffer' || mode === 'record'; }

  var R = null;
  function freshRecording() {
    var tz = '';
    var locale = '';
    try { var ro = Intl.DateTimeFormat().resolvedOptions(); tz = ro.timeZone; locale = ro.locale; } catch (e) { /* noop */ }
    return {
      perfStart: pnow(),
      epochStart: dnow(),
      epochOffset: measureEpochOffset(),
      url: location.href,
      zoneT: null,
      interactiveT: null,
      doc: null,
      scripts: [],
      env: {
        timezone: tz,
        locale: locale,
        language: navigator.language,
        languages: Array.prototype.slice.call(navigator.languages || []),
        userAgent: navigator.userAgent,
        platform: navigator.platform,
        viewport: winSize(),
        screen: { width: screen.width, height: screen.height, availWidth: screen.availWidth, availHeight: screen.availHeight, colorDepth: screen.colorDepth },
        online: navigator.onLine,
        maxTouchPoints: navigator.maxTouchPoints || 0,
        visibility: document.visibilityState,
        hasFocus: safe(function () { return document.hasFocus(); }, true)
      },
      storage: { local: snapStorage('localStorage'), session: snapStorage('sessionStorage') },
      cookies: safe(function () { return document.cookie; }, ''),
      ready: [{ t: pnow(), s: document.readyState }],
      timeline: [],
      network: [],
      sockets: [],
      eventSources: [],
      random: [],
      randomCtx: [],
      dates: [],
      cm: { calls: [], inputs: [], outputs: [], ext: [], streams: {}, tokens: [] },
      crypto: [],
      dialogs: [],
      media: {},
      layout: [],
      timers: [],
      cursor: [],
      errors: [],
      warnings: {},
      pending: 0
    };
  }

  function safe(fn, dflt) { try { return fn(); } catch (e) { return dflt; } }

  // Desfase exacto (con decimales) entre Date.now() y performance.now():
  // se espera al cambio de milisegundo de Date.now() para medirlo sin redondeo.
  function measureEpochOffset() {
    var d0 = dnow();
    var p = pnow();
    var d = d0;
    for (var i = 0; i < 200000 && d === d0; i++) { p = pnow(); d = dnow(); }
    return d - p;
  }
  function snapStorage(name) {
    var o = {};
    try {
      var s = window[name];
      for (var i = 0; i < s.length; i++) { var k = s.key(i); if (k.indexOf('__ngtr') !== 0) o[k] = s.getItem(k); }
    } catch (e) { /* noop */ }
    return o;
  }
  function winSize() {
    return { innerWidth: innerWidth, innerHeight: innerHeight, outerWidth: outerWidth, outerHeight: outerHeight, devicePixelRatio: devicePixelRatio, scrollX: scrollX, scrollY: scrollY };
  }
  // Textos traducidos que manda el service worker (este mundo no tiene chrome.i18n).
  // Los avisos se guardan como clave + argumentos y se traducen al leerlos.
  var MSGS = null;
  function T(key, args) {
    var s = (MSGS && MSGS[key]) || key;
    (args || []).forEach(function (v, i) { s = s.split('{' + i + '}').join(String(v)); });
    return s;
  }
  /** Icono propio ya hecho (llega con los textos: este mundo no carga shared/icons.js). */
  function ICON(name) { return (MSGS && MSGS.__icons && MSGS.__icons[name]) || ''; }
  function warn(id, key, args) { if (R && !R.warnings[id]) R.warnings[id] = { k: key, a: args || [] }; }
  function warningTexts() {
    // scripts de un microfrontend reconocido (Module Federation): el test los simula en su
    // frontera (contenedor y web components dobles), así que no hay nada que avisar
    var remoteOrigins = {};
    Object.keys(REMOTE_TAGS).forEach(function (tag) { try { remoteOrigins[new URL(REMOTE_TAGS[tag].url).origin] = 1; } catch (e) { /* noop */ } });
    return R ? Object.keys(R.warnings).filter(function (id) {
      if (id.indexOf('script:') !== 0) return true;
      try { return !remoteOrigins[new URL(id.slice(7)).origin]; } catch (e) { return true; }
    }).map(function (id) { var w = R.warnings[id]; return T(w.k, w.a); }) : [];
  }
  function push(item) { if (R) R.timeline.push(item); }
  function absUrl(u) { try { return new URL(String(u), location.href).href; } catch (e) { return String(u); } }

  R = freshRecording();

  // ------------------------------------------------------------------ canal con el bridge (mundo aislado)
  function send(msg) {
    try { nativeDispatch.call(document, new NCustomEvent('__ngtr_from_hook', { detail: jsonStringify(msg) })); } catch (e) { /* noop */ }
  }
  nativeAdd.call(document, '__ngtr_to_hook', function (e) {
    var msg;
    try { msg = jsonParse(e.detail); } catch (x) { return; }
    var reply = function (data) { if (msg.rid) send({ type: 'reply', rid: msg.rid, data: data }); };
    try { handleCmd(msg, reply); } catch (err) { reply({ error: String(err && err.stack || err) }); }
  });
  nativeAdd.call(document, '__ngtr_bridge_ready', function () { send({ type: 'ready', top: isTop }); });
  send({ type: 'ready', top: isTop });

  function handleCmd(msg, reply) {
    switch (msg.cmd) {
      case 'mode':
        if (msg.msgs) MSGS = msg.msgs;
        if (msg.record) { if (mode === 'buffer') mode = 'record'; }
        else { mode = 'off'; R = null; }
        reply({ ok: true });
        break;
      case 'status':
        reply(status());
        break;
      case 'freeze':
        if (recOn()) mode = 'frozen';
        shield = true;
        reply(status());
        break;
      case 'pick':
        startPick(msg.kind, msg.filter);
        reply({ ok: true });
        break;
      case 'cancelPick':
        stopPick();
        reply({ ok: true });
        break;
      case 'export':
        exportRecording(msg.meta || {}, reply);
        break;
      case 'diag':
        try { reply({ report: diagnose(msg.loc) }); } catch (e) { reply({ error: String(e && e.stack || e) }); }
        break;
      case 'finish':
        mode = 'off';
        shield = false;
        stopPick();
        R = null;
        bodyPool.clear();
        cmPool.clear();
        reply({ ok: true });
        break;
      default:
        reply({ error: 'cmd desconocido: ' + msg.cmd });
    }
  }

  function appT() {
    if (!R) return 0;
    return R.zoneT != null ? R.zoneT : (R.interactiveT != null ? R.interactiveT : R.perfStart);
  }
  function rel(t) { return Math.round((t - appT()) * 1000) / 1000; }

  function status() {
    var root = document.querySelector('[ng-version]');
    var ng = window.ng;
    return {
      top: isTop,
      url: location.href,
      mode: mode,
      angular: !!root,
      ngVersion: root ? root.getAttribute('ng-version') : null,
      devMode: !!(ng && typeof ng.getComponent === 'function'),
      userEvents: userEventCount,
      counts: R ? { timeline: R.timeline.length, network: R.network.length, sockets: R.sockets.length, layout: R.layout.length } : null,
      duration: R ? Math.max(0, rel(pnow())) : 0,
      warnings: warningTexts()
    };
  }

  // ------------------------------------------------------------------ momento de arranque de la app
  function markZone() {
    if (R && R.zoneT == null) { R.zoneT = pnow(); R.epochAtZone = dnow(); snapshotDoc(); }
  }
  try {
    if (!Object.prototype.hasOwnProperty.call(window, 'Zone')) {
      Object.defineProperty(window, 'Zone', {
        configurable: true,
        enumerable: false,
        get: function () { return undefined; },
        set: function (v) {
          delete window.Zone;
          window.Zone = v;
          markZone();
        }
      });
    }
  } catch (e) { /* noop */ }

  nativeAdd.call(document, 'readystatechange', function () {
    if (!R) return;
    R.ready.push({ t: pnow(), s: document.readyState });
    if (document.readyState === 'interactive') {
      if (R.interactiveT == null) { R.interactiveT = pnow(); R.epochAtInteractive = dnow(); }
      snapshotDoc();
    }
  });

  function attrsOf(el) {
    var o = {};
    if (!el) return o;
    for (var i = 0; i < el.attributes.length; i++) o[el.attributes[i].name] = el.attributes[i].value;
    return o;
  }

  function snapshotDoc() {
    if (!R || R.doc || !document.body) return;
    var body = document.body;
    var clone = body.cloneNode(true);
    var junk = clone.querySelectorAll('script, [data-ngtr], ngtr-root');
    for (var i = 0; i < junk.length; i++) junk[i].remove();
    var base = document.querySelector('base');
    R.doc = {
      bodyHtml: clone.innerHTML,
      bodyAttrs: attrsOf(body),
      htmlAttrs: attrsOf(document.documentElement),
      baseHref: base ? base.getAttribute('href') : null,
      title: document.title
    };
    collectScripts();
  }

  function collectScripts() {
    var list = nQSA.call(document, 'script');
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (s.hasAttribute('data-ngtr')) continue;
      var type = (s.getAttribute('type') || '').trim().toLowerCase();
      if (type === 'module') continue;
      if (type && !/^(text|application)\/(x-)?(java|ecma)script$/.test(type)) continue;
      if (s.hasAttribute('nomodule')) continue;
      if (s.src) {
        if (!/^https?:/i.test(s.src)) continue;
        var entry = { src: s.src, defer: s.defer, async: s.async };
        R.scripts.push(entry);
        fetchScript(entry);
      } else if (s.textContent.trim()) {
        R.scripts.push({ inline: s.textContent });
      }
    }
  }

  function fetchScript(entry) {
    if (!nFetch) { entry.error = 'fetch no disponible'; return; }
    R.pending++;
    var rr = R;
    nFetch(entry.src, { credentials: 'include', cache: 'force-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function (t) { entry.text = t; })
      .catch(function (e) { entry.error = String(e && e.message || e); })
      .then(function () { rr.pending--; });
  }

  // ------------------------------------------------------------------ utilidades de datos
  function encodeData(v, depth) {
    depth = depth || 0;
    if (v === undefined) return { $u: 1 };
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v === 'number') return isFinite(v) ? v : { $n: String(v) };
    if (typeof v === 'bigint') return { $bi: String(v) };
    if (typeof v !== 'object' || depth > 30) return { $unsupported: typeof v };
    var tag = Object.prototype.toString.call(v);
    if (tag === '[object Date]') return { $d: v.getTime() };
    if (tag === '[object ArrayBuffer]') return { $ab: core.bytesToB64(new Uint8Array(v)) };
    if (ArrayBuffer.isView(v)) return { $ta: v.constructor.name, b: core.bytesToB64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) };
    if (tag === '[object Map]') return { $m: Array.from(v).map(function (p) { return [encodeData(p[0], depth + 1), encodeData(p[1], depth + 1)]; }) };
    if (tag === '[object Set]') return { $s: Array.from(v).map(function (x) { return encodeData(x, depth + 1); }) };
    if (Array.isArray(v)) return v.map(function (x) { return encodeData(x, depth + 1); });
    if (tag === '[object Blob]' || tag === '[object File]') return { $unsupported: 'Blob' };
    var o = {};
    Object.keys(v).forEach(function (k) { o[k.charAt(0) === '$' ? '$' + k : k] = encodeData(v[k], depth + 1); });
    return o;
  }

  var TEXTUAL = /^(text\/|application\/(json|[\w.+-]*\+json|xml|[\w.+-]*\+xml|javascript|x-www-form-urlencoded|graphql)|image\/svg)/i;

  function bodyOfRequest(body, done) {
    // done(obj) puede llamarse de forma asíncrona
    if (body == null) return done(null);
    if (typeof body === 'string') return done({ t: 'text', v: body });
    var tag = Object.prototype.toString.call(body);
    if (tag === '[object URLSearchParams]') return done({ t: 'text', v: body.toString(), ct: 'application/x-www-form-urlencoded;charset=UTF-8' });
    if (tag === '[object FormData]') {
      var entries = [];
      body.forEach(function (val, key) { entries.push([key, typeof val === 'string' ? val : { file: val.name, type: val.type, size: val.size }]); });
      return done({ t: 'form', v: entries });
    }
    if (tag === '[object ArrayBuffer]') return done({ t: 'b64', v: core.bytesToB64(new Uint8Array(body)) });
    if (ArrayBuffer.isView(body)) return done({ t: 'b64', v: core.bytesToB64(new Uint8Array(body.buffer, body.byteOffset, body.byteLength)) });
    if (tag === '[object Blob]' || tag === '[object File]') {
      readBlob(body, function (b64) { done({ t: 'b64', v: b64, ct: body.type }); });
      return;
    }
    if (body.nodeType === 9) return done({ t: 'text', v: new XMLSerializer().serializeToString(body) });
    return done({ t: 'text', v: String(body) });
  }

  function readBlob(blob, cb) {
    try {
      var fr = new NFileReader();
      fr.onload = function () { var s = String(fr.result); cb(s.slice(s.indexOf(',') + 1)); };
      fr.onerror = function () { cb(null); };
      fr.readAsDataURL(blob);
    } catch (e) { cb(null); }
  }

  function parseHeaders(raw) {
    var o = {};
    String(raw || '').trim().split(/[\r\n]+/).forEach(function (line) {
      var i = line.indexOf(':');
      if (i > 0) {
        var k = line.slice(0, i).trim().toLowerCase();
        var v = line.slice(i + 1).trim();
        o[k] = o[k] ? o[k] + ', ' + v : v;
      }
    });
    return o;
  }

  var lastCookie = R.cookies;
  function cookieDiff(entry) {
    try {
      var c = document.cookie;
      if (c !== lastCookie) { entry.cookies = c; lastCookie = c; }
    } catch (e) { /* noop */ }
  }

  // Cuerpos de respuesta: los idénticos (un sondeo que devuelve siempre lo mismo) se guardan
  // una sola vez. Con un tope total para no agotar la memoria de la pestaña en grabaciones
  // largas: pasado el tope ya no se guardan cuerpos nuevos y la grabación lo avisa.
  var NET_CAP = 96 * 1024 * 1024;
  var bodyPool = new Map();
  var bodyBytes = 0;
  function keepBody(b) {
    if (!b || typeof b.v !== 'string') return b;
    var key = b.t + '\u0000' + (b.ct || '') + '\u0000' + b.v;
    var hit = bodyPool.get(key);
    if (hit) return hit;
    if (bodyBytes + b.v.length > NET_CAP) {
      warn('net-cap', 'hook_warnNetCap', [Math.round(NET_CAP / 1048576)]);
      return { t: 'omit', ct: b.ct, n: b.v.length, cap: 1 };
    }
    bodyBytes += b.v.length;
    bodyPool.set(key, b);
    return b;
  }

  var netId = 0;
  function newEntry(kind, method, url) {
    var e = { id: ++netId, kind: kind, method: String(method || 'GET').toUpperCase(), url: absUrl(url), reqHeaders: {}, tReq: pnow() };
    R.network.push(e);
    return e;
  }

  // ------------------------------------------------------------------ XMLHttpRequest
  (function patchXHR() {
    var P = XMLHttpRequest.prototype;
    var oOpen = P.open;
    var oSend = P.send;
    var oSRH = P.setRequestHeader;
    var meta = new WeakMap();
    P.open = function (method, url) {
      if (recOn()) meta.set(this, { method: method, url: url, headers: {} });
      else meta.delete(this);
      return oOpen.apply(this, arguments);
    };
    P.setRequestHeader = function (k, v) {
      var m = meta.get(this);
      if (m) m.headers[String(k).toLowerCase()] = String(v);
      return oSRH.apply(this, arguments);
    };
    P.send = function (body) {
      var m = meta.get(this);
      if (m && recOn() && R) {
        var xhr = this;
        var rr = R;
        var entry = newEntry('xhr', m.method, m.url);
        entry.reqHeaders = m.headers;
        entry.responseType = xhr.responseType || '';
        entry.withCredentials = !!xhr.withCredentials;
        rr.pending++;
        var pendingBody = true;
        bodyOfRequest(body, function (b) { entry.reqBody = b; if (pendingBody) { pendingBody = false; rr.pending--; } });
        var captured = false;
        nativeAdd.call(xhr, 'readystatechange', function () {
          if (xhr.readyState === 2 && entry.tHead == null) entry.tHead = pnow();
          if (xhr.readyState !== 4 || captured) return;
          captured = true;
          captureXhr(xhr, entry, rr);
        });
        ['abort', 'timeout', 'error'].forEach(function (ev) {
          nativeAdd.call(xhr, ev, function () { entry.outcome = ev; if (entry.tRes == null) entry.tRes = pnow(); });
        });
      }
      return oSend.apply(this, arguments);
    };

    function captureXhr(xhr, entry, rr) {
      entry.tRes = pnow();
      entry.status = xhr.status;
      entry.statusText = xhr.statusText;
      entry.responseURL = xhr.responseURL;
      entry.resHeaders = parseHeaders(xhr.getAllResponseHeaders());
      cookieDiff(entry);
      var rt = xhr.responseType || '';
      try {
        if (rt === '' || rt === 'text') entry.resBody = keepBody({ t: 'text', v: xhr.responseText });
        else if (rt === 'json') entry.resBody = keepBody({ t: 'text', v: xhr.response == null ? '' : jsonStringify(xhr.response) });
        else if (rt === 'arraybuffer') entry.resBody = xhr.response ? keepBody({ t: 'b64', v: core.bytesToB64(new Uint8Array(xhr.response)) }) : null;
        else if (rt === 'document') entry.resBody = xhr.response ? keepBody({ t: 'text', v: new XMLSerializer().serializeToString(xhr.response) }) : null;
        else if (rt === 'blob') {
          if (xhr.response) {
            rr.pending++;
            var type = xhr.response.type;
            readBlob(xhr.response, function (b64) { entry.resBody = keepBody({ t: 'b64', v: b64, ct: type }); rr.pending--; });
          } else entry.resBody = null;
        }
      } catch (e) {
        entry.resBody = null;
        entry.bodyError = String(e && e.message || e);
      }
    }
  })();

  // ------------------------------------------------------------------ fetch
  if (nFetch) {
    var NRequest = window.Request;
    window.fetch = function (input, init) {
      if (!recOn() || !R) return nFetch.apply(window, arguments);
      var rr = R;
      var isReq = NRequest && input instanceof NRequest;
      var url = isReq ? input.url : String(input && input.href ? input.href : input);
      var method = (init && init.method) || (isReq ? input.method : 'GET');
      var entry = newEntry('fetch', method, url);
      try {
        var h = new Headers((init && init.headers) || (isReq ? input.headers : undefined));
        h.forEach(function (v, k) { entry.reqHeaders[k] = v; });
      } catch (e) { /* noop */ }
      rr.pending++;
      if (init && init.body != null) {
        bodyOfRequest(init.body, function (b) { entry.reqBody = b; rr.pending--; });
      } else if (isReq && input.body) {
        input.clone().text().then(function (t) { entry.reqBody = { t: 'text', v: t }; }, function () { entry.reqBody = null; }).then(function () { rr.pending--; });
      } else {
        entry.reqBody = null;
        rr.pending--;
      }
      var p = nFetch.apply(window, arguments);
      return p.then(function (res) {
        entry.tRes = pnow();
        entry.status = res.status;
        entry.statusText = res.statusText;
        entry.responseURL = res.url;
        entry.redirected = res.redirected;
        entry.resType = res.type;
        entry.resHeaders = {};
        res.headers.forEach(function (v, k) { entry.resHeaders[k] = v; });
        cookieDiff(entry);
        var ct = res.headers.get('content-type') || '';
        if (ct && core.ASSET_CT.test(ct)) {
          // código o recurso estático pedido con fetch: no se lee ni se guarda (ver core.ASSET_CT)
          entry.resBody = { t: 'omit', ct: ct, n: Number(res.headers.get('content-length')) || undefined };
          return res;
        }
        rr.pending++;
        res.clone().arrayBuffer().then(function (buf) {
          var bytes = new Uint8Array(buf);
          if (!ct || TEXTUAL.test(ct)) {
            try { entry.resBody = keepBody({ t: 'text', v: new TextDecoder('utf-8', { fatal: true }).decode(bytes) }); }
            catch (e) { entry.resBody = keepBody({ t: 'b64', v: core.bytesToB64(bytes), ct: ct }); }
          } else entry.resBody = keepBody({ t: 'b64', v: core.bytesToB64(bytes), ct: ct });
        }, function (e) { entry.bodyError = String(e && e.message || e); }).then(function () { rr.pending--; });
        return res;
      }, function (err) {
        entry.tRes = pnow();
        entry.outcome = err && err.name === 'AbortError' ? 'abort' : 'error';
        entry.errorMessage = String(err && err.message || err);
        throw err;
      });
    };
  }

  // ------------------------------------------------------------------ WebSocket / EventSource
  var DEV_SOCKET = /ng-cli-ws|sockjs-node|webpack-dev-server|__vite|\/_next\/webpack-hmr|livereload/i;
  if (window.WebSocket) {
    var NWS = window.WebSocket;
    var WSRec = function WebSocket(url, protocols) {
      var ws = protocols === undefined ? new NWS(url) : new NWS(url, protocols);
      if (recOn() && R) {
        var rr = R;
        var s = { id: rr.sockets.length + 1, url: absUrl(url), protocols: protocols === undefined ? null : [].concat(protocols), tCreate: pnow(), ev: [], sent: [] };
        try { var u = new URL(s.url); if (u.host === location.host && DEV_SOCKET.test(u.pathname)) s.dev = true; } catch (e) { /* noop */ }
        rr.sockets.push(s);
        nativeAdd.call(ws, 'open', function () { s.ev.push({ t: pnow(), type: 'open', protocol: ws.protocol, extensions: ws.extensions }); });
        nativeAdd.call(ws, 'close', function (e) { s.ev.push({ t: pnow(), type: 'close', code: e.code, reason: e.reason, wasClean: e.wasClean }); });
        nativeAdd.call(ws, 'error', function () { s.ev.push({ t: pnow(), type: 'error' }); });
        nativeAdd.call(ws, 'message', function (e) {
          var rec = { t: pnow(), type: 'message' };
          s.ev.push(rec);
          if (typeof e.data === 'string') rec.data = e.data;
          else if (e.data instanceof ArrayBuffer) rec.b64 = core.bytesToB64(new Uint8Array(e.data));
          else if (e.data && e.data.size != null) { rr.pending++; rec.blob = true; readBlob(e.data, function (b) { rec.b64 = b; rr.pending--; }); }
        });
        var oSend = ws.send;
        ws.send = function (d) {
          s.sent.push({ t: pnow(), data: typeof d === 'string' ? d : '[binario]' });
          return oSend.apply(ws, arguments);
        };
      }
      return ws;
    };
    WSRec.prototype = NWS.prototype;
    ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'].forEach(function (k) { WSRec[k] = NWS[k]; });
    window.WebSocket = WSRec;
  }

  if (window.EventSource) {
    var NES = window.EventSource;
    var ESRec = function EventSource(url, init) {
      var es = new NES(url, init);
      if (recOn() && R) {
        var s = { id: R.eventSources.length + 1, url: absUrl(url), withCredentials: !!(init && init.withCredentials), tCreate: pnow(), ev: [] };
        R.eventSources.push(s);
        var seen = {};
        var watch = function (type) {
          if (seen[type]) return;
          seen[type] = true;
          nativeAdd.call(es, type, function (e) { s.ev.push({ t: pnow(), type: type, data: e.data, lastEventId: e.lastEventId }); });
        };
        ['open', 'message', 'error'].forEach(watch);
        var oAdd = es.addEventListener;
        es.addEventListener = function (type) { watch(type); return oAdd.apply(es, arguments); };
      }
      return es;
    };
    ESRec.prototype = NES.prototype;
    ['CONNECTING', 'OPEN', 'CLOSED'].forEach(function (k) { ESRec[k] = NES[k]; });
    window.EventSource = ESRec;
  }

  // ------------------------------------------------------------------ reloj de pared
  // Se graban los valores exactos que Date.now() / new Date() devolvieron a la app:
  // el reloj de pared del sistema deriva respecto a performance.now().
  (function () {
    var ODate = Date;
    var oNow = ODate.now;
    var DATE_CAP = 300000;
    var recNow = function () {
      var v = oNow.call(ODate);
      if (recOn() && R && R.dates.length < DATE_CAP) R.dates.push(CM.target ? [pnow(), v, ctxTgt()] : [pnow(), v]);
      return v;
    };
    var NDate = function Date() {
      if (!new.target) return ODate.apply(this, arguments);
      if (arguments.length === 0) return Reflect.construct(ODate, [recNow()], new.target);
      return Reflect.construct(ODate, arguments, new.target);
    };
    NDate.prototype = ODate.prototype;
    try { Object.defineProperty(ODate.prototype, 'constructor', { value: NDate, writable: true, configurable: true }); } catch (e) { /* noop */ }
    NDate.now = recNow;
    NDate.parse = ODate.parse;
    NDate.UTC = ODate.UTC;
    try { Object.defineProperty(NDate, 'name', { value: 'Date' }); } catch (e) { /* noop */ }
    window.Date = NDate;
  })();

  // ------------------------------------------------------------------ aleatoriedad, diálogos, matchMedia
  (function () {
    var oRandom = Math.random;
    Math.random = function random() {
      var v = oRandom();
      if (recOn() && R) { R.random.push(v); if (CM.target) R.randomCtx.push(ctxTgt()); }
      return v;
    };
    var C = window.Crypto && window.Crypto.prototype;
    if (C && C.getRandomValues) {
      var oGRV = C.getRandomValues;
      C.getRandomValues = function getRandomValues(arr) {
        var r = oGRV.call(this, arr);
        if (recOn() && R) R.crypto.push({ fn: 'getRandomValues', type: arr.constructor.name, len: arr.length, b64: core.bytesToB64(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength)) });
        return r;
      };
    }
    if (C && C.randomUUID) {
      var oUUID = C.randomUUID;
      C.randomUUID = function randomUUID() {
        var v = oUUID.call(this);
        if (recOn() && R) R.crypto.push({ fn: 'randomUUID', v: v });
        return v;
      };
    }
    ['alert', 'confirm', 'prompt'].forEach(function (fn) {
      var o = window[fn];
      if (!o) return;
      window[fn] = function () {
        var r = o.apply(window, arguments);
        if (recOn() && R) R.dialogs.push({ t: pnow(), fn: fn, message: String(arguments[0] == null ? '' : arguments[0]), ret: r === undefined ? null : r });
        return r;
      };
    });
    var oOpen = window.open;
    if (oOpen) {
      window.open = function (url) {
        if (recOn()) warn('window.open', 'hook_warnWindowOpen', [String(url || '')]);
        return oOpen.apply(window, arguments);
      };
    }
    var oMM = window.matchMedia;
    if (oMM) {
      window.matchMedia = function matchMedia(q) {
        var mql = oMM.call(window, q);
        if (recOn() && R) {
          var key = mql.media;
          if (!R.media[key]) {
            R.media[key] = [{ t: pnow(), m: mql.matches }];
            var list = R.media[key];
            var rr = R;
            try {
              nativeAdd.call(mql, 'change', function (e) {
                if (!recOn() || R !== rr) return;
                var t = pnow();
                list.push({ t: t, m: e.matches });
                rr.timeline.push({ k: 'media', t: t, q: key, m: e.matches });
              });
            } catch (e) { /* navegadores antiguos */ }
          }
        }
        return mql;
      };
    }
  })();

  // ------------------------------------------------------------------ temporizadores
  // Se graba cuándo se crea cada temporizador y cuándo se disparó DE VERDAD
  // (los navegadores los disparan unos ms tarde). El lanzador los dispara en
  // esos mismos instantes, así Date.now() dentro de los callbacks coincide.
  var TIMER_CAP = 200000;
  (function () {
    var add = function (kind, delay, cb) {
      if (!recOn() || !R || typeof cb !== 'function') return null;
      if (R.timers.length >= TIMER_CAP) { warn('timer-cap', 'hook_warnTimerCap', [TIMER_CAP]); return null; }
      var e = { k: kind, d: Math.max(0, Number(delay) || 0), c: pnow(), f: [] };
      if (CM.target) e.x = ctxTgt();
      R.timers.push(e);
      return e;
    };
    var wrapTimer = function (name, kind) {
      var orig = window[name];
      if (!orig) return;
      window[name] = function (cb, delay) {
        var e = add(kind, delay, cb);
        if (!e) return orig.apply(window, arguments);
        var args = Array.prototype.slice.call(arguments);
        var tctx = CM.target ? curCtx() : null;
        args[0] = function () { e.f.push(pnow()); return inCtx(tctx, cb, this, arguments); };
        return orig.apply(window, args);
      };
    };
    wrapTimer('setTimeout', 't');
    wrapTimer('setInterval', 'i');
    var oRAF = window.requestAnimationFrame;
    if (oRAF) {
      window.requestAnimationFrame = function (cb) {
        var e = add('r', 16, cb);
        if (!e) return oRAF.call(window, cb);
        return oRAF.call(window, function (ts) { e.f.push(pnow()); return cb.call(this, ts); });
      };
    }
  })();

  // ------------------------------------------------------------------ Intersection/Resize observers
  function rectJSON(r) {
    return r ? { x: r.x, y: r.y, width: r.width, height: r.height, top: r.top, right: r.right, bottom: r.bottom, left: r.left } : null;
  }
  function sizeList(l) {
    if (!l) return null;
    return Array.prototype.map.call(l.length != null ? l : [l], function (s) { return { inlineSize: s.inlineSize, blockSize: s.blockSize }; });
  }
  (function () {
    var counters = { io: 0, ro: 0 };
    var wrap = function (Name, kind, mapEntry) {
      var N = window[Name];
      if (!N) return;
      var W = function (cb, opts) {
        var idx = counters[kind]++;
        var wrapped = function (entries, obs) {
          if (recOn() && R) {
            var list = [];
            for (var i = 0; i < entries.length; i++) {
              var loc = core.locate(entries[i].target);
              if (loc) list.push(mapEntry(entries[i], loc));
            }
            R.timeline.push({ k: 'obs', t: pnow(), kind: kind, idx: idx, entries: list });
          }
          return cb.call(this, entries, obs);
        };
        return new N(wrapped, opts);
      };
      W.prototype = N.prototype;
      window[Name] = W;
    };
    wrap('IntersectionObserver', 'io', function (e, loc) {
      return {
        target: loc, isIntersecting: e.isIntersecting, intersectionRatio: e.intersectionRatio, time: e.time,
        boundingClientRect: rectJSON(e.boundingClientRect), intersectionRect: rectJSON(e.intersectionRect), rootBounds: rectJSON(e.rootBounds)
      };
    });
    wrap('ResizeObserver', 'ro', function (e, loc) {
      return { target: loc, contentRect: rectJSON(e.contentRect), borderBoxSize: sizeList(e.borderBoxSize), contentBoxSize: sizeList(e.contentBoxSize), devicePixelContentBoxSize: sizeList(e.devicePixelContentBoxSize) };
    });
  })();

  // ------------------------------------------------------------------ lecturas de layout
  var LAYOUT_CAP = 40000;
  var lastLayout = new WeakMap();
  function recLayout(el, prop, v) {
    if (!R || !recOn() || !el || !el.isConnected || core.isOwn(el)) return;
    var m = lastLayout.get(el);
    if (!m) { m = {}; lastLayout.set(el, m); }
    var key = typeof v === 'object' ? jsonStringify(v) : v;
    if (m[prop] === key) return;
    m[prop] = key;
    if (R.layout.length >= LAYOUT_CAP) { warn('layout-cap', 'hook_warnLayoutCap', [LAYOUT_CAP]); return; }
    var k = core.keyOf(el);
    if (!k) return;
    R.layout.push({ t: pnow(), p: k, k: prop, v: v });
  }
  var nativeGetters = {};
  (function () {
    var patch = function (proto, prop) {
      var d = Object.getOwnPropertyDescriptor(proto, prop);
      if (!d || !d.get) return;
      nativeGetters[prop] = d.get;
      Object.defineProperty(proto, prop, {
        configurable: true,
        enumerable: d.enumerable,
        get: function () { var v = d.get.call(this); recLayout(this, prop, v); return v; },
        set: d.set
      });
    };
    ['offsetWidth', 'offsetHeight', 'offsetTop', 'offsetLeft'].forEach(function (p) { patch(HTMLElement.prototype, p); });
    ['clientWidth', 'clientHeight', 'clientTop', 'clientLeft', 'scrollWidth', 'scrollHeight', 'scrollTop', 'scrollLeft'].forEach(function (p) { patch(Element.prototype, p); });
    Element.prototype.getBoundingClientRect = function getBoundingClientRect() {
      var r = nGBCR.call(this);
      recLayout(this, 'rect', rectJSON(r));
      return r;
    };
  })();
  function nget(prop, el) { var g = nativeGetters[prop]; return g ? g.call(el) : el[prop]; }

  // ------------------------------------------------------------------ errores
  (function () {
    var oErr = console.error;
    console.error = function () {
      if (recOn() && R) R.errors.push({ t: pnow(), m: fmtArgs(arguments) });
      return oErr.apply(console, arguments);
    };
    nativeAdd.call(window, 'error', function (e) {
      if (!recOn() || !R || e.target !== window) return;
      R.errors.push({ t: pnow(), m: 'Uncaught ' + (e.error ? fmtErr(e.error) : String(e.message)) });
    });
    nativeAdd.call(window, 'unhandledrejection', function (e) {
      if (!recOn() || !R) return;
      R.errors.push({ t: pnow(), m: 'Unhandled rejection ' + fmtErr(e.reason) });
    });
  })();
  var fmtErr = core.fmtOne;
  var fmtArgs = core.formatArgs;

  // ------------------------------------------------------------------ eventos
  var USER_TYPES = ['mousedown', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', 'mousemove', 'mouseover', 'mouseout', 'mouseenter', 'mouseleave',
    'pointerdown', 'pointerup', 'pointermove', 'pointerover', 'pointerout', 'pointerenter', 'pointerleave', 'pointercancel',
    'wheel', 'keydown', 'keyup', 'keypress', 'beforeinput', 'input', 'change', 'submit', 'reset', 'select',
    'touchstart', 'touchmove', 'touchend', 'touchcancel', 'copy', 'cut', 'paste',
    'compositionstart', 'compositionupdate', 'compositionend', 'dragstart', 'drop', 'focus', 'blur'];
  var UA_TYPES = ['scroll', 'toggle', 'transitionrun', 'transitionstart', 'transitionend', 'transitioncancel', 'animationstart', 'animationend', 'animationiteration', 'animationcancel'];
  var WIN_TYPES = ['resize', 'popstate', 'hashchange', 'message', 'storage', 'online', 'offline'];
  var SHIELD = toSet(['mousedown', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', 'mousemove', 'mouseover', 'mouseout', 'mouseenter', 'mouseleave',
    'pointerdown', 'pointerup', 'pointermove', 'pointerover', 'pointerout', 'pointerenter', 'pointerleave', 'pointercancel',
    'wheel', 'keydown', 'keyup', 'keypress', 'beforeinput', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'copy', 'cut', 'paste', 'dragstart', 'drop', 'compositionstart']);
  var FROZEN_OK = toSet(['focus', 'blur', 'scroll', 'wheel', 'toggle', 'transitionrun', 'transitionstart', 'transitionend', 'transitioncancel', 'animationstart', 'animationend', 'animationiteration', 'animationcancel']);
  var THROTTLE = toSet(['mousemove', 'pointermove', 'touchmove']);
  var UA_SET = toSet(['transitionrun', 'transitionstart', 'transitionend', 'transitioncancel', 'animationstart', 'animationend', 'animationiteration', 'animationcancel']);
  // Huella del DOM en la fase de captura (antes de cualquier listener de la app).
  // El lanzador la calcula en el mismo punto exacto de la reproducción.
  var CHECKPOINT = toSet(['mousedown', 'pointerdown', 'keydown', 'click', 'dblclick', 'contextmenu', 'input', 'change', 'submit', 'touchstart']);
  var CHECKPOINT_GAP = 50;
  var STATE_TYPES = toSet(['input', 'change', 'select', 'click', 'beforeinput', 'paste', 'cut', 'compositionend']);
  function toSet(a) { var o = {}; a.forEach(function (k) { o[k] = 1; }); return o; }

  var lastCheckpoint = -Infinity;
  var lastMove = {};

  function fromOwn(path) {
    for (var i = 0; i < path.length; i++) if (path[i] && path[i].nodeType === 1 && core.isOwn(path[i])) return true;
    return false;
  }

  function onEvent(e) {
    if (!e.isTrusted) return;
    var type = e.type;
    var path = e.composedPath ? e.composedPath() : [];
    var target = path.length ? path[0] : e.target;
    if (fromOwn(path)) return;
    // Alt+Shift+R es el atajo de la extensión (lo gestiona el puente): no se graba.
    if (e.altKey && e.shiftKey && e.code === 'KeyR' && !e.ctrlKey && !e.metaKey) return;
    // Mayús+rueda al elegir una comprobación cambia de capa (pickWheel): no es del usuario
    if (picking && type === 'wheel' && e.shiftKey) return;
    if (shield && SHIELD[type]) {
      if (picking) pickerHandle(e, target);
      if (type !== 'wheel') {
        e.stopImmediatePropagation();
        if (e.cancelable) e.preventDefault();
        return;
      }
    }
    if (!recOn() || !R) return;
    if (!userOn() && !FROZEN_OK[type]) return;
    record(e, target, type);
  }

  // Eventos que solo se graban si la página los escucha (ver `listened`).
  var QUIET = toSet(['mousemove', 'mouseover', 'mouseout', 'mouseenter', 'mouseleave',
    'pointermove', 'pointerover', 'pointerout', 'pointerenter', 'pointerleave',
    'transitionrun', 'transitionstart', 'transitionend', 'transitioncancel',
    'animationstart', 'animationend', 'animationiteration', 'animationcancel']);

  /** ¿Algún elemento del recorrido del evento tiene un manejador on<tipo> (propiedad o atributo)? */
  function hasOnHandler(e, type) {
    var path = e.composedPath ? e.composedPath() : [];
    var prop = 'on' + type;
    for (var i = 0; i < path.length; i++) {
      try { if (typeof path[i][prop] === 'function') return true; } catch (x) { /* noop */ }
    }
    return false;
  }

  // Pista ligera del cursor [t, x, y] (solo para dibujarlo en el reproductor).
  var lastCursor = -Infinity;
  function trackCursor(e, t) {
    if (t - lastCursor < 30) return;
    lastCursor = t;
    R.cursor.push([t, Math.round(e.clientX), Math.round(e.clientY)]);
  }

  function record(e, target, type) {
    var t = pnow();
    if (type === 'mousemove' && userOn()) trackCursor(e, t);
    if (QUIET[type] && !listened[type] && !hasOnHandler(e, type)) return;
    if (THROTTLE[type]) {
      var last = lastMove[type];
      if (last && last.target === target && t - last.t < 40) return;
      lastMove[type] = { target: target, t: t };
    }
    var loc = target === window ? { x: 'window' } : core.locate(target);
    if (!loc) return;
    // Transiciones/animaciones fuera de la app (p. ej. nodos que inyectan otras
    // extensiones del navegador en <body>) no son de la app: no se graban.
    if (UA_SET[type] && loc.p && loc.p[0].charAt(0) !== '@') return;
    var item = {
      k: 'ev', t: t, type: type, tg: loc,
      b: e.bubbles ? 1 : 0, c: e.cancelable ? 1 : 0, cm: e.composed ? 1 : 0,
      cls: e.constructor && e.constructor.name || 'Event',
      i: initOf(e)
    };
    var st = stateOf(target, type);
    if (st) item.s = st;
    // caja del elemento al grabar: con otro tamaño de ventana, el reproductor lleva el ratón al
    // punto equivalente del mismo elemento
    if ('clientX' in e && target.nodeType === 1) {
      var bx = nGBCR.call(target);
      item.bx = [bx.left, bx.top, bx.width, bx.height].map(function (n) { return Math.round(n * 10) / 10; });
    }
    var TG = CM.target ? cmTarget() : null;
    if (TG && target !== window && !insideForeignShadow(target) && !insideRemote(target)) {
      var cloc = core.locateIn(target.nodeType === 3 ? target.parentNode : target, TG.host, cmOverlays(TG));
      if (cloc) { item.ctg = cloc; item.cid = TG.id; }
    }
    if (CHECKPOINT[type] && t - lastCheckpoint >= CHECKPOINT_GAP) {
      item.cp = core.fingerprint(document, { opaque: REMOTE_TAGS });
      if (TG) { item.cpc = cmFingerprint(TG); item.cid = TG.id; }
      lastCheckpoint = t;
    }
    if (type === 'focus' || type === 'blur') item.s = { hasFocus: safe(function () { return document.hasFocus(); }, true), active: core.locate(document.activeElement) };
    if (type === 'dragstart' || type === 'drop') warn('dnd', 'hook_warnDnd');
    if (USER_TYPE_SET[type]) userEventCount++;
    R.timeline.push(item);
  }
  var USER_TYPE_SET = toSet(['mousedown', 'click', 'keydown', 'input', 'touchstart', 'pointerdown']);

  function initOf(e) {
    var i = {};
    var DEF = core.EVENT_DEFAULTS;
    var copy = function (keys) {
      for (var n = 0; n < keys.length; n++) {
        var v = e[keys[n]];
        if (v === undefined || v === null || typeof v === 'object' || typeof v === 'function') continue;
        // los valores por defecto no se guardan: el constructor del evento los repone
        if (Object.prototype.hasOwnProperty.call(DEF, keys[n]) && DEF[keys[n]] === v) continue;
        i[keys[n]] = v;
      }
    };
    copy(['detail']);
    if ('clientX' in e) copy(['screenX', 'screenY', 'clientX', 'clientY', 'pageX', 'pageY', 'offsetX', 'offsetY', 'movementX', 'movementY', 'button', 'buttons']);
    if ('ctrlKey' in e) copy(['ctrlKey', 'shiftKey', 'altKey', 'metaKey']);
    if ('key' in e) copy(['key', 'code', 'location', 'repeat', 'isComposing', 'keyCode', 'charCode', 'which']);
    if ('pointerId' in e) copy(['pointerId', 'pointerType', 'isPrimary', 'width', 'height', 'pressure', 'tangentialPressure', 'tiltX', 'tiltY', 'twist']);
    if ('deltaY' in e) copy(['deltaX', 'deltaY', 'deltaZ', 'deltaMode']);
    if ('inputType' in e) copy(['inputType', 'data', 'isComposing']);
    if (e.type.indexOf('composition') === 0) copy(['data']);
    if ('propertyName' in e) copy(['propertyName', 'elapsedTime', 'pseudoElement']);
    if ('animationName' in e) copy(['animationName', 'elapsedTime', 'pseudoElement']);
    if (e.relatedTarget) {
      var rl = e.relatedTarget.window === e.relatedTarget ? { x: 'window' } : core.locate(e.relatedTarget);
      if (rl) i.relatedTarget = rl;
    }
    if (e.submitter) { var sl = core.locate(e.submitter); if (sl) i.submitter = sl; }
    if (e.touches) {
      i.touches = touchList(e.touches);
      i.targetTouches = touchList(e.targetTouches);
      i.changedTouches = touchList(e.changedTouches);
    }
    if (e.clipboardData) {
      try { i.clipboard = { text: e.clipboardData.getData('text/plain'), html: e.clipboardData.getData('text/html') }; } catch (x) { /* noop */ }
    }
    return i;
  }

  function touchList(list) {
    var out = [];
    if (!list) return out;
    for (var n = 0; n < list.length; n++) {
      var tt = list[n];
      out.push({ identifier: tt.identifier, target: core.locate(tt.target), clientX: tt.clientX, clientY: tt.clientY, screenX: tt.screenX, screenY: tt.screenY, pageX: tt.pageX, pageY: tt.pageY, radiusX: tt.radiusX, radiusY: tt.radiusY, force: tt.force });
    }
    return out;
  }

  function stateOf(target, type) {
    if (type === 'scroll') {
      if (target === document || target === document.documentElement || target === window) return { sx: scrollX, sy: scrollY };
      if (target.nodeType === 1) return { st: nget('scrollTop', target), sl: nget('scrollLeft', target) };
      return null;
    }
    if (type === 'toggle' && target.nodeType === 1) return { open: !!target.open };
    if (!STATE_TYPES[type] || !target || target.nodeType !== 1) return null;
    var tag = target.localName;
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      var s = { v: target.value };
      var ty = String(target.type || '').toLowerCase();
      if (ty === 'checkbox' || ty === 'radio') s.ck = !!target.checked;
      if (tag === 'select') {
        s.si = target.selectedIndex;
        if (target.multiple) {
          s.sel = [];
          for (var n = 0; n < target.options.length; n++) if (target.options[n].selected) s.sel.push(n);
        }
      }
      try {
        if (typeof target.selectionStart === 'number') { s.ss = target.selectionStart; s.se = target.selectionEnd; }
      } catch (x) { /* inputs sin selección */ }
      if (ty === 'file' && target.files) s.files = filesOf(target.files);
      return s;
    }
    if (target.isContentEditable) return { html: target.innerHTML };
    return null;
  }

  function filesOf(files) {
    var out = [];
    for (var n = 0; n < files.length; n++) {
      var f = files[n];
      var rec = { name: f.name, type: f.type, size: f.size, lastModified: f.lastModified };
      out.push(rec);
      if (f.size <= 5 * 1024 * 1024 && R) {
        var rr = R;
        rr.pending++;
        (function (rec2) { readBlob(f, function (b) { rec2.b64 = b; rr.pending--; }); })(rec);
      } else warn('file-grande', 'hook_warnBigFile');
    }
    return out;
  }

  function onWin(e) {
    if (!e.isTrusted || !recOn() || !R) return;
    var t = pnow();
    switch (e.type) {
      case 'resize':
        push({ k: 'resize', t: t, s: winSize() });
        break;
      case 'popstate':
        push({ k: 'nav', t: t, type: 'popstate', url: location.href, state: encodeData(safe(function () { return history.state; }, null)) });
        break;
      case 'hashchange':
        push({ k: 'nav', t: t, type: 'hashchange', url: location.href, oldURL: e.oldURL, newURL: e.newURL });
        break;
      case 'message':
        onMessage(e, t);
        break;
      case 'storage':
        push({ k: 'storage', t: t, key: e.key, ov: e.oldValue, nv: e.newValue, area: e.storageArea === safe(function () { return localStorage; }, null) ? 'local' : 'session', url: e.url });
        break;
      default:
        push({ k: 'ev', t: t, type: e.type, tg: { x: 'window' }, b: 0, c: 0, cm: 0, cls: 'Event', i: {} });
    }
  }

  function onMessage(e, t) {
    var src = e.source;
    if (src === window) return;
    var source;
    if (!src) source = { x: 'none' };
    else if (src === window.parent && window.parent !== window) source = { x: 'parent' };
    else if (window.opener && src === window.opener) source = { x: 'opener' };
    else {
      var frames = nQSA.call(document, 'iframe');
      for (var n = 0; n < frames.length; n++) {
        if (frames[n].contentWindow === src) { var loc = core.locate(frames[n]); if (loc) source = { el: loc }; break; }
      }
      if (!source) source = { x: 'unknown' };
    }
    push({ k: 'msg', t: t, origin: e.origin, data: encodeData(e.data), src: source, lastEventId: e.lastEventId || '', ports: e.ports ? e.ports.length : 0 });
    if (e.ports && e.ports.length) warn('msg-ports', 'hook_warnMsgPorts');
  }

  // ---- carga de microfrontends (Module Federation)
  // El test no ejecuta el código del remoto, pero la app espera a que cargue: se graba cuándo
  // terminó cada script suyo, qué contenedor publicó y cuándo entregó cada módulo (con la forma
  // de lo que exporta). Esto corre en la fase de captura, antes que el onload de la app.
  var federated = typeof WeakSet === 'function' ? new WeakSet() : null;

  function onRemoteScript(src, ok, ext) {
    var names = ok ? wrapContainers() : [];
    var known = ext && Object.keys(REMOTE_TAGS).some(function (tag) { try { return new URL(REMOTE_TAGS[tag].url).origin === new URL(src).origin; } catch (x) { return false; } });
    // los demás scripts externos (mapas, analítica…) siguen igual: Jest no simula su carga
    if (names.length || known || (!ok && ext)) push({ k: 'script', t: pnow(), src: src, ok: ok ? 1 : 0, c: names.length ? names : undefined });
  }

  /** Contenedores de Module Federation recién publicados en window: se envuelven para observar get(). */
  function wrapContainers() {
    var names = [];
    if (!federated) return names;
    Object.getOwnPropertyNames(window).forEach(function (name) {
      var d = Object.getOwnPropertyDescriptor(window, name);
      var c = d && d.writable && d.value;
      if (!c || typeof c !== 'object' || federated.has(c)) return;
      var keys;
      try { keys = Object.getOwnPropertyNames(c); } catch (x) { return; }
      if (keys.length > 4 || keys.indexOf('get') < 0 || keys.indexOf('init') < 0 || typeof c.get !== 'function' || typeof c.init !== 'function') return;
      var w = {
        init: function () { return c.init.apply(c, arguments); },
        get: function (m) {
          var res = c.get.apply(c, arguments);
          if (!res || typeof res.then !== 'function') return res;
          return res.then(function (factory) {
            var item = { k: 'mfget', t: pnow(), scope: name, m: String(m), ok: 1 };
            push(item);
            return typeof factory !== 'function' ? factory : function () {
              var ex = factory.apply(this, arguments);
              try { item.ex = exportShape(ex); } catch (x) { /* sin forma: módulo vacío */ }
              return ex;
            };
          }, function (err) {
            push({ k: 'mfget', t: pnow(), scope: name, m: String(m), ok: 0, err: String(err && err.message || err) });
            throw err;
          });
        }
      };
      federated.add(c);
      federated.add(w);
      window[name] = w;
      names.push(name);
    });
    return names;
  }

  /** Exports de un módulo remoto: { nombre: { f: 1 } } si es función o clase, { v } si son datos. */
  function exportShape(ex) {
    var o = {};
    if (!ex || typeof ex !== 'object') return o;
    Object.keys(ex).slice(0, 200).forEach(function (k) {
      var v = ex[k];
      if (typeof v === 'function') { o[k] = { f: 1 }; return; }
      var s = core.serialize(v, false);
      var js = jsonStringify(s);
      o[k] = js && js.length < 20000 ? { v: s } : { v: {} };
    });
    return o;
  }

  function onResource(e) {
    if (!recOn() || !R) return;
    var tg = e.target;
    if (!tg || tg.nodeType !== 1 || core.isOwn(tg)) return;
    var tag = tg.localName;
    if (tag === 'script') {
      if (tg.src && tg.hasAttribute('src')) {
        try {
          var ext = new URL(tg.src).origin !== location.origin;
          if (e.type === 'load' && ext) warn('script:' + tg.src, 'hook_warnExtScript', [tg.src]);
          onRemoteScript(tg.src, e.type === 'load', ext);
        } catch (x) { /* noop */ }
      }
      return;
    }
    if (!/^(img|iframe|video|audio|source|track|object|embed|image)$/.test(tag)) return;
    var loc = core.locate(tg);
    if (!loc) return;
    push({ k: 'ev', t: pnow(), type: e.type, tg: loc, b: 0, c: 0, cm: 0, cls: 'Event', i: {}, res: 1 });
  }

  USER_TYPES.concat(UA_TYPES).forEach(function (type) { nativeAdd.call(window, type, onEvent, true); });
  WIN_TYPES.forEach(function (type) { nativeAdd.call(window, type, onWin, true); });
  nativeAdd.call(document, 'load', onResource, true);
  nativeAdd.call(document, 'error', onResource, true);
  nativeAdd.call(window, 'load', function (e) {
    if (!e.isTrusted || !recOn() || !R) return;
    push({ k: 'ev', t: pnow(), type: 'load', tg: { x: 'window' }, b: 0, c: 0, cm: 0, cls: 'Event', i: {} });
  });
  nativeAdd.call(document, 'DOMContentLoaded', function (e) {
    if (!e.isTrusted || !recOn() || !R) return;
    push({ k: 'ev', t: pnow(), type: 'DOMContentLoaded', tg: { x: 'document' }, b: 1, c: 0, cm: 0, cls: 'Event', i: {} });
  });
  nativeAdd.call(document, 'visibilitychange', function (e) {
    if (!e.isTrusted || !recOn() || !R) return;
    push({ k: 'vis', t: pnow(), v: document.visibilityState });
  });

  // ------------------------------------------------------------------ selector de resultado
  var ui = null;
  function ensureUi() {
    if (ui) return ui;
    var host = document.createElement('ngtr-root');
    host.setAttribute('data-ngtr', '');
    host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483646;';
    var shadow = host.attachShadow({ mode: 'closed' });
    shadow.innerHTML =
      '<style>' + window.__ngtrTheme.css +
      '.box{display:none;transition:all .06s linear}' +
      '.lbl{position:fixed;left:0;top:0;max-width:calc(100vw - 8px);overflow:hidden;text-overflow:ellipsis;pointer-events:none;display:none;padding:3px 10px;font-size:13px;white-space:nowrap}' +
      '.lbl b{color:var(--violet);font-weight:600}' +
      '.lbl i{font-style:normal;color:var(--c4);margin-left:6px}' +
      '.banner{position:fixed;top:14px;left:50%;transform:translateX(-50%);padding:9px 18px;pointer-events:none;white-space:nowrap;text-align:center}' +
      '.banner small{display:block}' +
      '</style><div class="box mark"></div><div class="lbl surface"></div><div class="banner surface"></div>';
    ui = { host: host, box: shadow.querySelector('.box'), lbl: shadow.querySelector('.lbl'), banner: shadow.querySelector('.banner') };
    return ui;
  }

  var cursorStyle = null;
  var WHEEL_OPTS = { capture: true, passive: false };
  function startPick(kind, filter) {
    var k = kind === 'component' ? 'component' : 'element';
    filter = String(filter || '').trim();
    // capas bajo el cursor (layers.js): Mayús+rueda o las flechas arriba/abajo para llegar a lo que está tapado
    var L = window.__ngtrLayers;
    picking = { kind: k, cand: null, filter: filter, cyc: L ? new L.Cycler(k, filter) : null };
    shield = true;
    var u = ensureUi();
    u.banner.innerHTML = ICON('target') + ' ' + T(picking.kind === 'component' ? 'hook_pickComponent' : 'hook_pickElement') +
      '<small>' + T('hook_pickLayers', [ICON('arrowUp'), ICON('arrowDown')]) + (filter ? ' · ' + esc(T('hook_pickFilter')) + ' <code>' + esc(filter) + '</code>' : '') + '</small>';
    nativeAdd.call(window, 'wheel', pickWheel, WHEEL_OPTS);
    if (!u.host.isConnected) document.documentElement.appendChild(u.host);
    if (!cursorStyle) {
      cursorStyle = document.createElement('style');
      cursorStyle.setAttribute('data-ngtr', '');
      cursorStyle.textContent = '*{cursor:crosshair!important}';
    }
    if (!cursorStyle.isConnected) document.documentElement.appendChild(cursorStyle);
  }

  /** Mayús+rueda: capa de detrás/delante (la rueda sola sigue desplazando la página). */
  function pickWheel(e) {
    if (!picking || !e.isTrusted || !e.shiftKey || !picking.cyc) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    highlight(picking.cyc.step((e.deltaY || e.deltaX) > 0 ? 1 : -1));
  }

  function stopPick() {
    window.removeEventListener('wheel', pickWheel, WHEEL_OPTS);
    picking = null;
    if (ui && ui.host.isConnected) ui.host.remove();
    if (ui) { ui.box.style.display = 'none'; ui.lbl.style.display = 'none'; }
    if (cursorStyle && cursorStyle.isConnected) cursorStyle.remove();
  }

  function candidate(target) {
    var el = target && target.nodeType === 1 ? target : (target && target.parentElement);
    if (!el || core.isOwn(el)) return null;
    if (picking.kind === 'element') return { el: el };
    var ng = window.ng;
    if (!ng || typeof ng.getComponent !== 'function') return null;
    for (var cur = el; cur; ) {
      var c = null;
      try { c = ng.getComponent(cur); } catch (x) { c = null; }
      if (c) return { el: cur, comp: c };
      if (cur.parentElement) cur = cur.parentElement;
      else { var rn = cur.getRootNode && cur.getRootNode(); cur = rn && rn.host ? rn.host : null; }
    }
    return null;
  }

  function labelFor(c) {
    var pos = picking && picking.cyc ? picking.cyc.position() : '';
    var more = pos ? '<i>' + pos + ' ' + ICON('layers') + '</i>' : '';
    if (c.comp) return '<b>' + esc(c.comp.constructor && c.comp.constructor.name || T('hook_component')) + '</b> &lt;' + c.el.localName + '&gt;' + more;
    var s = '&lt;' + c.el.localName;
    if (c.el.id) s += '#' + esc(c.el.id);
    var cls = core.normClass(c.el.getAttribute('class')).split(' ').filter(Boolean).slice(0, 2);
    if (cls.length) s += '.' + cls.map(esc).join('.');
    return s + '&gt;' + more;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); }

  function highlight(c) {
    var u = ensureUi();
    picking.cand = c;
    if (!c) { u.box.style.display = 'none'; u.lbl.style.display = 'none'; return; }
    var r = nGBCR.call(c.el);
    u.lbl.innerHTML = labelFor(c);
    u.box.style.display = u.lbl.style.display = 'block';
    var lr = nGBCR.call(u.lbl);
    var p = window.__ngtrLayers.place(r, lr.width, lr.height, nGBCR.call(u.banner));
    u.box.style.left = p.left + 'px';
    u.box.style.top = p.top + 'px';
    u.box.style.width = p.width + 'px';
    u.box.style.height = p.height + 'px';
    u.lbl.style.left = p.x + 'px';
    u.lbl.style.top = p.y + 'px';
  }

  function pickerHandle(e, target) {
    if (e.type === 'keydown' && e.key === 'Escape') {
      stopPick();
      send({ type: 'event', ev: { type: 'pickCancelled' } });
      return;
    }
    if (e.type === 'keydown' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      if (picking.cyc) highlight(picking.cyc.step(e.key === 'ArrowDown' ? 1 : -1));
      return;
    }
    if (e.type === 'mousemove' || e.type === 'pointermove' || e.type === 'mouseover') {
      if (!picking.cyc) highlight(candidate(target));
      else picking.cyc.track(e.clientX, e.clientY, function (c) { if (picking) highlight(c); });
      return;
    }
    if (e.type === 'pointerdown' || (e.type === 'mousedown' && !pressChecks)) {
      pressChecks = snapChecks();
      return;
    }
    if (e.type === 'click') {
      // la capa resaltada, que puede estar detrás de lo que recibe el clic
      var c = picking.cyc ? picking.cyc.move(e.clientX, e.clientY) : candidate(target);
      if (!c) return;
      // Al despachar `click`, el navegador ya ha conmutado provisionalmente el checkbox/radio
      // pulsado (lo revierte al terminar porque el escudo cancela el evento): la huella y las
      // propiedades se toman con el estado que había antes de pulsar.
      var snap = pressChecks;
      pressChecks = null;
      var now = snap ? snapChecks() : null;
      if (snap) setChecks(snap);
      try { finishPick(c); } finally { if (now) setChecks(now); }
    }
  }

  var pressChecks = null;

  function snapChecks() {
    var list = [];
    var els = document.querySelectorAll('input[type=checkbox], input[type=radio]');
    for (var i = 0; i < els.length; i++) list.push([els[i], els[i].checked, els[i].indeterminate]);
    return list;
  }

  function setChecks(list) {
    // primero los desmarcados: marcar un radio desmarca el resto de su grupo
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i < list.length; i++) {
        var el = list[i][0];
        if (list[i][1] !== (pass === 1)) continue;
        if (el.checked !== list[i][1]) el.checked = list[i][1];
        if (el.indeterminate !== list[i][2]) el.indeterminate = list[i][2];
      }
    }
  }

  function finishPick(c) {
    var kind = picking.kind;
    var loc = core.locate(c.el);
    var t = rel(pnow());
    var data;
    if (!loc) {
      stopPick();
      send({ type: 'event', ev: { type: 'pickCancelled', reason: T('hook_pickNoLoc') } });
      return;
    }
    var cp = core.fingerprint(document, { opaque: REMOTE_TAGS });
    var TG = CM.target ? cmTarget() : null;
    var cm = null;
    if (TG) {
      var cl = core.locateIn(c.el, TG.host, cmOverlays(TG));
      if (cl) cm = { loc: cl, cp: cmFingerprint(TG), id: TG.id };
    }
    if (kind === 'component') {
      data = { kind: 'component', loc: loc, name: c.comp.constructor && c.comp.constructor.name || T('hook_component'), tag: c.el.localName, t: t, state: core.serialize(c.comp), cp: cp };
    } else {
      data = { kind: 'element', loc: loc, label: core.describe(loc), tag: c.el.localName, t: t, props: core.elementProps(c.el, REMOTE_TAGS), cp: cp };
    }
    if (cm) data.cm = cm;
    // lo pinta un microfrontend: el test de Jest no lo carga (solo se comprobará en el navegador)
    var area = remoteAreaOf(c.el, kind === 'component', TG ? TG.host : null);
    if (area) data.remote = { remote: area.remote, tag: area.tag };
    stopPick();
    send({ type: 'event', ev: { type: 'picked', data: data } });
  }

  // ------------------------------------------------------------------ modo componente
  // Se graba lo que cruza la frontera del componente elegido (y de todo lo que crea:
  // hijos, directivas, overlays): llamadas a servicios con lo que devuelven (también las
  // emisiones de Observables en el tiempo), escrituras en sus @Input, sus @Output y los
  // eventos que le llegan desde fuera. Para saber «quién» ejecuta cada cosa se envuelven
  // las factorías (ɵfac) y los métodos de componentes, directivas y servicios, y ese
  // contexto se propaga por temporizadores, promesas y listeners.
  var WM = typeof WeakMap === 'function' ? WeakMap : null;
  var CM = {
    target: null,                  // { name, tag, key } elegido en el panel antes de grabar
    seq: 0,
    byId: {},
    infos: WM ? new WM() : null,   // instancia → info { id, kind, cls, tgt, … }
    stack: [],
    protos: typeof WeakSet === 'function' ? new WeakSet() : null,
    srcOf: WM ? new WM() : null,   // clase → módulo fuente (./src/…, ./node_modules/…)
    ovl: WM ? new WM() : null,     // nodo colgado de <body> → info de quien lo añadió
    obs: WM ? new WM() : null,     // Observable real → { id, proxy }
    lastRead: WM ? new WM() : null,
    evSeen: typeof WeakSet === 'function' ? new WeakSet() : null,
    patched: false
  };
  // Servicios que NO se sustituyen en el test (marco y librerías de UI): siguen siendo
  // reales y lo que hagan por debajo (HTTP) lo cubre la red simulada.
  var REAL_SERVICE_SRC = /^\.\/node_modules\/(@angular\/(?!router\/)|rxjs\/|zone\.js\/|tslib\/|primeng\/|@angular\/cdk\/|@angular\/material\/|@ngx-translate\/)/;

  try {
    var storedTarget = window.sessionStorage.getItem('__ngtr_cm_target');
    if (storedTarget) CM.target = jsonParse(storedTarget);
  } catch (e) { /* sin sessionStorage */ }

  function cmOn() { return !!(CM.target && R && R.cm && recOn()); }
  function curCtx() { return CM.stack.length ? CM.stack[CM.stack.length - 1] : null; }
  function inCtx(info, fn, self, args) {
    if (!info) return fn.apply(self, args);
    CM.stack.push(info);
    try { return fn.apply(self, args); } finally { CM.stack.pop(); }
  }
  function bindTo(info, fn) {
    if (!info || typeof fn !== 'function') return fn;
    return function () { return inCtx(info, fn, this, arguments); };
  }
  /** Componente/directiva del subárbol de un objetivo que está ejecutando código ahora. */
  function compCtx() {
    var c = curCtx();
    return c && c.kind !== 'svc' && c.tgt ? c : null;
  }
  function ctxTgt() {
    var c = curCtx();
    return c && c.kind !== 'svc' ? (c.tgt || 0) : 0;
  }
  // Valores que cruzan la frontera: los idénticos (un store que emite su estado una y otra
  // vez) comparten un único objeto en memoria, y hay un tope total para que un estado enorme
  // emitido sin parar no congele la pestaña.
  var CM_CAP = 64 * 1024 * 1024;
  var cmPool = new Map();
  var cmBytes = 0;
  function cmSer(v) {
    var s;
    try { s = core.serialize(v, false); } catch (e) { return { $error: String(e && e.message || e) }; }
    if (s === null || typeof s !== 'object') return s;
    var js = jsonStringify(s);
    if (js.length < 200) return s;
    var key = core.hash(js) + ':' + js.length;
    var hit = cmPool.get(key);
    if (hit) return hit;
    if (cmBytes + js.length > CM_CAP) {
      warn('cm-cap', 'hook_warnCmCap', [Math.round(CM_CAP / 1048576)]);
      return { $truncated: true };
    }
    cmBytes += js.length;
    cmPool.set(key, s);
    return s;
  }
  function isObs(v) { return !!(v && typeof v === 'object' && typeof v.subscribe === 'function' && typeof v.pipe === 'function'); }

  /**
   * Módulo fuente que define una clase. En modo desarrollo webpack escribe antes de cada
   * módulo una cabecera «!*** ./ruta/del/modulo ***!»: con la línea del marco de pila que
   * asigna la definición se sabe en qué módulo está (./src/…, ./node_modules/paquete/…).
   * Cada script se lee una sola vez (petición síncrona al servidor de desarrollo, sin grabar).
   */
  var scriptHeaders = {};
  var scriptLines = {};
  function headersOf(url) {
    if (scriptHeaders[url] !== undefined) return scriptHeaders[url];
    var idx = null;
    try {
      var x = new XMLHttpRequest();
      nXhrOpen.call(x, 'GET', url, false);
      nXhrSend.call(x);
      if (x.status === 200) {
        idx = [];
        var lines = x.responseText.split('\n');
        scriptLines[url] = lines;
        for (var i = 0; i < lines.length; i++) {
          var m = /^\s*!\*{3} (\S+) \*{3}!\s*$/.exec(lines[i]);
          if (m) idx.push([i + 1, m[1]]);
        }
      }
    } catch (e) { idx = null; }
    scriptHeaders[url] = idx;
    return idx;
  }
  function srcFromStack(name) {
    // registro del build: el módulo que se está ejecutando ahora mismo (exacto, sin heurísticas)
    var reg = window.__ngtrReg;
    var cur = reg && reg.current && reg.current();
    if (cur && cur.f) return cur.f;
    var st = '';
    try { st = new Error().stack || ''; } catch (e) { return null; }
    var re = /(webpack-internal:\/\/\/[^\s()]+?|https?:\/\/[^\s()]+?):(\d+):(\d+)/g;
    var m;
    while ((m = re.exec(st))) {
      // devtool «eval» de webpack: el marco ya dice el módulo (webpack-internal:///./src/…)
      if (m[1].indexOf('webpack-internal:') === 0) return m[1].slice('webpack-internal:///'.length).split('?')[0];
      var url = m[1].split('?')[0];
      var idx = headersOf(url);
      if (!idx || !idx.length) {
        // sin cabeceras (p. ej. un remoto compilado en producción): el source map, si lo hay
        var fromMap = srcFromMap(url, name);
        if (fromMap) return fromMap;
        continue;
      }
      var line = +m[2];
      var found = null;
      for (var i = 0; i < idx.length && idx[i][0] <= line; i++) found = idx[i][1];
      if (found) return found;
    }
    return null;
  }

  /**
   * Módulo de una clase según el source map del script (//# sourceMappingURL): el fuente cuyo
   * código declara `class Nombre`. Se lee una vez por script, como las cabeceras.
   */
  var scriptMaps = {};
  function srcFromMap(url, name) {
    if (!name || !/^[\w$]+$/.test(name)) return null;
    if (scriptMaps[url] === undefined) {
      scriptMaps[url] = null;
      var lines = scriptLines[url] || [];
      for (var i = lines.length - 1; i >= 0 && i >= lines.length - 5; i--) {
        var mm = /^\/\/# sourceMappingURL=(\S+)\s*$/.exec(lines[i]);
        if (!mm || /^data:/.test(mm[1])) continue;
        try {
          var x = new XMLHttpRequest();
          nXhrOpen.call(x, 'GET', new URL(mm[1], url).href, false);
          nXhrSend.call(x);
          if (x.status === 200) {
            var map = jsonParse(x.responseText);
            if (map && Array.isArray(map.sources) && Array.isArray(map.sourcesContent)) scriptMaps[url] = map;
          }
        } catch (e) { scriptMaps[url] = null; }
        break;
      }
    }
    var sm = scriptMaps[url];
    if (!sm) return null;
    var re = new RegExp('\\bclass\\s+' + name.replace(/\$/g, '\\$') + '\\b');
    for (var k = 0; k < sm.sources.length; k++) {
      if (typeof sm.sourcesContent[k] === 'string' && re.test(sm.sourcesContent[k])) {
        // webpack://<uniqueName>/./src/x.ts → ./src/x.ts
        var p = String(sm.sources[k]).replace(/^webpack:\/\/[^/]*\//, '').replace(/^\/+/, '');
        return p.indexOf('./') === 0 ? p : './' + p;
      }
    }
    return null;
  }

  function cmOnDefined(kind, C, def) {
    if (!CM.target) return;
    if (kind === 'prov' || kind === 'cmp' || kind === 'dir' || kind === 'mod' || kind === 'pipe') {
      if (CM.srcOf && !CM.srcOf.has(C)) CM.srcOf.set(C, srcFromStack(C.name));
    }
    if (kind === 'cmp' || kind === 'dir') {
      ['template', 'hostBindings', 'viewQuery', 'contentQueries'].forEach(function (name) {
        var f = def && def[name];
        if (typeof f !== 'function' || f.__ngtr) return;
        var w = function (rf, ctx) {
          var info = ctx && CM.infos && CM.infos.get(ctx);
          if (!info) return f.apply(this, arguments);
          if (info.firstTpl == null && name === 'template') info.firstTpl = pnow();
          return inCtx(info, f, this, arguments);
        };
        w.__ngtr = true;
        def[name] = w;
      });
      wrapProtoChain(C.prototype, false);
    } else if (kind === 'prov') {
      var src = CM.srcOf && CM.srcOf.get(C);
      if (!src || !REAL_SERVICE_SRC.test(src)) wrapProtoChain(C.prototype, true);
    }
  }

  function wrapProtoChain(proto, svc) {
    for (var p = proto; p && p !== Object.prototype && p !== Function.prototype; p = Object.getPrototypeOf(p)) {
      if (!CM.protos || CM.protos.has(p)) continue;
      CM.protos.add(p);
      Object.getOwnPropertyNames(p).forEach(function (k) {
        if (k === 'constructor') return;
        var d = Object.getOwnPropertyDescriptor(p, k);
        if (!d || !d.configurable) return;
        if (typeof d.value === 'function') {
          d.value = svc ? svcMethod(k, d.value) : ctxMethod(d.value);
        } else if (d.get || d.set) {
          if (d.get) d.get = svc ? svcGetter(k, d.get) : ctxMethod(d.get);
          if (d.set) d.set = ctxMethod(d.set);
        } else return;
        try { Object.defineProperty(p, k, d); } catch (e) { /* noop */ }
      });
    }
  }

  function ctxMethod(f) {
    var w = function () {
      var info = CM.infos && CM.infos.get(this);
      return info ? inCtx(info, f, this, arguments) : f.apply(this, arguments);
    };
    w.__ngtrOrig = f;
    return w;
  }

  // ---- factorías: identidad de cada instancia y contexto de creación
  function cmWrapFactory(C, fac) {
    if (fac.__ngtr) return fac;
    var w = function (t) {
      if (!CM.target) return fac.apply(this, arguments);
      var K = typeof t === 'function' ? t : C;
      var kind = own(K, 'ɵcmp') || own(C, 'ɵcmp') ? 'cmp' : own(K, 'ɵdir') || own(C, 'ɵdir') ? 'dir'
        : own(K, 'ɵprov') || own(C, 'ɵprov') ? 'svc' : own(K, 'ɵpipe') || own(C, 'ɵpipe') ? 'pipe' : 'other';
      var parent = curCtx();
      var info = { id: ++CM.seq, kind: kind, cls: K.name || '?', C: K, t: pnow(), tgt: 0 };
      // el objetivo es su propio subárbol; lo que se crea dentro hereda el de su creador
      if (kind !== 'svc') {
        if (CM.target && info.cls === CM.target.name && (kind === 'cmp')) info.tgt = info.id;
        else if (parent && parent.kind !== 'svc') info.tgt = parent.tgt || 0;
      }
      // de un microfrontend: no es parte del subárbol probado (salvo que sea el propio objetivo)
      var rem = remoteOf(K) || remoteOf(C);
      if (rem) {
        info.remote = rem;
        if (info.tgt && info.tgt !== info.id) info.tgt = 0;
      }
      CM.byId[info.id] = info;
      cmEnsurePatches();
      var inst = inCtx(info, fac, this, arguments);
      if (inst && (typeof inst === 'object' || typeof inst === 'function') && CM.infos) {
        CM.infos.set(inst, info);
        info.ref = inst;
        try { cmAfterCreate(inst, info); } catch (e) { /* nunca romper la app */ }
      }
      return inst;
    };
    w.__ngtr = true;
    w.__ngtrOrig = fac;
    return w;
  }

  function cmAfterCreate(inst, info) {
    if (!CM.target) return;
    if ((info.kind === 'cmp' || info.kind === 'dir') && info.tgt) cmRecordTokens(info, inst);
    if (info.kind === 'cmp' && info.tgt === info.id) {
      // objetivo: lo que el padre escribe en sus @Input y lo que emiten sus @Output
      var def = own(info.C, 'ɵcmp') ? info.C.ɵcmp : null;
      if (!def) return;
      var ins = def.inputs || {};
      Object.keys(ins).forEach(function (pub) {
        var prop = Array.isArray(ins[pub]) ? ins[pub][0] : ins[pub];
        instrumentInput(inst, info, pub, prop);
      });
      var outs = def.outputs || {};
      Object.keys(outs).forEach(function (pub) {
        var em = inst[outs[pub]];
        if (!em || typeof em.emit !== 'function' || em.__ngtr) return;
        var oe = em.emit;
        em.emit = function (v) {
          if (cmOn()) R.cm.outputs.push({ t: pnow(), id: info.id, o: pub, v: cmSer(v) });
          return oe.apply(this, arguments);
        };
        em.__ngtr = true;
      });
    } else if (info.kind === 'svc') {
      var src = CM.srcOf && CM.srcOf.get(info.C);
      if (src && REAL_SERVICE_SRC.test(src)) return;
      // campos del servicio que el componente lee directamente (this.svc.config, this.svc.items$…)
      Object.keys(inst).forEach(function (k) {
        var d = Object.getOwnPropertyDescriptor(inst, k);
        if (!d || !d.configurable || !('value' in d) || typeof d.value === 'function') return;
        var slot = d.value;
        Object.defineProperty(inst, k, {
          configurable: true,
          enumerable: d.enumerable,
          get: function () {
            var c = compCtx();
            return c && cmOn() ? readField(info, k, slot, c) : slot;
          },
          set: function (v) { slot = v; }
        });
      });
    }
  }

  function instrumentInput(inst, info, pub, prop) {
    var protoDesc = null;
    for (var p = Object.getPrototypeOf(inst); p && !protoDesc; p = Object.getPrototypeOf(p)) protoDesc = Object.getOwnPropertyDescriptor(p, prop);
    var accessor = protoDesc && (protoDesc.get || protoDesc.set);
    var ownD = Object.getOwnPropertyDescriptor(inst, prop);
    var slot = ownD && 'value' in ownD ? ownD.value : undefined;
    Object.defineProperty(inst, prop, {
      configurable: true,
      enumerable: true,
      get: function () { return accessor ? (protoDesc.get ? protoDesc.get.call(this) : undefined) : slot; },
      set: function (v) {
        var c = curCtx();
        if (cmOn() && !(c && c.tgt === info.id)) {
          R.cm.inputs.push({ t: pnow(), id: info.id, i: pub, prop: prop, v: cmSer(v), init: info.firstTpl == null ? 1 : 0 });
        }
        if (accessor) { if (protoDesc.set) protoDesc.set.call(this, v); } else slot = v;
      }
    });
  }

  // ---- InjectionToken (configuración que la app provee fuera del componente)
  function isInjectionToken(t) {
    if (!t || typeof t !== 'object') return false;
    if (t.ngMetadataName === 'InjectionToken') return true;
    try { return /^InjectionToken /.test(String(t)); } catch (e) { return false; }
  }

  /** Lo que inyecta la factoría, en el orden de los parámetros del constructor: [{ name, attr }]. */
  function facParams(C) {
    var src = '';
    try { var f = own(C, 'ɵfac') ? C.ɵfac : null; src = f ? Function.prototype.toString.call(f.__ngtrOrig || f) : ''; } catch (e) { src = ''; }
    var out = [];
    var re = /ɵɵ(directiveInject|inject|injectAttribute)["'\]]*\(\s*([^),]+)/g;
    var m;
    while ((m = re.exec(src))) out.push({ name: String(m[2]).replace(/["'\]\s]/g, '').split(/[.[]/).pop(), attr: m[1] === 'injectAttribute' });
    return out;
  }

  /** Campo en el que el constructor guarda cada parámetro (this.defaults = defaults), por posición. */
  function ctorParamFields(C) {
    var src = '';
    try { src = Function.prototype.toString.call(C); } catch (e) { return []; }
    var m = /\bconstructor\s*\(([^)]*)\)\s*\{/.exec(src);
    if (!m) return [];
    var body = src.slice(m.index + m[0].length);
    return m[1].split(',').map(function (p) {
      var name = p.trim().replace(/=.*$/, '').trim();
      if (!name) return null;
      var a = new RegExp('this\\.([\\w$]+)\\s*=\\s*' + name.replace(/\$/g, '\\$') + '\\s*[;,\\n]').exec(body);
      return a ? a[1] : null;
    });
  }

  /**
   * Valores que un componente/directiva del subárbol (de la app o de librerías propias)
   * recibe por constructor y que no son servicios: configuración de InjectionToken. La
   * factoría compilada dice qué se inyecta en cada posición y el constructor en qué campo
   * se guarda; el valor se lee de ese campo nada más crear la instancia. Solo datos.
   */
  function cmRecordTokens(info, inst) {
    info.tokDone = true;
    if (!cmOn()) return;
    var C = info.C;
    var src = CM.srcOf && CM.srcOf.get(C);
    if (src && REAL_SERVICE_SRC.test(src)) return;
    var params = facParams(C);
    if (!params.length) return;
    var fields = ctorParamFields(C);
    params.forEach(function (p, i) {
      var field = fields[i];
      if (p.attr || !field || !own(inst, field)) return;
      var v = inst[field];
      if (v === null || v === undefined || typeof v === 'function') return;
      if (typeof v === 'object') {
        var proto = Object.getPrototypeOf(v);
        if (proto !== Object.prototype && proto !== Array.prototype && proto !== null) return; // instancias: servicios, refs…
      }
      var ser = cmSer(v);
      var js = jsonStringify(ser);
      if (/"\$(node|window|ref|component|elementRef|observable|subject|error|truncated)"/.test(js)) return;
      R.cm.tokens.push({ by: info.id, cls: info.cls, src: src || null, i: i, name: p.name, field: field, v: ser });
    });
  }

  /** Token (InjectionToken) inyectado por una clase del subárbol del componente probado: su valor grabado. */
  function onInject(token, v) {
    if (!cmOn() || !token || typeof token !== 'object' || !isInjectionToken(token)) return;
    var info = curCtx();
    if (!info || !info.tgt || info.kind === 'svc') return;
    if (v === null || v === undefined || typeof v === 'function') return;
    // como los servicios: lo que inyectan las clases del marco y de librerías de UI es real en el test
    var csrc = CM.srcOf && CM.srcOf.get(info.C);
    if (!csrc && REG.current) { var cur = REG.current(); csrc = cur && cur.f; }
    if (csrc && REAL_SERVICE_SRC.test(csrc)) return;
    if (typeof v === 'object') {
      var proto = Object.getPrototypeOf(v);
      if (proto !== Object.prototype && proto !== Array.prototype && proto !== null) return;
    }
    var where = REG.byVal && REG.byVal.get(token);
    var name = where ? where.exp : null;
    var seenKey = (where ? where.src + '#' + where.exp : '') + '|' + (token._desc || '');
    CM.tokSeen = CM.tokSeen || {};
    if (CM.tokSeen[seenKey]) return;
    var ser = cmSer(v);
    var js = jsonStringify(ser);
    if (/"\$(node|window|ref|component|elementRef|observable|subject|error|truncated)"/.test(js)) return;
    CM.tokSeen[seenKey] = 1;
    var src = CM.srcOf && CM.srcOf.get(info.C);
    R.cm.tokens.push({ by: info.id, cls: info.cls, src: src || null, name: name || token._desc, tokenSrc: where ? where.src : null, desc: token._desc, v: ser, via: 'inject' });
  }

  // ---- frontera de servicios
  function svcMethod(name, f) {
    var w = function () {
      var info = CM.infos && CM.infos.get(this);
      if (!info) return f.apply(this, arguments);
      var by = compCtx();
      if (!by || !cmOn()) return inCtx(info, f, this, arguments);
      var call = { k: 'call', t: pnow(), svc: info.id, m: name, a: cmSer(Array.prototype.slice.call(arguments)), by: by.id };
      R.cm.calls.push(call);
      var res;
      try { res = inCtx(info, f, this, arguments); } catch (e) { call.x = cmSer(errValue(e)); throw e; }
      return boundaryResult(res, call, info);
    };
    w.__ngtrOrig = f;
    return w;
  }

  function svcGetter(name, g) {
    var w = function () {
      var info = CM.infos && CM.infos.get(this);
      if (!info) return g.apply(this, arguments);
      var by = compCtx();
      var v = inCtx(info, g, this, arguments);
      return by && cmOn() ? readField(info, name, v, by) : v;
    };
    w.__ngtrOrig = g;
    return w;
  }

  /** Lectura de un campo/getter de servicio desde el subárbol: se graba solo cuando cambia. */
  function readField(info, key, v, by) {
    var last = CM.lastRead && CM.lastRead.get(info.ref || info);
    if (!last) { last = {}; if (CM.lastRead) CM.lastRead.set(info.ref || info, last); }
    var slotKey = key + '#' + by.tgt;
    if (isObs(v)) {
      var o = obsProxy(v, info);
      if (last[slotKey] !== v) {
        last[slotKey] = v;
        R.cm.calls.push({ k: 'get', t: pnow(), svc: info.id, m: key, by: by.id, o: o.id });
      }
      return o.proxy;
    }
    if (last[slotKey] !== v || (v !== null && typeof v === 'object')) {
      var s = cmSer(v);
      var js = jsonStringify(s);
      if (last[slotKey + '$'] !== js) {
        last[slotKey] = v;
        last[slotKey + '$'] = js;
        R.cm.calls.push({ k: 'get', t: pnow(), svc: info.id, m: key, by: by.id, r: s });
      }
    }
    return v;
  }

  function errValue(e) {
    if (!e || typeof e !== 'object') return e;
    var o = {};
    ['name', 'message', 'status', 'statusText', 'url', 'error', 'ok'].forEach(function (k) { if (k in e) o[k] = e[k]; });
    return o;
  }

  function boundaryResult(res, call, svcInfo) {
    if (isObs(res)) {
      var o = obsProxy(res, svcInfo);
      call.o = o.id;
      return o.proxy;
    }
    if (res && typeof res.then === 'function') {
      call.p = { pending: 1 };
      try {
        res.then(function (v) { call.p = { t: pnow(), ok: 1, v: cmSer(v) }; }, function (e) { call.p = { t: pnow(), ok: 0, v: cmSer(errValue(e)) }; });
      } catch (e) { /* noop */ }
      return res;
    }
    call.r = cmSer(res);
    return res;
  }

  /**
   * Proxy de un Observable de servicio: misma identidad para el mismo Observable (el pipe
   * async y similares no notan nada); cada suscripción graba sus emisiones con su instante
   * y entrega los valores en el contexto de quien se suscribió.
   */
  function obsProxy(obs, svcInfo) {
    var hit = CM.obs && CM.obs.get(obs);
    if (hit) return hit;
    var id = ++CM.seq;
    var proxy = Object.create(obs);
    var rec = { id: id, proxy: proxy };
    proxy.subscribe = function () {
      var a0 = arguments[0];
      var o = a0 && typeof a0 === 'object' ? a0 : { next: a0, error: arguments[1], complete: arguments[2] };
      var subRec = { t: pnow(), ev: [] };
      if (cmOn()) {
        if (!R.cm.streams[id]) R.cm.streams[id] = [];
        R.cm.streams[id].push(subRec);
      }
      var sc = curCtx();
      var inner = {
        next: function (v) {
          if (cmOn()) subRec.ev.push([pnow(), 'n', cmSer(v)]);
          if (typeof o.next === 'function') return inCtx(sc, o.next, o, [v]);
          return undefined;
        },
        error: function (e) {
          if (cmOn()) subRec.ev.push([pnow(), 'e', cmSer(errValue(e))]);
          if (typeof o.error === 'function') return inCtx(sc, o.error, o, [e]);
          throw e;
        },
        complete: function () {
          if (cmOn()) subRec.ev.push([pnow(), 'c']);
          if (typeof o.complete === 'function') return inCtx(sc, o.complete, o, []);
          return undefined;
        }
      };
      return inCtx(svcInfo, obs.subscribe, obs, [inner]);
    };
    if (CM.obs) CM.obs.set(obs, rec);
    return rec;
  }

  // ---- propagación del contexto y eventos externos (se instala tras zone.js)
  function cmEnsurePatches() {
    if (CM.patched) return;
    CM.patched = true;
    var PP = window.Promise && window.Promise.prototype;
    if (PP && PP.then) {
      var oThen = PP.then;
      PP.then = function (a, b) {
        var c = curCtx();
        if (!c) return oThen.call(this, a, b);
        return oThen.call(this, bindTo(c, a), bindTo(c, b));
      };
    }
    var ET = EventTarget.prototype;
    var oAdd2 = ET.addEventListener;
    var oRem2 = ET.removeEventListener;
    var wraps = WM ? new WM() : null;
    var capOf = function (o) { return !!(o === true || (o && typeof o === 'object' && o.capture)); };
    ET.addEventListener = function (type, listener, opts) {
      var c = curCtx();
      if (!c || !listener || !wraps || (typeof listener !== 'function' && typeof listener.handleEvent !== 'function')) return oAdd2.apply(this, arguments);
      var owner = c;
      var w = function (ev) {
        if (owner.kind !== 'svc' && owner.tgt && ev && ev.isTrusted === false && cmOn()) noteExternal(ev, owner);
        return typeof listener === 'function' ? inCtx(owner, listener, this, arguments) : inCtx(owner, listener.handleEvent, listener, arguments);
      };
      var list = wraps.get(listener) || [];
      list.push({ t: this, type: String(type), cap: capOf(opts), w: w });
      wraps.set(listener, list);
      return oAdd2.call(this, type, w, opts);
    };
    ET.removeEventListener = function (type, listener, opts) {
      var list = listener && wraps && wraps.get(listener);
      if (list) {
        var cap = capOf(opts);
        for (var i = 0; i < list.length; i++) {
          if (list[i].t === this && list[i].type === String(type) && list[i].cap === cap) {
            var w = list[i].w;
            list.splice(i, 1);
            return oRem2.call(this, type, w, opts);
          }
        }
      }
      return oRem2.apply(this, arguments);
    };
    // overlays: lo que el subárbol cuelga de <body> (p. ej. paneles de PrimeNG con appendTo="body")
    var NP = Node.prototype;
    ['appendChild', 'insertBefore'].forEach(function (m) {
      var orig = NP[m];
      NP[m] = function (child) {
        if (this === document.body && child && child.nodeType === 1 && CM.ovl) {
          var c = curCtx();
          if (c && c.kind !== 'svc' && c.tgt) CM.ovl.set(child, c);
        }
        return orig.apply(this, arguments);
      };
    });
  }

  /** Evento no generado por el usuario que llega al subárbol desde fuera de él. */
  function noteExternal(ev, owner) {
    if (!CM.evSeen || CM.evSeen.has(ev)) return;
    CM.evSeen.add(ev);
    var tg = ev.target;
    var d = curCtx();
    // lo emitió el propio subárbol (salvo si viene de un web component: su interior no se reproduce)
    if (d && d.kind !== 'svc' && d.tgt === owner.tgt && !isForeignElement(tg)) return;
    var item = {
      t: pnow(), by: owner.id, type: ev.type, cls: ev.constructor && ev.constructor.name || 'Event',
      b: ev.bubbles ? 1 : 0, c: ev.cancelable ? 1 : 0, cm: ev.composed ? 1 : 0,
      detail: 'detail' in ev ? cmSer(ev.detail) : undefined
    };
    if (tg === window) item.tg = { x: 'window' };
    else if (tg && tg.nodeType === 9) item.tg = { x: 'document' };
    else {
      var TG = cmTarget();
      item.tg = TG ? core.locateIn(tg, TG.host, cmOverlays(TG)) : null;
      if (!item.tg) item.gtg = core.locate(tg);
    }
    R.cm.ext.push(item);
  }

  /** Web component que no es Angular (p. ej. de un microfrontend). */
  function isForeignElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (REMOTE_TAGS[el.localName]) return true;
    if (el.localName.indexOf('-') < 0) return false;
    if (!window.customElements || !customElements.get(el.localName)) return false;
    try { return !(window.ng && window.ng.getComponent && window.ng.getComponent(el)); } catch (e) { return true; }
  }

  /** ¿El nodo está dentro del Shadow DOM de un web component ajeno? Ahí no se reproduce nada. */
  function insideForeignShadow(node) {
    for (var cur = node; cur; ) {
      var rn = cur.getRootNode ? cur.getRootNode() : null;
      if (!rn || !rn.host) return false;
      if (isForeignElement(rn.host)) return true;
      cur = rn.host;
    }
    return false;
  }

  /** Instancia objetivo viva: la que está en el sitio elegido (o la última creada). */
  function cmTarget() {
    if (!CM.target) return null;
    var ng = window.ng;
    var best = null;
    Object.keys(CM.byId).forEach(function (id) {
      var info = CM.byId[id];
      if (info.tgt !== info.id || !info.ref) return;
      var host = null;
      try { host = ng && ng.getHostElement ? ng.getHostElement(info.ref) : null; } catch (e) { host = null; }
      if (!host || !host.isConnected) return;
      info.host = host;
      if (!best) best = info;
      else if (core.locKey(core.locate(host)) === CM.target.key) best = info;
      else if (core.locKey(core.locate(best.host)) !== CM.target.key && info.id > best.id) best = info;
    });
    return best;
  }

  /** Overlays de <body> que pertenecen al subárbol del objetivo, en orden del documento. */
  function cmOverlays(T) {
    var out = [];
    if (!T || !CM.ovl) return out;
    core.bodyOverlays(document, null).forEach(function (el) {
      var o = CM.ovl.get(el);
      if (o && o.tgt === T.id) out.push(el);
    });
    return out;
  }

  /** Huella del subárbol del objetivo (su elemento + sus overlays), sin entrar en Shadow DOM. */
  function cmFingerprint(T) {
    return core.fingerprint(document, { roots: [T.host].concat(cmOverlays(T)), noShadow: true, inner: true, opaque: REMOTE_TAGS });
  }

  // ------------------------------------------------------------------ diagnóstico (modo componente)
  // Comprueba si esta app se puede grabar «en la frontera» de un componente: si las
  // definiciones Angular se ven al definirse, qué inyecta el componente elegido y qué
  // hay en su subárbol que no se pueda reproducir (web components, iframes, ng-content).
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isTrapped(fn) { return !!(trapped && fn && trapped.has(fn)); }

  /** Clase con ɵprov (servicio) de un valor, propia o heredada. */
  function serviceClassOf(v) {
    if (!v || typeof v !== 'object') return null;
    var C = v.constructor;
    for (var k = C; typeof k === 'function' && k !== Function.prototype; k = Object.getPrototypeOf(k)) {
      if (own(k, 'ɵprov')) return C;
    }
    return null;
  }

  /** Tokens que pide la factoría y el constructor (texto del código de desarrollo, sin minificar). */
  function injectedTokens(C) {
    var out = [];
    var seen = {};
    var add = function (via, expr) {
      var name = String(expr).replace(/["'\]\s]/g, '').split(/[.[]/).pop();
      if (!name || seen[name]) return;
      seen[name] = 1;
      out.push({ via: via, token: name });
    };
    var src = '';
    try { if (own(C, 'ɵfac')) src = Function.prototype.toString.call(C.ɵfac.__ngtrOrig || C.ɵfac); } catch (e) { /* noop */ }
    var re = /ɵɵ(directiveInject|inject|injectAttribute)["'\]]*\(\s*([^),]+)/g;
    var m;
    while ((m = re.exec(src))) add(m[1] === 'injectAttribute' ? 'attribute' : 'constructor', m[2]);
    try { src = Function.prototype.toString.call(C); } catch (e) { src = ''; }
    var re2 = /\binject["'\])]*\(\s*([^),]+)/g;
    while ((m = re2.exec(src))) add('inject()', m[1]);
    return out;
  }

  function diagnose(loc) {
    var ng = window.ng;
    var root = document.querySelector('[ng-version]');
    var report = {
      ngVersion: root ? root.getAttribute('ng-version') : null,
      devMode: !!(ng && typeof ng.getComponent === 'function'),
      trapOk: !!Object.getOwnPropertyDescriptor(Function.prototype, 'ɵcmp'),
      defs: { cmp: defs.cmp.length, dir: defs.dir.length, prov: defs.prov.length, pipe: defs.pipe.length, mod: defs.mod.length },
      missed: { count: 0, names: [] },
      comp: null
    };
    if (!report.devMode) return report;
    // componentes en pantalla cuya definición no se vio al crearse
    var missed = {};
    var all = document.getElementsByTagName('*');
    for (var i = 0; i < all.length && i < 20000; i++) {
      var c = null;
      try { c = ng.getComponent(all[i]); } catch (e) { c = null; }
      if (c && c.constructor && !isTrapped(c.constructor)) missed[c.constructor.name || all[i].localName] = 1;
    }
    report.missed.names = Object.keys(missed);
    report.missed.count = report.missed.names.length;

    var r = loc ? core.resolve(loc, document) : null;
    var host = r && r.el;
    var inst = null;
    try { inst = host ? ng.getComponent(host) : null; } catch (e) { inst = null; }
    if (!inst) return report;
    var C = inst.constructor;
    var def = own(C, 'ɵcmp') ? C.ɵcmp : null;
    var comp = {
      name: C.name || host.localName,
      tag: host.localName,
      trapped: isTrapped(C),
      standalone: !!(def && def.standalone),
      inputs: def ? Object.keys(def.inputs || {}) : [],
      outputs: def ? Object.keys(def.outputs || {}) : [],
      projection: !!(def && def.ngContentSelectors && def.ngContentSelectors.length),
      tokens: injectedTokens(C),
      services: [],
      children: [],
      webComponents: [],
      iframes: 0,
      shadowRoots: 0
    };
    // servicios que el componente guarda en sus campos (los que usará)
    Object.keys(inst).forEach(function (k) {
      var v;
      try { v = inst[k]; } catch (e) { return; }
      var S = serviceClassOf(v);
      if (S) comp.services.push({ field: k, cls: S.name || '?', trapped: isTrapped(S) });
    });
    // subárbol
    var kids = {};
    var wcs = {};
    var els = host.getElementsByTagName('*');
    for (var j = 0; j < els.length; j++) {
      var el = els[j];
      if (core.isOwn(el)) continue;
      var k = null;
      try { k = ng.getComponent(el); } catch (e) { k = null; }
      if (k && k.constructor) {
        var kn = k.constructor.name || el.localName;
        if (!kids[kn]) kids[kn] = { name: kn, tag: el.localName, trapped: isTrapped(k.constructor) };
      } else if (el.localName.indexOf('-') > 0 && window.customElements && customElements.get(el.localName)) {
        wcs[el.localName] = 1;
      }
      if (el.localName === 'iframe') comp.iframes++;
      if (el.shadowRoot) comp.shadowRoots++;
    }
    comp.children = Object.keys(kids).map(function (n) { return kids[n]; });
    comp.webComponents = Object.keys(wcs);
    report.comp = comp;
    return report;
  }

  // ------------------------------------------------------------------ exportación
  function exportRecording(meta, reply) {
    if (!R) return reply({ error: T('hook_noRecording') });
    var started = pnow();
    var wait = function () {
      if (R.pending > 0 && pnow() - started < 5000) { nSetTimeout(wait, 50); return; }
      // el JSON va solo, sin envolverlo en el mensaje (evita escaparlo y copiarlo otra vez);
      // el puente lo guarda y el service worker lo recoge por trozos
      var json;
      try { json = jsonStringify(build(meta)); } catch (e) { reply({ error: String(e && e.stack || e) }); return; }
      try { nativeDispatch.call(document, new NCustomEvent('__ngtr_from_hook_raw', { detail: json })); } catch (e) { reply({ error: String(e && e.message || e) }); return; }
      reply({ raw: true, size: json.length });
    };
    wait();
  }

  function build(meta) {
    var tA = appT();
    var epochAtApp = Math.round((R.epochOffset + tA) * 1000) / 1000;
    var r = function (t) { return Math.round((t - tA) * 1000) / 1000; };
    var end = typeof meta.end === 'number' ? meta.end : r(pnow());
    var root = document.querySelector('[ng-version]');
    var roots = [];
    var rl = document.querySelectorAll('[ng-version]');
    for (var n = 0; n < rl.length; n++) roots.push(rl[n].localName);

    var timeline = [];
    R.timeline.forEach(function (it) {
      var rt = r(it.t);
      if (rt > end + 0.001) return;
      var o = {};
      for (var k in it) o[k] = it[k];
      o.t = rt;
      timeline.push(o);
    });
    timeline.sort(function (a, b) { return a.t - b.t; });
    // Tabla de localizadores: cada elemento se guarda una vez y los eventos lo
    // referencian por su índice (core.normalizeRecording lo deshace al reproducir).
    var locators = [];
    var locIndex = {};
    timeline.forEach(function (o) {
      if (!o.tg || typeof o.tg !== 'object') return;
      var key = jsonStringify(o.tg);
      if (!(key in locIndex)) { locIndex[key] = locators.length; locators.push(o.tg); }
      o.tg = locIndex[key];
    });

    var network = R.network.filter(function (e) { return r(e.tReq) <= end + 0.001; }).map(function (e) {
      var o = {};
      // reqHeaders, responseType, withCredentials y tHead no los usa la reproducción
      for (var k in e) if (k !== 'reqHeaders' && k !== 'responseType' && k !== 'withCredentials' && k !== 'tHead') o[k] = e[k];
      o.tReq = r(e.tReq);
      if (e.tRes != null) o.tRes = r(e.tRes);
      return o;
    });
    var mapStream = function (s) {
      var o = {};
      for (var k in s) o[k] = s[k];
      o.tCreate = r(s.tCreate);
      o.ev = s.ev.map(function (ev) { var x = {}; for (var k2 in ev) x[k2] = ev[k2]; x.t = r(ev.t); return x; });
      if (s.sent) o.sent = s.sent.map(function (ev) { return { t: r(ev.t), data: ev.data }; });
      return o;
    };
    var media = {};
    Object.keys(R.media).forEach(function (q) { media[q] = R.media[q].map(function (m) { return { t: r(m.t), m: m.m }; }); });

    var warnings = warningTexts();
    var srcInfo = loadedSrcModules();
    var discarded = meta.discardedLoads || 0;
    if (discarded > 0) warnings.unshift(T('hook_warnDiscarded', [discarded]));
    if (!R.doc) warnings.push(T('hook_warnNoDoc'));

    var ordered = {
      format: 'ng-test-recorder',
      version: 3,
      name: meta.name || 'Test sin nombre',
      description: meta.description || '',
      createdAt: new Date(dnow()).toISOString(),
      app: {
        url: R.url,
        origin: location.origin,
        frame: isTop ? 'top' : 'iframe',
        angularVersion: root ? root.getAttribute('ng-version') : null,
        rootSelectors: roots,
        title: R.doc ? R.doc.title : document.title,
        baseHref: R.doc ? R.doc.baseHref : null,
        htmlAttrs: R.doc ? R.doc.htmlAttrs : {},
        bodyAttrs: R.doc ? R.doc.bodyAttrs : {},
        bodyHtml: R.doc ? R.doc.bodyHtml : '',
        // los chunks de webpack (p. ej. styles.js de ng serve) no hacen nada sin su runtime
        scripts: R.scripts.filter(function (sc) { return !/^\s*\(self\["webpackChunk/.test(sc.text || sc.inline || ''); }),
        srcModules: srcInfo.list,
        envModules: srcInfo.env,
        // elementos que pinta un microfrontend: el test no los carga (core.fingerprint, opaque)
        // (las «ce» las define el lanzador vacías en su instante, para que el código que las espera
        // con customElements.whenDefined/get haga lo mismo que al grabar)
        remoteTags: Object.keys(REMOTE_TAGS).map(function (k) { var x = REMOTE_TAGS[k]; return { tag: x.tag, remote: x.remote, url: x.url, kind: x.kind, t: r(x.t) }; })
      },
      initialState: {
        startEpoch: epochAtApp,
        perfAtApp: Math.round(tA * 1000) / 1000,
        storage: R.storage,
        cookies: R.cookies,
        environment: R.env,
        readyState: R.ready.map(function (x) { return { t: r(x.t), s: x.s }; })
      },
      expectations: meta.expectations || [],
      end: end,
      timeline: timeline,
      network: network,
      sockets: R.sockets.map(mapStream),
      eventSources: R.eventSources.map(mapStream),
      determinism: {
        random: R.random,
        dates: R.dates.map(function (d) { return [r(d[0]), d[1]]; }),
        crypto: R.crypto,
        dialogs: R.dialogs.map(function (d) { return { t: r(d.t), fn: d.fn, message: d.message, ret: d.ret }; }),
        media: media
      },
      layout: R.layout.filter(function (l) { return r(l.t) <= end + 0.001; }).map(function (l) { return { t: r(l.t), p: l.p, k: l.k, v: l.v }; }),
      timers: R.timers.filter(function (x) { return r(x.c) <= end + 0.001; }).map(function (x) {
        return { k: x.k, d: x.d, c: r(x.c), f: x.f.filter(function (ft) { return r(ft) <= end + 1000; }).map(r) };
      }),
      errors: R.errors.map(function (x) { return { t: r(x.t), m: x.m }; }),
      locators: locators,
      cursor: R.cursor.filter(function (c) { return r(c[0]) <= end + 0.001; }).map(function (c) { return [Math.round(r(c[0]) * 10) / 10, c[1], c[2]]; }),
      warnings: warnings
    };
    var comp = buildComponent(r, end);
    if (comp && comp.missing) warnings.push(T('hook_cmNoTarget', [comp.missing]));
    else if (comp) ordered.component = comp;
    // tablas para lo repetido y fechas/aleatorios/temporizadores empaquetados (core.normalizeRecording lo deshace)
    return core.compactRecording(ordered);
  }

  /**
   * Módulos del proyecto (./src/…) que había en los scripts cargados. Con ellos el lanzador
   * sabe qué configuración de build se usó al grabar (sus fileReplacements: environment.mock…).
   */
  function loadedSrcModules() {
    var urls = {};
    try {
      performance.getEntriesByType('resource').forEach(function (e) {
        if (e.initiatorType === 'script' && e.name.indexOf(location.origin) === 0) urls[e.name.split('?')[0]] = 1;
      });
    } catch (e) { /* noop */ }
    for (var i = 0; i < document.scripts.length; i++) {
      var src = document.scripts[i].src;
      if (src && src.indexOf(location.origin) === 0) urls[src.split('?')[0]] = 1;
    }
    var mods = {};
    var env = {};
    Object.keys(urls).forEach(function (u) {
      var idx = headersOf(u) || [];
      idx.forEach(function (h, k) {
        if (h[1].indexOf('./src/') !== 0) return;
        mods[h[1]] = 1;
        // los ficheros de entorno se sustituyen por configuración (fileReplacements) conservando
        // su ruta: se guarda su código para que el lanzador compare con los de cada configuración
        if (/\/environments?\//i.test(h[1]) && scriptLines[u]) {
          var end = k + 1 < idx.length ? idx[k + 1][0] - 1 : Math.min(scriptLines[u].length, h[0] + 400);
          env[h[1]] = scriptLines[u].slice(h[0], Math.min(end, h[0] + 400)).join('\n');
        }
      });
    });
    return { list: Object.keys(mods).sort(), env: env };
  }

  /** Bloque «component» (modo componente): todo lo que cruzó la frontera del objetivo. */
  function buildComponent(r, end) {
    if (!CM.target || !R.cm) return null;
    var Tg = cmTarget();
    if (!Tg) {
      // ya no está en pantalla: la última instancia creada del objetivo
      Object.keys(CM.byId).forEach(function (id) {
        var i = CM.byId[id];
        if (i.tgt === i.id && (!Tg || i.id > Tg.id)) Tg = i;
      });
    }
    if (!Tg) return { missing: CM.target.name };
    var tid = Tg.id;
    var inSub = function (id) { var i = CM.byId[id]; return !!(i && i.tgt === tid); };
    var C = Tg.C;
    var def = own(C, 'ɵcmp') ? C.ɵcmp : null;
    var mod = null;
    defs.mod.forEach(function (M) {
      var md = own(M, 'ɵmod') ? M.ɵmod : null;
      var decl = md && md.declarations;
      if (typeof decl === 'function') { try { decl = decl(); } catch (e) { decl = null; } }
      if (Array.isArray(decl) && decl.indexOf(C) >= 0) mod = M;
    });
    var inTime = function (t) { return r(t) <= end + 0.001; };
    var calls = R.cm.calls.filter(function (c) { return inSub(c.by) && inTime(c.t); });
    var services = {};
    var streams = {};
    calls.forEach(function (c) {
      var si = CM.byId[c.svc];
      if (si && !services[c.svc]) {
        services[c.svc] = { cls: si.cls, src: (CM.srcOf && CM.srcOf.get(si.C)) || null };
        if (remoteOf(si.C)) services[c.svc].remote = remoteOf(si.C);
      }
      if (c.o != null && R.cm.streams[c.o]) {
        streams[c.o] = R.cm.streams[c.o].map(function (s) {
          return { t: r(s.t), ev: s.ev.filter(function (e) { return r(e[0]) <= end + 1000; }).map(function (e) { var x = e.slice(); x[0] = r(e[0]); return x; }) };
        });
      }
    });
    var mapCall = function (c) {
      var o = { k: c.k, t: r(c.t), svc: c.svc, m: c.m };
      if (c.a !== undefined) o.a = c.a;
      if (c.r !== undefined) o.r = c.r;
      if (c.o != null) o.o = c.o;
      if (c.x !== undefined) o.x = c.x;
      if (c.p) o.p = c.p.pending ? { pending: 1 } : { t: r(c.p.t), ok: c.p.ok, v: c.p.v };
      return o;
    };
    var hostLoc = Tg.host ? core.locate(Tg.host) : null;
    return {
      id: tid,
      name: Tg.cls,
      tag: Tg.host ? Tg.host.localName : CM.target.tag,
      src: (CM.srcOf && CM.srcOf.get(C)) || null,
      standalone: !!(def && def.standalone),
      module: mod ? { name: mod.name, src: (CM.srcOf && CM.srcOf.get(mod)) || null, remote: remoteOf(mod) || undefined } : null,
      remote: remoteOf(C) || undefined,
      host: hostLoc,
      t0: r(Tg.t),
      inputs: R.cm.inputs.filter(function (i) { return i.id === tid && inTime(i.t); }).map(function (i) { return { t: r(i.t), i: i.i, v: i.v, init: i.init }; }),
      outputs: R.cm.outputs.filter(function (o) { return o.id === tid && inTime(o.t); }).map(function (o) { return { t: r(o.t), o: o.o, v: o.v }; }),
      services: services,
      calls: calls.map(mapCall),
      streams: streams,
      ext: R.cm.ext.filter(function (e) { return inSub(e.by) && inTime(e.t); }).map(function (e) {
        var o = {};
        for (var k in e) if (k !== 'by') o[k] = e[k];
        o.t = r(e.t);
        return o;
      }),
      tokens: (function () {
        var seen = {};
        return R.cm.tokens.filter(function (k) {
          if (!inSub(k.by)) return false;
          var key = (k.src || '') + '#' + k.name;
          if (seen[key]) return false;
          seen[key] = 1;
          return true;
        }).map(function (k) { return { cls: k.cls, src: k.src, name: k.name, field: k.field, tokenSrc: k.tokenSrc || undefined, desc: k.desc || undefined, v: k.v }; });
      })(),
      dates: R.dates.filter(function (d) { return d[2] === tid && inTime(d[0]); }).map(function (d) { return [r(d[0]), d[1]]; }),
      random: R.random.filter(function (v, i) { return R.randomCtx[i] === tid; }),
      timers: R.timers.filter(function (x) { return x.x === tid && inTime(x.c); }).map(function (x) {
        return { k: x.k, d: x.d, c: r(x.c), f: x.f.filter(function (ft) { return r(ft) <= end + 1000; }).map(r) };
      })
    };
  }
})();
