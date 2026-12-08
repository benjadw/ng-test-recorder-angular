/*
 * ng-test-recorder · «service worker» de la UX
 * Orquesta el flujo: panel → grabación (recarga + hook en document_start) →
 * parada → selección del resultado → generación del test → verificación con Jest.
 *
 * Es el service worker de la extensión, ejecutado en Node por host/extension-host.js con un
 * objeto `chrome` implementado sobre CDP. `__ngtrLib` (la librería) genera el test, lo pasa
 * por el Jest del proyecto y lo guarda solo si pasa.
 */
'use strict';

// iconos propios (los del mundo de la página los reciben de aquí junto a sus textos)
importScripts('shared/icons.js');
const ICONSET = self.__ngtrIcons;

const HOOK_ID = 'ngtr-hook';
const BRIDGE_ID = 'ngtr-bridge';
// Lo que va en el frame superior y en los iframes (mundo aislado). OJO: shared/core.js NO puede
// cargarse aquí: Chrome inyecta cada fichero una sola vez por documento y entonces no llegaría
// al mundo MAIN, donde lo necesitan el grabador y el reproductor.
const BRIDGE_FILES = ['shared/theme.js', 'shared/icons.js', 'panel/panel.js', 'content/bridge.js'];
// Acceso a todos los sitios: es opcional y se pide la primera vez que se graba o reproduce
// (la recarga, los iframes y el SSO suelen estar en otros dominios). Sin él, el panel se
// abre igualmente en la pestaña activa gracias a activeTab.
const ALL_SITES = { origins: ['<all_urls>'] };
const ICONS = {
  idle: { 16: 'icons/idle-16.png', 32: 'icons/idle-32.png', 48: 'icons/idle-48.png', 128: 'icons/idle-128.png' },
  rec: { 16: 'icons/rec-16.png', 32: 'icons/rec-32.png', 48: 'icons/rec-48.png', 128: 'icons/rec-128.png' }
};

// ------------------------------------------------------------------ textos
/** Texto traducido; {0}, {1}… se sustituyen por los argumentos. */
function T(key, ...args) {
  let s = chrome.i18n.getMessage(key) || key;
  args.forEach((v, i) => { s = s.split('{' + i + '}').join(String(v)); });
  return s;
}

/**
 * Textos de los scripts del mundo MAIN (grabador y reproductor), que no tienen chrome.i18n:
 * todas las claves con ese prefijo, ya traducidas al idioma del navegador.
 */
const dictCache = {};
async function dictFor(prefix) {
  if (!dictCache[prefix]) {
    dictCache[prefix] = fetch(chrome.runtime.getURL('_locales/es/messages.json')).then((r) => r.json()).then((all) => {
      const out = {};
      Object.keys(all).filter((k) => k.indexOf(prefix) === 0).forEach((k) => { out[k] = chrome.i18n.getMessage(k); });
      // y los iconos ya hechos (el mundo de la página no carga shared/icons.js)
      out.__icons = {};
      ICONSET.names.forEach((n) => { out.__icons[n] = ICONSET.icon(n); });
      return out;
    });
  }
  return dictCache[prefix];
}

// ------------------------------------------------------------------ permisos
async function hasAccess() {
  try { return await chrome.permissions.contains(ALL_SITES); } catch (e) { return false; }
}

/** Con acceso a todos los sitios, el puente se carga solo en cada página (sobrevive a recargas). */
async function syncBridge() {
  const registered = (await chrome.scripting.getRegisteredContentScripts({ ids: [BRIDGE_ID] })).length > 0;
  const access = await hasAccess();
  if (access && !registered) {
    await chrome.scripting.registerContentScripts([{
      id: BRIDGE_ID, js: BRIDGE_FILES, matches: ['<all_urls>'], allFrames: true, matchOriginAsFallback: true,
      runAt: 'document_start', persistAcrossSessions: true
    }]);
  } else if (!access && registered) {
    try { await chrome.scripting.unregisterContentScripts({ ids: [BRIDGE_ID] }); } catch (e) { /* noop */ }
  }
}

/** Ventanita de la extensión para pedir el permiso (chrome.permissions.request necesita un clic en una página propia). */
async function openPermissionWindow(tabId) {
  await chrome.windows.create({
    url: chrome.runtime.getURL('permission/permission.html?tab=' + tabId),
    type: 'popup', width: 480, height: 460, focused: true
  });
  return { ok: true };
}

// ------------------------------------------------------------------ estado por pestaña
async function getState(tabId) {
  const key = 'tab:' + tabId;
  const r = await chrome.storage.session.get(key);
  return r[key] || { phase: 'setup', panelOpen: false, expectations: [] };
}

