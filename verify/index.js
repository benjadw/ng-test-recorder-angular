/*
 * ng-test-recorder · bucle grabar → generar → ejecutar con Jest → guardar solo si pasa
 * ------------------------------------------------------------------------------------
 *  1. Escribe <carpeta de grabaciones>/<nombre>.rec.json y <nombre>.rec.spec.ts.
 *  2. Ejecuta ESE test con el Jest del proyecto (su jest.config, su preset).
 *  3. Si pasa, se queda. Si no, el spec se renombra a .rec.failed.ts (ni Jest ni tsc lo
 *     recogen) y el panel muestra el informe; el usuario decide: volver a comprobar,
 *     guardarlo como pendiente (.rec.pending.ts) o descartarlo (va a .ngtr/discarded/).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const createCore = require('../browser/shared/core.js');
const { generateSpec, generateChromeSpec, slug } = require('../generate/spec');
const { tokenImports } = require('../analysis/project');
const { snapshotWarnings } = require('../host/snapshot');

const core = createCore();
const stripAnsi = (s) => String(s || '').replace(/\u001b\[[0-9;]*m/g, '');

function rel(root, p) { return path.relative(root, p).split(path.sep).join('/'); }

/** Ejecuta un spec con el Jest del proyecto. → { passed, duration, report } */
function runJest({ workspaceRoot, specFile, jestConfig, log, timeoutMs }) {
  let jestBin;
  try { jestBin = require.resolve('jest/bin/jest', { paths: [workspaceRoot] }); } catch (e) {
    return Promise.resolve({ passed: false, error: true, report: 'No se encontró Jest en el proyecto (npm i -D jest jest-preset-angular).' });
  }
  const outFile = path.join(workspaceRoot, '.ngtr', 'jest-result.json');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  try { fs.rmSync(outFile, { force: true }); } catch (e) { /* noop */ }
  const args = [jestBin, '--runTestsByPath', specFile, '--json', '--outputFile', outFile, '--colors=false', '--ci'];
  if (jestConfig) args.push('--config', path.resolve(workspaceRoot, jestConfig));
  const t0 = Date.now();
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd: workspaceRoot, env: Object.assign({}, process.env, { FORCE_COLOR: '0' }), stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => { try { child.kill(); } catch (e) { /* noop */ } }, timeoutMs || 10 * 60 * 1000);
    child.on('close', (code) => {
      clearTimeout(timer);
      const duration = Date.now() - t0;
      let json = null;
      try { json = JSON.parse(fs.readFileSync(outFile, 'utf8')); } catch (e) { /* sin resultado */ }
      if (!json) {
        resolve({ passed: false, error: true, duration, report: stripAnsi(out).slice(-20000) || `Jest terminó con código ${code}` });
        return;
      }
      const passed = json.numFailedTests === 0 && json.numFailedTestSuites === 0 && json.numPassedTests > 0;
      const parts = [];
      for (const tr of json.testResults || []) {
        for (const a of tr.assertionResults || []) for (const m of a.failureMessages || []) parts.push(stripAnsi(m));
        if (!parts.length && tr.message) parts.push(stripAnsi(tr.message));
      }
      const report = parts.join('\n\n')
        // la pila de llamadas del motor no le dice nada al usuario
        .split('\n').filter((l) => !/^\s+at /.test(l)).join('\n').trim();
      if (log) log(passed ? `✓ Jest: el test pasa (${(duration / 1000).toFixed(1)} s)` : '✗ Jest: el test NO pasa');
      resolve({ passed, duration, report: passed ? '' : report || stripAnsi(out).slice(-20000) });
    });
  });
}

class Verifier {
  /**
   * @param {object} o { workspaceRoot, recordingsDir (relativa), project, buildConfiguration,
   *   jestConfig, script, pkgImports: () => Promise<object>, remotes, log }
   */
  constructor(o) { Object.assign(this, o); }

  uniqueBase(dir, base) {
    let b = base;
    for (let i = 2; fs.existsSync(path.join(dir, b + '.rec.json')) || fs.existsSync(path.join(dir, b + '.rec.spec.ts')); i++) b = base + '-' + i;
    return b;
  }

