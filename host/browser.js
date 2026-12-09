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
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Cdp, sleep } = require('./cdp');

/** Versión mínima: el panel usa light-dark() (Chrome 123). */
const MIN_CHROME = 123;
const CACHE = process.env.PUPPETEER_CACHE_DIR || path.join(os.homedir(), '.cache', 'puppeteer');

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
  return downloadChrome(log);
}

const CFT_INDEX = 'https://googlechromelabs.github.io/chrome-for-testing/last-known-good-versions-with-downloads.json';

function exec(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { windowsHide: true, maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => (err ? reject(new Error((stderr || err.message).trim())) : resolve(stdout)));
  });
}

/**
 * Descarga la versión estable de Chrome for Testing con las herramientas del sistema: curl
 * respeta el proxy (HTTPS_PROXY) y, en Windows, los certificados de la empresa.
 */
async function downloadChrome(log) {
  const win = process.platform === 'win32';
  const mac = process.platform === 'darwin';
  const arm = process.arch === 'arm64';
  const platform = win ? (process.arch === 'ia32' ? 'win32' : 'win64') : mac ? (arm ? 'mac-arm64' : 'mac-x64') : 'linux64';
  const sys = (f) => (win ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', f + '.exe') : f);
  // misma carpeta que usa Puppeteer, para compartir la descarga
  const prefix = { 'mac-arm64': 'mac_arm', 'mac-x64': 'mac', linux64: 'linux' }[platform] || platform;
  const base = path.join(CACHE, 'chrome');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ngtr-cft-'));
  try {
    const stable = JSON.parse(await exec(sys('curl'), ['-fsSL', CFT_INDEX])).channels.Stable;
    const dl = stable.downloads.chrome.find((d) => d.platform === platform);
    if (!dl || new URL(dl.url).origin !== 'https://storage.googleapis.com') throw new Error('no hay descarga para ' + platform);
    log(`Descargando Chrome for Testing ${stable.version} (solo la primera vez)…`);
    const zip = path.join(tmp, 'chrome.zip');
    await exec(sys('curl'), ['-fsSL', '-o', zip, dl.url]);
    fs.mkdirSync(base, { recursive: true });
    const part = fs.mkdtempSync(path.join(base, '.ngtr-'));
    try {
      if (win) await exec(sys('tar'), ['-xf', zip, '-C', part]);
      else if (mac) await exec('ditto', ['-x', '-k', zip, part]);
      else await exec('unzip', ['-q', zip, '-d', part]);
      fs.renameSync(part, path.join(base, `${prefix}-${stable.version}`));
    } finally { fs.rmSync(part, { recursive: true, force: true }); }
  } catch (e) {
    throw new Error(`No se pudo descargar Chrome for Testing (${e.message}). ` +
      'Instálalo con «npx @puppeteer/browsers install chrome@stable --path ~/.cache/puppeteer», indica CHROME_PATH o usa tu Chrome ("browser": "chrome" en el target record de angular.json).');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  const exe = cftExecutables(base)[0];
  if (!exe) throw new Error('Chrome for Testing se descargó, pero no se encuentra su ejecutable en ' + base);
  return exe;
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
  // sin las barras de aviso («Chrome for Testing solo sirve para…»): quitan sitio a la app
  args.unshift('--disable-infobars', ...(opts.args || []));
  if (opts.headless) args.unshift('--headless=new');
  const proc = spawn(exe, args, { stdio: 'ignore', env: Object.assign({}, process.env, { LANGUAGE: lang }) });
  let exited = null;
  proc.on('exit', (code) => { exited = code == null ? 'cerrado' : 'código ' + code; });
  proc.on('error', (e) => { exited = e.message; });
  const fail = (msg) => {
    try { proc.kill(); } catch (e) { /* noop */ }
    return new Error(msg);
  };
  // Chrome deja en su perfil el puerto y la ruta de su conexión de depuración (DevToolsActivePort):
  // así no hace falta preguntarle por HTTP, que es lo que desvían los proxies y VPN de empresa
  let port = null;
  let wsPath = null;
  for (let i = 0; i < 200 && !port; i++) {
    try {
      const lines = fs.readFileSync(portFile, 'utf8').split(String.fromCharCode(10)).map((l) => l.trim());
      if (lines[1]) { port = Number(lines[0]); wsPath = lines[1]; }
    } catch (e) { /* aún no está */ }
    if (!port) {
      if (exited && i > 10) break;
      await sleep(100);
    }
  }
  if (!port) {
    throw fail(exited
      ? `El navegador se cerró nada más abrirse (${exited}). Si ya hay una ventana abierta con el perfil de grabación (${profile}), ciérrala y vuelve a intentarlo.`
      : `El navegador no arrancó (${exe}).`);
  }
  const WS = globalThis.WebSocket || require('ws');
  let ws = null;
  let why = '';
  for (let i = 0; i < 50 && !ws; i++) {
    try {
      const sock = new WS(`ws://127.0.0.1:${port}${wsPath}`);
      await new Promise((r, j) => {
        sock.addEventListener('open', r);
        sock.addEventListener('error', (e) => j(new Error((e && (e.message || (e.error && e.error.message))) || 'error de conexión')));
        sock.addEventListener('close', () => j(new Error('conexión rechazada')));
      });
      ws = sock;
    } catch (e) {
      why = e.message;
      if (exited) break;
      await sleep(200);
    }
  }
  if (!ws) {
    throw fail(`No se pudo conectar con el navegador por CDP (127.0.0.1:${port}: ${exited ? 'el navegador se cerró, ' + exited : why}). ` +
      'Suele deberse a un antivirus o a una política de la empresa que impide depurar Chrome: mira chrome://policy (RemoteDebuggingAllowed).');
  }
  const cdp = new Cdp(ws);
  const close = async () => {
    try { await cdp.send('Browser.close'); } catch (e) { /* noop */ }
    try { proc.kill(); } catch (e) { /* noop */ }
    if (!opts.profileDir) {
      // en Windows los ficheros siguen bloqueados hasta que terminan todos los procesos de Chrome
      for (let i = 0; i < 25 && fs.existsSync(profile); i++) {
        await sleep(200);
        try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* aún bloqueado */ }
      }
    }
  };
  return { cdp, close, proc, profile, port, exe };
}

module.exports = { launchBrowser, findChromeForTesting, findInstalledChrome };