async function setState(tabId, patch) {
  const st = Object.assign(await getState(tabId), patch);
  try {
    await chrome.storage.session.set({ ['tab:' + tabId]: st });
  } catch (e) {
    // p. ej. el estado de un componente enorme elegido para una comprobación no cabe en la
    // cuota de storage.session: se descarta esa elección y se avisa en el panel
    st.pick = null;
    if (st.phase === 'choose') st.phase = 'result';
    st.error = T('err_prepare', (e && e.message) || e);
    await chrome.storage.session.set({ ['tab:' + tabId]: st }).catch(() => undefined);
  }
  // el panel vive en la página (content script del frame superior)
  chrome.tabs.sendMessage(tabId, { type: 'state', tabId, state: st }, { frameId: 0 }).catch(() => {});
  return st;
}

async function clearState(tabId) {
  await chrome.storage.session.remove(['tab:' + tabId, 'draft:' + tabId]);
  await removeJson(tabId);
}

// ------------------------------------------------------------------ grabaciones (por trozos)
// Un mensaje de chrome.runtime no puede pasar de 64 MB y copiar uno grande bloquea el
// navegador: las grabaciones nunca viajan enteras. Se guardan en storage.local como
// 'json:<tab>' = { n, size } más 'json:<tab>:<i>' (CHUNK caracteres cada uno; en UTF-8 y
// con el escapado de un mensaje, un trozo queda muy por debajo del límite).
const CHUNK = 4 * 1024 * 1024;

async function saveJson(tabId, parts) {
  await removeJson(tabId);
  for (let i = 0; i < parts.length; i++) await chrome.storage.local.set({ ['json:' + tabId + ':' + i]: parts[i] });
  await chrome.storage.local.set({ ['json:' + tabId]: { n: parts.length, size: parts.reduce((s, p) => s + p.length, 0) } });
}

async function jsonHead(tabId) {
  const head = (await chrome.storage.local.get('json:' + tabId))['json:' + tabId];
  // formato antiguo (un solo texto)
  if (typeof head === 'string') return { n: 1, size: head.length, legacy: head };
  return head && head.n ? head : null;
}

async function jsonChunk(tabId, i) {
  const head = await jsonHead(tabId);
  if (!head) return null;
  if (head.legacy) return head.legacy.slice(i * CHUNK, (i + 1) * CHUNK);
  const k = 'json:' + tabId + ':' + i;
  return (await chrome.storage.local.get(k))[k];
}

async function loadJson(tabId) {
  const head = await jsonHead(tabId);
  if (!head) return null;
  if (head.legacy) return head.legacy;
  const parts = [];
  for (let i = 0; i < head.n; i++) parts.push(await jsonChunk(tabId, i));
  return parts.join('');
}

async function removeJson(tabId) {
  const head = await jsonHead(tabId);
  const keys = ['json:' + tabId];
  for (let i = 0; head && i < head.n; i++) keys.push('json:' + tabId + ':' + i);
  await chrome.storage.local.remove(keys);
}

/**
 * Lo que el panel sube por trozos (p. ej. un test para reproducir), hasta que se usa. Va a
 * storage.local y no a una variable: Chrome puede detener el service worker entre dos trozos.
 * 'up:<id>' = { n } y 'up:<id>:<i>' cada trozo; lo que quede a medias se borra al arrancar.
 */
async function putUpload(msg) {
  const id = String(msg.id).replace(/[^\w-]/g, '');
  await chrome.storage.local.set({ ['up:' + id + ':' + msg.i]: msg.data, ['up:' + id]: { n: msg.n } });
  return { ok: true };
}
async function takeUpload(rawId) {
  const id = String(rawId).replace(/[^\w-]/g, '');
  const head = (await chrome.storage.local.get('up:' + id))['up:' + id];
  if (!head || !head.n) return null;
  const keys = [];
  for (let i = 0; i < head.n; i++) keys.push('up:' + id + ':' + i);
  const got = await chrome.storage.local.get(keys);
  await chrome.storage.local.remove(keys.concat('up:' + id));
  const parts = keys.map((k) => got[k]);
  return parts.every((p) => typeof p === 'string') ? parts.join('') : null;
}

async function getRecordingTab() {
  const r = await chrome.storage.session.get('recordingTab');
  return r.recordingTab == null ? null : r.recordingTab;
}

// ------------------------------------------------------------------ utilidades de pestaña
async function sendTo(tabId, msg, frameId = 0) {
  try {
    return await chrome.tabs.sendMessage(tabId, msg, { frameId });
  } catch (e) {
    return { error: String(e && e.message || e) };
  }
}

async function ensureBridge(tabId) {
  const pong = await sendTo(tabId, { type: 'ping' });
  if (pong && pong.pong) return true;
  // sin acceso a todos los sitios solo se puede tocar el frame superior (activeTab)
  const allFrames = await hasAccess();
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames }, files: BRIDGE_FILES });
    return true;
  } catch (e) {
    return false;
  }
}

async function showUi(tabId, ui) {
  if (!(await ensureBridge(tabId))) return false;
  const r = await sendTo(tabId, { type: 'ui', ui: Object.assign({ tabId }, ui) });
  return !(r && r.error);
}

