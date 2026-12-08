/* ng-test-recorder · turnos entre procesos (cada test de Chrome corre en el suyo) */
'use strict';
const fs = require('fs');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

/** Intenta quedarse con el fichero. Si su dueño ya no existe (Ctrl+C, caída), lo retira. */
function tryLock(file) {
  try { fs.writeFileSync(file, String(process.pid), { flag: 'wx' }); return true; } catch (e) {
    if (e.code !== 'EEXIST' && e.code !== 'EPERM' && e.code !== 'EBUSY') throw e;
  }
  try {
    const pid = Number(fs.readFileSync(file, 'utf8'));
    // vacío: lo están escribiendo ahora mismo
    if (pid ? !alive(pid) : Date.now() - fs.statSync(file).mtimeMs > 5000) fs.rmSync(file, { force: true });
  } catch (e) { /* lo acaban de soltar */ }
  return false;
}

/** Espera a que quede libre uno de los ficheros. @returns {Promise<() => void>} para soltarlo */
async function acquire(files) {
  for (;;) {
    for (const f of files) if (tryLock(f)) return () => { try { fs.rmSync(f, { force: true }); } catch (e) { /* noop */ } };
    await sleep(150 + Math.random() * 100);
  }
}

module.exports = { acquire };
