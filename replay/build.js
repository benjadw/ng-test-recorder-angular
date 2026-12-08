/*
 * ng-test-recorder · compilación de la app para los tests en Chrome
 * -------------------------------------------------------------------
 * Compila con el target `build` del proyecto (su builder, su webpack, su configuración) en
 * .ngtr/build/. Solo recompila si ha cambiado algún fichero: varios tests comparten el resultado.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { acquire } = require('./lock');

const SKIP = /^(node_modules|dist|tmp|coverage|out-tsc)$/;

/** Huella de los fuentes: ruta, tamaño y fecha de cada fichero del workspace. */
function sourcesHash(root) {
  const h = crypto.createHash('sha1');
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (e.name[0] === '.' || SKIP.test(e.name) || /\.rec\.|\.spec\.ts$|\.md$|\.log$/.test(e.name)) continue;
      const f = path.join(dir, e.name);
      if (e.isDirectory()) walk(f);
      else if (e.isFile()) { const s = fs.statSync(f); h.update(path.relative(root, f) + '|' + s.size + '|' + s.mtimeMs + '\n'); }
    }
  };
  walk(root);
  return h.digest('hex');
}

function cli(root) {
  for (const [pkg, bin] of [['@angular/cli', 'bin/ng.js'], ['nx', 'bin/nx.js']]) {
    try { return path.join(path.dirname(require.resolve(pkg + '/package.json', { paths: [root] })), bin); } catch (e) { /* siguiente */ }
  }
  throw new Error('No se encontró @angular/cli en el proyecto.');
}

function findIndex(dir) {
  const stack = [dir];
  while (stack.length) {
    const d = stack.shift();
    if (fs.existsSync(path.join(d, 'index.html'))) return d;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) stack.push(path.join(d, e.name));
  }
  return null;
}

/** @returns {Promise<string>} carpeta con la app compilada (donde está index.html) */
async function ensureBuild({ root, target }) {
  const name = target.replace(/[^\w.-]+/g, '_');
  const base = path.join(root, '.ngtr', 'build');
  const out = path.join(base, name);
  const stamp = path.join(base, name + '.ok');
  fs.mkdirSync(base, { recursive: true });
  // Jest lanza varios tests a la vez: compila uno y los demás esperan
  const release = await acquire([path.join(base, name + '.pid')]);
  try {
    const hash = sourcesHash(root);
    if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === hash && fs.existsSync(out)) return findIndex(out);
    fs.rmSync(stamp, { force: true });
    const rel = path.relative(root, out).split(path.sep).join('/');
    await new Promise((resolve, reject) => {
      execFile(process.execPath, [cli(root), 'run', target, '--output-path=' + rel, '--output-hashing=none', '--progress=false'],
        { cwd: root, maxBuffer: 64 * 1024 * 1024, windowsHide: true, env: Object.assign({}, process.env, { NG_CLI_ANALYTICS: 'false', FORCE_COLOR: '0' }) },
        (err, stdout, stderr) => (err ? reject(new Error(`La app no compila (ng run ${target}):\n${(stderr + '\n' + stdout).trim().slice(-4000)}`)) : resolve(undefined)));
    });
    const dir = findIndex(out);
    if (!dir) throw new Error(`La compilación de ${target} no generó index.html en ${rel}.`);
    fs.writeFileSync(stamp, hash);
    return dir;
  } finally { release(); }
}

module.exports = { ensureBuild };