async function hookCmd(tabId, frameId, cmd) {
  return sendTo(tabId, { type: 'hook', cmd }, frameId);
}

function probeFrame() {
  const root = document.querySelector('[ng-version]');
  const ng = window.ng;
  return {
    url: location.href,
    top: window === window.top,
    angular: !!root,
    ngVersion: root ? root.getAttribute('ng-version') : null,
    devMode: !!(ng && typeof ng.getComponent === 'function'),
    hook: !!window.__ngtrHook,
    zone: typeof window.Zone !== 'undefined'
  };
}

async function probeFrames(tabId) {
  for (const allFrames of [true, false]) {
    try {
      const res = await chrome.scripting.executeScript({ target: { tabId, allFrames }, world: 'MAIN', func: probeFrame });
      return res.filter((r) => r && r.result).map((r) => Object.assign({ frameId: r.frameId }, r.result));
    } catch (e) { /* sin acceso a algún frame: se reintenta solo con el superior */ }
  }
  return [];
}

/**
 * Icono de la barra con una marca dibujada en la esquina (reproduciendo, correcto, fallo, elegir
 * comprobaciones…) en lugar de un carácter en el distintivo. null = el icono normal.
 */
const MARKS = {
  result: { icon: 'search', color: '#c2410c' },
  play: { icon: 'play', color: '#2f8f5b' },
  ok: { icon: 'check', color: '#2f8f5b' },
  fail: { icon: 'cross', color: '#d93025' },
  cantRun: { icon: 'cross', color: '#6b6560' }
};
const baseBitmaps = {};
async function markedIcon(base, mark) {
  const m = MARKS[mark];
  const out = {};
  for (const size of [16, 32]) {
    const key = base + size;
    if (!baseBitmaps[key]) baseBitmaps[key] = fetch(chrome.runtime.getURL(ICONS[base][size])).then((r) => r.blob()).then((b) => createImageBitmap(b));
    const c = new OffscreenCanvas(size, size);
    const ctx = c.getContext('2d');
    ctx.drawImage(await baseBitmaps[key], 0, 0, size, size);
    // círculo de papel con la marca, abajo a la derecha
    const r = size * 0.3;
    const cx = size - r - 0.5;
    const cy = size - r - 0.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#fdf8ee';
    ctx.fill();
    ctx.lineWidth = Math.max(1, size / 16);
    ctx.strokeStyle = m.color;
    ctx.stroke();
    const s = r * 1.55;
    ICONSET.draw(ctx, m.icon, cx - s / 2, cy - s / 2, s, m.color);
    out[size] = ctx.getImageData(0, 0, size, size);
  }
  return out;
}

/** Icono de la pestaña: base (idle|rec) y, opcionalmente, una marca de MARKS. */
async function paintIcon(tabId, base, mark) {
  try {
    if (mark && MARKS[mark] && typeof OffscreenCanvas === 'function') await chrome.action.setIcon({ tabId, imageData: await markedIcon(base, mark) });
    else await chrome.action.setIcon({ tabId, path: ICONS[base] });
  } catch (e) { /* pestaña cerrada o sin canvas: se queda el icono que hubiera */ }
}

async function setIcon(tabId, kind) {
  try {
    await paintIcon(tabId, kind === 'rec' ? 'rec' : 'idle', kind === 'result' ? 'result' : null);
    // «REC» es una palabra, no un icono: sigue en el distintivo
    await chrome.action.setBadgeText({ tabId, text: kind === 'rec' ? 'REC' : '' });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#d93025' });
    await chrome.action.setTitle({ tabId, title: kind === 'rec' ? T('action_recording') : T('ext_name') });
  } catch (e) { /* pestaña cerrada */ }
}

async function registerHook() {
  const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [HOOK_ID] });
  if (existing.length) return;
  await chrome.scripting.registerContentScripts([{
    id: HOOK_ID,
    js: ['shared/core.js', 'shared/theme.js', 'content/layers.js', 'content/hook.js'],
    matches: ['<all_urls>'],
    allFrames: true,
    runAt: 'document_start',
    world: 'MAIN',
    persistAcrossSessions: false
  }]);
}

async function unregisterHook() {
  try { await chrome.scripting.unregisterContentScripts({ ids: [HOOK_ID] }); } catch (e) { /* no estaba */ }
}

// ------------------------------------------------------------------ modo componente
/** Deja (o quita) en el sessionStorage de la página el componente a probar: el grabador lo lee al arrancar. */
function setCmTarget(target) {
  try {
    if (target) sessionStorage.setItem('__ngtr_cm_target', JSON.stringify(target));
    else sessionStorage.removeItem('__ngtr_cm_target');
  } catch (e) { /* noop */ }
  return true;
}

async function writeCmTarget(tabId, target) {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, world: 'MAIN', func: setCmTarget, args: [target || null] });
  } catch (e) { /* página sin acceso */ }
}

