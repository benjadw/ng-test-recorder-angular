/*
 * Cliente mínimo del Chrome DevTools Protocol (Node 22+: WebSocket y fetch nativos).
 * Lo usa tools/store-screenshots.js para manejar un Chrome con la extensión cargada.
 */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Busca un Chrome que admita --load-extension (Chrome for Testing de Puppeteer o CHROME_PATH). */
function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const base = path.join(os.homedir(), '.cache', 'puppeteer', 'chrome');
  if (fs.existsSync(base)) {
    const found = fs.readdirSync(base).sort().reverse()
      .map((v) => [path.join(base, v, 'chrome-win64', 'chrome.exe'), path.join(base, v, 'chrome-win', 'chrome.exe'),
        path.join(base, v, 'chrome-linux64', 'chrome'), path.join(base, v, 'chrome-mac-x64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing')])
      .flat().find((p) => fs.existsSync(p));
    if (found) return found;
  }
  throw new Error('No encuentro Chrome for Testing (npx @puppeteer/browsers install chrome@stable) ni CHROME_PATH.');
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.listeners = [];
    this.closed = false;
    ws.addEventListener('close', () => {
      this.closed = true;
      this.pending.forEach((p) => p.reject(new Error('CDP: conexión cerrada')));
      this.pending.clear();
      this.listeners.forEach((l) => { try { l({ method: '__closed' }); } catch (e) { /* noop */ } });
    });
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message + ' ' + (msg.error.data || '')));
        else resolve(msg.result);
      } else if (msg.method) {
        this.listeners.forEach((l) => l(msg));
      }
    });
  }

  send(method, params = {}, sessionId) {
    if (this.closed) return Promise.reject(new Error('CDP: conexión cerrada'));
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }

  on(fn) { this.listeners.push(fn); return () => this.off(fn); }

  off(fn) { this.listeners = this.listeners.filter((l) => l !== fn); }

  waitFor(pred, ms = 15000) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('timeout esperando evento CDP')), ms);
      this.on((m) => { if (pred(m)) { clearTimeout(t); resolve(m); } });
    });
  }
}

async function launch({ extension, lang = 'es', width = 1280, height = 800, headless = true }) {
  const port = 9300 + Math.floor(Math.random() * 500);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ngtr-chrome-'));
  const args = [
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-search-engine-choice-screen',
    `--lang=${lang}`, `--accept-lang=${lang}`, `--window-size=${width},${height}`, '--force-device-scale-factor=1',
    'about:blank'
  ];
  if (extension) args.unshift(`--load-extension=${extension}`, `--disable-extensions-except=${extension}`);
  if (headless) args.unshift('--headless=new');
  const proc = spawn(findChrome(), args, { stdio: 'ignore', env: Object.assign({}, process.env, { LANGUAGE: lang }) });
  let ver = null;
  for (let i = 0; i < 100 && !ver; i++) {
    try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch (e) { await sleep(150); }
  }
  if (!ver) throw new Error('Chrome no arrancó');
  const ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  const cdp = new Cdp(ws);
  const close = async () => {
    try { await cdp.send('Browser.close'); } catch (e) { /* noop */ }
    try { proc.kill(); } catch (e) { /* noop */ }
    await sleep(500);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* perfil aún bloqueado */ }
  };
  return { cdp, close };
}

/**
 * Service worker de ng test recorder. Chrome trae extensiones internas con su propio
 * service worker (a veces también «background.js»): se elige el que tenga nuestro manifiesto.
 */
async function extensionWorker(cdp, shortName = 'ngtr') {
  for (let i = 0; i < 60; i++) {
    const { targetInfos } = await cdp.send('Target.getTargets');
    for (const t of targetInfos.filter((x) => x.type === 'service_worker' && x.url.indexOf('chrome-extension://') === 0)) {
      const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: t.targetId, flatten: true });
      let name = null;
      try {
        const r = await cdp.send('Runtime.evaluate', { expression: 'chrome.runtime.getManifest().short_name', returnByValue: true }, sessionId);
        name = r.result && r.result.value;
      } catch (e) { /* aún arrancando */ }
      if (name === shortName) return { target: t, sessionId, extId: new URL(t.url).host };
      try { await cdp.send('Target.detachFromTarget', { sessionId }); } catch (e) { /* noop */ }
    }
    await sleep(200);
  }
  throw new Error('no aparece el service worker de la extensión');
}

module.exports = { launch, sleep, Cdp, findChrome, extensionWorker };