  async verify(json, meta) {
    const rec = JSON.parse(json);
    let code = null;
    try { code = this.code && await this.code(); } catch (e) { /* sin él, el test en Chrome dirá qué falta */ }
    if (meta && meta.name) rec.name = meta.name;
    if (meta && meta.description) rec.description = meta.description;
    const folder = String((meta && meta.folder) || '').replace(/\\/g, '/').split('/').filter((x) => x.trim()).map(slug).join('/');
    const dir = path.resolve(this.workspaceRoot, this.recordingsDir, folder);
    fs.mkdirSync(dir, { recursive: true });
    const base = this.uniqueBase(dir, slug(rec.name));
    const jsonFile = path.join(dir, base + '.rec.json');
    const specFile = path.join(dir, base + '.rec.spec.ts');
    let pkgImports = {};
    try { pkgImports = (this.pkgImports && await this.pkgImports()) || {}; } catch (e) { /* noop */ }
    // tokens: dónde está declarado cada uno (para importarlo en el spec)
    if (rec.component) {
      try { tokenImports(rec.component, this.workspaceRoot); } catch (e) { /* noop */ }
    }
    // foto del estado tomada por CDP al pulsar «Grabar» (IndexedDB, Cache Storage, cookies HttpOnly…)
    const snap = this.snapshot && this.snapshot();
    if (snap) {
      rec.initialState = rec.initialState || {};
      rec.initialState.snapshot = snap;
      rec.warnings = (Array.isArray(rec.warnings) ? rec.warnings : []).concat(snapshotWarnings(snap));
    }
    fs.writeFileSync(jsonFile, core.formatRecording(rec));
    const ctx = {
      specDir: dir, workspaceRoot: this.workspaceRoot, jsonFile, project: this.project,
      buildConfiguration: this.buildConfiguration, buildTarget: this.buildTarget, pkgImports, script: this.script, remotes: this.remotes
    };
    fs.writeFileSync(specFile, generateSpec(rec, ctx));
    const codeFile = path.join(dir, base + '.rec.code.gz');
    const chrome = this.buildTarget ? { spec: generateChromeSpec(rec, ctx), code, codeFile } : null;
    const warnings = Array.isArray(rec.warnings) ? rec.warnings.slice() : [];
    this.log(`Test generado: ${rel(this.workspaceRoot, specFile)} — comprobándolo con Jest…`);
    // lo que pasa dentro de un microfrontend solo se puede comprobar ejecutando su código
    const inside = (rec.expectations || []).some((e) => e.remote);
    if ((inside || this.chrome) && chrome) return this.checkInChrome({ specFile, jsonFile, warnings }, chrome);
    const res = await this.check({ specFile, jsonFile, warnings });
    if (res.status === 'passed' || !chrome) return res;
    this.log('En jsdom no se puede reproducir: se prueba en Chrome de verdad…');
    const real = await this.checkInChrome({ specFile, jsonFile, warnings }, chrome, res);
    return real;
  }

  /** El mismo test, pero en Chrome. Si tampoco pasa, el informe lleva los dos motivos. */
  async checkInChrome(v, chrome, jsdom) {
    if (jsdom && jsdom.failedFile) fs.rmSync(jsdom.failedFile, { force: true });
    fs.writeFileSync(v.specFile, chrome.spec);
    if (chrome.code) fs.writeFileSync(chrome.codeFile, chrome.code);
    const res = await this.check(Object.assign({}, v, { codeFile: chrome.codeFile }));
    res.chrome = true;
    if (res.status === 'passed') res.files.push(rel(this.workspaceRoot, chrome.codeFile));
    else if (jsdom) res.report = (res.report || res.message || '') + '\n\n── En jsdom (primer intento) ──\n' + (jsdom.report || jsdom.message || '');
    return res;
  }

  async check(v) {
    const specFile = v.specFile;
    const res = await runJest({ workspaceRoot: this.workspaceRoot, specFile, jestConfig: this.jestConfig, log: this.log });
    const files = [rel(this.workspaceRoot, specFile), rel(this.workspaceRoot, v.jsonFile)];
    const command = `npx jest ${rel(this.workspaceRoot, specFile)}`;
    if (res.passed) {
      this.log(`✓ Guardado: ${files.join(' + ')}`);
      return { status: 'passed', specFile, jsonFile: v.jsonFile, files, duration: res.duration, command, warnings: v.warnings };
    }
    const failedFile = specFile.replace(/\.rec\.spec\.ts$/, '.rec.failed.ts');
    try { fs.renameSync(specFile, failedFile); } catch (e) { /* noop */ }
    this.log(`✗ No se guarda (el test no pasa). Informe:\n${res.report}`);
    return {
      status: res.error ? 'error' : 'failed', message: res.error ? res.report.slice(0, 400) : undefined,
      specFile, failedFile, jsonFile: v.jsonFile, codeFile: v.codeFile, files: [rel(this.workspaceRoot, failedFile), files[1]],
      duration: res.duration, report: res.report, warnings: v.warnings
    };
  }

  async retry(v) {
    if (v.failedFile && fs.existsSync(v.failedFile)) fs.renameSync(v.failedFile, v.specFile);
    return this.check(v);
  }

  async action(name, v) {
    if (name === 'keepPending') {
      const pending = v.specFile.replace(/\.rec\.spec\.ts$/, '.rec.pending.ts');
      if (v.failedFile && fs.existsSync(v.failedFile)) fs.renameSync(v.failedFile, pending);
      return { status: 'pending', files: [rel(this.workspaceRoot, pending), rel(this.workspaceRoot, v.jsonFile)] };
    }
    if (name === 'discard') {
      const to = path.join(this.workspaceRoot, '.ngtr', 'discarded', Date.now().toString(36));
      fs.mkdirSync(to, { recursive: true });
      for (const f of [v.failedFile, v.specFile, v.jsonFile, v.codeFile]) {
        if (f && fs.existsSync(f)) fs.renameSync(f, path.join(to, path.basename(f)));
      }
      this.log(`Grabación descartada (copia en ${rel(this.workspaceRoot, to)}).`);
      return { status: 'discarded', files: [] };
    }
    return {};
  }
}

module.exports = { Verifier, runJest };
