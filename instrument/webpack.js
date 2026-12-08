/*
 * ng-test-recorder · instrumentación del build con webpack (Angular 15)
 * ---------------------------------------------------------------------
 * No transforma el código de la app. Añade al runtime de webpack un módulo propio que usa el
 * gancho `__webpack_require__.i` (interceptModuleExecution, el mismo de HMR) para saber, en
 * el navegador:
 *   · qué módulo se está ejecutando en cada instante (las definiciones de Angular — ɵcmp,
 *     ɵprov… — se asignan mientras se ejecuta el módulo que declara la clase);
 *   · qué exporta cada módulo al terminar (cualquier valor: clases, tokens, objetos).
 * Para cada id de módulo se conoce su fichero, su paquete y el especificador con el que la
 * app lo importa (p. ej. «primeng/dropdown»). Todo queda en window.__ngtrReg.
 *
 * El código de un microfrontend corre con OTRO runtime de webpack: no pasa por aquí, y eso
 * es justo lo que define la frontera.
 */
'use strict';
const path = require('path');

const NAME = 'NgtrWebpackPlugin';

/** Ruta en el formato de las grabaciones: «./src/app/x.ts», «./node_modules/pkg/…». */
function relSrc(root, resource) {
  const rel = path.relative(root, resource).split(path.sep).join('/');
  return rel.startsWith('.') ? rel : './' + rel;
}

function moduleInfo(compilation, module, root) {
  const resource = module.resource || (module.rootModule && module.rootModule.resource);
  if (!resource) return null;
  const file = resource.split('?')[0];
  const info = { f: relSrc(root, file) };
  const rd = module.resourceResolveData;
  const pkg = rd && rd.descriptionFileData && rd.descriptionFileData.name;
  if (pkg && /[\\/]node_modules[\\/]/.test(file)) {
    info.p = pkg;
    // especificador con el que la app lo importa (entradas secundarias: «primeng/dropdown»)
    let imp = null;
    try {
      for (const c of compilation.moduleGraph.getIncomingConnections(module)) {
        const req = c.dependency && c.dependency.request;
        if (req && !req.startsWith('.') && !path.isAbsolute(req) && (req === pkg || req.startsWith(pkg + '/'))) { imp = req; break; }
      }
    } catch (e) { /* noop */ }
    if (imp) info.i = imp;
  }
  return info;
}

class NgtrWebpackPlugin {
  /** @param {{ root: string }} options raíz del workspace (rutas relativas a ella) */
  constructor(options) {
    this.root = options.root;
  }