/** Textos de los selectores (el mundo MAIN no tiene chrome.i18n). */
function pickerTexts() {
  return {
    banner: T('cm_pickBanner'), layers: T('pick_layersHint', ICONSET.icon('arrowUp'), ICONSET.icon('arrowDown')),
    filter: T('pick_filterOn'), none: T('pick_noMatch'),
    icons: { puzzle: ICONSET.icon('puzzle'), layers: ICONSET.icon('layers') }
  };
}

/** Selector del componente a probar (antes de grabar): el panel se oculta mientras se elige. */
async function pickTarget(tabId, filter) {
  await setState(tabId, { panelOpen: false, error: null });
  await showUi(tabId, { panel: false, border: false });
  try {
    await chrome.scripting.executeScript({
      target: { tabId }, world: 'MAIN', args: [pickerTexts(), String(filter || '')],
      func: (text, tags) => { window.__ngtrPickerText = text; window.__ngtrPickerFilter = tags; }
    });
    await chrome.scripting.executeScript({ target: { tabId }, world: 'MAIN', files: ['shared/core.js', 'shared/theme.js', 'content/layers.js', 'content/picker.js'] });
  } catch (e) {
    await setState(tabId, { panelOpen: true, error: T('err_prepare', (e && e.message) || e) });
    await showUi(tabId, { panel: true, border: false });
  }
  return { ok: true };
}

// ------------------------------------------------------------------ flujo
async function openPanel(tabId) {
  const st = await setState(tabId, { panelOpen: true });
  const ok = await showUi(tabId, { panel: true, border: st.phase === 'recording' });
  if (!ok) {
    await paintIcon(tabId, 'idle', 'cantRun');
    await chrome.action.setTitle({ tabId, title: T('action_cantRun') });
  }
}

async function startRecording(tabId, meta) {
  if (!(await hasAccess())) return { error: 'permission' };
  const other = await getRecordingTab();
  if (other != null && other !== tabId) {
    try { await chrome.tabs.get(other); return { error: T('err_otherTab') }; } catch (e) { /* ya no existe */ }
  }
  await removeJson(tabId);
  await setState(tabId, {
    phase: 'recording', panelOpen: false, name: meta.name, description: meta.description || '',
    diag: !!meta.diag, diagReport: null,
    startedAt: Date.now(), topLoads: 0, expectations: [], pick: null, error: null, summary: null, targetFrameId: null
  });
  await chrome.storage.session.set({ recordingTab: tabId });
  const target = meta.diag ? null : (await getState(tabId)).target || null;
  await writeCmTarget(tabId, target);
  await registerHook();
  await setIcon(tabId, 'rec');
  // foto completa del estado (cookies HttpOnly, IndexedDB, Cache Storage…) antes de recargar
  try { await __ngtrLib.snapshot(); } catch (e) { /* el test lo dirá si falta algo */ }
  await chrome.tabs.reload(tabId);
  return { ok: true };
}

async function stopRecording(tabId) {
  const st = await getState(tabId);
  if (st.phase !== 'recording') return;
  await unregisterHook();
  await chrome.storage.session.remove('recordingTab');
  await setIcon(tabId, 'result');
  const frames = await probeFrames(tabId);
  const hooked = frames.filter((f) => f.hook);
  const replies = {};
  for (const f of hooked) replies[f.frameId] = await hookCmd(tabId, f.frameId, { cmd: 'freeze' });
  const candidates = hooked.filter((f) => f.angular);
  const target = candidates.find((f) => f.frameId === 0) || candidates[0];
  if (!target) {
    for (const f of hooked) await hookCmd(tabId, f.frameId, { cmd: 'finish' });
    await setIcon(tabId, 'idle');
    await setState(tabId, { phase: 'setup', panelOpen: true, error: T('err_noAngular') });
    await showUi(tabId, { panel: true, border: false });
    return;
  }
  let foreignEvents = 0;
  for (const f of hooked) {
    if (f.frameId === target.frameId) continue;
    const r = replies[f.frameId];
    if (r && r.userEvents) foreignEvents += r.userEvents;
    await hookCmd(tabId, f.frameId, { cmd: 'finish' });
  }
  const summary = Object.assign({}, replies[target.frameId] || {}, { foreignEvents, devMode: target.devMode, ngVersion: target.ngVersion });
  // diagnóstico del modo componente: en vez de elegir comprobaciones, se elige el componente
  await setState(tabId, { phase: st.diag ? 'diag' : 'result', panelOpen: true, targetFrameId: target.frameId, summary });
  await showUi(tabId, { panel: true, border: false });
}

async function finishHooks(tabId) {
  await writeCmTarget(tabId, null);
  const frames = await probeFrames(tabId);
  for (const f of frames.filter((x) => x.hook)) await hookCmd(tabId, f.frameId, { cmd: 'finish' });
}

