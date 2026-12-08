/*
 * ng-test-recorder · interfaz de instrumentación del build
 * ---------------------------------------------------------
 * Una BuildInstrumentation sabe enganchar el sistema de build del proyecto para que, en el
 * navegador, window.__ngtrReg diga de qué fichero y export es cada valor (ver webpack.js).
 *
 *   interface BuildInstrumentation {
 *     name: string;
 *     supports(builderName: string): boolean;     // p. ej. '@angular-devkit/build-angular:dev-server'
 *     transforms(ctx: { workspaceRoot: string }): object;  // lo que se pasa al builder de Angular
 *   }
 *
 * Hoy: webpack (Angular 15). Para esbuild (Angular 17+) se añadirá otra implementación con un
 * plugin onLoad/onEnd que produzca el mismo registro.
 */
'use strict';
const { webpackInstrumentation } = require('./webpack');

const ALL = [webpackInstrumentation];

function instrumentationFor(builderName) {
  const found = ALL.find((i) => i.supports(builderName));
  if (!found) {
    throw new Error(`ng-test-recorder: el builder «${builderName}» no está soportado todavía. ` +
      'Soportados: @angular-devkit/build-angular:dev-server (webpack).');
  }
  return found;
}

module.exports = { instrumentationFor, ALL };
