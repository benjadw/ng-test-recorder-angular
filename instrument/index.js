/*
 * ng-test-recorder · instrumentación del build
 * ---------------------------------------------------------
 * Funciona con CUALQUIER builder de Angular 15 basado en webpack: el estándar, ngx-build-plus,
 * @angular-builders/custom-webpack, los de Nx… Cada uno construye su configuración a su manera,
 * pero todos acaban llamando a `compiler.watch()` de webpack dentro de este mismo proceso: ahí se
 * añade el plugin (webpack.js), sin tocar la configuración del usuario.
 */
'use strict';
const path = require('path');
const { NgtrWebpackPlugin } = require('./webpack');

const norm = (p) => String(p || '').split(path.sep).join('/').toLowerCase();

/** Copias de webpack que puede usar el proyecto (la de build-angular, la de la raíz, la del builder). */
function webpackCopies(root, builderName) {
  const from = [root];
  for (const pkg of ['@angular-devkit/build-angular', '@angular-devkit/build-webpack', String(builderName || '').split(':')[0]]) {
    try { from.push(path.dirname(require.resolve(pkg + '/package.json', { paths: [root] }))); } catch (e) { /* no está */ }
  }
  const copies = new Set();
  for (const dir of from) { try { copies.add(require(require.resolve('webpack', { paths: [dir] }))); } catch (e) { /* no está */ } }
  return Array.from(copies);
}

/**
 * Prepara webpack para instrumentar la app que se va a servir.
 * @param {{ root: string, builderName: string, main: string|null }} o `main`: su main.ts. Un
 *   builder puede compilar también los remotos en este proceso (Nx): esos no se instrumentan.
 * @returns {{ applied: boolean, assets: Set<string> }} estado que se va rellenando al compilar
 */
function instrumentWebpack(o) {
  const state = { applied: false, assets: new Set() };
  const main = o.main && norm(path.resolve(o.root, o.main));
  const isApp = (compiler) => {
    if (!main) return true;
    let entry = compiler.options.entry;
    try { entry = norm(JSON.stringify(entry)).replace(/\/\/+/g, '/').replace(/\\+/g, '/'); } catch (e) { return true; }
    return typeof compiler.options.entry === 'function' || entry.indexOf(main) >= 0 || entry.indexOf(norm(o.main)) >= 0;
  };
  for (const webpack of webpackCopies(o.root, o.builderName)) {
    const P = webpack.Compiler && webpack.Compiler.prototype;
    if (!P || P.__ngtrWatch) continue;
    const watch = P.watch;
    Object.defineProperty(P, '__ngtrWatch', { value: true });
    P.watch = function () {
      if (!this.__ngtr && isApp(this)) {
        this.__ngtr = true;
        state.applied = true;
        new NgtrWebpackPlugin({ root: o.root, assets: state.assets }).apply(this);
      }
      return watch.apply(this, arguments);
    };
  }
  return state;
}

module.exports = { instrumentWebpack };