async function finalize(tabId) {
  const st = await getState(tabId);
  const exps = st.expectations || [];
  const end = exps.reduce((m, e) => Math.max(m, e.t), 0);
  const meta = {
    name: st.name,
    description: st.description,
    expectations: exps,
    end: exps.length ? end : undefined,
    discardedLoads: Math.max(0, (st.topLoads || 1) - 1)
  };
  const frameId = st.targetFrameId || 0;
  const r = await hookCmd(tabId, frameId, { cmd: 'export', meta });
  if (!r || !r.blob) return { error: (r && r.error) || T('err_export') };
  // el puente de la página la tiene entera: se recoge por trozos
  const parts = [];
  for (let i = 0; i < r.chunks; i++) {
    const c = await sendTo(tabId, { type: 'blob:get', id: r.blob, i }, frameId);
    if (!c || typeof c.data !== 'string') return { error: (c && c.error) || T('err_export') };
    parts.push(c.data);
  }
  sendTo(tabId, { type: 'blob:drop', id: r.blob }, frameId);
  await saveJson(tabId, parts);
  await finishHooks(tabId);
  await setIcon(tabId, 'idle');
  await setState(tabId, { phase: 'done', panelOpen: true, jsonSize: r.size, verify: { status: 'running' } });
  runVerify(tabId, parts.join(''));
  return { ok: true };
}

/** Genera el test (spec + json), lo ejecuta con el Jest del proyecto y lo guarda solo si pasa. */
async function runVerify(tabId, json) {
  const st = await getState(tabId);
  let res;
  try {
    res = await __ngtrLib.verify(json, { name: st.name, description: st.description, folder: st.folder || '' });
  } catch (e) {
    res = { status: 'error', message: String((e && e.message) || e) };
  }
  const now = await getState(tabId);
  if (now.phase === 'done') await setState(tabId, { verify: res });
}

async function verifyAction(tabId, action) {
  const st = await getState(tabId);
  if (st.phase !== 'done' || !st.verify) return { error: 'no hay test' };
  if (action === 'retry') {
    await setState(tabId, { verify: Object.assign({}, st.verify, { status: 'running' }) });
    let res;
    try { res = await __ngtrLib.retry(st.verify); } catch (e) { res = { status: 'error', message: String((e && e.message) || e) }; }
    await setState(tabId, { verify: res });
    return { ok: true };
  }
  const res = await __ngtrLib.action(action, st.verify);
  await setState(tabId, { verify: Object.assign({}, st.verify, res) });
  return { ok: true };
}

async function reset(tabId) {
  await chrome.storage.session.remove('draft:' + tabId);
  const st = await getState(tabId);
  if (st.phase === 'recording') {
    await unregisterHook();
    await chrome.storage.session.remove('recordingTab');
  }
  if (st.phase !== 'setup') await finishHooks(tabId);
  await removeJson(tabId);
  await setIcon(tabId, 'idle');
  await setState(tabId, { phase: 'setup', panelOpen: true, expectations: [], pick: null, error: null, summary: null, targetFrameId: null, diag: false, diagReport: null, verify: null });
  await showUi(tabId, { panel: true, border: false });
}

// ------------------------------------------------------------------ reproductor
const PLAYER_ID = 'ngtr-player';

/** Se ejecuta en la página (mundo aislado): acumula un trozo de la grabación. */
function primePart(part, first) {
  self.__ngtrPrime = (first ? '' : self.__ngtrPrime || '') + part;
  return true;
}

/** Se ejecuta en la página (mundo aislado): deja la grabación en sessionStorage y navega a su URL. */
function primePlayback(key, url, msgs, tooBig) {
  const data = self.__ngtrPrime;
  self.__ngtrPrime = null;
  const u = new URL(url);
  const cur = new URL(location.href);
  if (u.origin !== cur.origin) return { error: 'origin' };
  if (typeof data !== 'string') return { error: tooBig.replace('{0}', '?') };
  try {
    sessionStorage.setItem(key, data);
    sessionStorage.setItem(key + '_msgs', msgs);
  } catch (e) { return { error: tooBig.replace('{0}', e.message) }; }
  setTimeout(() => {
    if (u.origin + u.pathname + u.search === cur.origin + cur.pathname + cur.search) {
      history.replaceState(history.state, '', url);
      location.reload();
    } else {
      location.assign(url);
    }
  }, 30);
  return { ok: true };
}

