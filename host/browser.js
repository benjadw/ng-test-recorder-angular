/*
 * ng-test-recorder · navegador controlado por CDP
 * -------------------------------------------------
 *  - «cft» (por defecto): Chrome for Testing. Se busca en la caché de @puppeteer/browsers
 *    (~/.cache/puppeteer) o en CHROME_PATH; si no está, se descarga la primera vez.
 *  - «chrome»: el Chrome instalado, con un perfil propio y persistente (Chrome no permite la
 *    depuración remota sobre el perfil habitual del usuario).
 * Siempre con ventana visible, salvo `headless` (pruebas automáticas).
 */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Cdp, sleep } = require('./cdp');

/** Versión mínima: el panel usa light-dark() (Chrome 123). */
const MIN_CHROME = 123;
const CACHE = path.join(os.homedir(), '.cache', 'puppeteer');

function cftExecutables(base) {
  if (!fs.existsSync(base)) return [];
  // solo carpetas con versión («win64-156.0.8078.47»): las antiguas llevan el número de compilación
  // («win64-1095492» es Chromium 111) y parecerían la más nueva
  const major = (v) => Number((/-(\d+)\.\d+\.\d+\.\d+$/.exec(v) || [])[1] || 0);
  return fs.readdirSync(base).filter((v) => major(v) >= MIN_CHROME).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
    .map((v) => [path.join(base, v, 'chrome-win64', 'chrome.exe'), path.join(base, v, 'chrome-win', 'chrome.exe'),
      path.join(base, v, 'chrome-linux64', 'chrome'),
      path.join(base, v, 'chrome-mac-x64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
      path.join(base, v, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing')])
    .flat().filter((p) => fs.existsSync(p));
}

async function findChromeForTesting(log) {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const found = cftExecutables(path.join(CACHE, 'chrome'))[0];
  if (found) return found;
  let browsers;
  try { browsers = require('@puppeteer/browsers'); } catch (e) {
    throw new Error('No encuentro Chrome for Testing. Instálalo con «npx @puppeteer/browsers install chrome@stable» o indica CHROME_PATH.');
  }
  const platform = browsers.detectBrowserPlatform();
  const buildId = await browsers.resolveBuildId(browsers.Browser.CHROME, platform, 'stable');
  log(`Descargando Chrome for Testing ${buildId} (solo la primera vez)…`);
  const r = await browsers.install({ browser: browsers.Browser.CHROME, buildId, cacheDir: CACHE });
  return r.executablePath;
}

function findInstalledChrome() {
  const c = [];
  if (process.platform === 'win32') {
    for (const base of [process.env['PROGRAMFILES'], process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]) {
      if (base) c.push(path.join(base, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    }
  } else if (process.platform === 'darwin') {
    c.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
  } else {
    c.push('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser');
  }
  const f = c.find((p) => fs.existsSync(p));
  if (!f) throw new Error('No encuentro Chrome instalado. Usa el navegador por defecto (Chrome for Testing) o indica CHROME_PATH.');
  return f;
}

/**
 * Arranca el navegador y se conecta a él.
 * @returns {Promise<{ cdp: Cdp, close: () => Promise<void>, proc, profile: string }>}
 */
async function launchBrowser(opts) {
  const log = opts.log || (() => undefined);
  const exe = opts.browser === 'chrome' ? findInstalledChrome() : await findChromeForTesting(log);
  const profile = opts.profileDir || fs.mkdtempSync(path.join(os.tmpdir(), 'ngtr-chrome-'));
  fs.mkdirSync(profile, { recursive: true });
  const portFile = path.join(profile, 'DevToolsActivePort');
  try { fs.rmSync(portFile, { force: true }); } catch (e) { /* noop */ }
  const lang = opts.lang || 'es';
  const args = [
    '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-search-engine-choice-screen',
    `--lang=${lang}`, `--accept-lang=${lang}`,
    `--window-size=${opts.width || 1360},${opts.height || 900}`,
    'about:blank'
  ];
  if (opts.headless) args.unshift('--headless=new');
  const proc = spawn(exe, args, { stdio: 'ignore', env: Object.assign({}, process.env, { LANGUAGE: lang }) });
  let port = null;
  for (let i = 0; i < 200 && !port; i++) {
    try { port = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]); } catch (e) { await sleep(100); }
  }
  if (!port) throw new Error(`El navegador no arrancó (${exe}).`);
  let ver = null;
  for (let i = 0; i < 100 && !ver; i++) {
    try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch (e) { await sleep(100); }
  }
  if (!ver) throw new Error('No se pudo conectar con el navegador por CDP.');
  const WS = globalThis.WebSocket || require('ws');
  const ws = new WS(ver.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  const cdp = new Cdp(ws);
  const close = async () => {
    try { await cdp.send('Browser.close'); } catch (e) { /* noop */ }
    try { proc.kill(); } catch (e) { /* noop */ }
    if (!opts.profileDir) {
      await sleep(500);
      try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* perfil aún bloqueado */ }
    }
  };
  return { cdp, close, proc, profile, port, exe };
}

module.exports = { launchBrowser, findChromeForTesting, findInstalledChrome };