  apply(compiler) {
    const { RuntimeModule, RuntimeGlobals, Template } = compiler.webpack;
    const root = this.root;

    class NgtrRuntimeModule extends RuntimeModule {
      constructor() {
        super('ng-test-recorder registry', RuntimeModule.STAGE_ATTACH);
        this.fullHash = true; // se regenera en cada compilación (mapa de módulos al día)
      }
      generate() {
        const compilation = this.compilation;
        const mods = {};
        for (const m of compilation.modules) {
          const id = compilation.chunkGraph.getModuleId(m);
          if (id == null) continue;
          const info = moduleInfo(compilation, m, root);
          if (info) mods[id] = info;
        }
        return Template.asString([
          `var reg = window.__ngtrReg || (window.__ngtrReg = {});`,
          `reg.mods = reg.mods || {}; reg.stack = reg.stack || []; reg.byVal = reg.byVal || new WeakMap(); reg.listeners = reg.listeners || []; reg.wraps = reg.wraps || {}; reg.ex = reg.ex || {};`,
          `reg.build = ${JSON.stringify({ tool: 'webpack' })};`,
          `var newMods = ${JSON.stringify(mods)};`,
          `for (var k in newMods) reg.mods[k] = newMods[k];`,
          `reg.current = function () { var id = reg.stack[reg.stack.length - 1]; return id == null ? null : (reg.mods[id] || { f: String(id) }); };`,
          `reg.of = function (v) { return (v && (typeof v === 'object' || typeof v === 'function')) ? reg.byVal.get(v) || null : null; };`,
          `reg.on = function (fn) { reg.listeners.push(fn); };`,
          // exports envueltos (p. ej. inject/ɵɵdirectiveInject de @angular/core para el grabador):
          // reg.wraps[paquete][export] = function (original) { return envuelta; }
          `var origD = ${RuntimeGlobals.definePropertyGetters};`,
          `if (origD && !origD.__ngtr) {`,
          Template.indent([
            `var newD = function (exports, def) {`,
            Template.indent([
              `var id = reg.stack[reg.stack.length - 1];`,
              `var info = id == null ? null : reg.mods[id];`,
              `var w = info && info.p && reg.wraps[info.p];`,
              `if (w) {`,
              Template.indent([
                `var d2 = {};`,
                `for (var k in def) d2[k] = def[k];`,
                `Object.keys(w).forEach(function (k) {`,
                Template.indent([
                  `var g = d2[k]; if (typeof g !== 'function') return;`,
                  `var cache = null;`,
                  `d2[k] = function () { var v = g(); if (typeof v !== 'function') return v; if (!cache || cache.o !== v) { var wv; try { wv = w[k](v); } catch (e) { wv = v; } cache = { o: v, w: wv || v }; } return cache.w; };`
                ]),
                `});`,
                `def = d2;`
              ]),
              `}`,
              `return origD(exports, def);`
            ]),
            `};`,
            `newD.__ngtr = true;`,
            `${RuntimeGlobals.definePropertyGetters} = newD;`
          ]),
          `}`,
          `${RuntimeGlobals.interceptModuleExecution}.push(function (o) {`,
          Template.indent([
            `var f = o.factory;`,
            `o.factory = function (module) {`,
            Template.indent([
              `reg.stack.push(o.id);`,
              `try { return f.apply(this, arguments); } finally {`,
              Template.indent([
                `reg.stack.pop();`,
                `var info = reg.mods[o.id];`,
                `if (info) {`,
                Template.indent([
                  `var ex = module.exports;`,
                  `reg.ex[info.f] = ex;`,
                  `if (ex && typeof ex === 'object') {`,
                  Template.indent([
                    `var keys = []; try { keys = Object.keys(ex); } catch (e) {}`,
                    `for (var i = 0; i < keys.length; i++) {`,
                    Template.indent([
                      `var v; try { v = ex[keys[i]]; } catch (e) { continue; }`,
                      `if (v && (typeof v === 'object' || typeof v === 'function') && !reg.byVal.has(v)) reg.byVal.set(v, { src: info.f, exp: keys[i], pkg: info.p, imp: info.i });`
                    ]),
                    `}`,
                    `for (var j = 0; j < reg.listeners.length; j++) { try { reg.listeners[j](ex, info); } catch (e) {} }`
                  ]),
                  `}`
                ]),
                `}`
              ]),
              `}`
            ]),
            `};`
          ]),
          `});`
        ]);
      }
    }

    compiler.hooks.thisCompilation.tap(NAME, (compilation) => {
      compilation.hooks.additionalTreeRuntimeRequirements.tap(NAME, (chunk, set) => {
        set.add(RuntimeGlobals.interceptModuleExecution);
        set.add(RuntimeGlobals.definePropertyGetters);
        compilation.addRuntimeModule(chunk, new NgtrRuntimeModule());
      });
    });
  }
}

/** Implementación webpack de la interfaz BuildInstrumentation (ver index.js). */
const webpackInstrumentation = {
  name: 'webpack',
  supports(builderName) {
    return /@angular-devkit\/build-angular:(dev-server|browser)$/.test(builderName);
  },
  /** Transformación para `serveWebpackBrowser(options, context, { webpackConfiguration })`. */
  transforms(ctx) {
    return {
      webpackConfiguration: (config) => {
        config.plugins = (config.plugins || []).concat(new NgtrWebpackPlugin({ root: ctx.workspaceRoot }));
        return config;
      }
    };
  }
};

module.exports = { NgtrWebpackPlugin, webpackInstrumentation };
