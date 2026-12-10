#!/usr/bin/env node
/*
 * ng-test-recorder · reproduce una grabación en Chrome real, sin ventana
 * -------------------------------------------------------------------------
 * Lo lanza `playInChrome` (ng-test-recorder/testing) desde el test de Jest:
 *   node replay/run.js <opciones en JSON>   { json, code, root, target }
 *
 *   · la app es la ACTUAL: se compila con su propio target (replay/build.js);
 *   · nada sale a la red: los ficheros de la app salen de la compilación; el código de los
 *     microfrontends, del que se guardó al grabar; las peticiones de datos las responde el
 *     reproductor con lo grabado;
 *   · empieza con la misma foto: URL, storage, IndexedDB, cachés, cookies, ventana, zona, idioma;
 *   · los ratos en los que no pasa nada se saltan (player.js, skipIdle).
 * Escribe el resultado en la salida estándar: { ok, results: [{ kind, text }], … }.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { launchBrowser } = require('../host/browser');
const { pageRestore } = require('../host/snapshot');
const { ensureBuild } = require('./build');
const { acquire } = require('./lock');

const BROWSER = path.join(__dirname, '..', 'browser');
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', wasm: 'application/wasm', map: 'application/json', txt: 'text/plain' };

function playerTexts() {
  const es = JSON.parse(fs.readFileSync(path.join(BROWSER, '_locales', 'es', 'messages.json'), 'utf8'));
  const out = {};
  for (const k of Object.keys(es)) if (k.indexOf('player_') === 0) out[k] = es[k].message;
  return out;
}

/**
 * Primero saltando los ratos en los que no pasa nada. Si no coincide, decide una segunda pasada a la
 * velocidad de la grabación.
 */
async function replay(o) {
  const dir = await ensureBuild({ root: o.root, target: o.target });
  // Jest lanza un test por núcleo; tantos Chrome a la vez irían a tirones y cambiaría el orden de las
  // cosas. Se reparten turnos: uno por cada cuatro núcleos.
  const slots = Math.max(1, Math.floor(os.cpus().length / 4));
  const release = await acquire(Array.from({ length: slots }, (_, i) => path.join(os.tmpdir(), `ngtr-chrome-${i}.pid`)));
  try {
    if (!o.realTime) {
      const fast = await replayOnce(o, dir);
      if (fast.ok) return fast;
    }
    return await replayOnce(Object.assign({}, o, { realTime: true }), dir);
  } finally { release(); }
}

/** Los argumentos de Chrome que el proyecto puso en su target `record` (browserArgs). */
function browserArgs(root, target) {
  try {
    const ws = JSON.parse(fs.readFileSync(path.join(root, 'angular.json'), 'utf8'));
    const proj = (ws.projects || {})[String(target).split(':')[0]] || {};
    const targets = proj.architect || proj.targets || {};
    for (const k of Object.keys(targets)) {
      const t = targets[k];
      if (t && /^ng-test-recorder:record$/.test(t.builder || '')) return ((t.options || {}).browserArgs || []).map(String);
    }
  } catch (e) { /* sin angular.json legible: ninguno */ }
  return [];
}