async function startPlayback(tabId, json, fromLast) {
  let rec;
  try { rec = JSON.parse(json); } catch (e) { return { error: T('err_badJson') }; }
  if (!rec || rec.format !== 'ng-test-recorder') return { error: T('err_notRecording') };
  if (rec.app && rec.app.frame === 'iframe') return { error: T('err_iframeRecording') };
  const st = await getState(tabId);
  if (st.phase === 'recording') return { error: T('err_stopFirst') };
  if (!(await hasAccess())) return { error: 'permission' };
  const tab = await chrome.tabs.get(tabId);
  const origin = rec.app.origin;
  let tabOrigin = '';
  try { tabOrigin = new URL(tab.url).origin; } catch (e) { /* noop */ }
  if (tabOrigin !== origin) return { error: 'origin', origin, url: rec.app.url };
  // librería: IndexedDB, Cache Storage y cookies (también HttpOnly) como en la foto de la grabación
  // (la de la última grabación si se reproduce desde el paso 4)
  try {
    const sr = await __ngtrLib.restoreSnapshot((rec.initialState && rec.initialState.snapshot) || null, !!fromLast);
    if (sr && sr.error) return { error: sr.error };
  } catch (e) {
    return { error: T('err_prepare', (e && e.message) || e) };
  }
  // el reproductor se inyectará en la próxima carga de la página (document_start)
  const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [PLAYER_ID] });
  if (!existing.length) {
    await chrome.scripting.registerContentScripts([{
      id: PLAYER_ID, js: ['shared/core.js', 'shared/theme.js', 'content/player.js'], matches: ['<all_urls>'],
      allFrames: false, runAt: 'document_start', world: 'MAIN', persistAcrossSessions: false
    }]);
  }
  let res;
  try {
    // por trozos (el JSON entero en un solo mensaje podría pasar del límite de 64 MB);
    // sessionStorage es el mismo para el mundo aislado y el de la página
    for (let i = 0; i * CHUNK < json.length || i === 0; i++) {
      await chrome.scripting.executeScript({ target: { tabId }, func: primePart, args: [json.slice(i * CHUNK, (i + 1) * CHUNK), i === 0] });
    }
    [res] = await chrome.scripting.executeScript({ target: { tabId }, func: primePlayback, args: ['__ngtr_play', rec.app.url, JSON.stringify(await dictFor('player_')), T('err_tooBig')] });
  } catch (e) {
    await unregisterPlayer();
    return { error: T('err_prepare', (e && e.message) || e) };
  }
  const r = res && res.result;
  if (!r || r.error) {
    await unregisterPlayer();
    return r && r.error === 'origin' ? { error: 'origin', origin, url: rec.app.url } : { error: (r && r.error) || T('err_prepare', '?') };
  }
  // al terminar se vuelve a donde se estaba: el paso 4 («Ver reproducción») o el paso 1 (test cargado)
  const returnPhase = st.phase === 'done' ? 'done' : 'setup';
  await setState(tabId, { phase: 'playing', returnPhase, panelOpen: false, playName: rec.name, playStarted: false, error: null });
  await showUi(tabId, { panel: false, border: false });
  try {
    await chrome.action.setBadgeText({ tabId, text: '' });
    await paintIcon(tabId, 'idle', 'play');
    await chrome.action.setTitle({ tabId, title: T('action_playing') });
  } catch (e) { /* noop */ }
  return { ok: true };
}

async function unregisterPlayer() {
  try { await chrome.scripting.unregisterContentScripts({ ids: [PLAYER_ID] }); } catch (e) { /* no estaba */ }
}

async function endPlayback(tabId, ok) {
  await unregisterPlayer();
  const st = await getState(tabId);
  if (st.phase === 'playing') await setState(tabId, { phase: st.returnPhase || 'setup', panelOpen: false, playStarted: false });
  try {
    await chrome.action.setBadgeText({ tabId, text: '' });
    await paintIcon(tabId, 'idle', ok === undefined ? null : ok ? 'ok' : 'fail');
    await chrome.action.setTitle({ tabId, title: T('ext_name') });
  } catch (e) { /* noop */ }
}

// ------------------------------------------------------------------ eventos del navegador
chrome.action.onClicked.addListener((tab) => toggle(tab));

async function toggle(tab) {
  if (!tab || tab.id == null) return undefined;
  const st = await getState(tab.id);
  if (st.phase === 'recording') return stopRecording(tab.id);
  if (st.phase === 'playing') {
    // detiene la reproducción (el reproductor muestra el resumen y avisa con «end»)
    // aunque el reproductor no responda (p. ej. no llegó a arrancar), se sale del modo reproducción
    await sendTo(tab.id, { type: 'player', cmd: { cmd: 'stop' } });
    await endPlayback(tab.id);
    return undefined;
  }
  // se pregunta a la página si el panel está realmente visible (el estado guardado puede no estarlo)
  const pong = await sendTo(tab.id, { type: 'ping' });
  if (pong && pong.panel) {
    await setState(tab.id, { panelOpen: false });
    await showUi(tab.id, { panel: false, border: false });
    return undefined;
  }
  return openPanel(tab.id);
}

chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (info.status !== 'loading') return;
  const st = await getState(tabId);
  if (st.phase === 'result' || st.phase === 'choose' || st.phase === 'diag' || st.phase === 'diagResult') {
    await setIcon(tabId, 'idle');
    await setState(tabId, { phase: 'setup', panelOpen: false, expectations: [], pick: null, error: T('err_reloaded') });
  } else if (st.phase === 'done' || st.phase === 'setup') {
    // librería: sin icono en la barra del navegador, el panel sigue abierto al navegar
  } else if (st.phase === 'playing' && st.playStarted) {
    // se salió de la página que se estaba reproduciendo
    await endPlayback(tabId);
  }
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  if ((await getRecordingTab()) === tabId) {
    await unregisterHook();
    await chrome.storage.session.remove('recordingTab');
  }
  await clearState(tabId);
});

chrome.runtime.onStartup.addListener(async () => {
  unregisterHook();
  syncBridge();
  // los ids de pestaña no sobreviven al reinicio: las grabaciones guardadas ya no son de nadie
  const all = await chrome.storage.local.get(null);
  const stale = Object.keys(all).filter((k) => k.indexOf('json:') === 0 || k.indexOf('up:') === 0);
  if (stale.length) await chrome.storage.local.remove(stale);
});
chrome.runtime.onInstalled.addListener(() => { unregisterHook(); syncBridge(); });
chrome.permissions.onAdded.addListener(() => { syncBridge(); });
chrome.permissions.onRemoved.addListener(() => { syncBridge(); });

// ------------------------------------------------------------------ recursos para la página
// Se sirven por mensaje en vez de exponerlos con web_accessible_resources (así ninguna web
// puede detectar la extensión pidiéndolos).
let panelCss = null;
async function getPanelCss() {
  if (!panelCss) panelCss = fetch(chrome.runtime.getURL('panel/panel.css')).then((r) => r.text());
  return panelCss;
}

