/*
 * ng-test-recorder · análisis estático del proyecto (API de TypeScript del propio proyecto)
 * -----------------------------------------------------------------------------------------
 * Para cada clase decorada (@Component, @Directive, @Pipe, @Injectable, @NgModule) extrae:
 *   · dependencias del constructor (tipo o @Inject(TOKEN), @Optional/@Self/@SkipSelf/@Host);
 *   · TODAS las llamadas a inject(X) del cuerpo de la clase (campos, constructor, métodos);
 *   · providers / imports / declarations / exports / standalone / providedIn del decorador;
 *   · de dónde importa el fichero cada identificador (para resolver tokens y clases a su
 *     fichero real).
 * Lo completa en tiempo de ejecución el registro del build (instancias y valores reales).
 */
'use strict';
const fs = require('fs');
const path = require('path');

function loadTs(root) {
  try { return require(require.resolve('typescript', { paths: [root] })); } catch (e) { return require('typescript'); }
}

const DECOS = ['Component', 'Directive', 'Pipe', 'Injectable', 'NgModule'];

/** Imports con nombre de un fichero: identificador local → { from, imported } */
function importsOf(ts, sf) {
  const out = {};
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !st.importClause) continue;
    const from = st.moduleSpecifier.text;
    const nb = st.importClause.namedBindings;
    if (nb && ts.isNamedImports(nb)) {
      for (const el of nb.elements) out[el.name.text] = { from, imported: (el.propertyName || el.name).text };
    }
    if (st.importClause.name) out[st.importClause.name.text] = { from, imported: 'default' };
  }
  return out;
}

function exprText(ts, sf, e) { return e ? e.getText(sf) : null; }

function decoratorsOf(ts, node) {
  const list = (ts.getDecorators ? ts.getDecorators(node) : node.decorators) || [];
  return list.filter((d) => ts.isCallExpression(d.expression));
}

function analyzeFile(ts, file, root) {
  const text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const imports = importsOf(ts, sf);
  const classes = [];
  const tokens = [];
  const visit = (node) => {
    if (ts.isVariableStatement(node)) {
      for (const d of node.declarationList.declarations) {
        if (d.initializer && ts.isNewExpression(d.initializer) && /InjectionToken$/.test(d.initializer.expression.getText(sf)) && ts.isIdentifier(d.name)) {
          tokens.push({ name: d.name.text, exported: !!(node.modifiers || []).find((m) => m.kind === ts.SyntaxKind.ExportKeyword) });
        }
      }
    }
    if (ts.isClassDeclaration(node) && node.name) {
      const decos = decoratorsOf(ts, node).map((d) => ({ name: d.expression.expression.getText(sf), arg: d.expression.arguments[0] }))
        .filter((d) => DECOS.indexOf(d.name) >= 0);
      if (decos.length) {
        const deco = decos[0];
        const meta = {};
        if (deco.arg && ts.isObjectLiteralExpression(deco.arg)) {
          for (const p of deco.arg.properties) {
            if (!ts.isPropertyAssignment(p)) continue;
            const k = p.name.getText(sf);
            if (['selector', 'providedIn', 'standalone', 'name'].indexOf(k) >= 0) meta[k] = exprText(ts, sf, p.initializer).replace(/^['"`]|['"`]$/g, '');
            if (['providers', 'viewProviders', 'imports', 'declarations', 'exports', 'bootstrap'].indexOf(k) >= 0) {
              meta[k] = ts.isArrayLiteralExpression(p.initializer) ? p.initializer.elements.map((e) => exprText(ts, sf, e)) : [exprText(ts, sf, p.initializer)];
            }
          }
        }
        const deps = [];
        const injects = [];
        for (const m of node.members) {
          if (ts.isConstructorDeclaration(m)) {
            for (const prm of m.parameters) {
              const pd = decoratorsOf(ts, prm).map((d) => ({ n: d.expression.expression.getText(sf), a: d.expression.arguments[0] }));
              const inj = pd.find((d) => d.n === 'Inject');
              deps.push({
                name: prm.name.getText(sf),
                token: inj ? exprText(ts, sf, inj.a) : prm.type ? prm.type.getText(sf).replace(/<.*$/, '') : null,
                flags: pd.filter((d) => d.n !== 'Inject').map((d) => d.n),
                stored: !!(prm.modifiers || []).find((x) => [ts.SyntaxKind.PrivateKeyword, ts.SyntaxKind.PublicKeyword, ts.SyntaxKind.ProtectedKeyword, ts.SyntaxKind.ReadonlyKeyword].indexOf(x.kind) >= 0)
              });
            }
          }
        }
        const findInject = (n) => {
          if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'inject' && imports.inject && imports.inject.from === '@angular/core') {
            injects.push({ token: exprText(ts, sf, n.arguments[0]), options: exprText(ts, sf, n.arguments[1]) });
          }
          ts.forEachChild(n, findInject);
        };
        ts.forEachChild(node, findInject);
        classes.push({ name: node.name.text, kind: deco.name, meta, deps, injects, exported: !!(node.modifiers || []).find((m) => m.kind === ts.SyntaxKind.ExportKeyword) });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return { file: './' + path.relative(root, file).split(path.sep).join('/'), imports, classes, tokens };
}

/** Resuelve un especificador relativo de un fichero del proyecto a «./src/…ts». */
function resolveRelative(fromFile, spec, root) {
  if (!spec.startsWith('.')) return null;
  const base = path.resolve(path.dirname(fromFile), spec);
  for (const c of [base + '.ts', base + '.tsx', path.join(base, 'index.ts'), base]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return './' + path.relative(root, c).split(path.sep).join('/');
  }
  return null;
}

/**
 * Completa los tokens grabados en modo componente con el fichero donde se declaran
 * (`tokenSrc`), siguiendo el import del fichero de la clase que los inyecta.
 */
function tokenImports(cm, root) {
  const ts = loadTs(root);
  for (const k of cm.tokens || []) {
    if (k.tokenSrc || !k.src || !k.name || k.src.indexOf('./node_modules/') === 0) continue;
    const file = path.resolve(root, k.src);
    if (!fs.existsSync(file)) continue;
    const a = analyzeFile(ts, file, root);
    if (a.tokens.find((t) => t.name === k.name && t.exported)) { k.tokenSrc = k.src; continue; }
    const imp = a.imports[k.name];
    if (!imp) continue;
    if (imp.from.startsWith('.')) {
      const r = resolveRelative(file, imp.from, root);
      if (r) { k.tokenSrc = r; if (imp.imported !== k.name) k.importedAs = imp.imported; }
    } else {
      k.tokenPkg = imp.from;
    }
  }
}

/** Analiza todos los .ts del proyecto (sin specs ni node_modules). */
function analyzeProject(root, srcDirs) {
  const ts = loadTs(root);
  const files = [];
  const stack = (srcDirs || ['src']).map((d) => path.resolve(root, d)).filter((d) => fs.existsSync(d));
  while (stack.length) {
    const d = stack.pop();
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, ent.name);
      if (ent.isDirectory()) { if (ent.name !== 'node_modules' && ent.name[0] !== '.') stack.push(f); continue; }
      if (/\.ts$/.test(ent.name) && !/\.(spec|d)\.ts$/.test(ent.name) && !/\.rec\./.test(ent.name)) files.push(f);
    }
  }
  return files.map((f) => analyzeFile(ts, f, root));
}

module.exports = { analyzeProject, analyzeFile, tokenImports, resolveRelative };
