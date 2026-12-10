/*
 * ng-test-recorder · builder «record» (ng run <proyecto>:record)
 * ----------------------------------------------------------------
 *  1. Arranca el servidor de desarrollo de Angular del target `serveTarget` con la
 *     instrumentación del build (instrument/): el navegador sabe el fichero y export de cada
 *     clase, y la configuración de build servida se conoce con exactitud.
 *  2. Abre un navegador (Chrome for Testing o el Chrome instalado) controlado por CDP y le da
 *     la UX de grabación (host/extension-host.js).
 *  3. Cada grabación se convierte en un test (.rec.spec.ts + .rec.json), se ejecuta con el Jest
 *     del proyecto y solo se guarda si pasa (verify/).
 * Termina al cerrar el navegador.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn, execSync } = require('child_process');
const { createBuilder, targetFromTargetString } = require('@angular-devkit/architect');
const { instrumentWebpack } = require('../../instrument');
const { CodeRecorder } = require('../../host/code-recorder');
const { launchBrowser } = require('../../host/browser');
const { ExtensionHost } = require('../../host/extension-host');
const { Verifier } = require('../../verify');

const PKG_DIR = path.join(__dirname, '..', '..');

function systemLang() {
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale || 'es';
    const l = loc.split('-')[0];
    if (/^zh/.test(loc)) return 'zh_CN';
    return ['es', 'en', 'fr', 'it', 'de', 'ja'].indexOf(l) >= 0 ? l : 'en';
  } catch (e) { return 'es'; }
}

/**
 * Perfil del navegador, persistente (los inicios de sesión se conservan entre grabaciones) y
 * FUERA del proyecto: miles de ficheros bloqueados dentro de la raíz molestarían a Jest y al IDE.
 */
function defaultProfile(root, browser) {
  const hash = require('crypto').createHash('sha1').update(path.resolve(root).toLowerCase()).digest('hex').slice(0, 12);
  return path.join(require('os').homedir(), '.cache', 'ng-test-recorder', `profile-${browser}-${hash}`);
}

function killTree(child) {
  if (!child || child.exitCode != null) return;
  try {
    if (process.platform === 'win32') execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: 'ignore' });
    else process.kill(-child.pid, 'SIGTERM');
  } catch (e) { try { child.kill(); } catch (x) { /* noop */ } }
}