/** Lanzador universal con el núcleo incrustado y el origen de la app en la cabecera. */
async function buildLauncher(origin) {
  const [tpl, coreSrc] = await Promise.all([
    fetch(chrome.runtime.getURL('launcher/ng-test-recorder.spec.ts')).then((r) => r.text()),
    fetch(chrome.runtime.getURL('shared/core.js')).then((r) => r.text())
  ]);
  const START = '/*<ngtr-core>*/';
  const END = '/*</ngtr-core>*/';
  const cs = coreSrc.indexOf(START);
  const ce = coreSrc.indexOf(END);
  const ts = tpl.indexOf(START);
  const te = tpl.indexOf(END);
  if (cs < 0 || ce < 0 || ts < 0 || te < 0) throw new Error(T('err_template'));
  let head = tpl.slice(0, ts);
  if (origin) head = head.replace(/(@jest-environment-options\s*\{\s*"url"\s*:\s*")[^"]*(")/, '$1' + origin.replace(/\/+$/, '') + '/$2');
  return head + coreSrc.slice(cs, ce + END.length) + tpl.slice(te + END.length);
}

// ------------------------------------------------------------------ mensajes
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handle(msg, sender).then(sendResponse, (e) => sendResponse({ error: String(e && e.message || e) }));
  return true;
});

async function handle(msg, sender) {
  const tabId = msg.tabId != null ? msg.tabId : sender.tab && sender.tab.id;
  switch (msg.type) {
    case 'bridge:hello': {
      const st = await getState(tabId);
      const recording = st.phase === 'recording' && (await getRecordingTab()) === tabId;
      if (recording && msg.top) await setState(tabId, { topLoads: (st.topLoads || 0) + 1 });
      return {
        record: recording,
        msgs: recording ? await dictFor('hook_') : null,
        ui: msg.top ? { tabId, panel: !!st.panelOpen, border: recording, startedAt: st.startedAt, launcher: !st.panelOpen && !recording && (st.phase === 'setup' || st.phase === 'done') } : null
      };
    }
    case 'bridge:ui': {
      const st = await getState(tabId);
      const recording = st.phase === 'recording' && (await getRecordingTab()) === tabId;
      return { ui: { tabId, panel: !!st.panelOpen, border: recording, startedAt: st.startedAt, launcher: !st.panelOpen && !recording && (st.phase === 'setup' || st.phase === 'done') } };
    }
    case 'bridge:fonts':
      return { fonts: await fetch(chrome.runtime.getURL('fonts/fonts.json')).then((r) => r.json()) };
    case 'bridge:css':
      return { css: await getPanelCss() };
    case 'panel:launcher':
      return { text: await buildLauncher(msg.origin) };
    case 'panel:pickTarget':
      return pickTarget(tabId, msg.filter);
    case 'panel:clearTarget':
      await setState(tabId, { target: null });
      return { ok: true };
    case 'picker:event': {
      const ev = msg.ev || {};
      if (ev.type === 'picked') await setState(tabId, { target: ev.target, panelOpen: true, error: null });
      else await setState(tabId, { panelOpen: true, error: ev.reason === 'no-ng' ? T('cm_noNg') : null });
      await showUi(tabId, { panel: true, border: false });
      return { ok: true };
    }
    case 'panel:grant':
      return openPermissionWindow(tabId);
    case 'perm:granted': {
      // la ventanita de permisos avisa al conceder: se vuelve a la pestaña con el panel
      await syncBridge();
      await setState(tabId, { permGranted: Date.now(), error: null });
      try {
        const tab = await chrome.tabs.get(tabId);
        await chrome.windows.update(tab.windowId, { focused: true });
      } catch (e) { /* la pestaña ya no existe */ }
      return { ok: true };
    }
    case 'blob:put':
      return putUpload(msg);
    case 'panel:play': {
      const json = msg.upload ? await takeUpload(msg.upload) : msg.json;
      if (!json) return { error: T('err_badJson') };
      return startPlayback(tabId, json);
    }
    case 'panel:playLast': {
      const json = await loadJson(tabId);
      if (!json) return { error: T('err_noLast') };
      return startPlayback(tabId, json, true);
    }
    case 'panel:navigate':
      await chrome.tabs.update(tabId, { url: msg.url });
      return { ok: true };
    case 'player:event': {
      const ev = msg.ev || {};
      if (ev.type === 'start') await setState(tabId, { playStarted: true });
      else if (ev.type === 'end') await endPlayback(tabId, !!ev.ok);
      else if (ev.type === 'close') {
        // «Cerrar» en el resumen del reproductor: se vuelve al panel tal y como estaba
        const st = await getState(tabId);
        if (st.phase !== 'playing') await openPanel(tabId);
      }
      return { ok: true };
    }
    case 'bridge:toggle':
      await toggle(sender.tab);
      return { ok: true };
    case 'hook:event': {
      const ev = msg.ev || {};
      const st = await getState(tabId);
      if (ev.type === 'picked' && st.diag) {
        const r = await hookCmd(tabId, st.targetFrameId || 0, { cmd: 'diag', loc: ev.data.loc });
        await setState(tabId, { phase: 'diagResult', panelOpen: true, pick: null, diagReport: (r && r.report) || null, error: (r && r.error) || null });
      } else if (ev.type === 'picked') {
        await setState(tabId, { phase: 'choose', panelOpen: true, pick: ev.data });
      } else if (ev.type === 'pickCancelled') {
        await setState(tabId, { phase: st.diag ? 'diag' : 'result', panelOpen: true, pick: null, error: ev.reason || null });
      }
      await showUi(tabId, { panel: true, border: false });
      return { ok: true };
    }
    case 'panel:get': {
      const st = await getState(tabId);
      const draft = (await chrome.storage.session.get('draft:' + tabId))['draft:' + tabId] || null;
      return { state: st, draft };
    }
    case 'panel:draft':
      // nombre y descripción a medio escribir: el panel se desmonta mientras se elige el
      // componente en la página y, sin esto, se perderían (clave aparte del estado de la pestaña)
      await chrome.storage.session.set({ ['draft:' + tabId]: { name: String(msg.name || ''), description: String(msg.description || '') } });
      return { ok: true };
    case 'panel:probe':
      return { frames: await probeFrames(tabId) };
    case 'panel:start':
      return startRecording(tabId, msg);
    case 'panel:pick': {
      const st = await setState(tabId, { panelOpen: false, error: null });
      await showUi(tabId, { panel: false, border: false });
      return hookCmd(tabId, st.targetFrameId || 0, { cmd: 'pick', kind: msg.kind, filter: msg.filter || '' });
    }
    case 'panel:backToResult':
      return setState(tabId, { phase: 'result', pick: null });
    case 'panel:addExpectation': {
      const st = await getState(tabId);
      const exps = (st.expectations || []).concat([Object.assign({ id: Date.now() }, msg.exp)]);
      return setState(tabId, { phase: 'result', pick: null, expectations: exps });
    }
    case 'panel:removeExpectation': {
      const st = await getState(tabId);
      const exps = (st.expectations || []).filter((e, i) => i !== msg.index);
      return setState(tabId, { expectations: exps });
    }
    case 'panel:finalize':
      return finalize(tabId);
    case 'panel:json': {
      const head = await jsonHead(tabId);
      return head ? { n: head.n, size: head.size } : { n: 0 };
    }
    case 'panel:jsonChunk': {
      const data = await jsonChunk(tabId, msg.i);
      return typeof data === 'string' ? { data } : { error: T('err_noLast') };
    }
    case 'panel:reset':
      return reset(tabId);
    case 'panel:verifyAction':
      return verifyAction(tabId, msg.action);
    case 'panel:folder':
      await setState(tabId, { folder: String(msg.folder || '') });
      return { ok: true };
    case 'panel:close': {
      await setState(tabId, { panelOpen: false });
      await showUi(tabId, { panel: false, border: false, launcher: true });
      return { ok: true };
    }
    default:
      return { error: 'unknown message: ' + msg.type };
  }
}