async function replayOnce(o, dir) {
  const rec = JSON.parse(fs.readFileSync(o.json, 'utf8'));
  const code = o.code && fs.existsSync(o.code) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(o.code)).toString('utf8')) : {};
  const noQuery = {};
  for (const u of Object.keys(code)) noQuery[u.split('?')[0]] = code[u];
  const origin = rec.app.origin;
  const st = rec.initialState || {};
  const env = st.environment || {};
  const snap = st.snapshot || {};
  const missing = new Set();
  const errors = [];

  const { cdp, close } = await launchBrowser({
    browser: o.browser, headless: true, lang: env.language || 'es',
    // un solo proceso para todos los orígenes: una única sesión intercepta también los iframes
    args: ['--disable-features=IsolateOrigins,site-per-process', '--disable-site-isolation-trials', '--mute-audio', '--disable-background-timer-throttling'].concat(browserArgs(o.root, o.target))
  });
  try {
    const page = (await cdp.send('Target.getTargets')).targetInfos.find((t) => t.type === 'page');
    const { sessionId: s } = await cdp.send('Target.attachToTarget', { targetId: page.targetId, flatten: true });
    const send = (m, p) => cdp.send(m, p || {}, s);

    // ---- red
    const reply = (id, status, headers, body) => send('Fetch.fulfillRequest', {
      requestId: id, responseCode: status, body: body.toString('base64'),
      responseHeaders: headers.map(([name, value]) => ({ name, value }))
    });
    const own = (u) => {
      // la app puede servirse bajo un baseHref: se prueba con y sin cada prefijo
      const parts = decodeURIComponent(u.pathname).split('/').filter(Boolean);
      for (let i = 0; i < parts.length; i++) {
        const f = path.join(dir, ...parts.slice(i));
        if (f.startsWith(dir) && fs.existsSync(f) && fs.statSync(f).isFile()) return f;
      }
      return null;
    };
    const onRequest = async (p) => {
      const u = new URL(p.request.url);
      if (u.pathname === '/__ngtr_blank') return reply(p.requestId, 200, [['content-type', MIME.html]], Buffer.from('<!doctype html>'));
      const file = u.origin === origin ? own(u) : null;
      if (file) return reply(p.requestId, 200, [['content-type', MIME[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream']], fs.readFileSync(file));
      const c = code[p.request.url] || noQuery[p.request.url.split('?')[0]];
      if (c) {
        const h = c.h.filter((x) => !/^access-control-allow-origin$/i.test(x[0])).concat([['access-control-allow-origin', p.request.headers.Origin || p.request.headers.origin || '*']]);
        return reply(p.requestId, c.s, h, c.b != null ? Buffer.from(c.b, 'base64') : Buffer.from(c.t || '', 'utf8'));
      }
      if (u.origin === origin && p.resourceType === 'Document') return reply(p.requestId, 200, [['content-type', MIME.html]], fs.readFileSync(path.join(dir, 'index.html')));
      if (!/favicon|\.map$/.test(u.pathname)) missing.add(u.href);
      return u.origin === origin ? reply(p.requestId, 404, [['content-type', 'text/plain']], Buffer.from('')) : send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'Failed' });
    };
    let finish;
    const ended = new Promise((r) => { finish = r; });
    cdp.on((m) => {
      if (m.method === '__closed') finish({ ok: false, results: [{ kind: 'fail', text: 'Chrome se cerró durante la reproducción.' }] });
      if (m.sessionId !== s) return;
      if (m.method === 'Fetch.requestPaused') onRequest(m.params).catch(() => undefined);
      if (m.method === 'Runtime.bindingCalled' && m.params.name === '__ngtrDone') finish(JSON.parse(m.params.payload));
      if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errors.push((d.exception && d.exception.description) || d.text); }
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value || a.description || '').join(' '));
      if (m.method === 'Inspector.targetCrashed') finish({ ok: false, results: [{ kind: 'fail', text: 'La página se bloqueó en Chrome.' }] });
    });
    await send('Fetch.enable', { patterns: [{ urlPattern: 'http://*' }, { urlPattern: 'https://*' }] });

    // ---- mismo entorno que al grabar
    const vp = env.viewport || {};
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: vp.innerWidth || 1280, height: vp.innerHeight || 800, deviceScaleFactor: vp.devicePixelRatio || 1, mobile: false });
    if (env.timezone) await send('Emulation.setTimezoneOverride', { timezoneId: env.timezone }).catch(() => undefined);
    if (env.locale) await send('Emulation.setLocaleOverride', { locale: env.locale }).catch(() => undefined);
    if (env.userAgent) await send('Emulation.setUserAgentOverride', { userAgent: env.userAgent, acceptLanguage: (env.languages || []).join(','), platform: env.platform }).catch(() => undefined);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: snap.colorScheme || 'light' }, { name: 'prefers-reduced-motion', value: snap.reducedMotion ? 'reduce' : 'no-preference' }] });
    await send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => undefined);

    // ---- foto del estado (perfil nuevo: todo parte de cero)
    const loaded = () => cdp.waitFor((m) => m.method === 'Page.loadEventFired' && m.sessionId === s, 30000);
    let ev = loaded();
    await send('Page.navigate', { url: origin + '/__ngtr_blank' });
    await ev;
    if ((snap.indexedDB || []).length || (snap.caches || []).length) {
      const r = await send('Runtime.evaluate', { expression: pageRestore(snap), awaitPromise: true, returnByValue: true });
      const out = r.result && r.result.value ? JSON.parse(r.result.value) : { errors: ['la página no respondió'] };
      if (out.errors.length) throw new Error('No se pudo restaurar el estado inicial: ' + out.errors.join('; '));
    }
    for (const c of snap.cookies || []) {
      const p = { name: c.name, value: c.value, domain: c.domain, path: c.path, secure: c.secure, httpOnly: c.httpOnly };
      if (c.sameSite) p.sameSite = c.sameSite;
      await send('Network.setCookie', p);
    }

    // ---- reproducir
    await send('Runtime.addBinding', { name: '__ngtrDone' });
    const src = ['shared/core.js', 'shared/theme.js', 'content/player.js'].map((f) => fs.readFileSync(path.join(BROWSER, f), 'utf8')).join('\n;\n');
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `if (window === window.top) { window.__ngtrPlay = { json: ${JSON.stringify(JSON.stringify(rec))}, msgs: ${JSON.stringify(playerTexts())}, skip: ${!o.realTime} };\n${src}\n}`
    });
    const total = Math.max(rec.end || 0, 0) + 60000;
    await send('Page.navigate', { url: rec.app.url });
    const limit = setTimeout(() => finish({ ok: false, results: [{ kind: 'fail', text: 'La reproducción no terminó a tiempo.' }] }), total + 60000);
    const res = await ended;
    clearTimeout(limit);
    if (o.shot) fs.writeFileSync(o.shot, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    return Object.assign(res, { missing: Array.from(missing), errors });
  } finally { await close(); }
}

module.exports = { replay };
if (require.main === module) {
  replay(JSON.parse(process.argv[2])).catch((e) => ({ ok: false, results: [{ kind: 'fail', text: String((e && e.message) || e) }] }))
    .then((r) => process.stdout.write('\n__NGTR__' + JSON.stringify(r) + '\n', () => process.exit(0)));
}
