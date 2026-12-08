/*
 * ng-test-recorder · generador del test
 * --------------------------------------
 * Por cada grabación se escriben dos ficheros juntos:
 *   <nombre>.rec.json     los datos grabados (formato compacto v3: red, línea de tiempo, huellas…)
 *   <nombre>.rec.spec.ts  un test de Jest legible que importa, con su ruta real, las clases que
 *                         intervienen (TypeScript comprueba que existen) y llama al motor
 *                         `ng-test-recorder/testing`.
 */
'use strict';
const path = require('path');

function slug(s) {
  const out = String(s || 'test').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  return out || 'test';
}

function posix(p) { return p.split(path.sep).join('/'); }

/** Especificador de import, desde la carpeta del spec, de un módulo grabado («./src/…» o «./node_modules/…»). */
function importSpec(src, specDir, workspaceRoot, pkgImports) {
  if (!src) return null;
  if (src.indexOf('./node_modules/') === 0) {
    if (pkgImports && pkgImports[src]) return pkgImports[src];
    const rest = src.slice('./node_modules/'.length).split('/');
    return rest[0].charAt(0) === '@' ? rest[0] + '/' + rest[1] : rest[0];
  }
  const abs = path.resolve(workspaceRoot, src).replace(/\.(ts|tsx|mjs|js)$/, '');
  let rel = posix(path.relative(specDir, abs));
  if (!rel.startsWith('.')) rel = './' + rel;
  return rel;
}

const jsStr = (s) => JSON.stringify(String(s));
const isIdent = (s) => /^[A-Za-z_$][\w$]*$/.test(s);

/** Comentario de cabecera: qué se grabó y qué es real o doble en el test. */
function describeRecording(rec, ctx) {
  const lines = [];
  lines.push(`Test generado por ng-test-recorder a partir de una grabación real.`);
  lines.push(`Nombre: ${rec.name}`);
  if (rec.description) lines.push(`Descripción: ${rec.description}`);
  lines.push(`Grabado: ${new Date().toISOString().slice(0, 19).replace('T', ' ')} en ${rec.app && rec.app.url}`);
  lines.push(`Servido con: ng serve (${ctx.project}, configuración «${ctx.buildConfiguration || 'por defecto'}»)`);
  const n = (k) => (Array.isArray(rec[k]) ? rec[k].length : 0);
  lines.push(`Contenido: ${n('timeline')} eventos, ${n('network')} peticiones, ${n('timers')} temporizadores, ${n('expectations')} comprobaciones.`);
  const cm = rec.component;
  if (cm) {
    lines.push('');
    lines.push(`MODO COMPONENTE: se monta solo ${cm.name}${cm.module ? ` (declarado en ${cm.module.name})` : cm.standalone ? ' (standalone)' : ''} con TestBed.`);
    const svcs = Object.keys(cm.services || {}).map((k) => cm.services[k].cls);
    const uniq = Array.from(new Set(svcs));
    if (uniq.length) lines.push(`Dobles (responden con lo grabado): ${uniq.join(', ')}.`);
    if ((cm.tokens || []).length) lines.push(`Tokens con el valor grabado: ${(cm.tokens || []).map((t) => t.name || t.desc).join(', ')}.`);
  } else {
    lines.push('');
    lines.push(`MODO APLICACIÓN: se arranca la app completa (main.ts) en jsdom sobre un reloj virtual.`);
  }
  const remotes = ((rec.app && rec.app.remoteTags) || []);
  if (remotes.length) {
    const by = {};
    remotes.forEach((r) => { (by[r.remote] = by[r.remote] || []).push('<' + r.tag + '>'); });
    lines.push(`Microfrontends simulados en su frontera: ${Object.keys(by).map((k) => `${k} (${by[k].join(', ')})`).join('; ')}.`);
  }
  lines.push('');
  lines.push(`Se puede leer y retocar. Para regenerarlo, vuelve a grabar con «npm run ${ctx.script || 'test:record'}».`);
  return lines;
}

/**
 * Clases que el spec importa explícitamente (componente, módulo, servicios de la frontera y
 * tokens en modo componente). Devuelve [{ key, name, spec }] sin duplicados.
 */
