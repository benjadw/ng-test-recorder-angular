/*
 * ng-test-recorder · ng add
 * --------------------------
 * Deja el proyecto listo para grabar:
 *   · target «record» en angular.json (builder ng-test-recorder:record) apuntando a ng serve;
 *   · script en package.json («npm run test:record»);
 *   · carpeta de grabaciones con un README;
 *   · Jest con jest-preset-angular si falta (preguntando) y "target": "ES2016" en el tsconfig
 *     de Jest (zone.js no sigue async/await nativo);
 *   · .ngtr/ en .gitignore (estado local de las grabaciones).
 */
'use strict';
const path = require('path');
const { SchematicsException, chain } = require('@angular-devkit/schematics');
const { NodePackageInstallTask } = require('@angular-devkit/schematics/tasks');

const JEST_VERSIONS = { jest: '^29.7.0', 'jest-preset-angular': '^13.1.6', '@types/jest': '^29.5.14', '@types/node': '^18.19.0' };

function readJson(tree, file) {
  const buf = tree.read(file);
  if (!buf) return null;
  const text = buf.toString('utf8');
  try { return JSON.parse(text); } catch (e) {
    // angular.json y tsconfig admiten comentarios
    return JSON.parse(text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1'));
  }
}

function writeJson(tree, file, obj) {
  const text = JSON.stringify(obj, null, 2) + '\n';
  if (tree.exists(file)) tree.overwrite(file, text); else tree.create(file, text);
}

/** ¿Usa la app IndexedDB? (búsqueda en los fuentes de src/) */
function usesIndexedDb(tree) {
  let found = false;
  const visit = (dir) => {
    if (found) return;
    const d = tree.getDir(dir);
    for (const f of d.subfiles) {
      if (/\.ts$/.test(f) && !/\.spec\.ts$/.test(f) && /\bindexedDB\b/.test(tree.read(d.path + '/' + f).toString('utf8'))) { found = true; return; }
    }
    for (const sd of d.subdirs) if (sd !== 'node_modules' && sd[0] !== '.') visit(d.path + '/' + sd);
  };
  if (tree.exists('src') || tree.getDir('src').subfiles.length || tree.getDir('src').subdirs.length) visit('src');
  return found;
}

function pickProject(ws, wanted) {
  const names = Object.keys(ws.projects || {});
  const apps = names.filter((n) => (ws.projects[n].projectType || 'application') === 'application');
  if (wanted) {
    if (!ws.projects[wanted]) throw new SchematicsException(`No existe el proyecto «${wanted}» en angular.json.`);
    return wanted;
  }
  if (apps.length === 1) return apps[0];
  if (ws.defaultProject && apps.indexOf(ws.defaultProject) >= 0) return ws.defaultProject;
  if (!apps.length) throw new SchematicsException('No hay ninguna aplicación en angular.json.');
  throw new SchematicsException(`Hay varias aplicaciones (${apps.join(', ')}). Indica en cuál quieres grabar, por ejemplo:\n\n  npx ng generate ng-test-recorder:ng-add --project ${apps[0]}\n`);
}

function addRecordTarget(options, ctx) {
  return (tree, context) => {
    const ws = readJson(tree, 'angular.json');
    if (!ws) throw new SchematicsException('No se encontró angular.json: ejecuta ng add en la raíz del workspace.');
    const name = pickProject(ws, options.project);
    ctx.project = name;
    const proj = ws.projects[name];
    const targets = proj.architect || proj.targets;
    if (!targets || !targets.serve) throw new SchematicsException(`El proyecto «${name}» no tiene target «serve».`);
    const serve = targets.serve;
    let conf = String(options.serveConfiguration || '').trim();
    if (conf && !(serve.configurations && serve.configurations[conf])) {
      const avail = Object.keys(serve.configurations || {}).join(', ') || 'ninguna';
      throw new SchematicsException(`«serve» no tiene la configuración «${conf}» (hay: ${avail}).`);
    }
    if (!conf) conf = serve.defaultConfiguration || (serve.configurations && serve.configurations.development ? 'development' : '');
    const commands = String(options.commands || '').split(';').map((s) => s.trim()).filter(Boolean);
    const browserArgs = String(options.browserArgs || '').split(' ').map((s) => s.trim()).filter(Boolean);
    // si ya estaba configurado, se conserva lo demás (remotes, jestConfig…): solo cambia lo respondido
    const prev = targets.record && targets.record.builder === 'ng-test-recorder:record' ? targets.record.options || {} : {};
    const opts = Object.assign({}, prev, {
      serveTarget: `${name}:serve${conf ? ':' + conf : ''}`,
      recordingsDir: options.recordingsDir || 'src/ng-test-recorder/recordings',
      browser: options.browser || 'cft',
      script: options.script || 'test:record'
    });
    if (commands.length) opts.commands = commands; else delete opts.commands;
    if (browserArgs.length) opts.browserArgs = browserArgs; else delete opts.browserArgs;
    targets.record = { builder: 'ng-test-recorder:record', options: opts };
    writeJson(tree, 'angular.json', ws);
    context.logger.info(`✓ angular.json: target «${name}:record» (graba con ${opts.serveTarget}${browserArgs.length ? '; Chrome con ' + browserArgs.join(' ') : ''})`);
    return tree;
  };
}

function addScript(options, ctx) {
  return (tree, context) => {
    const pkg = readJson(tree, 'package.json');
    if (!pkg) throw new SchematicsException('No se encontró package.json.');
    pkg.scripts = pkg.scripts || {};
    const script = options.script || 'test:record';
    pkg.scripts[script] = `ng run ${ctx.project}:record`;
    const dev = pkg.devDependencies || {};
    const deps = Object.assign({}, pkg.dependencies || {}, dev);
    ctx.hasJest = !!(deps.jest && deps['jest-preset-angular']);
    ctx.hasJestConfig = !!pkg.jest || ['js', 'ts', 'cjs', 'mjs', 'json'].some((e) => tree.exists('jest.config.' + e));
    // la app usa IndexedDB: jsdom no la tiene; fake-indexeddb permite restaurar la foto del estado
    if (!deps['fake-indexeddb'] && usesIndexedDb(tree)) {
      pkg.devDependencies = dev;
      dev['fake-indexeddb'] = '^6.0.0';
      ctx.installJest = true;
      context.logger.info('✓ La app usa IndexedDB: se añade fake-indexeddb (los tests restauran sus datos tal cual estaban al grabar)');
    }
    if (!ctx.hasJest && options.setupJest) {
      pkg.devDependencies = dev;
      for (const k of Object.keys(JEST_VERSIONS)) if (!deps[k]) dev[k] = JEST_VERSIONS[k];
      if (!pkg.scripts.test || /karma|ng test/.test(pkg.scripts.test)) pkg.scripts.test = 'jest';
      ctx.installJest = true;
    }
    writeJson(tree, 'package.json', pkg);
    context.logger.info(`✓ package.json: «npm run ${script}» graba un test nuevo`);
    return tree;
  };
}

function setupJest(options, ctx) {
  return (tree, context) => {
    if (ctx.hasJest && ctx.hasJestConfig) return tree;
    if (!options.setupJest) {
      context.logger.warn('El proyecto no tiene jest + jest-preset-angular: los tests grabados no se podrán comprobar hasta configurarlo.');
      return tree;
    }
    if (!tree.exists('jest.config.js') && !tree.exists('jest.config.ts')) {
      tree.create('jest.config.js', `const { pathsToModuleNameMapper } = require('ts-jest');
const ts = require('typescript');

// los mismos alias que el tsconfig ("paths")
const { config } = ts.readConfigFile(ts.sys.fileExists('tsconfig.base.json') ? 'tsconfig.base.json' : 'tsconfig.json', ts.sys.readFile);
const { paths, baseUrl } = config.compilerOptions || {};

module.exports = {
  moduleNameMapper: paths ? pathsToModuleNameMapper(paths, { prefix: '<rootDir>/' + (baseUrl || '.').replace(/^\\.\\//, '') }) : {},
  preset: 'jest-preset-angular',
  setupFilesAfterEnv: ['<rootDir>/setup-jest.ts'],
  globalSetup: 'jest-preset-angular/global-setup',
  testPathIgnorePatterns: ['<rootDir>/node_modules/', '<rootDir>/dist/', '<rootDir>/.ngtr/'],
};
`);
    }
    if (!tree.exists('setup-jest.ts')) tree.create('setup-jest.ts', `import 'jest-preset-angular/setup-jest';\n`);
    if (!tree.exists('tsconfig.spec.json')) {
      writeJson(tree, 'tsconfig.spec.json', {
        extends: './tsconfig.json',
        compilerOptions: { outDir: './out-tsc/spec', target: 'ES2016', types: ['jest', 'node'], esModuleInterop: true },
        include: ['src/**/*.spec.ts', 'src/**/*.d.ts']
      });
    } else {
      const ts = readJson(tree, 'tsconfig.spec.json');
      ts.compilerOptions = ts.compilerOptions || {};
      const types = ts.compilerOptions.types || [];
      ts.compilerOptions.types = types.filter((t) => t !== 'jasmine').concat(types.indexOf('jest') < 0 ? ['jest'] : []);
      writeJson(tree, 'tsconfig.spec.json', ts);
    }
    context.logger.info('✓ Jest configurado con jest-preset-angular (jest.config.js, setup-jest.ts)');
    return tree;
  };
}

/** zone.js no puede seguir async/await nativo: el tsconfig de Jest debe compilar a ES2016. */
function fixSpecTarget() {
  return (tree, context) => {
    const file = tree.exists('tsconfig.spec.json') ? 'tsconfig.spec.json' : null;
    if (!file) return tree;
    const ts = readJson(tree, file);
    ts.compilerOptions = ts.compilerOptions || {};
    const t = String(ts.compilerOptions.target || '').toUpperCase();
    const ok = /^ES(5|2015|2016)$/.test(t);
    if (!ok) {
      const before = ts.compilerOptions.target || '(heredado)';
      ts.compilerOptions.target = 'ES2016';
      writeJson(tree, file, ts);
      context.logger.info(`✓ ${file}: "target" ${before} → "ES2016" (necesario para que zone.js siga los async/await en Jest)`);
    }
    return tree;
  };
}

function recordingsReadme(options) {
  return (tree) => {
    const dir = (options.recordingsDir || 'src/ng-test-recorder/recordings').replace(/\\/g, '/').replace(/\/+$/, '');
    const file = dir + '/README.md';
    if (tree.exists(file)) return tree;
    tree.create(file, `# Tests grabados (ng-test-recorder)

Cada test es una pareja de ficheros:

- \`<nombre>.rec.spec.ts\` — el test de Jest, legible: importa las clases reales del proyecto y
  llama a \`playRecording\` de \`ng-test-recorder/testing\`.
- \`<nombre>.rec.json\` — lo grabado: red, línea de tiempo, huellas del DOM, estado inicial…

Para grabar uno nuevo: \`npm run ${options.script || 'test:record'}\`. Solo se guardan los tests que pasan
con Jest; si uno no pasa, el panel explica el motivo y el paso.

- \`*.rec.pending.ts\`: tests guardados como pendientes (no pasan todavía; Jest no los ejecuta).
  Renómbralos a \`.rec.spec.ts\` cuando quieras que se ejecuten.
- Los JSON contienen lo que viajó por la red y lo que se tecleó: usa usuarios de prueba.
`);
    return tree;
  };
}

function gitignore() {
  return (tree) => {
    const cur = tree.exists('.gitignore') ? tree.read('.gitignore').toString('utf8') : '';
    if (/^\/?\.ngtr\/?\s*$/m.test(cur)) return tree;
    const next = cur + (cur && !cur.endsWith('\n') ? '\n' : '') + '\n# ng-test-recorder (estado local de las grabaciones)\n/.ngtr/\n';
    if (tree.exists('.gitignore')) tree.overwrite('.gitignore', next); else tree.create('.gitignore', next);
    return tree;
  };
}

function install(options, ctx) {
  return (tree, context) => {
    if (ctx.installJest && !options.skipInstall) context.addTask(new NodePackageInstallTask());
    return tree;
  };
}

function summary(options, ctx) {
  return (tree, context) => {
    context.logger.info('');
    context.logger.info(`ng-test-recorder listo. Para grabar un test: npm run ${options.script || 'test:record'}`);
    context.logger.info('Se abrirá tu app con el panel de grabación; cada test que pase con Jest se guarda en');
    context.logger.info(`  ${options.recordingsDir || 'src/ng-test-recorder/recordings'}`);
    return tree;
  };
}

function ngAdd(options) {
  const ctx = {};
  return chain([
    addRecordTarget(options, ctx),
    addScript(options, ctx),
    setupJest(options, ctx),
    fixSpecTarget(),
    recordingsReadme(options),
    gitignore(),
    install(options, ctx),
    summary(options, ctx)
  ]);
}

module.exports = { ngAdd };