async function record(options, context) {
  const log = (s) => context.logger.info(s);
  const root = context.workspaceRoot;
  if (!context.target) throw new Error('ng-test-recorder: este builder necesita un target (ng run proyecto:record).');
  const project = context.target.project;

  // ---- 1. servidor de desarrollo instrumentado
  const serveTarget = targetFromTargetString(options.serveTarget);
  const builderName = await context.getBuilderNameForTarget(serveTarget);
  const rawServe = await context.getTargetOptions(serveTarget);
  const overrides = { open: false };
  if (options.port) overrides.port = options.port;
  const serveOptions = Object.assign({}, rawServe, overrides);
  const bt = serveOptions.browserTarget || serveOptions.buildTarget;
  const buildConfiguration = bt ? (targetFromTargetString(bt).configuration || null) : null;
  // el main.ts de la app: distingue su compilación de las de los remotos que sirva el mismo builder
  let main = null;
  try { const b = await context.getTargetOptions(targetFromTargetString(bt)); main = b.main || b.browser || null; } catch (e) { /* builder sin target de build */ }
  const build = instrumentWebpack({ root, builderName, main });
  log(`ng-test-recorder: servidor de desarrollo «${options.serveTarget}» (${builderName}, build «${buildConfiguration || 'por defecto'}»)`);

  const children = [];
  for (const cmd of options.commands || []) {
    log(`  ▸ ${cmd}`);
    const child = spawn(cmd, { cwd: root, shell: true, stdio: 'inherit', detached: process.platform !== 'win32' });
    children.push(child);
  }

  // se lanza el target del usuario tal cual, con su propio builder
  const server = await context.scheduleTarget(serveTarget, overrides);
  const server$ = server.output;

  let browser = null;
  let host = null;
  let sub = null;
  let finished = false;
  let resolveDone;
  const done = new Promise((r) => { resolveDone = r; });
  const finish = async (result) => {
    if (finished) return;
    finished = true;
    try { if (sub) sub.unsubscribe(); } catch (e) { /* noop */ }
    server.stop().catch(() => undefined);
    children.forEach(killTree);
    try { if (browser) await browser.close(); } catch (e) { /* noop */ }
    try { fs.rmSync(path.join(root, '.ngtr', 'session.json'), { force: true }); } catch (e) { /* noop */ }
    resolveDone(result);
  };
  const onSig = () => finish({ success: true });
  process.once('SIGINT', onSig);
  process.once('SIGTERM', onSig);

  // si el atajo no llega a la página (otra aplicación lo tiene asignado…), Intro aquí también detiene
  const onEnter = () => { if (host && host.stopRecording()) log('■ Grabación detenida: sigue en el panel del navegador.'); };
  process.stdin.on('data', onEnter);

  let started = false;
  sub = server$.subscribe({
    next: async (out) => {
      if (!out.success) { if (!started) log('✗ La compilación falló: corrige el error y se recargará sola.'); return; }
      if (started) return;
      started = true;
      try {
        if (!build.applied) log('⚠ No se pudo instrumentar la compilación: los tests de «un componente» pueden no encontrar sus clases.');
        const base = String(out.baseUrl || `http${serveOptions.ssl ? 's' : ''}://localhost:${serveOptions.port || 4200}/`).replace('//0.0.0.0', '//localhost').replace('//[::]', '//localhost').replace(/\/?$/, '/');
        const url = new URL(String(options.startPath || '/').replace(/^\//, ''), base).href;
        const lang = options.lang || systemLang();
        browser = await launchBrowser({
          browser: options.browser || 'cft', lang, headless: !!options.headless || process.env.NGTR_HEADLESS === '1',
          profileDir: options.profile ? path.resolve(root, options.profile) : defaultProfile(root, options.browser || 'cft'), log,
          // ng serve --ssl usa un certificado propio; en los demás casos se comprueban como siempre
          args: (url.startsWith('https:') ? ['--ignore-certificate-errors'] : []).concat(options.browserArgs || [])
        });
        const verifier = new Verifier({
          workspaceRoot: root, recordingsDir: options.recordingsDir || 'src/ng-test-recorder/recordings',
          project, buildConfiguration, buildTarget: bt, chrome: !!options.chrome, jestConfig: options.jestConfig, script: options.script || 'test:record',
          remotes: options.remotes || {}, log,
          pkgImports: () => host.pkgImports(),
          snapshot: () => host && host.lastSnapshot,
          code: () => host.takeCode()
        });
        host = new ExtensionHost({
          cdp: browser.cdp, browserDir: path.join(PKG_DIR, 'browser'), backgroundFile: path.join(PKG_DIR, 'host', 'background.js'),
          lang, stateFile: path.join(root, '.ngtr', 'panel.json'), log, code: new CodeRecorder({ cdp: browser.cdp, assets: build.assets }),
          lib: {
            verify: (json, meta) => verifier.verify(json, meta),
            snapshot: () => host.snapshot(),
            restoreSnapshot: (snap, fromLast) => host.restoreSnapshot(snap, fromLast),
            retry: (v) => verifier.retry(v),
            action: (name, v) => verifier.action(name, v)
          }
        });
        host.listeners.removed.push(() => finish({ success: true }));
        await host.start(url);
        fs.mkdirSync(path.join(root, '.ngtr'), { recursive: true });
        fs.writeFileSync(path.join(root, '.ngtr', 'session.json'), JSON.stringify({ cdpPort: browser.port, url, pid: process.pid, buildConfiguration }, null, 2));
        log(`✓ Navegador abierto en ${url}`);
        log('  Graba con el panel. Cada test que pase con Jest se guarda en ' + (options.recordingsDir || 'src/ng-test-recorder/recordings') + '.');
        log('  Para detener una grabación: Alt+Shift+R en la página, o Intro en esta terminal.');
        log('  Cierra el navegador (o Ctrl+C) para terminar.');
      } catch (e) {
        context.logger.error('ng-test-recorder: ' + (e && e.stack || e));
        finish({ success: false, error: String(e && e.message || e) });
      }
    },
    error: (e) => { context.logger.error(String(e && e.stack || e)); finish({ success: false, error: String(e) }); },
    complete: () => finish({ success: true })
  });

  const result = await done;
  process.stdin.removeListener('data', onEnter);
  process.stdin.pause();
  process.removeListener('SIGINT', onSig);
  process.removeListener('SIGTERM', onSig);
  return result;
}

module.exports = createBuilder(record);
module.exports.record = record;