function classImports(rec, ctx) {
  const cm = rec.component;
  if (!cm) return [];
  const out = [];
  const seen = new Set();
  const add = (name, src, remote, keyName) => {
    if (!name || !src || remote || !isIdent(name)) return;
    const spec = importSpec(src, ctx.specDir, ctx.workspaceRoot, ctx.pkgImports);
    if (!spec) return;
    const key = src + '#' + (keyName || name);
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ key, name, spec });
  };
  add(cm.name, cm.src, cm.remote);
  if (cm.module) add(cm.module.name, cm.module.src, cm.module.remote);
  Object.keys(cm.services || {}).forEach((k) => add(cm.services[k].cls, cm.services[k].src, cm.services[k].remote));
  (cm.tokens || []).forEach((t) => add(t.importedAs || t.name, t.tokenSrc || null, null, t.name));
  return out;
}

/**
 * @param {object} rec grabación (objeto, ya con nombre y descripción)
 * @param {object} ctx { specDir, workspaceRoot, jsonFile, project, buildConfiguration, pkgImports, script, remotes }
 */
function generateSpec(rec, ctx) {
  const url = (rec.app && rec.app.origin ? rec.app.origin.replace(/\/+$/, '') : 'http://localhost') + '/';
  const imports = classImports(rec, ctx);
  const header = describeRecording(rec, ctx).map((l) => (l ? ' * ' + l : ' *')).join('\n');
  const opts = [];
  opts.push(`dir: __dirname`);
  opts.push(`project: ${jsStr(ctx.project)}`);
  opts.push(`// configuración de build con la que se sirvió la app al grabar\n    buildConfiguration: ${ctx.buildConfiguration ? jsStr(ctx.buildConfiguration) : 'null'}`);
  opts.push(`// async/await nativo rompería zone.js (tsconfig.spec necesita "target": "ES2016")\n    nativeAsync: (async () => 0).constructor.name === 'AsyncFunction'`);
  if (imports.length) {
    const lines = imports.map((i) => `      ${jsStr(i.key)}: (require(${jsStr(i.spec)}) as typeof import(${jsStr(i.spec)})).${i.name},`);
    opts.push(`// clases reales del proyecto (TypeScript comprueba la ruta y el export)\n    classes: () => ({\n${lines.join('\n')}\n    })`);
  }
  if (ctx.remotes && Object.keys(ctx.remotes).length) opts.push(`config: { remotes: ${JSON.stringify(ctx.remotes)} }`);
  const jsonRel = './' + path.basename(ctx.jsonFile);
  return `/**
 * @jest-environment-options {"url": ${JSON.stringify(url)}}
 */
/*
${header}
 */
import { playRecording } from 'ng-test-recorder/testing';

// así no hace falta @types/node en el tsconfig de Jest
declare const require: any;
declare const __dirname: string;

describe('ng-test-recorder', () => {
  it(${jsStr(rec.name)}, () => playRecording(require(${jsStr(jsonRel)}), {
    ${opts.join(',\n    ')}
  }), ${Number(ctx.timeout) || 180000});
});
`;
}

/** Test que se reproduce en Chrome real (cuando jsdom no basta). */
function generateChromeSpec(rec, ctx) {
  const header = describeRecording(rec, ctx).filter((l) => !/^(MODO|Dobles|Tokens|Microfrontends)/.test(l)).map((l) => (l ? ' * ' + l : ' *')).join('\n');
  const base = './' + path.basename(ctx.jsonFile, '.json');
  return `/*
${header}
 *
 * EN CHROME: esta app necesita un navegador de verdad, así que el test compila el proyecto
 * (${ctx.buildTarget}) y reproduce la grabación en Chrome sin ventana. No usa la red: el código de
 * los microfrontends está en ${path.basename(base)}.code.gz.
 */
import { playInChrome } from 'ng-test-recorder/testing';

declare const __dirname: string;

describe('ng-test-recorder', () => {
  it(${jsStr(rec.name)}, () => playInChrome({ json: ${jsStr(base + '.json')}, code: ${jsStr(base + '.code.gz')} }, {
    dir: __dirname,
    target: ${jsStr(ctx.buildTarget)}
  }), 900000);
});
`;
}

module.exports = { generateChromeSpec, generateSpec, slug, importSpec, classImports };
