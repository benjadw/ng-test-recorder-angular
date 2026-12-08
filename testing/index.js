"use strict";
// @ts-nocheck
/* eslint-disable */
/* ============================================================================
 * ng-test-recorder/testing · motor de reproducción de tests grabados (Jest + Angular 15)
 * ----------------------------------------------------------------------------
 * GENERADO por tools/make-engine.js a partir del lanzador de la extensión: no editar a mano
 * (los cambios van a tools/launcher.src.ts o a tools/engine-*.ts).
 *
 * Lo usan los tests generados (*.rec.spec.ts):
 *
 *   import { playRecording } from 'ng-test-recorder/testing';
 *   it('…', () => playRecording(require('./x.rec.json'), { dir: SPEC_DIR, … }));
 *
 * Por cada grabación arranca la aplicación Angular COMPLETA (o, en modo componente, monta solo
 * el componente con TestBed y dobles de su frontera) dentro de jsdom y reproduce exactamente lo
 * que ocurrió en el navegador, sobre un reloj virtual (zone.js / FakeAsyncTestZoneSpec):
 *   · red simulada (XHR, fetch, WebSocket, EventSource) con lo grabado, en su instante;
 *   · estado inicial: URL, localStorage, sessionStorage, cookies, ventana, idioma, zona…;
 *   · iframes virtualizados, Math.random, crypto, observers, layout…;
 *   · microfrontends: sus web components se definen como dobles en el instante grabado.
 * Antes de cada interacción compara una huella del DOM con la grabada: si algo diverge, el
 * test FALLA indicando el paso exacto.
 * ========================================================================== */
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.playInChrome = exports.DEFAULTS = exports.playRecording = void 0;
const DEFAULT_CONFIG = {
    /** Carpeta (relativa a este fichero) donde están los .json grabados. */
    recordingsDir: 'recordings',
    /** Proyecto de angular.json a arrancar (null = autodetección). */
    project: null,
    /** Configuración de build usada al grabar (null = la que usa `ng serve` por defecto). */
    buildConfiguration: null,
    /** Ruta a main.ts si no se puede deducir de angular.json (null = automático). */
    mainFile: null,
    /** Comparación de la huella del DOM antes de cada interacción: 'strict' | 'warn' | 'off'. */
    checkpoints: 'strict',
    /** Petición que no estaba en la grabación: 'fail' | 'warn'. */
    unmatchedRequests: 'fail',
    /** Error de consola nuevo (que no ocurrió al grabar): 'fail' | 'warn'. */
    newErrors: 'fail',
    /** Mostrar avisos por consola cuando el test pasa. */
    logWarnings: true,
    /** Reenviar a la consola de Jest los console.error de la app. */
    echoAppErrors: false,
    /** Incluir en el informe de fallo la traza de la reproducción (red, temporizadores, eventos). */
    trace: false,
    /** Tiempo máximo por test (ms). */
    testTimeout: 180000,
    /** Ejecutar aunque Jest compile async/await nativo (NO recomendado: ver NATIVE_ASYNC). */
    allowNativeAsync: false,
    /**
     * Microfrontends (Module Federation): dónde está el código de cada remoto, por su nombre
     * (el `name`/`uniqueName` de su webpack) y relativo a la raíz de este proyecto. Solo hace
     * falta si el modo componente prueba o sustituye una clase de un remoto, p. ej.
     * { acmeMfe: '../acme-mfe' }. Lo que pinta un remoto en pantalla no se compara: el test no lo carga.
     */
    remotes: {}
};
/** Configuración del test en curso (DEFAULT_CONFIG + lo que pase el spec generado). */
let CONFIG = Object.assign({}, DEFAULT_CONFIG);
/** Carpeta del spec generado (desde ahí se busca angular.json). */
let SPEC_DIR = process.cwd();
/** async/await nativo en la compilación del proyecto (lo comprueba el spec generado). */
let NATIVE_ASYNC = false;
/** Clases y tokens que importa el spec generado (se cargan tras jest.resetModules). */
let LOAD_CLASSES = null;
/*<ngtr-core>*/
function createNgtrCore() {
    'use strict';
    var OWN_ATTR = 'data-ngtr';
    var STRONG_HINTS = ['id', 'n', 'fc', 'ty', 'al', 'ph', 'src'];
    var SKIP_TAGS = { script: 1, style: 1, noscript: 1, template: 1, link: 1, meta: 1 };
    var MAX_DEPTH = 8;
    var MAX_ITEMS = 500;
    var MAX_NODES = 20000;
    var REF_CLASS = /^(ViewRef|RootViewRef|ChangeDetectorRef|NodeInjector|R3Injector|EnvironmentInjector|NullInjector|NgModuleRef|ComponentRef|ElementRef|TemplateRef|ViewContainerRef|Renderer2|NgZone|ApplicationRef|Router|ActivatedRoute|ActivatedRouteSnapshot|Location|PlatformLocation|FormBuilder|UntypedFormBuilder|HttpClient|HttpHandler|Subscription|Subscriber|SafeSubscriber|DomSanitizerImpl|\w*Renderer\w*|\w*Injector|\w*Service|\w*Store)$/;
    function isOwn(node) {
        return !!(node && node.nodeType === 1 && (node.localName === 'ngtr-root' || (node.hasAttribute && node.hasAttribute(OWN_ATTR))));
    }
    function normText(s) {
        return String(s == null ? '' : s).replace(/[\s ]+/g, ' ').trim();
    }
    function normClass(v) {
        return String(v || '')
            .split(/\s+/)
            .filter(function (c) { return c && !/^ng-tns-c\d+-\d+$/.test(c) && c !== 'ng-animating' && c.indexOf('ng-trigger') !== 0; })
            .sort()
            .join(' ');
    }
    function normHtml(h) {
        return String(h == null ? '' : h)
            .replace(/<!--[\s\S]*?-->/g, '')
            .replace(/\s(?:_ngcontent-[\w-]+|_nghost-[\w-]+|ng-reflect-[\w-]+|ng-version)(?:="[^"]*")?/g, '')
            .replace(/\sclass="([^"]*)"/g, function (_m, c) { var n = normClass(c); return n ? ' class="' + n + '"' : ''; })
            .replace(/>\s+</g, '><')
            .replace(/[\s ]+/g, ' ')
            .trim();
    }
    // ---------------------------------------------------------------- hash
    function hash(str) {
        var h1 = 0x811c9dc5 | 0;
        var h2 = 0x2f7a1c3d | 0;
        for (var i = 0; i < str.length; i++) {
            var c = str.charCodeAt(i);
            h1 ^= c;
            h1 = Math.imul(h1, 16777619);
            h2 ^= c;
            h2 = Math.imul(h2, 0x5bd1e995);
            h2 ^= h2 >>> 15;
        }
        return ('0000000' + (h1 >>> 0).toString(16)).slice(-8) + ('0000000' + (h2 >>> 0).toString(16)).slice(-8);
    }
    // ---------------------------------------------------------------- localizadores
    function parentOf(el) {
        var p = el.parentNode;
        if (!p)
            return null;
        if (p.nodeType === 11 && p.host)
            return { el: p.host, shadow: true };
        if (p.nodeType === 1)
            return { el: p, shadow: false };
        return null;
    }
    function segOf(el) {
        var tag = el.localName;
        var n = 1;
        for (var s = el.previousElementSibling; s; s = s.previousElementSibling) {
            if (s.localName === tag && !isOwn(s))
                n++;
        }
        return tag + ':' + n;
    }
    // Anclas: la raíz de Angular y el contenedor de overlays del CDK. Las rutas se
    // calculan desde la ancla más cercana, así los nodos que inyectan otras
    // extensiones del navegador en <body> no desplazan los índices.
    function anchorSeg(el) {
        if (el.hasAttribute && el.hasAttribute('ng-version'))
            return '@root:' + el.localName;
        if (el.classList && el.classList.contains('cdk-overlay-container'))
            return '@overlay';
        return null;
    }
    /** Firma de un overlay colgado de <body> (p. ej. el panel de un p-dropdown): etiqueta + primera clase. */
    function overlaySig(el) {
        // las clases que genera Angular (ng-tns-c16-1, ng-star-inserted…) no son estables
        var cls = '';
        var list = el.classList || [];
        for (var i = 0; i < list.length; i++)
            if (!/^ng-/.test(list[i])) {
                cls = list[i];
                break;
            }
        return el.localName + (cls ? '.' + cls : '');
    }
    /** Hijos de <body> candidatos a overlay (sin nodos propios ni el contenedor indicado). */
    function bodyOverlays(doc, exclude) {
        var out = [];
        for (var c = doc.body ? doc.body.firstElementChild : null; c; c = c.nextElementSibling) {
            if (isOwn(c) || c === exclude || SKIP_TAGS[c.localName])
                continue;
            out.push(c);
        }
        return out;
    }
    function findAnchor(doc, seg, opts) {
        // modo componente: «@host» es el elemento del componente montado y «@body:firma:n»
        // el n-ésimo overlay de <body> con esa firma (los que el componente añade fuera de sí)
        if (seg === '@host')
            return opts && opts.host || null;
        if (seg.indexOf('@body:') === 0) {
            var rest = seg.slice(6);
            var cut = rest.lastIndexOf(':');
            var sig = rest.slice(0, cut);
            var n = +rest.slice(cut + 1);
            var k = 0;
            var list = bodyOverlays(doc, opts && opts.exclude);
            for (var j = 0; j < list.length; j++)
                if (overlaySig(list[j]) === sig && ++k === n)
                    return list[j];
            return null;
        }
        if (seg === '@overlay')
            return doc.querySelector('.cdk-overlay-container');
        if (seg.indexOf('@root:') === 0) {
            var tag = seg.slice(6);
            var list = doc.querySelectorAll('[ng-version]');
            for (var i = 0; i < list.length; i++)
                if (list[i].localName === tag)
                    return list[i];
        }
        return null;
    }
    function pathOf(el) {
        var doc = el.ownerDocument;
        var body = doc && doc.body;
        if (!body)
            return null;
        var segs = [];
        var cur = el;
        while (cur && cur !== body) {
            if (isOwn(cur))
                return null;
            var a = anchorSeg(cur);
            if (a) {
                segs.push(a);
                return segs.reverse();
            }
            var p = parentOf(cur);
            if (!p)
                return null;
            segs.push(segOf(cur));
            if (p.shadow)
                segs.push('#shadow');
            cur = p.el;
        }
        if (cur !== body)
            return null;
        return segs.reverse();
    }
    function walkPath(doc, segs, opts) {
        var cur = doc.body;
        if (!cur)
            return null;
        var intoShadow = false;
        for (var i = 0; i < segs.length; i++) {
            var s = segs[i];
            if (s.charAt(0) === '@') {
                if (i !== 0)
                    return null;
                cur = findAnchor(doc, s, opts);
                if (!cur)
                    return null;
                continue;
            }
            if (s === '#shadow') {
                if (!cur.shadowRoot)
                    return null;
                intoShadow = true;
                continue;
            }
            var cut = s.lastIndexOf(':');
            var tag = s.slice(0, cut);
            var n = +s.slice(cut + 1);
            var container = intoShadow ? cur.shadowRoot : cur;
            intoShadow = false;
            var k = 0;
            var found = null;
            for (var c = container.firstElementChild; c; c = c.nextElementSibling) {
                if (c.localName === tag && !isOwn(c) && ++k === n) {
                    found = c;
                    break;
                }
            }
            if (!found)
                return null;
            cur = found;
        }
        return cur;
    }
    function srcKey(v, el) {
        try {
            return new URL(v, el.baseURI).pathname;
        }
        catch (e) {
            return String(v);
        }
    }
    function hintsOf(el) {
        var h = { t: el.localName };
        var v;
        if (el.id)
            h.id = el.id;
        if ((v = el.getAttribute('name')))
            h.n = v;
        if ((v = el.getAttribute('formcontrolname')))
            h.fc = v;
        if ((v = el.getAttribute('type')))
            h.ty = v;
        if ((v = el.getAttribute('aria-label')))
            h.al = v;
        if ((v = el.getAttribute('placeholder')))
            h.ph = v;
        if ((el.localName === 'iframe' || el.localName === 'img') && (v = el.getAttribute('src')))
            h.src = srcKey(v, el);
        if (el.childElementCount <= 2) {
            var t = normText(el.textContent);
            if (t)
                h.tx = t.slice(0, 40);
        }
        return h;
    }
    /** Ruta desde root (excluido) hasta el; null si el no está dentro de root. */
    function pathFrom(root, el) {
        var segs = [];
        var cur = el;
        while (cur && cur !== root) {
            if (isOwn(cur))
                return null;
            var p = parentOf(cur);
            if (!p)
                return null;
            segs.push(segOf(cur));
            if (p.shadow)
                segs.push('#shadow');
            cur = p.el;
        }
        return cur === root ? segs.reverse() : null;
    }
    /**
     * Localizador relativo al componente probado: dentro de su elemento («@host») o de un
     * overlay suyo colgado de <body> («@body:firma:n»). null si el elemento no es de ellos.
     */
    function locateIn(target, host, overlays) {
        if (!target || target.nodeType !== 1)
            return null;
        var rel = pathFrom(host, target);
        if (target === host)
            rel = [];
        if (rel)
            return { p: ['@host'].concat(rel), h: hintsOf(target) };
        var doc = target.ownerDocument;
        for (var i = 0; i < (overlays || []).length; i++) {
            var o = overlays[i];
            var r2 = o === target ? [] : pathFrom(o, target);
            if (!r2)
                continue;
            var sig = overlaySig(o);
            var n = 0;
            var list = bodyOverlays(doc, null);
            for (var j = 0; j < list.length; j++) {
                if (overlaySig(list[j]) === sig && overlays.indexOf(list[j]) >= 0)
                    n++;
                if (list[j] === o)
                    break;
            }
            return { p: ['@body:' + sig + ':' + n].concat(r2), h: hintsOf(target) };
        }
        return null;
    }
    function locate(target) {
        if (!target)
            return null;
        if (target.window === target)
            return { x: 'window' };
        if (target.nodeType === 9)
            return { x: 'document' };
        if (target.nodeType === 3)
            target = target.parentNode;
        if (!target || target.nodeType !== 1)
            return null;
        var doc = target.ownerDocument;
        if (target === doc.documentElement)
            return { x: 'html' };
        if (target === doc.body)
            return { x: 'body' };
        if (target === doc.head)
            return { x: 'head' };
        var p = pathOf(target);
        if (!p)
            return null;
        return { p: p, h: hintsOf(target) };
    }
    function locKey(loc) {
        if (!loc)
            return '';
        return loc.x ? '@' + loc.x : loc.p.join('/');
    }
    // Clave rápida (solo ruta) usada para las lecturas de layout.
    function keyOf(el) {
        if (!el || el.nodeType !== 1)
            return '';
        var doc = el.ownerDocument;
        if (el === doc.documentElement)
            return '@html';
        if (el === doc.body)
            return '@body';
        var p = pathOf(el);
        return p ? p.join('/') : '';
    }
    function strongOk(el, h, lax) {
        if (!el || el.localName !== h.t)
            return false;
        // en modo componente los ids con números suelen salir de contadores globales
        // (pr_id_3, mat-input-2…) que dependen de lo que se creó antes en la app
        if (h.id != null && el.id !== h.id && !(lax && /\d/.test(h.id)))
            return false;
        if (h.n != null && el.getAttribute('name') !== h.n)
            return false;
        if (h.fc != null && el.getAttribute('formcontrolname') !== h.fc)
            return false;
        if (h.ty != null && el.getAttribute('type') !== h.ty)
            return false;
        if (h.al != null && el.getAttribute('aria-label') !== h.al)
            return false;
        if (h.ph != null && el.getAttribute('placeholder') !== h.ph)
            return false;
        if (h.src != null && srcKey(el.getAttribute('src') || '', el) !== h.src)
            return false;
        return true;
    }
    function allElements(doc, tag) {
        var out = [];
        var visit = function (root) {
            var list = root.querySelectorAll('*');
            for (var i = 0; i < list.length; i++) {
                var e = list[i];
                if (isOwn(e))
                    continue;
                if (!tag || e.localName === tag)
                    out.push(e);
                if (e.shadowRoot)
                    visit(e.shadowRoot);
            }
        };
        visit(doc);
        return out;
    }
    function resolve(loc, doc, opts) {
        if (!loc)
            return null;
        if (loc.x) {
            var map = { window: doc.defaultView, document: doc, html: doc.documentElement, body: doc.body, head: doc.head };
            return map[loc.x] ? { el: map[loc.x], how: 'special' } : null;
        }
        var el = walkPath(doc, loc.p, opts);
        if (el && loc.p.length === 1 && loc.p[0] === '@host')
            return { el: el, how: 'path' };
        var lax = !!(opts && opts.host);
        if (el && strongOk(el, loc.h, lax))
            return { el: el, how: 'path' };
        var hasStrong = STRONG_HINTS.some(function (k) { return loc.h[k] != null; });
        if (hasStrong) {
            var c = allElements(doc, loc.h.t).filter(function (e) { return strongOk(e, loc.h, lax); });
            if (c.length > 1 && loc.h.tx != null) {
                c = c.filter(function (e) { return normText(e.textContent).slice(0, 40) === loc.h.tx; });
            }
            if (c.length === 1)
                return { el: c[0], how: 'hints' };
        }
        return null;
    }
    function describe(loc) {
        if (!loc)
            return '(desconocido)';
        if (loc.x)
            return loc.x;
        var h = loc.h;
        var s = '<' + h.t;
        if (h.id)
            s += ' #' + h.id;
        if (h.fc)
            s += ' formControlName=' + h.fc;
        if (h.n)
            s += ' name=' + h.n;
        if (h.ty)
            s += ' type=' + h.ty;
        s += '>';
        if (h.tx)
            s += ' "' + h.tx + '"';
        return s;
    }
    // ---------------------------------------------------------------- huella del DOM
    /**
     * Etiquetas «opacas»: elementos cuyo contenido pinta código de un microfrontend (Module
     * Federation, otro origen). El test no carga ese código, así que de ellos solo cuenta el
     * propio elemento. Admite la lista de la grabación ([{ tag }…] o ['tag'…]) o un mapa.
     */
    function opaqueSet(list) {
        if (!list)
            return null;
        if (!Array.isArray(list))
            return Object.keys(list).length ? list : null;
        var o = {};
        list.forEach(function (x) { var t = typeof x === 'string' ? x : x && x.tag; if (t)
            o[String(t).toLowerCase()] = 1; });
        return Object.keys(o).length ? o : null;
    }
    /** `el`, o una copia sin el contenido de sus descendientes opacos (para leer texto/HTML). */
    function withoutOpaque(el, list) {
        var opaque = opaqueSet(list);
        if (!opaque || !el || typeof el.querySelectorAll !== 'function')
            return el;
        var sel = Object.keys(opaque).join(',');
        if (!el.querySelector(sel))
            return el;
        var copy = el.cloneNode(true);
        var inner = copy.querySelectorAll(sel);
        for (var i = 0; i < inner.length; i++)
            while (inner[i].firstChild)
                inner[i].removeChild(inner[i].firstChild);
        return copy;
    }
    /**
     * Etiqueta opaca (de un microfrontend) por la que pasa un localizador: el elemento está dentro
     * de lo que pinta el remoto (con `self`, también si es el propio anfitrión). null si no.
     */
    function locInsideOpaque(loc, list, self) {
        var opaque = opaqueSet(list);
        if (!opaque || !loc || !Array.isArray(loc.p))
            return null;
        for (var i = 0; i < loc.p.length; i++) {
            var s = loc.p[i];
            var tag = s.indexOf('@root:') === 0 ? s.slice(6) : s.charAt(0) === '@' || s === '#shadow' ? null : s.slice(0, s.lastIndexOf(':'));
            if (tag && opaque[tag] && (i < loc.p.length - 1 || self))
                return tag;
        }
        return null;
    }
    function fpRoots(doc) {
        var all = doc.querySelectorAll('[ng-version], .cdk-overlay-container');
        var roots = [];
        for (var i = 0; i < all.length; i++) {
            var e = all[i];
            if (isOwn(e))
                continue;
            var inside = false;
            for (var j = 0; j < roots.length; j++)
                if (roots[j].contains(e)) {
                    inside = true;
                    break;
                }
            if (!inside)
                roots.push(e);
        }
        return roots;
    }
    /**
     * Huella del DOM. Por defecto, de la raíz de Angular y los overlays del CDK. Con
     * opts.roots, de esas raíces (modo componente: el componente y sus overlays); con
     * opts.noShadow no se entra en Shadow DOM (los web components no se reproducen ahí).
     */
    function fingerprint(doc, opts) {
        opts = opts || {};
        var parts = [];
        var texts = [];
        var opaque = opaqueSet(opts.opaque);
        var walk = function (n) {
            if (n.nodeType === 3) {
                var t = normText(n.data);
                if (t) {
                    parts.push('"' + t);
                    texts.push(t);
                }
                return;
            }
            if (n.nodeType !== 1 || isOwn(n))
                return;
            var tag = n.localName;
            if (SKIP_TAGS[tag])
                return;
            // lo pinta un microfrontend (otro origen): en el test no se carga, solo cuenta el elemento
            if (opaque && opaque[tag]) {
                parts.push('<' + tag, '>');
                return;
            }
            var s = '<' + tag;
            if (tag === 'input' || tag === 'textarea' || tag === 'select') {
                var ty = String(n.type || '').toLowerCase();
                if (ty === 'checkbox' || ty === 'radio')
                    s += n.checked ? '[x]' : '[ ]';
                else if (ty === 'password')
                    s += '=*' + String(n.value || '').length;
                else if (ty !== 'file')
                    s += '=' + normText(n.value);
            }
            parts.push(s);
            var c;
            if (n.shadowRoot && !opts.noShadow)
                for (c = n.shadowRoot.firstChild; c; c = c.nextSibling)
                    walk(c);
            for (c = n.firstChild; c; c = c.nextSibling)
                walk(c);
            parts.push('>');
        };
        var roots = opts.roots || fpRoots(doc);
        for (var i = 0; i < roots.length; i++) {
            // modo componente: del elemento del componente solo cuenta su interior (en el test
            // el host es el contenedor que crea TestBed, con otra etiqueta)
            if (i === 0 && opts.inner) {
                for (var c0 = roots[0].firstChild; c0; c0 = c0.nextSibling)
                    walk(c0);
            }
            else
                walk(roots[i]);
        }
        var sample = texts.join(' ');
        return { h: hash(parts.join('\u0001')), n: parts.length, s: sample.length > 1500 ? sample.slice(0, 1500) + '…' : sample };
    }
    /**
     * Inversa aproximada de serialize() para valores que hay que devolver a la app
     * (respuestas de servicios, inputs, detalle de eventos): fechas, Map, Set, undefined,
     * números especiales. Las marcas que no son datos ($ref, $node…) quedan como objeto.
     */
    function revive(v) {
        if (v === null || typeof v !== 'object')
            return v;
        if (Array.isArray(v))
            return v.map(revive);
        if ('$undefined' in v)
            return undefined;
        if ('$date' in v)
            return new Date(v.$date);
        if ('$num' in v)
            return Number(v.$num);
        if ('$bigint' in v && typeof BigInt === 'function')
            return BigInt(v.$bigint);
        if ('$map' in v)
            return new Map((v.$map || []).map(function (e) { return [revive(e[0]), revive(e[1])]; }));
        if ('$set' in v)
            return new Set((v.$set || []).map(revive));
        var out = {};
        Object.keys(v).forEach(function (k) { if (k !== '$class')
            out[k] = revive(v[k]); });
        return out;
    }
    // ---------------------------------------------------------------- serialización de estado
    function ctorOf(v) {
        try {
            var p = Object.getPrototypeOf(v);
            return p && p.constructor;
        }
        catch (e) {
            return null;
        }
    }
    function isSignal(f) {
        try {
            var syms = Object.getOwnPropertySymbols(f);
            for (var i = 0; i < syms.length; i++)
                if (String(syms[i].description || syms[i].toString()).indexOf('SIGNAL') >= 0)
                    return true;
        }
        catch (e) { /* noop */ }
        return false;
    }
    function isControl(v) {
        return typeof v.setValue === 'function' && typeof v.patchValue === 'function' && 'status' in v && 'valueChanges' in v;
    }
    function serialize(value, root) {
        var budget = { n: 0 };
        var ser = function (v, depth, seen, isRoot) {
            if (v === null)
                return null;
            var t = typeof v;
            if (t === 'undefined')
                return { $undefined: true };
            if (t === 'string' || t === 'boolean')
                return v;
            if (t === 'number')
                return isFinite(v) ? v : { $num: String(v) };
            if (t === 'bigint')
                return { $bigint: String(v) };
            if (t === 'symbol')
                return { $symbol: String(v.description || '') };
            if (t === 'function') {
                if (isSignal(v)) {
                    try {
                        return { $signal: ser(v(), depth + 1, seen, false) };
                    }
                    catch (e) {
                        return { $signal: { $error: String(e && e.message) } };
                    }
                }
                return undefined;
            }
            if (++budget.n > MAX_NODES)
                return { $truncated: true };
            if (depth > MAX_DEPTH)
                return { $truncated: true };
            if (seen.indexOf(v) >= 0)
                return { $circular: true };
            var tag = Object.prototype.toString.call(v);
            if (tag === '[object Date]')
                return { $date: isNaN(v.getTime()) ? 'Invalid Date' : v.toISOString() };
            if (tag === '[object RegExp]')
                return { $regexp: String(v) };
            if (typeof v.nodeType === 'number' && typeof v.nodeName === 'string')
                return { $node: String(v.nodeName).toLowerCase() };
            if (v.window === v)
                return { $window: true };
            if (tag === '[object Promise]')
                return { $promise: true };
            var C = ctorOf(v);
            var cn = (C && C.name) || '';
            if (!isRoot) {
                if (C && (C.ɵcmp || C.ɵdir))
                    return { $component: cn };
                if (C && (C.ɵprov || C.ɵfac || C.__NG_ELEMENT_ID__ || C.ɵinj))
                    return { $ref: cn };
                if (cn && REF_CLASS.test(cn))
                    return { $ref: cn };
                if (v.nativeElement && typeof v.nativeElement.nodeType === 'number')
                    return { $elementRef: String(v.nativeElement.nodeName).toLowerCase() };
            }
            var s2 = seen.concat([v]);
            if (typeof v.subscribe === 'function') {
                if (typeof v.getValue === 'function') {
                    try {
                        return { $subject: ser(v.getValue(), depth + 1, s2, false) };
                    }
                    catch (e) {
                        return { $subject: { $error: String(e && e.message) } };
                    }
                }
                return { $observable: cn || 'Observable' };
            }
            if (isControl(v)) {
                var ctl = {
                    value: ser(v.value, depth + 1, s2, false),
                    status: v.status,
                    touched: !!v.touched,
                    dirty: !!v.dirty,
                    errors: ser(v.errors === undefined ? null : v.errors, depth + 1, s2, false)
                };
                if (v.controls)
                    ctl.controls = ser(v.controls, depth + 1, s2, false);
                return { $control: ctl };
            }
            var out, i;
            if (Array.isArray(v) || (ArrayBuffer.isView && ArrayBuffer.isView(v) && typeof v.length === 'number')) {
                out = [];
                var len = v.length;
                for (i = 0; i < Math.min(len, MAX_ITEMS); i++) {
                    var x = ser(v[i], depth + 1, s2, false);
                    out.push(x === undefined ? null : x);
                }
                if (len > MAX_ITEMS)
                    out.push({ $more: len - MAX_ITEMS });
                return out;
            }
            if (tag === '[object Map]') {
                return { $map: Array.from(v.entries()).slice(0, MAX_ITEMS).map(function (e) { return [ser(e[0], depth + 1, s2, false), ser(e[1], depth + 1, s2, false)]; }) };
            }
            if (tag === '[object Set]') {
                return { $set: Array.from(v.values()).slice(0, MAX_ITEMS).map(function (e) { return ser(e, depth + 1, s2, false); }) };
            }
            out = {};
            if (cn && cn !== 'Object')
                out.$class = cn;
            var keys;
            try {
                keys = Object.keys(v);
            }
            catch (e) {
                return { $error: 'keys' };
            }
            var count = 0;
            for (i = 0; i < keys.length; i++) {
                var k = keys[i];
                if (k.indexOf('__') === 0 || k.charAt(0) === 'ɵ')
                    continue;
                var val;
                try {
                    val = v[k];
                }
                catch (e) {
                    continue;
                }
                if (val === undefined)
                    continue;
                var sv = ser(val, depth + 1, s2, false);
                if (sv === undefined)
                    continue;
                out[k] = sv;
                if (++count >= MAX_ITEMS) {
                    out.$more = true;
                    break;
                }
            }
            return out;
        };
        var r = ser(value, 0, [], root !== false);
        return r === undefined ? { $undefined: true } : r;
    }
    function getAtPath(tree, path) {
        var cur = tree;
        for (var i = 0; i < path.length; i++) {
            if (cur == null || typeof cur !== 'object')
                return { found: false };
            if (!Object.prototype.hasOwnProperty.call(cur, path[i]))
                return { found: false };
            cur = cur[path[i]];
        }
        return { found: true, value: cur };
    }
    function deepEqual(a, b) {
        if (a === b)
            return true;
        if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object')
            return false;
        if (Array.isArray(a) !== Array.isArray(b))
            return false;
        var ka = Object.keys(a);
        var kb = Object.keys(b);
        if (ka.length !== kb.length)
            return false;
        for (var i = 0; i < ka.length; i++) {
            if (!Object.prototype.hasOwnProperty.call(b, ka[i]))
                return false;
            if (!deepEqual(a[ka[i]], b[ka[i]]))
                return false;
        }
        return true;
    }
    // ---------------------------------------------------------------- propiedades de elementos
    /** Propiedades comprobables de un elemento; con `opaque`, el texto y el HTML no incluyen lo de los microfrontends. */
    function elementProps(el, opaque) {
        var out = [];
        var vis = withoutOpaque(el, opaque);
        var add = function (k, label, v) { out.push({ k: k, label: label, v: v }); };
        var tag = el.localName;
        add('text', 'Texto (textContent normalizado)', normText(vis.textContent));
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'option' || tag === 'button')
            add('value', 'Valor (value)', String(el.value));
        if (tag === 'input' && /^(checkbox|radio)$/i.test(el.type || ''))
            add('checked', 'Marcado (checked)', !!el.checked);
        if (tag === 'select')
            add('selectedText', 'Opción seleccionada (texto)', readProp(el, 'selectedText'));
        if ('disabled' in el)
            add('disabled', 'Deshabilitado (disabled)', !!el.disabled);
        add('html', 'HTML interno (normalizado)', normHtml(vis.innerHTML));
        add('childCount', 'Número de elementos hijo', el.childElementCount);
        for (var i = 0; i < el.attributes.length; i++) {
            var a = el.attributes[i];
            if (/^(_ngcontent|_nghost|ng-reflect-|ng-version)/.test(a.name))
                continue;
            add('attr:' + a.name, 'Atributo «' + a.name + '»', a.name === 'class' ? normClass(a.value) : a.value);
        }
        add('exists', 'Existe en el DOM', true);
        return out;
    }
    function readProp(el, k, opaque) {
        if (k === 'exists')
            return !!el;
        if (!el)
            return undefined;
        switch (k) {
            case 'text': return normText(withoutOpaque(el, opaque).textContent);
            case 'value': return String(el.value);
            case 'checked': return !!el.checked;
            case 'disabled': return !!el.disabled;
            case 'html': return normHtml(withoutOpaque(el, opaque).innerHTML);
            case 'childCount': return el.childElementCount;
            case 'selectedText': {
                var o = el.options && el.selectedIndex >= 0 ? el.options[el.selectedIndex] : null;
                return o ? normText(o.textContent) : '';
            }
        }
        if (k.indexOf('attr:') === 0) {
            var name = k.slice(5);
            if (!el.hasAttribute(name))
                return null;
            var v = el.getAttribute(name);
            return name === 'class' ? normClass(v) : v;
        }
        return undefined;
    }
    // ---------------------------------------------------------------- errores de consola
    function fmtOne(e) {
        if (e && typeof e === 'object' && 'message' in e)
            return (e.name || 'Error') + ': ' + e.message;
        try {
            return typeof e === 'string' ? e : JSON.stringify(e);
        }
        catch (x) {
            return String(e);
        }
    }
    function formatArgs(args) {
        var out = [];
        for (var i = 0; i < args.length; i++)
            out.push(fmtOne(args[i]));
        return out.join(' ').slice(0, 500);
    }
    function normError(m) {
        var s = String(m == null ? '' : m).split('\n')[0].replace(/ ; Zone:.*$/, '');
        var prev;
        do {
            prev = s;
            s = s.replace(/^\s*(ERROR|Uncaught|\(in promise\)|Unhandled( Promise)? rejection:?|\[|[\w$]*Error:)\s*/i, '').replace(/\]\s*$/, '');
        } while (s !== prev);
        return s.replace(/\s+/g, ' ').trim().slice(0, 120).toLowerCase();
    }
    // ---------------------------------------------------------------- base64
    function bytesToB64(bytes) {
        var s = '';
        for (var i = 0; i < bytes.length; i += 0x8000) {
            s += String.fromCharCode.apply(null, Array.prototype.slice.call(bytes, i, i + 0x8000));
        }
        return btoa(s);
    }
    function b64ToBytes(b64) {
        var s = atob(b64);
        var out = new Uint8Array(s.length);
        for (var i = 0; i < s.length; i++)
            out[i] = s.charCodeAt(i);
        return out;
    }
    // ---------------------------------------------------------------- eventos: valores por defecto
    // Valores por defecto de los diccionarios de inicialización de eventos (UI Events,
    // Pointer Events…). Si un valor grabado coincide, no se guarda: el constructor del
    // evento lo pone igual al reproducir.
    var EVENT_DEFAULTS = {
        detail: 0, screenX: 0, screenY: 0, clientX: 0, clientY: 0, button: 0, buttons: 0,
        ctrlKey: false, shiftKey: false, altKey: false, metaKey: false, movementX: 0, movementY: 0,
        key: '', code: '', location: 0, repeat: false, isComposing: false, charCode: 0, keyCode: 0,
        deltaX: 0, deltaY: 0, deltaZ: 0, deltaMode: 0,
        pointerId: 0, width: 1, height: 1, pressure: 0, tangentialPressure: 0, tiltX: 0, tiltY: 0, twist: 0,
        pointerType: '', isPrimary: false, inputType: '', elapsedTime: 0, pseudoElement: '', propertyName: '', animationName: ''
    };
    // ---------------------------------------------------------------- red: emparejar peticiones
    var VOLATILE_KEYS = /^(_|t|ts|time|timestamp|nocache|cachebuster|cb|rnd|random|nonce|state|_dc|v)$/i;
    var RE_EPOCH = /^\d{10,13}(\.\d+)?$/;
    var RE_ISO = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
    var RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    /** ¿Parece un valor que cambia en cada ejecución (fecha, timestamp, uuid, nonce…)? */
    function isVolatile(key, value) {
        if (key && VOLATILE_KEYS.test(key))
            return true;
        var v = String(value);
        return RE_EPOCH.test(v) || RE_ISO.test(v) || RE_UUID.test(v) || (/^[0-9a-z_-]{20,}$/i.test(v) && /\d/.test(v) && /[a-z]/i.test(v));
    }
    /** URL normalizada: el origen de la app se sustituye por {app} y los parámetros se ordenan. */
    function normUrl(url, appOrigin, baseHref) {
        var u;
        try {
            u = new URL(String(url), baseHref);
        }
        catch (e) {
            return { base: String(url), params: [] };
        }
        var here;
        try {
            here = new URL(baseHref).origin;
        }
        catch (e) {
            here = '';
        }
        var origin = u.origin === appOrigin || u.origin === here ? '{app}' : u.origin;
        var params = [];
        u.searchParams.forEach(function (v, k) { params.push([k, v]); });
        params.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
        return { base: origin + u.pathname, params: params };
    }
    /** 2 = parámetros idénticos, 1 = solo difieren en valores volátiles, 0 = distintos. */
    function paramsScore(a, b) {
        if (a.length !== b.length)
            return 0;
        var tolerant = false;
        for (var i = 0; i < a.length; i++) {
            if (a[i][0] !== b[i][0])
                return 0;
            if (a[i][1] !== b[i][1]) {
                if (isVolatile(a[i][0], a[i][1]) || isVolatile(b[i][0], b[i][1]))
                    tolerant = true;
                else
                    return 0;
            }
        }
        return tolerant ? 1 : 2;
    }
    function tolerantEqual(a, b, key) {
        if (a === b)
            return true;
        if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
            if ((typeof a === 'string' || typeof a === 'number') && (typeof b === 'string' || typeof b === 'number')) {
                return isVolatile(key, a) && isVolatile(key, b);
            }
            return false;
        }
        if (Array.isArray(a) !== Array.isArray(b))
            return false;
        var ka = Object.keys(a);
        var kb = Object.keys(b);
        if (ka.length !== kb.length)
            return false;
        return ka.every(function (k) { return Object.prototype.hasOwnProperty.call(b, k) && tolerantEqual(a[k], b[k], Array.isArray(a) ? key : k); });
    }
    /** Compara cuerpos de petición {t, v}: 2 = iguales, 1 = iguales salvo valores volátiles, 0 = distintos. */
    function bodyScore(rec, test) {
        if (!rec && !test)
            return 2;
        if (!rec || !test)
            return 0;
        if (rec.t === test.t && JSON.stringify(rec.v) === JSON.stringify(test.v))
            return 2;
        if (rec.t === 'text' && test.t === 'text') {
            try {
                if (tolerantEqual(JSON.parse(rec.v), JSON.parse(test.v), ''))
                    return 1;
            }
            catch (e) { /* no es JSON */ }
            if (/=/.test(rec.v) && !/\s/.test(rec.v)) {
                var pa = Array.from(new URLSearchParams(rec.v)).sort(function (x, y) { return x[0] < y[0] ? -1 : 1; });
                var pb = Array.from(new URLSearchParams(test.v)).sort(function (x, y) { return x[0] < y[0] ? -1 : 1; });
                if (paramsScore(pa, pb))
                    return 1;
            }
        }
        if (test.t === 'blob')
            return 1;
        return 0;
    }
    // ---------------------------------------------------------------- datos de postMessage / history.state
    function decodeData(v) {
        if (v === null || typeof v !== 'object')
            return v;
        if (Array.isArray(v))
            return v.map(decodeData);
        var keys = Object.keys(v);
        if (keys.length && keys[0].charAt(0) === '$' && keys[0].charAt(1) !== '$') {
            var b;
            if ('$u' in v)
                return undefined;
            if ('$n' in v)
                return Number(v.$n);
            if ('$bi' in v)
                return BigInt(v.$bi);
            if ('$d' in v)
                return new Date(v.$d);
            if ('$ab' in v) {
                b = b64ToBytes(v.$ab);
                return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
            }
            if ('$ta' in v) {
                b = b64ToBytes(v.b);
                var C = (typeof window !== 'undefined' && window[v.$ta]) || Uint8Array;
                return new C(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
            }
            if ('$m' in v)
                return new Map(v.$m.map(function (p) { return [decodeData(p[0]), decodeData(p[1])]; }));
            if ('$s' in v)
                return new Set(v.$s.map(decodeData));
            if ('$unsupported' in v)
                return null;
        }
        var o = {};
        for (var i = 0; i < keys.length; i++)
            o[keys[i].indexOf('$$') === 0 ? keys[i].slice(1) : keys[i]] = decodeData(v[keys[i]]);
        return o;
    }
    // ---------------------------------------------------------------- formato de grabación
    // Respuestas que son código o recursos estáticos (las piden con fetch los cargadores de
    // módulos: es-module-shims, Native Federation…). No se guarda su cuerpo: el reproductor
    // del navegador las pide de verdad y el lanzador de Jest no ejecuta ese código.
    var ASSET_CT = /^\s*(text\/(javascript|css)|application\/(x-)?(javascript|ecmascript|wasm|font-[\w.+-]+|vnd\.ms-fontobject)|font\/|image\/(?!svg)|audio\/|video\/)/i;
    /** Recorre las posiciones de una lista donde la v3 guarda localizadores como índices. */
    function eachLocSlot(it, fn) {
        if (it.tg != null)
            it.tg = fn(it.tg);
        if (it.i) {
            if (it.i.relatedTarget != null)
                it.i.relatedTarget = fn(it.i.relatedTarget);
            if (it.i.submitter != null)
                it.i.submitter = fn(it.i.submitter);
            ['touches', 'targetTouches', 'changedTouches'].forEach(function (k) {
                (it.i[k] || []).forEach(function (t) { if (t.target != null)
                    t.target = fn(t.target); });
            });
        }
        if (it.s && it.s.active != null)
            it.s.active = fn(it.s.active);
        if (it.src && it.src.el != null)
            it.src.el = fn(it.src.el);
        (it.k === 'obs' && it.entries || []).forEach(function (e) { if (e.target != null)
            e.target = fn(e.target); });
    }
    /** Posiciones del bloque «component» con valores de la app (argumentos, respuestas, emisiones…). */
    function eachCmValue(cm, fn) {
        (cm.calls || []).forEach(function (c) {
            ['a', 'r', 'x'].forEach(function (k) { if (c[k] !== undefined)
                c[k] = fn(c[k]); });
            if (c.p && c.p.v !== undefined)
                c.p.v = fn(c.p.v);
        });
        Object.keys(cm.streams || {}).forEach(function (id) {
            cm.streams[id].forEach(function (s) { (s.ev || []).forEach(function (e) { if (e.length > 2)
                e[2] = fn(e[2]); }); });
        });
        (cm.inputs || []).concat(cm.outputs || [], cm.tokens || []).forEach(function (x) { if (x.v !== undefined)
            x.v = fn(x.v); });
        (cm.ext || []).forEach(function (x) { if (x.detail !== undefined)
            x.detail = fn(x.detail); });
    }
    /** [[t, v]…] → { t: [Δµs…], v: [Δ…] } (enteros pequeños; se deshace sin perder un bit). */
    // En `v` una racha de n ≥ 3 incrementos nulos (lecturas en el mismo milisegundo) va como "n".
    function packDates(list) {
        if (!Array.isArray(list) || !list.length || !Array.isArray(list[0]))
            return list;
        var dt = [], dv = [], pt = 0, pv = 0, zeros = 0;
        var flush = function () {
            if (zeros >= 3)
                dv.push(String(zeros));
            else
                for (; zeros > 0; zeros--)
                    dv.push(0);
            zeros = 0;
        };
        for (var i = 0; i < list.length; i++) {
            var t = Math.round(list[i][0] * 1000);
            var v = list[i][1];
            if (t / 1000 !== list[i][0] || typeof v !== 'number' || v !== Math.floor(v))
                return list;
            dt.push(t - pt);
            if (v === pv)
                zeros++;
            else {
                flush();
                dv.push(v - pv);
            }
            pt = t;
            pv = v;
        }
        flush();
        return { t: dt, v: dv };
    }
    function unpackDates(o) {
        if (!o || Array.isArray(o) || !Array.isArray(o.t))
            return o;
        var out = [], t = 0, v = 0, j = 0, zeros = 0;
        for (var i = 0; i < o.t.length; i++) {
            t += o.t[i];
            if (zeros > 0)
                zeros--;
            else {
                var d = o.v[j++];
                if (typeof d === 'string')
                    zeros = Number(d) - 1;
                else
                    v += d;
            }
            out.push([t / 1000, v]);
        }
        return out;
    }
    /** Números de Math.random: binario float64 en base64 (exacto y la mitad de largo que en texto). */
    function packNumbers(list) {
        if (!Array.isArray(list) || list.length < 8 || typeof DataView === 'undefined')
            return list;
        var dv = new DataView(new ArrayBuffer(list.length * 8));
        for (var i = 0; i < list.length; i++) {
            if (typeof list[i] !== 'number')
                return list;
            dv.setFloat64(i * 8, list[i], true);
        }
        return { f64: bytesToB64(new Uint8Array(dv.buffer)) };
    }
    function unpackNumbers(o) {
        if (!o || Array.isArray(o) || typeof o.f64 !== 'string')
            return o;
        var b = b64ToBytes(o.f64);
        var dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
        var out = [];
        for (var i = 0; i + 8 <= b.byteLength; i += 8)
            out.push(dv.getFloat64(i, true));
        return out;
    }
    /** Temporizadores { k, d, c, f: […] } ↔ [k, d, c, …f]. */
    function packTimers(list) {
        return (list || []).map(function (x) { return Array.isArray(x) ? x : [x.k, x.d, x.c].concat(x.f || []); });
    }
    function unpackTimers(list) {
        return (list || []).map(function (x) { return Array.isArray(x) ? { k: x[0], d: x[1], c: x[2], f: x.slice(3) } : x; });
    }
    /**
     * Formato compacto (v3), in situ. Lo que se repite se guarda una vez en una tabla y se
     * referencia por índice: localizadores (`locators`), textos de las huellas (`samples`),
     * rutas de las lecturas de layout (`paths`), cuerpos de respuesta (`bodies`: el sondeo
     * que devuelve siempre lo mismo ocupa una vez) y valores grandes del modo componente
     * (`component.vals`). Fechas, aleatorios y temporizadores van empaquetados.
     * normalizeRecording() lo deshace: reproductor y lanzador ven la forma de siempre.
     */
    function compactRecording(rec) {
        var table = function (list) {
            var idx = new Map();
            list.forEach(function (x, i) { idx.set(typeof x === 'string' ? x : JSON.stringify(x), i); });
            return function (x, key) {
                var k = key != null ? key : typeof x === 'string' ? x : JSON.stringify(x);
                if (!idx.has(k)) {
                    idx.set(k, list.length);
                    list.push(x);
                }
                return idx.get(k);
            };
        };
        rec.locators = rec.locators || [];
        var L = table(rec.locators);
        var loc = function (l) { return l && typeof l === 'object' ? L(l) : l; };
        rec.samples = [];
        var S = table(rec.samples);
        var cp = function (c) { if (c && typeof c.s === 'string')
            c.s = S(c.s); };
        (rec.timeline || []).forEach(function (it) { eachLocSlot(it, loc); cp(it.cp); cp(it.cpc); });
        (rec.expectations || []).forEach(function (e) { cp(e.cp); if (e.cm)
            cp(e.cm.cp); });
        rec.paths = [];
        var P = table(rec.paths);
        (rec.layout || []).forEach(function (l) { if (typeof l.p === 'string')
            l.p = P(l.p); });
        rec.bodies = [];
        var B = table(rec.bodies);
        (rec.network || []).forEach(function (e) {
            var b = e.resBody;
            if (b && typeof b === 'object')
                e.resBody = B(b, b.t + '\u0000' + (b.ct || '') + '\u0000' + (b.n || '') + '\u0000' + (typeof b.v === 'string' ? b.v : JSON.stringify(b.v)));
        });
        var det = rec.determinism;
        if (det) {
            det.dates = packDates(det.dates);
            det.random = packNumbers(det.random);
        }
        rec.timers = packTimers(rec.timers);
        var cm = rec.component;
        if (cm) {
            cm.dates = packDates(cm.dates);
            cm.random = packNumbers(cm.random);
            cm.timers = packTimers(cm.timers);
            cm.vals = [];
            var V = table(cm.vals);
            eachCmValue(cm, function (v) {
                if (v === null || typeof v !== 'object')
                    return v;
                var js = JSON.stringify(v);
                return js.length > 200 ? { $ngtrVal: V(v, js) } : v;
            });
        }
        rec.version = 3;
        return rec;
    }
    /**
     * Lleva una grabación (v1, v2 o v3) a la forma que usan el lanzador y el reproductor
     * (in situ; llamarla dos veces no cambia nada): en v2 los localizadores de la línea de
     * tiempo son índices de `locators` y en v3, además, lo que compactRecording() empaqueta.
     */
    function normalizeRecording(rec) {
        if (!rec || !(rec.version >= 2))
            return rec;
        var pick = function (list) { return function (x) { return typeof x === 'number' && list ? list[x] : x; }; };
        var L = pick(rec.locators);
        var S = function (c) { if (c && typeof c.s === 'number' && rec.samples)
            c.s = rec.samples[c.s]; };
        (rec.timeline || []).forEach(function (it) {
            if (rec.version >= 3) {
                eachLocSlot(it, L);
                S(it.cp);
                S(it.cpc);
            }
            else if (typeof it.tg === 'number')
                it.tg = L(it.tg);
        });
        if (rec.version < 3)
            return rec;
        (rec.expectations || []).forEach(function (e) { S(e.cp); if (e.cm)
            S(e.cm.cp); });
        var P = pick(rec.paths);
        (rec.layout || []).forEach(function (l) { l.p = P(l.p); });
        var B = pick(rec.bodies);
        (rec.network || []).forEach(function (e) { e.resBody = B(e.resBody); });
        var det = rec.determinism;
        if (det) {
            det.dates = unpackDates(det.dates);
            det.random = unpackNumbers(det.random);
        }
        rec.timers = unpackTimers(rec.timers);
        var cm = rec.component;
        if (cm) {
            cm.dates = unpackDates(cm.dates);
            cm.random = unpackNumbers(cm.random);
            cm.timers = unpackTimers(cm.timers);
            if (cm.vals)
                eachCmValue(cm, function (v) { return v && typeof v === 'object' && typeof v.$ngtrVal === 'number' && Object.keys(v).length === 1 ? cm.vals[v.$ngtrVal] : v; });
            delete cm.vals;
        }
        return rec;
    }
    /**
     * Serializa una grabación de forma compacta pero legible: una línea por elemento de
     * las listas largas (eventos, peticiones, temporizadores…) en lugar de JSON indentado.
     */
    function formatRecording(rec) {
        var LISTS = { timeline: 1, network: 1, layout: 1, timers: 1, locators: 1, sockets: 1, eventSources: 1, expectations: 1, errors: 1, cursor: 1, bodies: 1, samples: 1, paths: 1 };
        var parts = Object.keys(rec).map(function (k) {
            var v = rec[k];
            if (LISTS[k] && Array.isArray(v) && v.length) {
                return '  ' + JSON.stringify(k) + ': [\n' + v.map(function (x) { return '    ' + JSON.stringify(x); }).join(',\n') + '\n  ]';
            }
            if (k === 'app' || k === 'initialState' || k === 'determinism') {
                return '  ' + JSON.stringify(k) + ': {\n' + Object.keys(v || {}).map(function (kk) {
                    return '    ' + JSON.stringify(kk) + ': ' + JSON.stringify(v[kk]);
                }).join(',\n') + '\n  }';
            }
            return '  ' + JSON.stringify(k) + ': ' + JSON.stringify(v);
        });
        return '{\n' + parts.join(',\n') + '\n}\n';
    }
    return {
        version: 2,
        OWN_ATTR: OWN_ATTR,
        EVENT_DEFAULTS: EVENT_DEFAULTS,
        isVolatile: isVolatile,
        normUrl: normUrl,
        paramsScore: paramsScore,
        tolerantEqual: tolerantEqual,
        bodyScore: bodyScore,
        decodeData: decodeData,
        normalizeRecording: normalizeRecording,
        compactRecording: compactRecording,
        ASSET_CT: ASSET_CT,
        formatRecording: formatRecording,
        isOwn: isOwn,
        normText: normText,
        normHtml: normHtml,
        normClass: normClass,
        hash: hash,
        locate: locate,
        locKey: locKey,
        keyOf: keyOf,
        resolve: resolve,
        describe: describe,
        fingerprint: fingerprint,
        serialize: serialize,
        getAtPath: getAtPath,
        deepEqual: deepEqual,
        elementProps: elementProps,
        readProp: readProp,
        fmtOne: fmtOne,
        pathFrom: pathFrom,
        locateIn: locateIn,
        overlaySig: overlaySig,
        bodyOverlays: bodyOverlays,
        revive: revive,
        opaqueSet: opaqueSet,
        locInsideOpaque: locInsideOpaque,
        formatArgs: formatArgs,
        normError: normError,
        bytesToB64: bytesToB64,
        b64ToBytes: b64ToBytes
    };
}
/*</ngtr-core>*/
const core = createNgtrCore();
/* ---------------------------------------------------------------------------
 * Utilidades de Node (fuera del sandbox de jsdom)
 * ------------------------------------------------------------------------- */
const fs = require('fs');
const path = require('path');
const nodeTimers = require('timers');
const nodeUtil = require('util');
let nodeCrypto = null;
try {
    nodeCrypto = require('crypto');
}
catch (e) { /* noop */ }
const realProcess = (() => {
    try {
        return require('vm').runInThisContext('process');
    }
    catch (e) {
        return process;
    }
})();
const win = window;
const doc = document;
/**
 * Este fichero se compila con la misma configuración que tu app. Si aquí
 * async/await es nativo, en tu app también: zone.js no puede seguir esas
 * continuaciones y Angular dejaría de detectar cambios tras cada `await`,
 * justo al revés que en el navegador (Angular CLI sí los transpila).
 */
/* ---------------------------------------------------------------------------
 * Descubrimiento del workspace Angular (angular.json o project.json de Nx)
 * ------------------------------------------------------------------------- */
function readJson(file) {
    const text = fs.readFileSync(file, 'utf8');
    try {
        return JSON.parse(text);
    }
    catch (e) {
        return JSON.parse(text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''));
    }
}
function isInside(child, parent) {
    const rel = path.relative(parent, child);
    return !rel.startsWith('..') && !path.isAbsolute(rel);
}
function findUp(start, name) {
    let dir = start;
    for (let i = 0; i < 40; i++) {
        if (fs.existsSync(path.join(dir, name)))
            return dir;
        const parent = path.dirname(dir);
        if (parent === dir)
            return null;
        dir = parent;
    }
    return null;
}
/**
 * Configuración de build usada al grabar: la que tiene fileReplacements cuyos ficheros
 * sustitutos estaban cargados en la página (p. ej. environment.mock.ts con ng serve -c mock)
 * y cuyos originales no. null si no se puede deducir (se usa la de ng serve por defecto).
 */
function detectConfiguration(build, rec) {
    const mods = rec && rec.app && rec.app.srcModules;
    if (!Array.isArray(mods) || !mods.length || !build || !build.configurations)
        return null;
    const byContent = detectByContent(build, rec);
    if (byContent)
        return byContent;
    const norm = (p) => './' + String(p || '').replace(/\\/g, '/').replace(/^\.\//, '');
    const have = new Set(mods);
    let best = null;
    let bestN = 0;
    for (const name of Object.keys(build.configurations)) {
        const frs = build.configurations[name].fileReplacements || [];
        if (!frs.length)
            continue;
        const ok = frs.every((fr) => have.has(norm(fr.with || fr.replaceWith)) && !have.has(norm(fr.replace || fr.src)));
        if (ok && frs.length > bestN) {
            best = name;
            bestN = frs.length;
        }
    }
    return best;
}
/**
 * Webpack conserva la ruta del fichero sustituido (environment.ts) aunque su código sea el del
 * sustituto (environment.mock.ts): se compara el código grabado con el de cada candidato por
 * sus literales (textos y números), que sobreviven a la compilación.
 */
function detectByContent(build, rec) {
    const env = rec && rec.app && rec.app.envModules;
    if (!env || !Object.keys(env).length)
        return null;
    const lits = (code) => {
        const out = new Set();
        const re = /(['"`])((?:\\.|(?!\1)[^\\\n])*)\1|\b\d+(?:\.\d+)?\b/g;
        let m;
        while ((m = re.exec(code)))
            out.add(m[2] !== undefined ? m[2] : m[0]);
        return out;
    };
    const score = (a, b) => { let n = 0; a.forEach((x) => { if (b.has(x))
        n++; }); return n / Math.max(1, a.size); };
    const read = (p) => { try {
        return fs.readFileSync(path.resolve(findWorkspaceRoot(), p), 'utf8');
    }
    catch (e) {
        return null;
    } };
    const norm = (p) => './' + String(p || '').replace(/\\/g, '/').replace(/^\.\//, '');
    let best = null;
    let bestGain = 0;
    for (const name of Object.keys(build.configurations)) {
        const frs = build.configurations[name].fileReplacements || [];
        let gain = 0;
        let decided = 0;
        for (const fr of frs) {
            const rec0 = env[norm(fr.replace || fr.src)];
            if (rec0 == null)
                continue;
            const withCode = read(fr.with || fr.replaceWith);
            const origCode = read(fr.replace || fr.src);
            if (withCode == null || origCode == null)
                continue;
            const L = lits(rec0);
            const sw = score(lits(withCode), L);
            const so = score(lits(origCode), L);
            if (sw <= so) {
                gain = -1;
                break;
            }
            gain += sw - so;
            decided++;
        }
        if (decided && gain > bestGain) {
            best = name;
            bestGain = gain;
        }
    }
    return best;
}
let wsRootCache = null;
function findWorkspaceRoot() {
    if (wsRootCache)
        return wsRootCache;
    wsRootCache = findUp(SPEC_DIR, 'angular.json') || findUp(SPEC_DIR, 'project.json') || process.cwd();
    return wsRootCache;
}
function findWorkspace(rec) {
    let dir = SPEC_DIR;
    for (let i = 0; i < 40; i++) {
        const aj = path.join(dir, 'angular.json');
        if (fs.existsSync(aj)) {
            const ws = readJson(aj);
            const names = Object.keys(ws.projects || {});
            let name = CONFIG.project;
            if (!name) {
                const apps = names.filter((n) => (ws.projects[n].projectType || 'application') === 'application');
                const containing = apps
                    .filter((n) => isInside(SPEC_DIR, path.resolve(dir, ws.projects[n].root || '')))
                    .sort((a, b) => (ws.projects[b].root || '').length - (ws.projects[a].root || '').length);
                name = containing[0] || ws.defaultProject || apps[0] || names[0];
            }
            const proj = ws.projects[name];
            if (!proj)
                throw new Error(`No existe el proyecto "${name}" en ${aj}`);
            return buildInfo(dir, dir, name, proj.architect || proj.targets || {}, rec);
        }
        const pj = path.join(dir, 'project.json');
        if (fs.existsSync(pj)) {
            const p = readJson(pj);
            if (p.targets && p.targets.build) {
                const wsRoot = findUp(dir, 'nx.json') || dir;
                return buildInfo(wsRoot, dir, p.name || path.basename(dir), p.targets, rec);
            }
        }
        const parent = path.dirname(dir);
        if (parent === dir)
            break;
        dir = parent;
    }
    throw new Error('ng-test-recorder: no se encontró angular.json (ni project.json de Nx) subiendo desde ' + SPEC_DIR);
}
function buildInfo(wsRoot, projRoot, name, targets, rec) {
    const build = targets.build || {};
    const opts = build.options || {};
    let conf = CONFIG.buildConfiguration || detectConfiguration(build, rec);
    if (!conf) {
        const serve = targets.serve || {};
        const dc = serve.defaultConfiguration;
        const sc = dc && serve.configurations ? serve.configurations[dc] : null;
        const bt = (sc && (sc.browserTarget || sc.buildTarget)) || (serve.options && (serve.options.browserTarget || serve.options.buildTarget));
        if (bt && bt.split(':')[2])
            conf = bt.split(':')[2];
        if (!conf && build.configurations && build.configurations.development)
            conf = 'development';
    }
    const confOpts = (conf && build.configurations && build.configurations[conf]) || {};
    const merged = Object.assign({}, opts, confOpts);
    const resolveP = (p) => {
        if (!p)
            return null;
        const a = path.resolve(wsRoot, p);
        if (fs.existsSync(a))
            return a;
        const b = path.resolve(projRoot, p);
        return fs.existsSync(b) ? b : a;
    };
    const main = CONFIG.mainFile ? path.resolve(SPEC_DIR, CONFIG.mainFile) : resolveP(merged.main || merged.browser);
    if (!main || !fs.existsSync(main))
        throw new Error(`ng-test-recorder: no se encontró main.ts del proyecto "${name}" (${main}). Indica CONFIG.mainFile.`);
    const polyfills = [].concat(merged.polyfills || []);
    const fileReplacements = (merged.fileReplacements || []).map((r) => ({
        replace: resolveP(r.replace || r.src),
        with: resolveP(r.with || r.replaceWith)
    }));
    return { name, wsRoot, main, polyfills, fileReplacements, configuration: conf, resolveP };
}
/* ---------------------------------------------------------------------------
 * Utilidades
 * ------------------------------------------------------------------------- */
// Emparejado de peticiones y decodificación: en el núcleo compartido, para que el
// reproductor de la extensión y este lanzador se comporten exactamente igual.
const isVolatile = core.isVolatile;
const paramsScore = core.paramsScore;
const tolerantEqual = core.tolerantEqual;
const bodyScore = core.bodyScore;
const decodeData = core.decodeData;
function normUrl(url, appOrigin) { return core.normUrl(url, appOrigin, win.location.href); }
function shortUrl(u) {
    try {
        const x = new URL(u, win.location.href);
        return x.pathname + x.search;
    }
    catch (e) {
        return String(u);
    }
}
function makeRect(r) {
    r = r || {};
    const x = r.x != null ? r.x : r.left || 0;
    const y = r.y != null ? r.y : r.top || 0;
    const w = r.width || 0;
    const h = r.height || 0;
    const rect = { x, y, width: w, height: h, top: r.top != null ? r.top : y, left: r.left != null ? r.left : x, right: r.right != null ? r.right : x + w, bottom: r.bottom != null ? r.bottom : y + h };
    rect.toJSON = () => Object.assign({}, rect, { toJSON: undefined });
    return rect;
}
function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function diffSamples(expected, actual) {
    expected = expected || '';
    actual = actual || '';
    if (expected === actual)
        return '    (el texto visible coincide; difieren la estructura del DOM o los valores de formulario)';
    let i = 0;
    while (i < expected.length && i < actual.length && expected[i] === actual[i])
        i++;
    const from = Math.max(0, i - 60);
    return `    grabado : …${expected.slice(from, i + 90)}…\n    obtenido: …${actual.slice(from, i + 90)}…`;
}
function fmtValue(v) {
    const s = typeof v === 'string' ? JSON.stringify(v) : JSON.stringify(v);
    return s && s.length > 300 ? s.slice(0, 300) + '…' : s;
}
const RESOURCE_TAGS = /^(iframe|img|video|audio|object|embed|image|source|track)$/;
const CHECKPOINT_TYPES = /^(mousedown|pointerdown|keydown|click|dblclick|contextmenu|input|change|submit|touchstart)$/;
/** Ventana (ms de la grabación) en la que un evento generado por jsdom sustituye al grabado. */
const AUTO_EVENT_WINDOW = 100;
const OBSERVED_TYPES = ['mousedown', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', 'mouseover', 'mouseout', 'mouseenter', 'mouseleave',
    'pointerdown', 'pointerup', 'pointerover', 'pointerout', 'pointerenter', 'pointerleave', 'wheel', 'keydown', 'keyup', 'keypress', 'beforeinput',
    'input', 'change', 'submit', 'reset', 'select', 'focus', 'blur', 'touchstart', 'touchend', 'copy', 'cut', 'paste', 'scroll', 'toggle'];
/* ---------------------------------------------------------------------------
 * Reproducción de una grabación
 * ------------------------------------------------------------------------- */
class Replay {
    constructor(rec) {
        this.failures = [];
        this.warnings = [];
        this.restores = [];
        this.testErrors = [];
        this.jsdomNotes = [];
        this.stopped = false;
        this.spec = null;
        this.sched = null;
        this.group = -1;
        this.observed = [];
        this.dispatching = false;
        this.own = new WeakSet();
        this.viewport = {};
        this.hasFocus = true;
        this.visibility = 'visible';
        this.NativePromise = null;
        this.step = 0;
        /** Modo componente: bloque «component» de la grabación (null = test de aplicación). */
        this.cm = null;
        this.resolveOpts = undefined;
        this.fixture = null;
        this.cmHost = null;
        this.cmRoot = null;
        this.cmOutputs = [];
        this.fakeCalls = [];
        this.fakeObs = new Map();
        this.fakeStreams = {};
        // ------------------------------------------------------------------ informe
        this.traceLines = [];
        this.rec = rec;
    }
    /** Localizador de un elemento del test, en el mismo formato que los grabados (global o relativo al componente). */
    locateHere(el) {
        if (!this.cm || !this.cmHost)
            return core.locate(el);
        return core.locateIn(el, this.cmHost, core.bodyOverlays(doc, this.cmHost)) || core.locate(el);
    }
    /** Huella del DOM: de la app entera o, en modo componente, de su elemento y sus overlays. */
    fp() {
        const opaque = this.rec.app && this.rec.app.remoteTags;
        if (!this.cm || !this.cmHost)
            return core.fingerprint(doc, { opaque });
        return core.fingerprint(doc, { roots: [this.cmHost].concat(core.bodyOverlays(doc, this.cmHost)), noShadow: true, inner: true, opaque });
    }
    trace(msg) {
        if (!CONFIG.trace && !process.env.NGTR_TRACE)
            return;
        this.traceLines.push(`[${this.now().toFixed(1).padStart(9)} ms] ${msg}`);
    }
    fail(msg) { this.failures.push(msg); }
    warn(msg) { if (this.warnings.indexOf(msg) < 0)
        this.warnings.push(msg); }
    divergence(msg, detail) {
        const full = detail ? `${msg}\n${detail}` : msg;
        if (CONFIG.checkpoints === 'strict') {
            this.fail(full);
            this.stopped = true;
        }
        else
            this.warn(full);
    }
    onRestore(fn) { this.restores.push(fn); }
    defineProp(obj, prop, desc) {
        const had = Object.getOwnPropertyDescriptor(obj, prop);
        Object.defineProperty(obj, prop, Object.assign({ configurable: true }, desc));
        this.onRestore(() => {
            try {
                if (had)
                    Object.defineProperty(obj, prop, had);
                else
                    delete obj[prop];
            }
            catch (e) { /* noop */ }
        });
    }
    setGlobal(name, value) {
        this.defineProp(win, name, { value, writable: true, enumerable: false });
    }
    now() { return this.sched ? this.sched._currentTickTime : 0; }
    // ------------------------------------------------------------------ ciclo principal
    run() {
        const rec = this.rec;
        if (!rec || rec.format !== 'ng-test-recorder')
            throw new Error('El JSON no es una grabación de ng-test-recorder.');
        if (rec.version > 3)
            throw new Error(`Grabación versión ${rec.version}: actualiza el lanzador.`);
        core.normalizeRecording(rec);
        if (rec.component)
            this.prepareComponent();
        this.addRemoteDefinitions();
        if (NATIVE_ASYNC && !CONFIG.allowNativeAsync) {
            throw new Error([
                'ng-test-recorder: Jest está compilando tu app con async/await NATIVO (target > ES2016).',
                'zone.js no puede seguir esas continuaciones, así que Angular se comportaría distinto que en',
                'el navegador (donde Angular CLI sí transpila async/await). Es el mismo requisito que documenta',
                'jest-preset-angular: añade en el tsconfig que usa Jest (normalmente tsconfig.spec.json):',
                '',
                '    "compilerOptions": { "target": "ES2016" }',
                '',
                '(Si aun así quieres ejecutar, pon CONFIG.allowNativeAsync = true bajo tu responsabilidad.)'
            ].join('\n'));
        }
        const Z = win.Zone;
        if (!Z)
            throw new Error('ng-test-recorder necesita zone.js cargado (jest-preset-angular/setup-jest lo hace).');
        // El conductor de la reproducción vive en su propia zona, creada ANTES de
        // virtualizar la zona raíz: sus promesas nunca caen en el reloj virtual.
        const driver = Z.root.fork({ name: 'ngtr-driver' });
        return driver.run(() => this.runInDriver());
    }
    runInDriver() {
        return __awaiter(this, void 0, void 0, function* () {
            const rec = this.rec;
            let loadError = null;
            // globales que deje la app o los scripts de index.html (window.__mock…): se quitan al
            // terminar, para que no se cuelen en la siguiente grabación del mismo fichero
            const globalsBefore = new Set(Object.getOwnPropertyNames(win));
            this.onRestore(() => {
                for (const k of Object.getOwnPropertyNames(win)) {
                    if (globalsBefore.has(k))
                        continue;
                    try {
                        delete win[k];
                    }
                    catch (e) { /* no se puede borrar */ }
                }
            });
            try {
                this.setupDom();
                this.setupEnvironment();
                this.setupDeterminism();
                this.setupNetwork();
                this.setupStreams();
                this.setupPolyfills();
                this.setupLayout();
                this.setupObservers();
                this.setupResources();
                this.setupListenerTracking();
                this.setupConsole();
                // foto del estado (IndexedDB, Cache Storage, permisos…) y comprobación de que quedó igual
                yield this.restoreSnapshot();
                yield this.verifySnapshot();
                this.setupVirtualTime();
                try {
                    if (this.cm)
                        this.mountComponent();
                    else
                        this.loadApp();
                }
                catch (e) {
                    loadError = e;
                }
                if (!loadError) {
                    yield this.drain();
                    yield this.playTimeline();
                    if (!this.stopped)
                        this.finalChecks();
                }
            }
            finally {
                yield this.teardown();
            }
            if (loadError)
                throw loadError;
            this.report();
        });
    }
    // ------------------------------------------------------------------ foto del estado (librería)
    // initialState.snapshot la toma el builder por CDP al pulsar «Grabar» (host/snapshot.js):
    // cookies completas, IndexedDB, Cache Storage, permisos, historial… Aquí se restaura antes de
    // arrancar la app y se comprueba que quedó IGUAL; si no, el test falla antes de reproducir.
    snapDecode(v) {
        if (v === null || typeof v !== 'object')
            return v;
        if (Array.isArray(v))
            return v.map((x) => this.snapDecode(x));
        if (v.$u)
            return undefined;
        if (v.$n !== undefined)
            return Number(v.$n);
        if (v.$big !== undefined)
            return BigInt(v.$big);
        if (v.$d !== undefined)
            return new win.Date(v.$d);
        if (v.$re)
            return new win.RegExp(v.$re[0], v.$re[1]);
        if (v.$ab !== undefined) {
            const b = core.b64ToBytes(v.$ab);
            return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
        }
        if (v.$ta) {
            const b = core.b64ToBytes(v.v);
            const C = win[v.$ta] || global[v.$ta] || Uint8Array;
            const bytes = b.slice();
            return new C(bytes.buffer, 0, bytes.byteLength / (C.BYTES_PER_ELEMENT || 1));
        }
        if (v.$blob !== undefined) {
            const bytes = core.b64ToBytes(v.v);
            const blob = v.file && win.File ? new win.File([bytes], v.file.name, { type: v.$blob, lastModified: v.file.lastModified }) : new win.Blob([bytes], { type: v.$blob });
            (this.snapBlobs || (this.snapBlobs = new WeakMap())).set(blob, v);
            return blob;
        }
        if (v.$map)
            return new Map(v.$map.map((e) => [this.snapDecode(e[0]), this.snapDecode(e[1])]));
        if (v.$set)
            return new Set(v.$set.map((x) => this.snapDecode(x)));
        const src = v.$obj || v;
        const o = {};
        for (const k of Object.keys(src))
            o[k] = this.snapDecode(src[k]);
        return o;
    }
    /** Mismo formato que la captura en el navegador (para comparar lo restaurado con lo grabado). */
    snapEncode(v, depth = 0) {
        if (depth > 60)
            return { $cut: 1 };
        if (v === undefined)
            return { $u: 1 };
        if (v === null || typeof v === 'boolean' || typeof v === 'string')
            return v;
        if (typeof v === 'number')
            return isFinite(v) ? v : { $n: String(v) };
        if (typeof v === 'bigint')
            return { $big: String(v) };
        if (typeof v !== 'object')
            return { $u: 1 };
        const tag = Object.prototype.toString.call(v);
        if (tag === '[object Date]')
            return { $d: v.getTime() };
        if (tag === '[object RegExp]')
            return { $re: [v.source, v.flags] };
        if (tag === '[object ArrayBuffer]')
            return { $ab: core.bytesToB64(new Uint8Array(v)) };
        if (ArrayBuffer.isView(v))
            return { $ta: v.constructor.name, v: core.bytesToB64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) };
        if (this.snapBlobs && this.snapBlobs.has(v))
            return this.snapBlobs.get(v);
        if (tag === '[object Map]')
            return { $map: Array.from(v).map((e) => [this.snapEncode(e[0], depth + 1), this.snapEncode(e[1], depth + 1)]) };
        if (tag === '[object Set]')
            return { $set: Array.from(v).map((x) => this.snapEncode(x, depth + 1)) };
        if (Array.isArray(v))
            return v.map((x) => this.snapEncode(x, depth + 1));
        const o = {};
        let dollar = false;
        for (const k of Object.keys(v)) {
            if (k.charAt(0) === '$')
                dollar = true;
            o[k] = this.snapEncode(v[k], depth + 1);
        }
        return dollar ? { $obj: o } : o;
    }
    idbReq(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
    restoreSnapshot() {
        return __awaiter(this, void 0, void 0, function* () {
            const snap = this.rec.initialState && this.rec.initialState.snapshot;
            // IndexedDB: jsdom no la tiene; con fake-indexeddb en el proyecto, la app ve una base real
            // (vacía o con los datos que había al grabar)
            let FIDB = null;
            try {
                FIDB = require('fake-indexeddb');
            }
            catch (e) {
                FIDB = null;
            }
            const dbs = (snap && snap.indexedDB) || [];
            if (FIDB && FIDB.IDBFactory) {
                const names = ['indexedDB', 'IDBFactory', 'IDBKeyRange', 'IDBDatabase', 'IDBTransaction', 'IDBObjectStore', 'IDBIndex', 'IDBCursor', 'IDBCursorWithValue', 'IDBRequest', 'IDBOpenDBRequest', 'IDBVersionChangeEvent'];
                const saved = {};
                names.forEach((n) => { saved[n] = Object.getOwnPropertyDescriptor(win, n); });
                const factory = new FIDB.IDBFactory();
                names.forEach((n) => { try {
                    Object.defineProperty(win, n, { configurable: true, writable: true, value: n === 'indexedDB' ? factory : FIDB[n] });
                }
                catch (e) { /* noop */ } });
                this.onRestore(() => names.forEach((n) => { try {
                    if (saved[n])
                        Object.defineProperty(win, n, saved[n]);
                    else
                        delete win[n];
                }
                catch (e) { /* noop */ } }));
                for (const db of dbs) {
                    yield new Promise((resolve, reject) => {
                        const r = factory.open(db.name, db.version);
                        r.onupgradeneeded = () => {
                            const d = r.result;
                            for (const s of db.stores) {
                                const st = d.createObjectStore(s.name, { keyPath: s.keyPath == null ? undefined : s.keyPath, autoIncrement: !!s.autoIncrement });
                                for (const ix of s.indexes || [])
                                    st.createIndex(ix.name, ix.keyPath, { unique: !!ix.unique, multiEntry: !!ix.multiEntry });
                                for (const rec of s.records) {
                                    const val = this.snapDecode(rec[1]);
                                    if (s.keyPath == null)
                                        st.put(val, this.snapDecode(rec[0]));
                                    else
                                        st.put(val);
                                }
                            }
                        };
                        r.onsuccess = () => { r.result.close(); resolve(undefined); };
                        r.onerror = () => reject(r.error);
                    });
                }
                if (dbs.length)
                    this.trace(`IndexedDB restaurada: ${dbs.map((d) => `${d.name} v${d.version}`).join(', ')}`);
            }
            else if (dbs.length) {
                throw new Error(`ng-test-recorder: al grabar había datos en IndexedDB (${dbs.map((d) => d.name).join(', ')}) y jsdom no tiene IndexedDB.\n` +
                    'Instala fake-indexeddb en el proyecto para que el test los restaure:  npm i -D fake-indexeddb');
            }
            if (!snap)
                return;
            // Cache Storage
            if (snap.caches)
                this.installCaches(snap.caches);
            // permisos (Notification, navigator.permissions)
            const perms = snap.permissions || {};
            if (Object.keys(perms).length) {
                const prevN = Object.getOwnPropertyDescriptor(win, 'Notification');
                if (perms.notifications) {
                    const N = function Notification() { };
                    N.permission = perms.notifications;
                    N.requestPermission = () => Promise.resolve(perms.notifications);
                    Object.defineProperty(win, 'Notification', { configurable: true, writable: true, value: N });
                }
                const nav = win.navigator;
                const prevP = Object.getOwnPropertyDescriptor(nav, 'permissions');
                Object.defineProperty(nav, 'permissions', {
                    configurable: true,
                    value: { query: (d) => Promise.resolve({ name: d && d.name, state: perms[d && d.name] || 'prompt', onchange: null, addEventListener() { }, removeEventListener() { } }) }
                });
                this.onRestore(() => {
                    try {
                        if (prevN)
                            Object.defineProperty(win, 'Notification', prevN);
                        else
                            delete win.Notification;
                    }
                    catch (e) { /* noop */ }
                    try {
                        if (prevP)
                            Object.defineProperty(nav, 'permissions', prevP);
                        else
                            delete nav.permissions;
                    }
                    catch (e) { /* noop */ }
                });
            }
            // historial, referrer, window.name
            if (snap.history && snap.history.state != null && !(snap.history.state && snap.history.state.$u)) {
                try {
                    win.history.replaceState(this.snapDecode(snap.history.state), '', win.location.href);
                }
                catch (e) { /* noop */ }
            }
            if (snap.windowName) {
                const prev = win.name;
                win.name = snap.windowName;
                this.onRestore(() => { win.name = prev; });
            }
            if (snap.referrer) {
                const prev = Object.getOwnPropertyDescriptor(doc, 'referrer');
                Object.defineProperty(doc, 'referrer', { configurable: true, get: () => snap.referrer });
                this.onRestore(() => { try {
                    if (prev)
                        Object.defineProperty(doc, 'referrer', prev);
                    else
                        delete doc.referrer;
                }
                catch (e) { /* noop */ } });
            }
        });
    }
    installCaches(list) {
        const enc = new nodeUtil.TextDecoder();
        const bytesOf = (e) => (e.body ? core.b64ToBytes(e.body) : new Uint8Array(0));
        const abs = (req) => (typeof req === 'string' ? new URL(req, win.location.href).href : req && req.url ? new URL(req.url, win.location.href).href : String(req));
        class CachedResponse {
            constructor(e) {
                this._e = e;
                this.status = e.status;
                this.statusText = e.statusText || '';
                this.ok = e.status >= 200 && e.status < 300;
                this.url = e.url;
                this.type = e.type || 'basic';
                this.redirected = false;
                this.bodyUsed = false;
                const h = new Map((e.headers || []).map((x) => [String(x[0]).toLowerCase(), x[1]]));
                this.headers = { get: (k) => (h.has(String(k).toLowerCase()) ? h.get(String(k).toLowerCase()) : null), has: (k) => h.has(String(k).toLowerCase()), forEach: (fn) => h.forEach((v, k) => fn(v, k)), entries: () => h.entries(), keys: () => h.keys(), values: () => h.values(), [Symbol.iterator]: () => h.entries() };
            }
            text() { return Promise.resolve(enc.decode(bytesOf(this._e))); }
            json() { return this.text().then((t) => JSON.parse(t)); }
            arrayBuffer() { const b = bytesOf(this._e); return Promise.resolve(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
            blob() { return Promise.resolve(new win.Blob([bytesOf(this._e)], { type: this.headers.get('content-type') || '' })); }
            clone() { return new CachedResponse(this._e); }
        }
        const toEntry = (req, res) => __awaiter(this, void 0, void 0, function* () {
            let body = '';
            if (res && typeof res.arrayBuffer === 'function')
                body = core.bytesToB64(new Uint8Array(yield res.arrayBuffer()));
            else if (res && typeof res.text === 'function')
                body = Buffer.from(yield res.text()).toString('base64');
            const hs = [];
            if (res && res.headers && typeof res.headers.forEach === 'function')
                res.headers.forEach((v, k) => hs.push([k, v]));
            return { url: abs(req), method: (req && req.method) || 'GET', status: res ? res.status : 200, statusText: res ? res.statusText : '', type: 'basic', headers: hs, body };
        });
        class FakeCache {
            constructor(entries) { this.entries = entries.slice(); }
            find(req) { const url = abs(req); const m = (req && req.method) || 'GET'; return this.entries.filter((e) => e.url === url && e.method === m); }
            match(req) { const e = this.find(req)[0]; return Promise.resolve(e ? new CachedResponse(e) : undefined); }
            matchAll(req) { return Promise.resolve((req ? this.find(req) : this.entries).map((e) => new CachedResponse(e))); }
            keys() { return Promise.resolve(this.entries.map((e) => ({ url: e.url, method: e.method }))); }
            delete(req) { const f = this.find(req); this.entries = this.entries.filter((e) => f.indexOf(e) < 0); return Promise.resolve(f.length > 0); }
            put(req, res) {
                return __awaiter(this, void 0, void 0, function* () { const e = yield toEntry(req, res); yield this.delete(req); this.entries.push(e); });
            }
            add(req) {
                return __awaiter(this, void 0, void 0, function* () { const res = yield win.fetch(req); yield this.put(req, res); });
            }
            addAll(reqs) {
                return __awaiter(this, void 0, void 0, function* () { for (const r of reqs)
                    yield this.add(r); });
            }
        }
        const store = new Map(list.map((c) => [c.name, new FakeCache(c.entries.filter((e) => e.body != null))]));
        const storage = {
            open: (n) => { if (!store.has(n))
                store.set(n, new FakeCache([])); return Promise.resolve(store.get(n)); },
            has: (n) => Promise.resolve(store.has(n)),
            delete: (n) => Promise.resolve(store.delete(n)),
            keys: () => Promise.resolve(Array.from(store.keys())),
            match: (req) => __awaiter(this, void 0, void 0, function* () { for (const c of store.values()) {
                const r = yield c.match(req);
                if (r)
                    return r;
            } return undefined; })
        };
        const prev = Object.getOwnPropertyDescriptor(win, 'caches');
        Object.defineProperty(win, 'caches', { configurable: true, writable: true, value: storage });
        this.snapCaches = store;
        this.onRestore(() => { try {
            if (prev)
                Object.defineProperty(win, 'caches', prev);
            else
                delete win.caches;
        }
        catch (e) { /* noop */ } });
    }
    /** Lo restaurado debe ser idéntico a lo grabado: si no, el test falla aquí con el detalle. */
    verifySnapshot() {
        return __awaiter(this, void 0, void 0, function* () {
            const st = this.rec.initialState || {};
            const snap = st.snapshot;
            const diffs = [];
            // localStorage / sessionStorage
            for (const [label, area, rec] of [['localStorage', win.localStorage, st.storage && st.storage.local], ['sessionStorage', win.sessionStorage, st.storage && st.storage.session]]) {
                if (!rec || !area)
                    continue;
                for (const k of Object.keys(rec))
                    if (area.getItem(k) !== rec[k])
                        diffs.push(`${label}["${k}"]: grabado ${JSON.stringify(String(rec[k]).slice(0, 80))}, restaurado ${JSON.stringify(area.getItem(k))}`);
            }
            if (!snap || !snap.digest) {
                if (diffs.length)
                    throw new Error('ng-test-recorder: el estado inicial no se pudo calcar:\n  · ' + diffs.join('\n  · '));
                return;
            }
            // cookies visibles para la app
            const have = new Set(String(doc.cookie || '').split(';').map((p) => p.split('=')[0].trim()).filter(Boolean));
            for (const c of snap.digest.cookies || [])
                if (!have.has(c))
                    diffs.push(`cookie «${c}»: no se restauró`);
            // IndexedDB: se leen de vuelta todos los registros
            if (win.indexedDB && (snap.indexedDB || []).length) {
                for (const db of snap.indexedDB) {
                    let d;
                    try {
                        d = yield this.idbReq(win.indexedDB.open(db.name));
                    }
                    catch (e) {
                        diffs.push(`IndexedDB «${db.name}»: no se pudo abrir (${e && e.message || e})`);
                        continue;
                    }
                    if (d.version !== db.version)
                        diffs.push(`IndexedDB «${db.name}»: versión ${d.version}, grabada ${db.version}`);
                    for (const s of db.stores) {
                        const want = snap.digest.indexedDB[`${db.name}/${s.name}`];
                        if (!Array.prototype.slice.call(d.objectStoreNames).includes(s.name)) {
                            diffs.push(`IndexedDB «${db.name}/${s.name}»: falta el almacén`);
                            continue;
                        }
                        const tx = d.transaction([s.name], 'readonly');
                        const os = tx.objectStore(s.name);
                        const keys = yield this.idbReq(os.getAllKeys());
                        const vals = yield this.idbReq(os.getAll());
                        const recs = vals.map((v, i) => [this.snapEncode(keys[i]), this.snapEncode(v)]);
                        const h = core.hash(JSON.stringify(recs));
                        if (want && (want.n !== recs.length || want.h !== h))
                            diffs.push(`IndexedDB «${db.name}/${s.name}»: ${recs.length} registros restaurados (hash ${h}), grabados ${want.n} (hash ${want.h})`);
                    }
                    d.close();
                }
            }
            // Cache Storage
            for (const name of Object.keys(snap.digest.caches || {})) {
                const c = this.snapCaches && this.snapCaches.get(name);
                const got = c ? c.entries.map((e) => e.method + ' ' + e.url).sort() : [];
                const want = snap.digest.caches[name];
                if (JSON.stringify(got) !== JSON.stringify(want))
                    diffs.push(`Cache Storage «${name}»: ${got.length} entradas restauradas, grabadas ${want.length}`);
            }
            if (diffs.length)
                throw new Error('ng-test-recorder: el estado inicial no se pudo calcar (el test no reproduciría lo grabado):\n  · ' + diffs.join('\n  · '));
            this.trace('estado inicial calcado y comprobado (storage, cookies, IndexedDB, Cache Storage)');
        });
    }
    report() {
        const name = this.rec.name || 'grabación';
        if (this.failures.length) {
            const lines = [`✗ La reproducción de «${name}» NO coincide con lo grabado:`, ''];
            this.failures.forEach((f, i) => lines.push(`  ${i + 1}) ${f.replace(/\n/g, '\n     ')}`));
            if (this.warnings.length) {
                lines.push('', '  Avisos:');
                this.warnings.forEach((w) => lines.push(`   · ${w}`));
            }
            if (this.testErrors.length) {
                lines.push('', '  Errores de la app durante el test:');
                this.testErrors.slice(0, 10).forEach((e) => lines.push(`   · [t=${Math.round(e.t)}ms] ${e.m}`));
            }
            if (this.traceLines.length) {
                lines.push('', '  Traza (últimas 80 líneas):');
                this.traceLines.slice(-80).forEach((l) => lines.push('   ' + l));
            }
            throw new Error(lines.join('\n'));
        }
        if (CONFIG.logWarnings && (this.warnings.length || this.jsdomNotes.length)) {
            const all = this.warnings.concat(this.jsdomNotes.map((n) => `jsdom: ${n}`));
            // eslint-disable-next-line no-console
            console.warn(`ng-test-recorder · «${name}» pasó con avisos:\n` + all.map((w) => ` · ${w}`).join('\n'));
        }
    }
    // ------------------------------------------------------------------ DOM y URL iniciales
    setupDom() {
        const app = this.rec.app || {};
        const html = doc.documentElement;
        const body = doc.body;
        const htmlAttrs = Array.from(html.attributes).map((a) => [a.name, a.value]);
        const bodyAttrs = Array.from(body.attributes).map((a) => [a.name, a.value]);
        const headHtml = doc.head.innerHTML;
        const startUrl = win.location.href;
        this.onRestore(() => {
            body.innerHTML = '';
            Array.from(html.attributes).forEach((a) => html.removeAttribute(a.name));
            htmlAttrs.forEach(([k, v]) => html.setAttribute(k, v));
            Array.from(body.attributes).forEach((a) => body.removeAttribute(a.name));
            bodyAttrs.forEach(([k, v]) => body.setAttribute(k, v));
            doc.head.innerHTML = headHtml;
            try {
                win.history.replaceState(null, '', startUrl);
            }
            catch (e) { /* noop */ }
        });
        Array.from(html.attributes).forEach((a) => html.removeAttribute(a.name));
        Object.keys(app.htmlAttrs || {}).forEach((k) => { try {
            html.setAttribute(k, app.htmlAttrs[k]);
        }
        catch (e) { /* noop */ } });
        doc.head.innerHTML = '';
        if (app.baseHref != null) {
            const base = doc.createElement('base');
            base.setAttribute('href', app.baseHref);
            doc.head.appendChild(base);
        }
        doc.title = app.title || '';
        Array.from(body.attributes).forEach((a) => body.removeAttribute(a.name));
        Object.keys(app.bodyAttrs || {}).forEach((k) => { try {
            body.setAttribute(k, app.bodyAttrs[k]);
        }
        catch (e) { /* noop */ } });
        body.innerHTML = app.bodyHtml || '';
        const u = new URL(app.url);
        win.history.replaceState(null, '', u.pathname + u.search + u.hash);
        if (u.origin !== win.location.origin) {
            this.warn(`La grabación se hizo en ${u.origin} y el test corre en ${win.location.origin}. Las URLs de la app se tratan como equivalentes; ajusta la línea @jest-environment-options del principio para usar el mismo origen.`);
        }
    }
    // ------------------------------------------------------------------ entorno
    setupEnvironment() {
        const st = this.rec.initialState || {};
        const env = st.environment || {};
        const nav = win.navigator;
        const navProps = { language: env.language, languages: env.languages && Object.freeze(env.languages.slice()), userAgent: env.userAgent, platform: env.platform, onLine: env.online, maxTouchPoints: env.maxTouchPoints };
        Object.keys(navProps).forEach((k) => {
            if (navProps[k] === undefined)
                return;
            const v = navProps[k];
            this.defineProp(nav, k, { get: () => (k === 'onLine' ? this.online : v) });
        });
        this.online = env.online !== false;
        this.viewport = Object.assign({ innerWidth: 1280, innerHeight: 800, outerWidth: 1280, outerHeight: 900, devicePixelRatio: 1, scrollX: 0, scrollY: 0 }, env.viewport || {});
        ['innerWidth', 'innerHeight', 'outerWidth', 'outerHeight', 'devicePixelRatio'].forEach((k) => this.defineProp(win, k, { get: () => this.viewport[k] }));
        this.defineProp(win, 'scrollX', { get: () => this.viewport.scrollX });
        this.defineProp(win, 'pageXOffset', { get: () => this.viewport.scrollX });
        this.defineProp(win, 'scrollY', { get: () => this.viewport.scrollY });
        this.defineProp(win, 'pageYOffset', { get: () => this.viewport.scrollY });
        if (env.screen && win.screen)
            Object.keys(env.screen).forEach((k) => this.defineProp(win.screen, k, { get: () => env.screen[k] }));
        this.visibility = env.visibility || 'visible';
        this.hasFocus = env.hasFocus !== false;
        this.defineProp(doc, 'visibilityState', { get: () => this.visibility });
        this.defineProp(doc, 'hidden', { get: () => this.visibility === 'hidden' });
        this.defineProp(doc, 'hasFocus', { value: () => this.hasFocus, writable: true });
        const ready = (st.readyState || []).slice().sort((a, b) => a.t - b.t);
        this.defineProp(doc, 'readyState', {
            get: () => {
                let s = ready.length ? ready[0].s : 'complete';
                for (const r of ready)
                    if (r.t <= this.now() + 1e-6)
                        s = r.s;
                return s;
            }
        });
        if (env.timezone) {
            const prev = realProcess.env.TZ;
            realProcess.env.TZ = env.timezone;
            this.onRestore(() => { if (prev === undefined)
                delete realProcess.env.TZ;
            else
                realProcess.env.TZ = prev; });
            try {
                const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
                if (tz !== env.timezone)
                    this.warn(`No se pudo fijar la zona horaria ${env.timezone} (Node usa ${tz}).`);
            }
            catch (e) { /* noop */ }
        }
        try {
            const loc = Intl.DateTimeFormat().resolvedOptions().locale;
            if (env.locale && loc !== env.locale)
                this.warn(`Locale por defecto de Intl distinto: grabado ${env.locale}, Node ${loc} (solo afecta a Intl sin locale explícito).`);
        }
        catch (e) { /* noop */ }
        // Almacenamiento y cookies tal y como estaban al cargar la página
        const fill = (storage, data) => {
            storage.clear();
            Object.keys(data || {}).forEach((k) => storage.setItem(k, data[k]));
        };
        fill(win.localStorage, st.storage && st.storage.local);
        fill(win.sessionStorage, st.storage && st.storage.session);
        this.onRestore(() => { win.localStorage.clear(); win.sessionStorage.clear(); });
        this.clearCookies();
        this.setCookies(st.cookies || '', false);
        this.onRestore(() => this.clearCookies());
    }
    cookieMap() {
        const m = {};
        String(doc.cookie || '').split(';').forEach((p) => {
            const i = p.indexOf('=');
            const k = (i < 0 ? p : p.slice(0, i)).trim();
            if (k)
                m[k] = i < 0 ? '' : p.slice(i + 1).trim();
        });
        return m;
    }
    clearCookies() {
        Object.keys(this.cookieMap()).forEach((k) => { doc.cookie = `${k}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`; });
    }
    setCookies(str, removeMissing) {
        const want = {};
        String(str || '').split(';').forEach((p) => {
            const i = p.indexOf('=');
            const k = (i < 0 ? p : p.slice(0, i)).trim();
            if (k)
                want[k] = i < 0 ? '' : p.slice(i + 1).trim();
        });
        if (removeMissing) {
            Object.keys(this.cookieMap()).forEach((k) => { if (!(k in want))
                doc.cookie = `${k}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`; });
        }
        Object.keys(want).forEach((k) => { doc.cookie = `${k}=${want[k]}; path=/`; });
    }
    applyCookies(entry) {
        if (entry && entry.cookies != null)
            this.setCookies(entry.cookies, true);
    }
    // ------------------------------------------------------------------ aleatoriedad y diálogos
    setupDeterminism() {
        const det = this.rec.determinism || {};
        const seed = Number(this.rec.initialState && this.rec.initialState.startEpoch) || 1;
        const prng = mulberry32(seed);
        const rnd = det.random || [];
        let ri = 0;
        const origRandom = Math.random;
        // Jest formatea pilas de error con source-map DENTRO del sandbox, y eso usa
        // Math.random: esas llamadas no deben consumir la secuencia de la app.
        let inStack = 0;
        const stackPrng = mulberry32(seed ^ 0x9e3779b9);
        const origPST = win.Error.prepareStackTrace;
        if (typeof origPST === 'function') {
            this.defineProp(win.Error, 'prepareStackTrace', {
                writable: true,
                value: function (err, frames) { inStack++; try {
                    return origPST.call(this, err, frames);
                }
                finally {
                    inStack--;
                } }
            });
        }
        Math.random = () => {
            if (inStack)
                return stackPrng();
            if (ri < rnd.length)
                return rnd[ri++];
            if (ri++ === rnd.length)
                this.warn(`La app pidió más números aleatorios (${rnd.length} grabados); el resto sale de un generador con semilla fija.`);
            return prng();
        };
        this.onRestore(() => { Math.random = origRandom; });
        const cryptoList = det.crypto || [];
        let ci = 0;
        const self = this;
        const fillRandom = (arr) => {
            const e = cryptoList[ci];
            const view = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
            if (e && e.fn === 'getRandomValues' && e.len === arr.length && e.type === arr.constructor.name) {
                ci++;
                view.set(core.b64ToBytes(e.b64).subarray(0, view.length));
            }
            else {
                self.warn('crypto.getRandomValues se llamó de forma distinta a la grabación; se usaron valores con semilla fija.');
                for (let i = 0; i < view.length; i++)
                    view[i] = Math.floor(prng() * 256);
            }
            return arr;
        };
        const randomUUID = () => {
            const e = cryptoList[ci];
            if (e && e.fn === 'randomUUID') {
                ci++;
                return e.v;
            }
            self.warn('crypto.randomUUID se llamó de forma distinta a la grabación; se generó un UUID con semilla fija.');
            const h = [];
            for (let i = 0; i < 16; i++)
                h.push(('0' + Math.floor(prng() * 256).toString(16)).slice(-2));
            return `${h.slice(0, 4).join('')}-${h.slice(4, 6).join('')}-4${h.slice(6, 8).join('').slice(1)}-a${h.slice(8, 10).join('').slice(1)}-${h.slice(10).join('')}`;
        };
        let cryptoObj = win.crypto;
        if (!cryptoObj) {
            cryptoObj = {};
            this.setGlobal('crypto', cryptoObj);
        }
        this.defineProp(cryptoObj, 'getRandomValues', { value: fillRandom, writable: true });
        this.defineProp(cryptoObj, 'randomUUID', { value: randomUUID, writable: true });
        if (!cryptoObj.subtle && nodeCrypto && nodeCrypto.webcrypto)
            this.defineProp(cryptoObj, 'subtle', { value: nodeCrypto.webcrypto.subtle });
        const dialogs = (det.dialogs || []).slice();
        const takeDialog = (fn, dflt) => {
            const d = dialogs.shift();
            if (!d || d.fn !== fn) {
                this.warn(`window.${fn}() no coincide con la grabación; se devolvió ${JSON.stringify(dflt)}.`);
                return dflt;
            }
            return d.ret;
        };
        this.setGlobal('alert', () => { takeDialog('alert', undefined); });
        this.setGlobal('confirm', () => !!takeDialog('confirm', false));
        this.setGlobal('prompt', () => takeDialog('prompt', null));
        this.setGlobal('open', () => null);
        this.setGlobal('print', () => undefined);
        if (win.navigator && !win.navigator.sendBeacon)
            this.defineProp(win.navigator, 'sendBeacon', { value: () => true, writable: true });
    }
    // ------------------------------------------------------------------ red
    setupNetwork() {
        const ctx = this;
        const appOrigin = (this.rec.app && this.rec.app.origin) || win.location.origin;
        const entries = (this.rec.network || []).map((e, i) => ({ e, i, used: false, n: normUrl(e.url, appOrigin) }));
        this.net = {
            entries,
            take(method, url, body, kind) {
                const n = normUrl(url, appOrigin);
                let best = null;
                let bestScore = -1;
                for (const c of entries) {
                    if (c.used || c.e.method !== method || c.n.base !== n.base)
                        continue;
                    const qs = paramsScore(c.n.params, n.params);
                    if (!qs)
                        continue;
                    const score = qs * 10 + bodyScore(c.e.reqBody, body);
                    if (score > bestScore) {
                        best = c;
                        bestScore = score;
                    }
                }
                if (!best) {
                    const msg = `${kind} ${method} ${shortUrl(url)} no estaba en la grabación (t=${Math.round(ctx.now())} ms).`;
                    if (CONFIG.unmatchedRequests === 'fail')
                        ctx.fail(msg);
                    else
                        ctx.warn(msg);
                    return null;
                }
                best.used = true;
                if (bestScore % 10 === 0 && (best.e.reqBody || body))
                    ctx.warn(`El cuerpo de ${method} ${shortUrl(url)} difiere del grabado; se usó la respuesta grabada.`);
                ctx.trace(`red  ${kind} ${method} ${shortUrl(url)} → grabada #${best.e.id} (pedida al grabar en ${best.e.tReq} ms, respuesta en ${best.e.tRes} ms)`);
                return best.e;
            },
            delayFor(e) {
                const now = ctx.now();
                const latency = Math.max(0, e.tRes - e.tReq);
                return Math.max(e.tRes, now + latency) - now;
            }
        };
        this.setGlobal('XMLHttpRequest', createFakeXHR(this));
        if (!win.Headers)
            this.setGlobal('Headers', FakeHeaders);
        if (!win.Response)
            this.setGlobal('Response', createFakeResponse(this));
        if (!win.Request)
            this.setGlobal('Request', createFakeRequest());
        this.setGlobal('fetch', createFakeFetch(this));
    }
    mapUrl(u) {
        const appOrigin = this.rec.app && this.rec.app.origin;
        if (appOrigin && typeof u === 'string' && u.indexOf(appOrigin) === 0)
            return win.location.origin + u.slice(appOrigin.length);
        return u;
    }
    bodyForMatch(body) {
        if (body == null)
            return null;
        if (typeof body === 'string')
            return { t: 'text', v: body };
        const tag = Object.prototype.toString.call(body);
        if (tag === '[object URLSearchParams]')
            return { t: 'text', v: body.toString() };
        if (tag === '[object FormData]') {
            const v = [];
            body.forEach((val, key) => v.push([key, typeof val === 'string' ? val : { file: val.name, type: val.type, size: val.size }]));
            return { t: 'form', v };
        }
        if (tag === '[object ArrayBuffer]')
            return { t: 'b64', v: core.bytesToB64(new Uint8Array(body)) };
        if (ArrayBuffer.isView(body))
            return { t: 'b64', v: core.bytesToB64(new Uint8Array(body.buffer, body.byteOffset, body.byteLength)) };
        if (tag === '[object Blob]' || tag === '[object File]')
            return { t: 'blob', v: null };
        if (body.nodeType === 9)
            return { t: 'text', v: new win.XMLSerializer().serializeToString(body) };
        return { t: 'text', v: String(body) };
    }
    /**
     * Cuerpo que no se grabó: código o recurso estático pedido con fetch (Jest no lo ejecuta)
     * o una respuesta que llegó cuando la grabación ya superaba su tope de memoria.
     */
    omittedBody(b) {
        if (!b || b.t !== 'omit')
            return false;
        if (b.cap)
            this.warn(`Una respuesta (${b.ct || 'sin tipo'}) no se guardó al grabar porque la grabación superaba su tope de tamaño: se entrega vacía.`);
        else
            this.trace(`respuesta ${b.ct} sin cuerpo grabado (recurso estático) → vacía`);
        return true;
    }
    bodyBytes(b) {
        if (!b || this.omittedBody(b))
            return new Uint8Array(0);
        if (b.t === 'b64')
            return core.b64ToBytes(b.v || '');
        return new nodeUtil.TextEncoder().encode(String(b.v == null ? '' : b.v));
    }
    bodyText(b) {
        if (!b || this.omittedBody(b))
            return '';
        if (b.t === 'b64')
            return new nodeUtil.TextDecoder('utf-8').decode(core.b64ToBytes(b.v || ''));
        if (b.t === 'form')
            return JSON.stringify(b.v);
        return String(b.v == null ? '' : b.v);
    }
    /** Programa fn dentro de la zona actual como macrotarea del reloj virtual. */
    later(delay, fn, zone) {
        const Z = win.Zone;
        const z = zone || Z.current;
        const ms = Math.max(0, delay || 0);
        return z.scheduleMacroTask('ngtr.net', fn, { args: [null, ms], isPeriodic: false }, (task) => {
            task.data.handleId = nodeTimers.setTimeout(() => task.invoke(), ms);
        }, (task) => {
            nodeTimers.clearTimeout(task.data.handleId);
        });
    }
    cancel(task) {
        try {
            if (task && task.state === 'scheduled')
                task.zone.cancelTask(task);
        }
        catch (e) { /* noop */ }
    }
    reportUncaught(e) {
        this.testErrors.push({ t: this.now(), m: 'Uncaught ' + core.fmtOne(e) });
    }
    // ------------------------------------------------------------------ WebSocket y EventSource
    setupStreams() {
        const appOrigin = (this.rec.app && this.rec.app.origin) || win.location.origin;
        const pools = {
            ws: (this.rec.sockets || []).map((s) => ({ s, used: false, key: normUrl(s.url, appOrigin).base })),
            es: (this.rec.eventSources || []).map((s) => ({ s, used: false, key: normUrl(s.url, appOrigin).base }))
        };
        this.streams = pools;
        this.streamTake = (kind, url) => {
            const key = normUrl(url, appOrigin).base;
            const c = pools[kind].find((x) => !x.used && x.key === key);
            if (!c)
                return null;
            c.used = true;
            return c.s;
        };
        this.setGlobal('WebSocket', createFakeWebSocket(this));
        this.setGlobal('EventSource', createFakeEventSource(this));
    }
    // ------------------------------------------------------------------ polyfills de navegador
    setupPolyfills() {
        const ctx = this;
        const E = win.Element.prototype;
        const H = win.HTMLElement.prototype;
        this.defineProp(E, 'scrollIntoView', { value: function () { }, writable: true });
        const elScroll = function (a, b) {
            const o = typeof a === 'object' && a ? a : { left: a, top: b };
            ctx.layoutSetScroll(this, o.top, o.left);
        };
        const elScrollBy = function (a, b) {
            const o = typeof a === 'object' && a ? a : { left: a, top: b };
            ctx.layoutSetScroll(this, (this.scrollTop || 0) + (o.top || 0), (this.scrollLeft || 0) + (o.left || 0));
        };
        this.defineProp(E, 'scrollTo', { value: elScroll, writable: true });
        this.defineProp(E, 'scroll', { value: elScroll, writable: true });
        this.defineProp(E, 'scrollBy', { value: elScrollBy, writable: true });
        const winScroll = (a, b) => {
            const o = typeof a === 'object' && a ? a : { left: a, top: b };
            if (o.left != null)
                this.viewport.scrollX = o.left;
            if (o.top != null)
                this.viewport.scrollY = o.top;
        };
        this.setGlobal('scrollTo', winScroll);
        this.setGlobal('scroll', winScroll);
        this.setGlobal('scrollBy', (a, b) => {
            const o = typeof a === 'object' && a ? a : { left: a, top: b };
            this.viewport.scrollX += o.left || 0;
            this.viewport.scrollY += o.top || 0;
        });
        if (!('innerText' in H)) {
            this.defineProp(H, 'innerText', {
                get() { return String(this.textContent || ''); },
                set(v) { this.textContent = v; }
            });
        }
        this.defineProp(E, 'animate', { value: createAnimate(this), writable: true });
        this.defineProp(win, 'getComputedStyle', { value: createComputedStyle(win.getComputedStyle), writable: true });
        if (!E.getAnimations)
            this.defineProp(E, 'getAnimations', { value: () => [], writable: true });
        if (!doc.getAnimations)
            this.defineProp(doc, 'getAnimations', { value: () => [], writable: true });
        if (typeof win.structuredClone !== 'function') {
            this.setGlobal('structuredClone', (v) => decodeData(JSON.parse(JSON.stringify(encodeForClone(v)))));
        }
        if (!win.TextEncoder)
            this.setGlobal('TextEncoder', nodeUtil.TextEncoder);
        if (!win.TextDecoder)
            this.setGlobal('TextDecoder', nodeUtil.TextDecoder);
        if (!win.DOMRect) {
            const DOMRect = function (x = 0, y = 0, w = 0, h = 0) { return makeRect({ x, y, width: w, height: h }); };
            this.setGlobal('DOMRect', DOMRect);
            this.setGlobal('DOMRectReadOnly', DOMRect);
        }
        if (!win.PointerEvent) {
            class PointerEvent extends win.MouseEvent {
                constructor(type, init = {}) {
                    super(type, init);
                    ['pointerId', 'pointerType', 'isPrimary', 'width', 'height', 'pressure', 'tangentialPressure', 'tiltX', 'tiltY', 'twist'].forEach((k) => {
                        // valores por defecto del estándar (los mismos que omite el grabador: core.EVENT_DEFAULTS)
                        Object.defineProperty(this, k, { value: init[k] != null ? init[k] : core.EVENT_DEFAULTS[k] });
                    });
                }
            }
            this.setGlobal('PointerEvent', PointerEvent);
        }
        if (!win.CSS)
            this.setGlobal('CSS', { supports: () => false, escape: (s) => String(s).replace(/[^a-zA-Z0-9_-]/g, (c) => '\\' + c) });
        if (win.URL && !win.URL.createObjectURL) {
            let n = 0;
            this.defineProp(win.URL, 'createObjectURL', { value: () => `blob:${win.location.origin}/ngtr-${++n}`, writable: true });
            this.defineProp(win.URL, 'revokeObjectURL', { value: () => undefined, writable: true });
        }
        if (!doc.fonts) {
            this.defineProp(doc, 'fonts', { value: { status: 'loaded', ready: win.Promise.resolve(), check: () => true, load: () => win.Promise.resolve([]), addEventListener() { }, removeEventListener() { }, forEach() { } } });
        }
        if (win.navigator && !win.navigator.clipboard) {
            let clip = '';
            this.defineProp(win.navigator, 'clipboard', { value: { writeText: (t) => { clip = String(t); return win.Promise.resolve(); }, readText: () => win.Promise.resolve(clip) } });
        }
        const Dlg = win.HTMLDialogElement && win.HTMLDialogElement.prototype;
        if (Dlg && !Dlg.showModal) {
            this.defineProp(Dlg, 'showModal', { value: function () { this.setAttribute('open', ''); }, writable: true });
            this.defineProp(Dlg, 'show', { value: function () { this.setAttribute('open', ''); }, writable: true });
            this.defineProp(Dlg, 'close', { value: function (v) { this.removeAttribute('open'); if (v !== undefined)
                    this.returnValue = v; this.dispatchEvent(new win.Event('close')); }, writable: true });
        }
        // matchMedia con los resultados grabados
        const table = {};
        const det = this.rec.determinism || {};
        Object.keys(det.media || {}).forEach((q) => { table[q.replace(/\s+/g, '').toLowerCase()] = det.media[q]; });
        const lists = [];
        const valueAt = (q) => {
            const arr = table[q.replace(/\s+/g, '').toLowerCase()];
            if (!arr || !arr.length) {
                this.warn(`matchMedia("${q}") no se evaluó durante la grabación; devuelve false.`);
                return false;
            }
            let m = arr[0].m;
            for (const x of arr)
                if (x.t <= this.now() + 1e-6)
                    m = x.m;
            return m;
        };
        const ET = win.EventTarget;
        class MediaQueryList extends ET {
            constructor(q) {
                super();
                this.media = q;
                this.onchange = null;
                this._fns = new Map();
            }
            get matches() { return valueAt(this.media); }
            addListener(fn) { if (typeof fn === 'function' && !this._fns.has(fn)) {
                this._fns.set(fn, true);
                this.addEventListener('change', fn);
            } }
            removeListener(fn) { if (this._fns.has(fn)) {
                this._fns.delete(fn);
                this.removeEventListener('change', fn);
            } }
        }
        this.mediaChange = (q, m) => {
            const key = q.replace(/\s+/g, '').toLowerCase();
            for (const l of lists) {
                if (l.media.replace(/\s+/g, '').toLowerCase() !== key)
                    continue;
                const ev = new win.Event('change');
                Object.defineProperty(ev, 'matches', { value: m });
                Object.defineProperty(ev, 'media', { value: l.media });
                this.own.add(ev);
                if (typeof l.onchange === 'function') {
                    try {
                        l.onchange.call(l, ev);
                    }
                    catch (e) {
                        this.reportUncaught(e);
                    }
                }
                l.dispatchEvent(ev);
            }
        };
        this.setGlobal('matchMedia', (q) => {
            const l = new MediaQueryList(String(q));
            lists.push(l);
            return l;
        });
    }
    // ------------------------------------------------------------------ layout grabado
    setupLayout() {
        const store = new Map();
        for (const l of this.rec.layout || []) {
            let m = store.get(l.p);
            if (!m) {
                m = {};
                store.set(l.p, m);
            }
            (m[l.k] = m[l.k] || []).push(l);
        }
        const scrollOverride = new WeakMap();
        const ctx = this;
        const lookup = (el, prop) => {
            const key = core.keyOf(el);
            const m = key && store.get(key);
            const arr = m && m[prop];
            let v;
            let t = -Infinity;
            if (arr) {
                v = arr[0].v;
                t = arr[0].t;
                for (const x of arr) {
                    if (x.t <= ctx.now() + 1e-6) {
                        v = x.v;
                        t = x.t;
                    }
                    else
                        break;
                }
            }
            if (prop === 'scrollTop' || prop === 'scrollLeft') {
                const o = scrollOverride.get(el);
                if (o && o[prop] && o[prop].t >= t)
                    return o[prop].v;
            }
            return v;
        };
        this.layoutSetScroll = (el, top, left) => {
            let o = scrollOverride.get(el);
            if (!o) {
                o = {};
                scrollOverride.set(el, o);
            }
            if (top != null)
                o.scrollTop = { v: Math.max(0, Number(top) || 0), t: this.now() };
            if (left != null)
                o.scrollLeft = { v: Math.max(0, Number(left) || 0), t: this.now() };
        };
        const patch = (proto, prop) => {
            const d = Object.getOwnPropertyDescriptor(proto, prop);
            const orig = d && d.get;
            const isScroll = prop === 'scrollTop' || prop === 'scrollLeft';
            this.defineProp(proto, prop, {
                enumerable: d ? d.enumerable : true,
                get() {
                    const v = lookup(this, prop);
                    if (v !== undefined)
                        return v;
                    if (this === doc.documentElement && (prop === 'clientWidth' || prop === 'clientHeight'))
                        return prop === 'clientWidth' ? ctx.viewport.innerWidth : ctx.viewport.innerHeight;
                    return orig ? orig.call(this) : 0;
                },
                set: isScroll ? function (v) { ctx.layoutSetScroll(this, prop === 'scrollTop' ? v : null, prop === 'scrollLeft' ? v : null); } : (d && d.set)
            });
        };
        ['offsetWidth', 'offsetHeight', 'offsetTop', 'offsetLeft'].forEach((p) => patch(win.HTMLElement.prototype, p));
        ['clientWidth', 'clientHeight', 'clientTop', 'clientLeft', 'scrollWidth', 'scrollHeight', 'scrollTop', 'scrollLeft'].forEach((p) => patch(win.Element.prototype, p));
        const origRect = win.Element.prototype.getBoundingClientRect;
        this.defineProp(win.Element.prototype, 'getBoundingClientRect', {
            writable: true,
            value: function getBoundingClientRect() {
                const v = lookup(this, 'rect');
                return v ? makeRect(v) : origRect.call(this);
            }
        });
    }
    // ------------------------------------------------------------------ Intersection/Resize observers
    setupObservers() {
        const ctx = this;
        const hubs = { io: [], ro: [] };
        const make = (kind) => class {
            constructor(cb, opts) {
                this._cb = cb;
                this._targets = new Set();
                this._dead = false;
                this.root = (opts && opts.root) || null;
                this.rootMargin = (opts && opts.rootMargin) || '0px';
                this.thresholds = [].concat(opts && opts.threshold != null ? opts.threshold : 0);
                hubs[kind].push(this);
            }
            observe(el) { this._targets.add(el); this._dead = false; }
            unobserve(el) { this._targets.delete(el); }
            disconnect() { this._targets.clear(); this._dead = true; }
            takeRecords() { return []; }
        };
        this.setGlobal('IntersectionObserver', make('io'));
        this.setGlobal('ResizeObserver', make('ro'));
        this.deliverObservation = (item) => {
            const obs = hubs[item.kind][item.idx];
            const label = item.kind === 'io' ? 'IntersectionObserver' : 'ResizeObserver';
            if (!obs) {
                ctx.divergence(`La app creó menos ${label} que en la grabación (falta el nº ${item.idx + 1}) en t=${item.t} ms.`);
                return;
            }
            if (obs._dead)
                return;
            const entries = [];
            for (const en of item.entries || []) {
                const r = core.resolve(en.target, doc);
                if (!r) {
                    ctx.divergence(`${label}: no se encontró ${core.describe(en.target)} en t=${item.t} ms.`);
                    return;
                }
                if (item.kind === 'io') {
                    entries.push({ target: r.el, isIntersecting: en.isIntersecting, intersectionRatio: en.intersectionRatio, time: en.time, boundingClientRect: makeRect(en.boundingClientRect), intersectionRect: makeRect(en.intersectionRect), rootBounds: en.rootBounds ? makeRect(en.rootBounds) : null });
                }
                else {
                    entries.push({ target: r.el, contentRect: makeRect(en.contentRect), borderBoxSize: en.borderBoxSize || [], contentBoxSize: en.contentBoxSize || [], devicePixelContentBoxSize: en.devicePixelContentBoxSize || [] });
                }
            }
            if (!entries.length)
                return;
            try {
                obs._cb.call(obs, entries, obs);
            }
            catch (e) {
                ctx.reportUncaught(e);
            }
        };
    }
    // ------------------------------------------------------------------ iframes / imágenes
    setupResources() {
        const suppress = (e) => {
            if (this.own.has(e))
                return;
            const t = e.target;
            if (t && t.nodeType === 1 && RESOURCE_TAGS.test(t.localName))
                e.stopImmediatePropagation();
        };
        doc.addEventListener('load', suppress, true);
        doc.addEventListener('error', suppress, true);
        this.onRestore(() => {
            doc.removeEventListener('load', suppress, true);
            doc.removeEventListener('error', suppress, true);
        });
    }
    // ------------------------------------------------------------------ limpieza de listeners globales
    setupListenerTracking() {
        const tracked = [];
        const targets = [win, doc, doc.documentElement, doc.body];
        for (const target of targets) {
            const add = target.addEventListener;
            this.defineProp(target, 'addEventListener', {
                writable: true,
                value: function (type, fn, opts) {
                    tracked.push([target, type, fn, opts]);
                    return add.call(this, type, fn, opts);
                }
            });
        }
        const onProps = ['onmessage', 'onresize', 'onpopstate', 'onhashchange', 'onstorage', 'onfocus', 'onblur', 'onbeforeunload', 'onunload', 'onload', 'onerror', 'onkeydown', 'onkeyup', 'onclick', 'onscroll'];
        this.onRestore(() => {
            for (const [target, type, fn, opts] of tracked) {
                try {
                    target.removeEventListener(type, fn, opts);
                }
                catch (e) { /* noop */ }
            }
            for (const p of onProps) {
                try {
                    win[p] = null;
                }
                catch (e) { /* noop */ }
                try {
                    doc[p] = null;
                }
                catch (e) { /* noop */ }
            }
        });
        // Primer listener de captura de la ventana:
        //  · para los eventos que reproducimos, calcula la huella del DOM en el mismo
        //    punto en que la calculó el grabador (antes de cualquier listener de la app);
        //  · anota los eventos que jsdom genera por su cuenta (submit tras un click,
        //    click en el input de un label…) para no reproducirlos dos veces.
        const observer = (e) => {
            const path = e.composedPath ? e.composedPath() : [];
            const target = path.length ? path[0] : e.target;
            if (this.own.has(e)) {
                if (e === this.currentEvent && this.current && this.current.cp && !this.cpDone) {
                    this.cpDone = true;
                    this.compareCheckpoint(this.current, this.fp());
                }
                return;
            }
            if (!this.dispatching)
                return;
            if (this.expectSelf && this.expectSelf.type === e.type && this.expectSelf.target === target) {
                this.expectSelf = null;
                return;
            }
            // la clave se calcula ya: el elemento puede desaparecer antes de llegar al evento grabado
            this.observed.push({ type: e.type, target, key: core.locKey(this.locateHere(target)), tCause: this.causeT, fp: CHECKPOINT_TYPES.test(e.type) ? this.fp() : null });
        };
        for (const type of OBSERVED_TYPES)
            win.addEventListener(type, observer, true);
    }
    // ------------------------------------------------------------------ consola
    setupConsole() {
        const orig = console.error;
        console.error = (...args) => {
            const m = core.formatArgs(args);
            if (/Not implemented:/.test(m)) {
                const note = m.replace(/^.*Not implemented:\s*/, '').split('\n')[0].slice(0, 160);
                if (this.jsdomNotes.indexOf(note) < 0)
                    this.jsdomNotes.push(note);
            }
            else {
                this.testErrors.push({ t: this.now(), m });
            }
            if (CONFIG.echoAppErrors)
                orig.apply(console, args);
        };
        this.onRestore(() => { console.error = orig; });
    }
    // ------------------------------------------------------------------ reloj virtual
    setupVirtualTime() {
        const Z = win.Zone;
        if (!Z)
            throw new Error('ng-test-recorder necesita zone.js cargado (jest-preset-angular/setup-jest lo hace).');
        const FakeSpec = Z['FakeAsyncTestZoneSpec'];
        if (!FakeSpec)
            throw new Error('ng-test-recorder necesita zone.js/testing (FakeAsyncTestZoneSpec). Usa jest-preset-angular/setup-jest.');
        const NativePromise = win[Z.__symbol__('Promise')] || global.Promise;
        this.NativePromise = NativePromise;
        const spec = new FakeSpec('ngtr', true, [{ source: 'ngtr.net', isPeriodic: false }]);
        this.spec = spec;
        this.sched = spec._scheduler;
        if (!this.sched || !Array.isArray(this.sched._schedulerQueue))
            throw new Error('Versión de zone.js no soportada: no se encontró el planificador de FakeAsyncTestZoneSpec.');
        const epoch = Number(this.rec.initialState && this.rec.initialState.startEpoch) || Date.now();
        if (typeof spec.setFakeBaseSystemTime === 'function')
            spec.setFakeBaseSystemTime(epoch);
        else if (typeof this.sched.setFakeBaseSystemTime === 'function')
            this.sched.setFakeBaseSystemTime(epoch);
        // La zona raíz pasa a usar el reloj virtual: TODO temporizador, promesa o
        // tarea que acabe en ella (también las continuaciones de async/await
        // nativos, que pierden la zona) queda bajo control del test.
        const root = Z.root;
        const origDelegate = root._zoneDelegate;
        const origProps = root._properties;
        const ZoneDelegate = origDelegate.constructor;
        root._zoneDelegate = new ZoneDelegate(root, origDelegate, spec);
        root._properties = Object.assign({}, origProps, { FakeAsyncTestZoneSpec: spec });
        if (typeof spec.lockDatePatch === 'function')
            spec.lockDatePatch();
        else if (typeof FakeSpec.patchDate === 'function')
            FakeSpec.patchDate();
        // Date.now() / new Date() devuelven los valores exactos grabados (el reloj de
        // pared deriva respecto a performance.now). Si la app pide la hora más o menos
        // veces que al grabar, se usa el reloj virtual (siempre entero, como en Chrome).
        const FakeDate = win.Date;
        const fakeNow = FakeDate.now;
        const dates = (this.rec.determinism && this.rec.determinism.dates) || [];
        const ctx = this;
        let di = 0;
        let takeDate;
        if (dates.length && Array.isArray(dates[0])) {
            // [instante de la lectura, valor]: cada llamada recibe el valor leído en ese mismo
            // instante de la grabación. En el test todo lo de una tarea ocurre en el mismo
            // instante virtual, mientras que en el navegador se reparte en unos ms (o en
            // decenas: el arranque síncrono de Angular en modo desarrollo). Por eso una lectura
            // grabada antes del siguiente «ancla» (evento, disparo de temporizador o mensaje de
            // red, que el test reproduce en su instante exacto) pertenece al trabajo en curso.
            // Las lecturas que solo ocurrieron en el navegador se descartan al quedar atrás.
            const anchors = this.dateAnchors();
            let ai = 0;
            const nextAnchor = (now) => {
                while (ai < anchors.length && anchors[ai] <= now + 0.5)
                    ai++;
                return ai < anchors.length ? anchors[ai] : Infinity;
            };
            takeDate = (ideal) => {
                const now = ctx.now();
                while (di < dates.length && dates[di][0] < now - 1)
                    di++;
                if (di < dates.length && dates[di][0] <= Math.max(now + 30, nextAnchor(now)))
                    return dates[di++][1];
                return ideal;
            };
        }
        else {
            // formato antiguo: solo valores, emparejados por orden
            takeDate = (ideal) => {
                while (di < dates.length && dates[di] < ideal - 5)
                    di++;
                if (di < dates.length && dates[di] <= ideal + 5)
                    return dates[di++];
                return ideal;
            };
        }
        this.defineProp(FakeDate, 'now', {
            writable: true,
            value: function now() { return takeDate(Math.floor(fakeNow.call(FakeDate))); }
        });
        this.installTimerReplay(spec);
        // En modo desarrollo NgZone añade la zona de "long stack traces" si está cargada
        // (Jest la carga con zone.js/testing; el navegador no). Esa zona llama a new Date()
        // en cada tarea y consumiría los valores de reloj grabados para la app.
        if (Z['longStackTraceZoneSpec']) {
            const lst = Z['longStackTraceZoneSpec'];
            Z['longStackTraceZoneSpec'] = undefined;
            this.onRestore(() => { Z['longStackTraceZoneSpec'] = lst; });
        }
        const perfBase = Number(this.rec.initialState && this.rec.initialState.perfAtApp) || 0;
        this.defineProp(win.performance, 'now', { value: () => perfBase + this.now(), writable: true });
        this.onRestore(() => {
            root._zoneDelegate = origDelegate;
            root._properties = origProps;
            if (typeof spec.unlockDatePatch === 'function')
                spec.unlockDatePatch();
            if (typeof FakeSpec.resetDate === 'function')
                FakeSpec.resetDate();
        });
    }
    /** Instantes (ordenados) que el test reproduce exactamente: eventos, temporizadores y red. */
    dateAnchors() {
        const out = [];
        const add = (t) => { if (typeof t === 'number' && isFinite(t))
            out.push(t); };
        (this.rec.timeline || []).forEach((it) => add(it.t));
        (this.rec.timers || []).forEach((e) => (e.f || []).forEach(add));
        (this.rec.network || []).forEach((e) => add(e.tRes));
        (this.rec.sockets || []).concat(this.rec.eventSources || []).forEach((s) => (s.ev || []).forEach((ev) => add(ev.t)));
        return out.sort((a, b) => a - b);
    }
    /**
     * Los navegadores disparan los temporizadores unos ms tarde. Cada setTimeout,
     * setInterval y requestAnimationFrame se empareja con el grabado (mismo tipo,
     * mismo retardo, creado en un instante parecido) y se dispara en el instante
     * real en que se disparó al grabar.
     */
    installTimerReplay(spec) {
        const ctx = this;
        const lists = { t: new Map(), i: new Map(), r: [] };
        for (const e of this.rec.timers || []) {
            const x = { c: e.c, f: e.f || [], used: false };
            if (e.k === 'r')
                lists.r.push(x);
            else if (lists[e.k]) {
                if (!lists[e.k].has(e.d))
                    lists[e.k].set(e.d, []);
                lists[e.k].get(e.d).push(x);
            }
        }
        const cursors = new Map();
        const take = (kind, delay) => {
            const list = kind === 'r' ? lists.r : lists[kind].get(delay);
            if (!list)
                return null;
            const now = ctx.now();
            let cur = cursors.get(list) || 0;
            while (cur < list.length && (list[cur].used || list[cur].c < now - 100))
                cur++;
            cursors.set(list, cur);
            for (let j = cur; j < list.length; j++) {
                const e = list[j];
                if (e.used)
                    continue;
                if (e.c > now + 2000)
                    break;
                e.used = true;
                return e;
            }
            return null;
        };
        const chains = new WeakMap();
        const origSchedule = spec.onScheduleTask;
        const origCancel = spec.onCancelTask;
        spec.onScheduleTask = function (delegate, current, target, task) {
            if (task.type === 'macroTask' && task.data) {
                const src = task.source;
                const now = ctx.now();
                const d = Math.max(0, Number(task.data.delay) || 0);
                if (src === 'setTimeout') {
                    const e = take('t', d);
                    if (e && e.f.length)
                        task.data.delay = Math.max(e.f[0], now + d) - now;
                    if (d >= 50)
                        ctx.trace(`setTimeout(${d}) ${e ? `↔ grabado (creado ${e.c} ms, disparado ${e.f[0]} ms)` : 'sin pareja grabada'} → dispara en ${(now + task.data.delay).toFixed(1)} ms`);
                }
                else if (/requestAnimationFrame$/.test(src)) {
                    const e = take('r', 16);
                    const delay = e && e.f.length ? Math.max(0, e.f[0] - now) : 16;
                    task.data.handleId = spec._setTimeout(task.invoke, delay, task.data.args, spec.trackPendingRequestAnimationFrame);
                    return task;
                }
                else if (src === 'setInterval') {
                    const e = take('i', d);
                    if (e && e.f.length) {
                        const chain = { stopped: false, handle: null, k: 0, last: now };
                        const next = () => {
                            if (chain.stopped)
                                return;
                            const n = ctx.now();
                            const at = chain.k < e.f.length ? Math.max(e.f[chain.k], chain.last) : chain.last + Math.max(d, 1);
                            chain.handle = spec._setTimeout(() => {
                                if (chain.stopped)
                                    return;
                                chain.k++;
                                chain.last = at;
                                next();
                                task.invoke();
                            }, Math.max(0, at - n), [], true);
                        };
                        chains.set(task, chain);
                        next();
                        return task;
                    }
                }
            }
            return origSchedule.call(this, delegate, current, target, task);
        };
        spec.onCancelTask = function (delegate, current, target, task) {
            const chain = chains.get(task);
            if (chain) {
                chain.stopped = true;
                if (chain.handle != null)
                    spec._clearTimeout(chain.handle);
                return undefined;
            }
            return origCancel.call(this, delegate, current, target, task);
        };
    }
    nextTimerAt() {
        const q = this.sched._schedulerQueue;
        return q.length ? q[0].endTime : Infinity;
    }
    runProtected(fn) {
        try {
            fn();
        }
        catch (e) {
            const msg = String(e && e.message || e);
            if (/Unhandled Promise rejection/i.test(msg) || (e && e.rejection !== undefined)) {
                this.testErrors.push({ t: this.now(), m: 'Unhandled rejection ' + core.fmtOne(e.rejection !== undefined ? e.rejection : e) });
            }
            else
                this.reportUncaught(e);
        }
    }
    flush() { this.runProtected(() => this.spec.flushMicrotasks()); }
    tick(ms) { this.runProtected(() => this.spec.tick(Math.max(0, ms))); }
    turn() { return new this.NativePromise((r) => nodeTimers.setImmediate(r)); }
    /** Deja que terminen microtareas (de zona y nativas) sin avanzar el reloj. */
    drain() {
        return __awaiter(this, void 0, void 0, function* () {
            for (let k = 0; k < 20000; k++) {
                this.flush();
                if (this.nextTimerAt() <= this.now()) {
                    this.tick(0);
                    continue;
                }
                yield this.turn();
                if (!this.spec._microtasks.length && this.nextTimerAt() > this.now()) {
                    yield this.turn();
                    if (!this.spec._microtasks.length && this.nextTimerAt() > this.now())
                        return;
                }
            }
            this.fail('La app entró en un bucle infinito de tareas inmediatas (setTimeout 0 / microtareas).');
            this.stopped = true;
        });
    }
    /** Avanza el reloj virtual hasta t ejecutando cada temporizador en su instante. */
    advanceTo(t) {
        return __awaiter(this, void 0, void 0, function* () {
            let guard = 0;
            for (;;) {
                yield this.drain();
                if (this.stopped)
                    return;
                const next = this.nextTimerAt();
                if (next > t)
                    break;
                this.tick(next - this.now());
                if (++guard > 500000) {
                    this.fail('Demasiados temporizadores; ¿intervalo infinito?');
                    this.stopped = true;
                    return;
                }
            }
            if (t > this.now())
                this.tick(t - this.now());
            yield this.drain();
        });
    }
    // ------------------------------------------------------------------ arranque de la app
    loadApp() {
        const info = findWorkspace(this.rec);
        this.info = info;
        jest.resetModules();
        for (const fr of info.fileReplacements) {
            if (fr.replace && fr.with && fs.existsSync(fr.with)) {
                const target = fr.with;
                jest.doMock(fr.replace, () => jest.requireActual(target));
            }
        }
        for (const z of ['zone.js', 'zone.js/testing', 'zone.js/dist/zone', 'zone.js/dist/zone-testing']) {
            try {
                jest.doMock(z, () => ({}));
            }
            catch (e) { /* noop */ }
        }
        const savedNg = win.ng;
        try {
            delete win.ng;
        }
        catch (e) {
            win.ng = undefined;
        }
        this.onRestore(() => { win.ng = savedNg; });
        const scripts = (this.rec.app && this.rec.app.scripts) || [];
        const runScript = (s) => {
            const code = s.inline != null ? s.inline : s.text;
            if (code == null) {
                this.warn(`No se pudo obtener el script ${s.src} al grabar (${s.error || 'desconocido'}); no se ejecuta.`);
                return;
            }
            try {
                (0, eval)(code);
            }
            catch (e) {
                this.reportUncaught(e);
            }
        };
        win.Zone.root.run(() => {
            require('@angular/compiler');
            scripts.filter((s) => !s.defer && !s.async).forEach(runScript);
            for (const p of info.polyfills) {
                if (/^zone\.js/.test(p))
                    continue;
                const isFile = /\.(ts|js|mjs)$/.test(p) || p.startsWith('.') || p.startsWith('src/');
                require(isFile ? info.resolveP(p) : p);
            }
            scripts.filter((s) => s.defer || s.async).forEach(runScript);
            require(info.main);
        });
    }
    // ------------------------------------------------------------------ modo componente
    /**
     * Convierte la grabación a la vista del componente: el tiempo 0 es su creación, la línea
     * de tiempo son los eventos dentro de él (localizadores relativos a «@host» y a sus
     * overlays), los cambios de sus @Input y los eventos que le llegaron de fuera; fechas,
     * aleatorios y temporizadores son solo los de su subárbol.
     */
    prepareComponent() {
        const rec = this.rec;
        const cm = rec.component;
        const t0 = cm.t0 || 0;
        const sh = (t) => Math.round((t - t0) * 1000) / 1000;
        const timeline = [];
        for (const it of rec.timeline || []) {
            if (it.k !== 'ev' || !it.ctg || it.cid !== cm.id || it.t < t0)
                continue;
            const o = Object.assign({}, it, { t: sh(it.t), tg: it.ctg, cp: it.cpc });
            delete o.ctg;
            delete o.cpc;
            delete o.cid;
            if (o.i && o.i.relatedTarget) {
                o.i = Object.assign({}, o.i);
                delete o.i.relatedTarget;
            }
            timeline.push(o);
        }
        for (const inp of cm.inputs || [])
            if (!inp.init)
                timeline.push({ k: 'input', t: sh(inp.t), i: inp.i, v: inp.v });
        for (const e of cm.ext || []) {
            if (!e.tg) {
                this.warn(`El evento externo «${e.type}» llegó desde un elemento fuera del componente (${core.describe(e.gtg)}); no se reproduce.`);
                continue;
            }
            timeline.push(Object.assign({}, e, { k: 'ext', t: sh(e.t) }));
        }
        timeline.sort((a, b) => a.t - b.t);
        const expectations = [];
        for (const exp of rec.expectations || []) {
            if (!exp.cm || exp.cm.id !== cm.id) {
                this.warn(`La aserción «${exp.label}» se eligió fuera del componente ${cm.name}; no se comprueba.`);
                continue;
            }
            expectations.push(Object.assign({}, exp, { t: sh(exp.t), cp: exp.cm.cp, target: Object.assign({}, exp.target, { loc: exp.cm.loc }) }));
        }
        const shiftCall = (c) => {
            const o = Object.assign({}, c, { t: sh(c.t) });
            if (c.p && c.p.t != null)
                o.p = Object.assign({}, c.p, { t: sh(c.p.t) });
            return o;
        };
        const streams = {};
        Object.keys(cm.streams || {}).forEach((id) => {
            streams[id] = cm.streams[id].map((x) => ({ t: sh(x.t), ev: x.ev.map((e) => { const y = e.slice(); y[0] = sh(e[0]); return y; }) }));
        });
        const st = rec.initialState || {};
        const det = rec.determinism || {};
        this.cm = Object.assign({}, cm, { calls: (cm.calls || []).map(shiftCall), streams, outputs: (cm.outputs || []).map((o) => Object.assign({}, o, { t: sh(o.t) })) });
        this.rec = Object.assign({}, rec, {
            timeline,
            expectations,
            end: sh(rec.end || t0),
            app: Object.assign({}, rec.app, { bodyHtml: '', remoteTags: ((rec.app && rec.app.remoteTags) || []).map((x) => Object.assign({}, x, { t: x.t == null ? null : sh(x.t) })) }),
            initialState: Object.assign({}, st, { startEpoch: (Number(st.startEpoch) || 0) + t0, perfAtApp: (Number(st.perfAtApp) || 0) + t0 }),
            determinism: Object.assign({}, det, { random: cm.random || [], dates: (cm.dates || []).map((d) => [sh(d[0]), d[1]]), crypto: [] }),
            timers: (cm.timers || []).map((x) => ({ k: x.k, d: x.d, c: sh(x.c), f: (x.f || []).map(sh) })),
            network: (rec.network || []).map((e) => Object.assign({}, e, { tReq: sh(e.tReq), tRes: e.tRes == null ? e.tRes : sh(e.tRes) })),
            sockets: [],
            eventSources: [],
            layout: [],
            errors: []
        });
    }
    /**
     * Carga una clase desde el módulo que la definía al grabar (./src/… o ./node_modules/paquete/…).
     * Si la definió un microfrontend (`remote`), su ruta es de ESE proyecto: se busca en
     * CONFIG.remotes[nombre del remoto] (sin esa entrada, null).
     */
    requireClass(src, name, remote) {
        const pre = this.specClass(src, name);
        if (pre)
            return pre;
        const tryReq = (id) => { try {
            return require(id);
        }
        catch (e) {
            return null;
        } };
        if (remote) {
            const dir = CONFIG.remotes && CONFIG.remotes[remote.remote];
            if (!dir)
                return null;
            const root = path.resolve(this.info.wsRoot, dir);
            if (src && src.indexOf('./node_modules/') !== 0) {
                const m = tryReq(path.resolve(root, src));
                if (m && m[name])
                    return m[name];
            }
            return this.findExportedClass(name, [root]);
        }
        if (src && src.indexOf('./node_modules/') === 0) {
            const rest = src.slice('./node_modules/'.length).split('/');
            const pkg = rest[0].charAt(0) === '@' ? rest[0] + '/' + rest[1] : rest[0];
            const cands = [pkg];
            // entradas secundarias (primeng/dropdown ← fesm2020/primeng-dropdown.mjs)
            const file = rest[rest.length - 1].replace(/\.(m?js)$/, '');
            const base = pkg.split('/').pop();
            if (file.indexOf(base + '-') === 0)
                cands.push(pkg + '/' + file.slice(base.length + 1));
            for (const c of cands) {
                const m = tryReq(c);
                if (m && m[name])
                    return m[name];
            }
        }
        else if (src) {
            const m = tryReq(path.resolve(this.info.wsRoot, src));
            if (m && m[name])
                return m[name];
        }
        // último recurso: buscar «export class Nombre» en el código del proyecto
        return this.findExportedClass(name, ['src', 'projects', 'libs', 'apps'].map((d) => path.join(this.info.wsRoot, d)));
    }
    /**
     * Clase o token importado por el spec generado (con su ruta real, comprobada por TypeScript).
     * Se cargan una vez por test, después de jest.resetModules(), para que usen el mismo
     * @angular/core que la app reproducida.
     */
    specClass(src, name) {
        if (!LOAD_CLASSES || !name)
            return null;
        if (!this.specClasses) {
            try {
                this.specClasses = LOAD_CLASSES() || {};
            }
            catch (e) {
                this.specClasses = {};
                this.warn(`No se pudieron cargar las clases importadas por el test: ${e && e.message || e}`);
            }
        }
        const c = this.specClasses;
        return c[(src || '') + '#' + name] || c[name] || null;
    }
    /**
     * Elementos que definía un microfrontend (customElements.define): el test no carga el remoto,
     * así que se definen vacíos en el mismo instante que al grabar. El código de la app que los
     * espera (customElements.whenDefined/get) hace lo mismo que en el navegador y la huella no
     * mira su interior (core.fingerprint, opaque). Los de antes del arranque se definen ya.
     */
    addRemoteDefinitions() {
        const tags = ((this.rec.app && this.rec.app.remoteTags) || []).filter((x) => x.kind === 'ce');
        if (!tags.length || !win.customElements)
            return;
        const later = [];
        for (const x of tags) {
            if (x.t == null || x.t <= 0)
                this.defineRemoteStub(x.tag);
            else
                later.push({ k: 'cedef', t: x.t, tag: x.tag });
        }
        if (!later.length)
            return;
        this.rec.timeline = (this.rec.timeline || []).concat(later).sort((a, b) => a.t - b.t);
        this.trace(`microfrontend: ${tags.map((x) => x.tag).join(', ')} se definen vacíos`);
    }
    /**
     * Terminó de cargar (o falló) un script de un microfrontend: se publica su contenedor simulado
     * y se avisa a la app con el mismo evento. Los trozos que pide el propio remoto no existen aquí.
     */
    applyRemoteScript(it) {
        const bare = (u) => String(u || '').split('?')[0];
        const pending = Array.from(doc.querySelectorAll('script[src]')).filter((s) => !s.__ngtrDone);
        const same = pending.filter((s) => s.src === it.src);
        const els = same.length ? same : pending.filter((s) => bare(s.src) === bare(it.src));
        if (it.ok)
            (it.c || []).forEach((name) => this.publishContainer(name));
        if (!els.length)
            return;
        this.trace(`microfrontend: ${it.src} ${it.ok ? 'cargado (simulado)' : 'falla, como al grabar'}`);
        for (const el of els) {
            Object.defineProperty(el, '__ngtrDone', { value: true });
            this.dispatch(el, new win.Event(it.ok ? 'load' : 'error'));
        }
    }
    /** Contenedor de Module Federation: get() se resuelve cuando lo hizo al grabar, con un módulo doble. */
    publishContainer(name) {
        const ctx = this;
        const remotes = this.remotes || (this.remotes = new Map());
        win[name] = {
            init: () => Promise.resolve(),
            get(m) {
                return new Promise((resolve, reject) => {
                    const key = name + '#' + m;
                    const e = remotes.get(key) || { waiting: [], done: null };
                    remotes.set(key, e);
                    if (e.done)
                        ctx.settleRemote(e.done, resolve, reject);
                    else
                        e.waiting.push([resolve, reject]);
                });
            }
        };
    }
    applyRemoteModule(it) {
        const remotes = this.remotes || (this.remotes = new Map());
        const key = it.scope + '#' + it.m;
        const e = remotes.get(key) || { waiting: [], done: null };
        remotes.set(key, e);
        e.done = it;
        e.waiting.splice(0).forEach(([resolve, reject]) => this.settleRemote(it, resolve, reject));
    }
    settleRemote(it, resolve, reject) {
        if (!it.ok) {
            reject(new Error(it.err || 'El microfrontend no cargó'));
            return;
        }
        const mod = {};
        for (const k of Object.keys(it.ex || {}))
            mod[k] = it.ex[k].f ? function () { } : core.revive(it.ex[k].v);
        resolve(() => mod);
    }
    defineRemoteStub(tag) {
        if (!win.customElements || win.customElements.get(tag))
            return;
        win.customElements.define(tag, class extends win.HTMLElement {
        });
    }
    /** De dónde venía una clase, para los mensajes (con lo que hay que configurar si es de un microfrontend). */
    originText(src, remote) {
        if (remote) {
            const where = CONFIG.remotes && CONFIG.remotes[remote.remote];
            return `${src || 'módulo desconocido'} del microfrontend «${remote.remote}», cargado desde ${remote.url}; ` +
                (where ? `no está en CONFIG.remotes.${remote.remote} = '${where}'` : `indica dónde está su código en CONFIG.remotes = { '${remote.remote}': 'ruta/al/proyecto/del/remoto' }`);
        }
        return src || 'origen desconocido: no se pudo leer el script que la definió (¿sin cabeceras de webpack ni source map?)';
    }
    /** Busca «export class Nombre» en los .ts/.js de esas carpetas (sin node_modules ni specs). */
    findExportedClass(name, dirs) {
        const tryReq = (id) => { try {
            return require(id);
        }
        catch (e) {
            return null;
        } };
        const re = new RegExp(`export\\s+(?:abstract\\s+)?class\\s+${name}\\b`);
        const stack = dirs.filter((d) => fs.existsSync(d));
        while (stack.length) {
            const dir = stack.pop();
            for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
                const f = path.join(dir, ent.name);
                if (ent.isDirectory()) {
                    if (ent.name !== 'node_modules' && ent.name[0] !== '.')
                        stack.push(f);
                    continue;
                }
                if (!/\.(ts|m?js)$/.test(ent.name) || /\.(spec|d)\.ts$/.test(ent.name))
                    continue;
                if (re.test(fs.readFileSync(f, 'utf8'))) {
                    const m = tryReq(f);
                    if (m && m[name])
                        return m[name];
                }
            }
        }
        return null;
    }
    /** Monta solo el componente probado con TestBed (sin arrancar la app). */
    mountComponent() {
        const cm = this.cm;
        const info = findWorkspace(this.rec);
        this.info = info;
        jest.resetModules();
        for (const fr of info.fileReplacements) {
            if (fr.replace && fr.with && fs.existsSync(fr.with)) {
                const target = fr.with;
                jest.doMock(fr.replace, () => jest.requireActual(target));
            }
        }
        for (const z of ['zone.js', 'zone.js/testing', 'zone.js/dist/zone', 'zone.js/dist/zone-testing']) {
            try {
                jest.doMock(z, () => ({}));
            }
            catch (e) { /* noop */ }
        }
        // scripts de index.html (p. ej. un mock global en window): igual que en modo aplicación
        const scripts = (this.rec.app && this.rec.app.scripts) || [];
        const runScript = (s) => {
            const code = s.inline != null ? s.inline : s.text;
            if (code == null) {
                this.warn(`No se pudo obtener el script ${s.src} al grabar (${s.error || 'desconocido'}); no se ejecuta.`);
                return;
            }
            try {
                (0, eval)(code);
            }
            catch (e) {
                this.reportUncaught(e);
            }
        };
        win.Zone.root.run(() => {
            require('@angular/compiler');
            scripts.filter((s) => !s.defer && !s.async).forEach(runScript);
            for (const p of info.polyfills) {
                if (/^zone\.js/.test(p))
                    continue;
                const isFile = /\.(ts|js|mjs)$/.test(p) || p.startsWith('.') || p.startsWith('src/');
                require(isFile ? info.resolveP(p) : p);
            }
            scripts.filter((s) => s.defer || s.async).forEach(runScript);
            const ngCore = require('@angular/core');
            // @angular/core/testing registra hooks de Jest al cargarse; aquí ya estamos dentro de un test
            const hooks = { beforeEach: win.beforeEach, afterEach: win.afterEach };
            win.beforeEach = undefined;
            win.afterEach = undefined;
            let testing;
            let dyn;
            try {
                testing = require('@angular/core/testing');
                dyn = require('@angular/platform-browser-dynamic/testing');
            }
            finally {
                win.beforeEach = hooks.beforeEach;
                win.afterEach = hooks.afterEach;
            }
            const TB = testing.getTestBed();
            try {
                TB.resetTestEnvironment();
            }
            catch (e) { /* no estaba iniciado */ }
            TB.initTestEnvironment(dyn.BrowserDynamicTestingModule, dyn.platformBrowserDynamicTesting(), { teardown: { destroyAfterEach: false } });
            this.TB = TB;
            const Comp = this.requireClass(cm.src, cm.name, cm.remote);
            if (!Comp)
                throw new Error(`ng-test-recorder: no se encontró la clase del componente ${cm.name} (${this.originText(cm.src, cm.remote)}).`);
            const Mod = cm.module ? this.requireClass(cm.module.src, cm.module.name, cm.module.remote) : null;
            if (cm.module && !Mod)
                this.warn(`No se encontró el módulo ${cm.module.name} (${cm.module.src}); el componente se declara solo y sus hijos no se renderizan.`);
            const optional = (id, k) => { try {
                return require(id)[k];
            }
            catch (e) {
                return null;
            } };
            // Animaciones sin duración: los overlays que se mueven a <body> y vuelven (PrimeNG, CDK…)
            // quedan en el mismo estado final que en el navegador sin depender del motor de animaciones
            const imports = [optional('@angular/platform-browser/animations', 'NoopAnimationsModule'), optional('@angular/common/http', 'HttpClientModule')].filter(Boolean);
            if (Mod)
                imports.push(Mod);
            else if (cm.standalone)
                imports.push(Comp);
            TB.configureTestingModule({
                imports,
                declarations: !Mod && !cm.standalone ? [Comp] : [],
                providers: this.buildFakes(),
                schemas: Mod ? [ngCore.CUSTOM_ELEMENTS_SCHEMA] : [ngCore.CUSTOM_ELEMENTS_SCHEMA, ngCore.NO_ERRORS_SCHEMA]
            });
            const fixture = TB.createComponent(Comp);
            this.fixture = fixture;
            this.cmHost = fixture.nativeElement;
            this.cmRoot = this.cmHost;
            this.resolveOpts = { host: this.cmHost, exclude: this.cmHost };
            // salidas: lo que emite el componente se compara al final con lo grabado
            const mirror = ngCore.reflectComponentType ? ngCore.reflectComponentType(Comp) : null;
            for (const o of (mirror && mirror.outputs) || []) {
                const em = fixture.componentInstance[o.propName];
                if (em && typeof em.subscribe === 'function')
                    em.subscribe((v) => this.cmOutputs.push({ t: this.now(), o: o.templateName, v: core.serialize(v, false) }));
            }
            // valores iniciales de los @Input (los que puso el padre antes del primer ciclo)
            for (const inp of cm.inputs || [])
                if (inp.init)
                    fixture.componentRef.setInput(inp.i, core.revive(inp.v));
            fixture.autoDetectChanges(true);
        });
    }
    /** Dobles de los servicios de la frontera: responden con lo grabado. */
    buildFakes() {
        const cm = this.cm;
        const byClass = new Map();
        for (const id of Object.keys(cm.services || {})) {
            const s = cm.services[id];
            const Cls = this.requireClass(s.src, s.cls, s.remote);
            if (!Cls) {
                this.fail(`No se pudo cargar el servicio ${s.cls} (${this.originText(s.src, s.remote)}) para sustituirlo por lo grabado.`);
                continue;
            }
            if (!byClass.has(Cls))
                byClass.set(Cls, { s, ids: [] });
            byClass.get(Cls).ids.push(String(id));
        }
        const providers = [];
        byClass.forEach(({ s, ids }, Cls) => providers.push({ provide: Cls, useValue: this.makeFake(ids, Cls, s) }));
        // configuración que la app provee fuera del componente (InjectionToken): el valor que vio al grabar
        for (const k of cm.tokens || []) {
            const tok = this.requireToken(k);
            if (!tok) {
                this.warn(`No se encontró el token ${k.name || k.desc} (lo inyecta ${k.cls}); se usa el que provea su módulo, si lo provee.`);
                continue;
            }
            providers.push({ provide: tok, useValue: core.revive(k.v) });
            this.trace(`token ${k.name || k.desc} → valor grabado`);
        }
        return providers;
    }
    /** El InjectionToken que importa la clase que lo inyecta (se busca el import en su fichero fuente). */
    requireToken(k) {
        const name = k.name;
        if (!name)
            return null;
        const pre = this.specClass(k.tokenSrc || k.src, name);
        if (pre)
            return pre;
        if (k.tokenSrc) {
            const tryReqT = (id) => { try {
                return require(id);
            }
            catch (e) {
                return null;
            } };
            const mt = k.tokenSrc.indexOf('./node_modules/') === 0 ? null : tryReqT(path.resolve(this.info.wsRoot, k.tokenSrc));
            if (mt && mt[name])
                return mt[name];
        }
        const tryReq = (id) => { try {
            return require(id);
        }
        catch (e) {
            return null;
        } };
        if (k.src && k.src.indexOf('./node_modules/') === 0) {
            const rest = k.src.slice('./node_modules/'.length).split('/');
            const pkg = rest[0].charAt(0) === '@' ? rest[0] + '/' + rest[1] : rest[0];
            const m = tryReq(pkg);
            return m && m[name] ? m[name] : null;
        }
        if (!k.src)
            return null;
        const file = path.resolve(this.info.wsRoot, k.src);
        const own = tryReq(file);
        if (own && own[name])
            return own[name];
        let text = '';
        try {
            text = fs.readFileSync(file, 'utf8');
        }
        catch (e) {
            return null;
        }
        const re = /import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g;
        let m;
        while ((m = re.exec(text))) {
            const specs = m[1].split(',').map((x) => x.trim().split(/\s+as\s+/));
            const hit = specs.find((sp) => sp[0] === name || sp[1] === name);
            if (!hit)
                continue;
            const spec = m[2];
            const mod = tryReq(spec.charAt(0) === '.' ? path.resolve(path.dirname(file), spec) : spec);
            if (mod && mod[hit[0]])
                return mod[hit[0]];
        }
        return null;
    }
    makeFake(ids, Cls, s) {
        const ctx = this;
        const calls = this.cm.calls.filter((c) => ids.indexOf(String(c.svc)) >= 0).map((c) => ({ c, used: false, val: undefined, hasVal: false }));
        calls.forEach((x) => this.fakeCalls.push(Object.assign(x, { cls: s.cls })));
        const fake = Object.create(Cls.prototype);
        const members = new Set(calls.map((x) => x.c.m));
        members.forEach((m) => {
            const list = calls.filter((x) => x.c.m === m);
            if (list.every((x) => x.c.k === 'get')) {
                Object.defineProperty(fake, m, { configurable: true, enumerable: true, get: () => ctx.fakeRead(list), set: () => undefined });
            }
            else {
                Object.defineProperty(fake, m, { configurable: true, writable: true, value: function () { return ctx.fakeCall(s, m, list, Array.prototype.slice.call(arguments)); } });
            }
        });
        // lo que no se usó al grabar no debe usarse ahora: si se llama, el test lo dice
        for (let p = Cls.prototype; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) {
            Object.getOwnPropertyNames(p).forEach((k) => {
                if (k === 'constructor' || members.has(k) || Object.prototype.hasOwnProperty.call(fake, k))
                    return;
                if (k === 'ngOnDestroy') {
                    Object.defineProperty(fake, k, { configurable: true, value: () => undefined });
                    return;
                }
                const d = Object.getOwnPropertyDescriptor(p, k);
                const bad = () => { ctx.divergence(`El componente usó ${s.cls}.${k}, que no se usó al grabar (t=${Math.round(ctx.now())} ms).`); return undefined; };
                if (d && typeof d.value === 'function')
                    Object.defineProperty(fake, k, { configurable: true, value: bad });
                else if (d && d.get)
                    Object.defineProperty(fake, k, { configurable: true, get: bad });
            });
        }
        return fake;
    }
    fakeCall(s, m, list, args) {
        const sa = core.serialize(args, false);
        let best = null;
        let bestScore = -1;
        for (const x of list) {
            if (x.used || x.c.k !== 'call')
                continue;
            const score = core.deepEqual(x.c.a, sa) ? 3 : tolerantEqual(x.c.a, sa) ? 2 : 0;
            if (score > bestScore) {
                best = x;
                bestScore = score;
            }
            if (score === 3)
                break;
        }
        if (!best || bestScore === 0) {
            const shown = fmtValue(sa).replace(/^\[|\]$/g, '');
            this.divergence(`${s.cls}.${m}(${shown}) no estaba en la grabación (t=${Math.round(this.now())} ms).${best ? `\n    grabada: ${s.cls}.${m}(${fmtValue(best.c.a).replace(/^\[|\]$/g, '')})` : ''}`);
            return undefined;
        }
        best.used = true;
        this.trace(`servicio ${s.cls}.${m}() → grabada (t=${best.c.t} ms)`);
        return this.fakeResult(best.c, `${s.cls}.${m}()`);
    }
    fakeRead(list) {
        const now = this.now();
        let pick = list[0];
        for (const x of list)
            if (x.c.t <= now + 0.5)
                pick = x;
        pick.used = true;
        if (!pick.hasVal) {
            pick.val = this.fakeResult(pick.c, pick.c.m);
            pick.hasVal = true;
        }
        return pick.val;
    }
    fakeResult(c, label) {
        if (c.x !== undefined)
            throw core.revive(c.x);
        if (c.o != null)
            return this.fakeObservable(c.o, label);
        if (c.p) {
            if (c.p.pending)
                return new win.Promise(() => undefined);
            return new win.Promise((resolve, reject) => {
                this.later(Math.max(0, c.p.t - this.now()), () => (c.p.ok ? resolve(core.revive(c.p.v)) : reject(core.revive(c.p.v))));
            });
        }
        return core.revive(c.r);
    }
    /** Observable que repite, suscripción a suscripción, las emisiones grabadas en su instante. */
    fakeObservable(oid, label) {
        if (this.fakeObs.has(oid))
            return this.fakeObs.get(oid);
        const ctx = this;
        const { Observable } = require('rxjs');
        const subs = (this.cm.streams[oid] || []).map((x) => ({ x, used: false }));
        this.fakeStreams[oid] = { label, subs };
        const obs = new Observable((subscriber) => {
            const sub = subs.find((y) => !y.used);
            if (!sub) {
                ctx.divergence(`Suscripción a ${label} que no ocurrió al grabar (t=${Math.round(ctx.now())} ms).`);
                return undefined;
            }
            sub.used = true;
            const tasks = [];
            for (const ev of sub.x.ev) {
                const fire = () => {
                    if (ev[1] === 'n')
                        subscriber.next(core.revive(ev[2]));
                    else if (ev[1] === 'e')
                        subscriber.error(core.revive(ev[2]));
                    else
                        subscriber.complete();
                };
                const delay = ev[0] - ctx.now();
                if (delay <= 0.5)
                    fire();
                else
                    tasks.push(ctx.later(delay, fire));
            }
            return () => tasks.forEach((tk) => ctx.cancel(tk));
        });
        this.fakeObs.set(oid, obs);
        return obs;
    }
    applyInput(it) {
        const f = this.fixture;
        if (!f)
            return;
        f.ngZone.run(() => f.componentRef.setInput(it.i, core.revive(it.v)));
    }
    applyExternal(it) {
        let tgt = null;
        if (it.tg && it.tg.x === 'window')
            tgt = win;
        else if (it.tg && it.tg.x === 'document')
            tgt = doc;
        else
            tgt = this.resolveTarget(it.tg, it);
        if (!tgt)
            return;
        const C = win[it.cls] || win.CustomEvent;
        const init = { bubbles: !!it.b, cancelable: !!it.c, composed: !!it.cm };
        let ev;
        try {
            ev = C === win.CustomEvent || 'detail' in it ? new win.CustomEvent(it.type, Object.assign(init, { detail: core.revive(it.detail) })) : new C(it.type, init);
        }
        catch (e) {
            ev = new win.Event(it.type, init);
        }
        this.trace(`evento externo ${it.type} → ${it.tg.x || core.describe(it.tg)}`);
        this.dispatch(tgt, ev);
    }
    componentChecks() {
        const end = this.rec.end || Infinity;
        const expected = (this.cm.outputs || []).filter((o) => o.t <= end + 0.5);
        const got = this.cmOutputs;
        const n = Math.max(expected.length, got.length);
        for (let i = 0; i < n; i++) {
            const e = expected[i];
            const g = got[i];
            if (!e) {
                this.fail(`El componente emitió «${g.o}» de más (t=${Math.round(g.t)} ms): ${fmtValue(g.v)}`);
                break;
            }
            if (!g) {
                this.fail(`El componente no emitió «${e.o}» (grabado en t=${e.t} ms): ${fmtValue(e.v)}`);
                break;
            }
            if (e.o !== g.o || !(core.deepEqual(e.v, g.v) || tolerantEqual(e.v, g.v))) {
                this.fail(`La salida ${i + 1} del componente difiere de la grabada:\n    esperado: ${e.o} ${fmtValue(e.v)} (t=${e.t} ms)\n    obtenido: ${g.o} ${fmtValue(g.v)} (t=${Math.round(g.t)} ms)`);
                break;
            }
        }
        const missing = this.fakeCalls.filter((x) => !x.used && x.c.k === 'call' && x.c.t <= end);
        if (missing.length) {
            this.fail(`El componente no hizo ${missing.length} llamada(s) que sí hizo al grabar: ${missing.slice(0, 4).map((x) => `${x.cls}.${x.c.m}() en t=${x.c.t} ms`).join(', ')}${missing.length > 4 ? '…' : ''}`);
        }
        Object.keys(this.fakeStreams).forEach((oid) => {
            const st = this.fakeStreams[oid];
            const left = st.subs.filter((y) => !y.used && y.x.t <= end).length;
            if (left)
                this.warn(`${left} suscripción(es) a ${st.label} grabadas no ocurrieron en el test.`);
        });
    }
    // ------------------------------------------------------------------ línea de tiempo
    playTimeline() {
        return __awaiter(this, void 0, void 0, function* () {
            const rec = this.rec;
            const items = (rec.timeline || []).map((it, i) => ({ it, i }));
            (rec.expectations || []).forEach((exp, j) => items.push({ it: { k: 'expect', t: exp.t, exp }, i: 1e9 + j }));
            items.sort((a, b) => a.it.t - b.it.t || a.i - b.i);
            if (!(rec.expectations || []).length)
                this.warn('La grabación no tiene aserciones: solo se comprueban las huellas del DOM.');
            for (const { it } of items) {
                if (this.stopped)
                    return;
                yield this.advanceTo(Math.max(it.t, this.now()));
                if (this.stopped)
                    return;
                this.step++;
                if (it.k !== 'ev' || !/move|over|out|enter|leave/.test(it.type)) {
                    this.trace(`paso ${this.step}: ${it.k === 'ev' ? `${it.type} ${core.describe(it.tg)}` : it.k} (grabado en ${it.t} ms)`);
                }
                yield this.apply(it);
                yield this.drain();
            }
            if (!this.stopped)
                yield this.advanceTo(Math.max(rec.end || 0, this.now()));
        });
    }
    apply(it) {
        return __awaiter(this, void 0, void 0, function* () {
            switch (it.k) {
                case 'ev': return it.res ? this.applyResource(it) : this.applyEvent(it);
                case 'msg': return this.applyMessage(it);
                case 'media': return this.mediaChange(it.q, it.m);
                case 'obs': return this.deliverObservation(it);
                case 'cedef': return this.defineRemoteStub(it.tag);
                case 'script': return this.applyRemoteScript(it);
                case 'mfget': return this.applyRemoteModule(it);
                case 'resize': return this.applyResize(it);
                case 'nav': return this.applyNav(it);
                case 'storage': return this.applyStorage(it);
                case 'vis': {
                    this.visibility = it.v;
                    return this.dispatch(doc, new win.Event('visibilitychange', { bubbles: true }));
                }
                case 'expect': return this.checkExpectation(it.exp);
                case 'input': return this.applyInput(it);
                case 'ext': return this.applyExternal(it);
                default: return undefined;
            }
        });
    }
    dispatch(target, ev) {
        this.own.add(ev);
        this.dispatching = true;
        // En modo componente se despacha dentro de la zona de Angular del componente montado:
        // en jsdom los listeners de window/document no quedan parcheados por zone.js y, si no,
        // correrían en la zona del conductor (fuera del reloj virtual y sin detección de cambios).
        const run = () => target.dispatchEvent(ev);
        try {
            return this.cm && this.fixture ? this.fixture.ngZone.run(run) : run();
        }
        catch (e) {
            this.reportUncaught(e);
            return false;
        }
        finally {
            this.dispatching = false;
        }
    }
    evLabel(it) {
        return `${it.type} en ${core.describe(it.tg)} (paso ${this.step}, t=${it.t} ms)`;
    }
    resolveTarget(loc, it) {
        const r = core.resolve(loc, doc, this.resolveOpts);
        if (r)
            return r.el;
        this.divergence(`No se encontró el destino de ${this.evLabel(it)}. La app no está en el mismo estado que al grabar.`, `    esperado: ${core.describe(loc)}\n    ruta    : ${(loc.p || []).join(' > ')}`);
        return null;
    }
    compareCheckpoint(it, fp) {
        if (CONFIG.checkpoints === 'off' || !it.cp || fp.h === it.cp.h)
            return;
        this.checkpointFailed = true;
        this.divergence(`La pantalla no coincide con la grabada en ${this.evLabel(it)}.`, diffSamples(it.cp.s, fp.s));
    }
    applyEvent(it) {
        // ¿jsdom ya generó este evento por su cuenta (submit tras click, click del label…)?
        // Se comprueba ANTES de buscar el elemento: tras el submit la app puede haber navegado.
        this.observed = this.observed.filter((o) => it.t - o.tCause <= AUTO_EVENT_WINDOW);
        const itKey = core.locKey(it.tg);
        const idx = this.observed.findIndex((o) => o.type === it.type && o.key === itKey);
        if (idx >= 0) {
            const o = this.observed.splice(idx, 1)[0];
            if (it.cp && o.fp)
                this.compareCheckpoint(it, o.fp);
            return;
        }
        if (it.type === 'blur' && !core.resolve(it.tg, doc, this.resolveOpts)) {
            // Chrome emite blur al eliminar del DOM el elemento enfocado (p. ej. al navegar);
            // si el elemento ya no existe aquí, ese blur no tiene a quién llegar.
            this.trace(`blur de ${core.describe(it.tg)} omitido: el elemento ya se eliminó del DOM`);
            return;
        }
        if (it.tg && it.tg.p && it.tg.p[0].charAt(0) !== '@' && !core.resolve(it.tg, doc, this.resolveOpts)) {
            // Elemento fuera de la raíz de Angular y de los overlays que no existe en el test:
            // casi siempre lo inyectó otra extensión del navegador (Grammarly, gestores de
            // contraseñas, asistentes…). No es parte de la app.
            this.warn(`Se ignoraron eventos sobre ${core.describe(it.tg)}: está fuera de la app (probablemente lo añadió otra extensión del navegador).`);
            return;
        }
        const tgt = this.resolveTarget(it.tg, it);
        if (!tgt)
            return;
        if (it.type === 'focus' || it.type === 'blur')
            return this.applyFocus(it, tgt);
        if (tgt === win && (it.type === 'online' || it.type === 'offline'))
            this.online = it.type === 'online';
        this.applyState(it, tgt);
        const ev = this.makeEvent(it, tgt);
        this.current = it;
        this.currentEvent = ev;
        this.cpDone = false;
        this.causeT = it.t;
        this.dispatch(tgt, ev);
        if (it.cp && !this.cpDone && !this.stopped)
            this.compareCheckpoint(it, this.fp());
        this.current = null;
        this.currentEvent = null;
    }
    applyFocus(it, tgt) {
        const type = it.type;
        if (tgt === win) {
            this.hasFocus = type === 'focus';
            this.dispatch(win, new win.FocusEvent(type));
            return;
        }
        this.causeT = it.t;
        this.expectSelf = { type, target: tgt };
        this.dispatching = true;
        try {
            if (type === 'focus') {
                if (doc.activeElement !== tgt && typeof tgt.focus === 'function') {
                    tgt.focus();
                    if (doc.activeElement === tgt)
                        return;
                }
            }
            else {
                const windowBlur = it.s && it.s.hasFocus === false;
                if (!windowBlur && doc.activeElement === tgt && typeof tgt.blur === 'function') {
                    tgt.blur();
                    return;
                }
            }
        }
        catch (e) {
            this.reportUncaught(e);
        }
        finally {
            this.dispatching = false;
            this.expectSelf = null;
        }
        const rel = it.i && it.i.relatedTarget ? (core.resolve(it.i.relatedTarget, doc, this.resolveOpts) || {}).el || null : null;
        this.dispatch(tgt, new win.FocusEvent(type, { relatedTarget: rel }));
        this.dispatch(tgt, new win.FocusEvent(type === 'focus' ? 'focusin' : 'focusout', { bubbles: true, relatedTarget: rel }));
    }
    applyState(it, el) {
        const s = it.s;
        if (!s || !el)
            return;
        const type = it.type;
        if (type === 'scroll') {
            if (s.sy != null) {
                this.viewport.scrollX = s.sx;
                this.viewport.scrollY = s.sy;
            }
            else if (el.nodeType === 1)
                this.layoutSetScroll(el, s.st, s.sl);
            return;
        }
        if (el.nodeType !== 1)
            return;
        if (type === 'toggle') {
            if (!!el.open !== !!s.open)
                el.open = !!s.open;
            return;
        }
        if (!/^(input|change|select|beforeinput|compositionend|paste|cut)$/.test(type))
            return;
        if (type === 'beforeinput' || type === 'paste' || type === 'cut')
            return;
        const tag = el.localName;
        if (s.html != null && tag !== 'input' && tag !== 'textarea') {
            el.innerHTML = s.html;
            return;
        }
        if (tag === 'select') {
            if (s.sel)
                Array.from(el.options).forEach((o, i) => { o.selected = s.sel.indexOf(i) >= 0; });
            else if (s.si != null)
                el.selectedIndex = s.si;
            return;
        }
        if (tag === 'input' || tag === 'textarea') {
            const ty = String(el.type || '').toLowerCase();
            if (s.ck != null)
                el.checked = s.ck;
            if (ty === 'file') {
                if (s.files)
                    this.setFiles(el, s.files);
            }
            else if (s.v != null && el.value !== s.v)
                el.value = s.v;
            if (s.ss != null) {
                try {
                    el.setSelectionRange(s.ss, s.se);
                }
                catch (e) { /* noop */ }
            }
        }
    }
    setFiles(el, files) {
        const list = files.map((f) => {
            const bytes = f.b64 ? core.b64ToBytes(f.b64) : new Uint8Array(0);
            if (!f.b64)
                this.warn(`El fichero ${f.name} se grabó sin contenido.`);
            return new win.File([bytes], f.name, { type: f.type, lastModified: f.lastModified });
        });
        const fileList = Object.assign(list.slice(), { item: (i) => list[i] || null });
        Object.defineProperty(el, 'files', { configurable: true, get: () => fileList });
        Object.defineProperty(el, 'value', { configurable: true, get: () => (list[0] ? 'C:\\fakepath\\' + list[0].name : ''), set() { } });
    }
    makeEvent(it, tgt) {
        const i = Object.assign({}, it.i || {});
        const base = { bubbles: !!it.b, cancelable: !!it.c, composed: !!it.cm };
        const objs = {};
        if (i.relatedTarget) {
            const r = core.resolve(i.relatedTarget, doc, this.resolveOpts);
            objs.relatedTarget = r ? r.el : null;
            delete i.relatedTarget;
        }
        if (i.submitter) {
            const r = core.resolve(i.submitter, doc, this.resolveOpts);
            objs.submitter = r ? r.el : null;
            delete i.submitter;
        }
        const touches = {};
        ['touches', 'targetTouches', 'changedTouches'].forEach((k) => {
            if (i[k]) {
                touches[k] = i[k].map((t) => Object.assign({}, t, { target: t.target ? ((core.resolve(t.target, doc, this.resolveOpts) || {}).el || tgt) : tgt }));
                delete i[k];
            }
        });
        const clipboard = i.clipboard;
        delete i.clipboard;
        const primitives = Object.assign({}, i);
        let C = win[it.cls];
        if (it.cls === 'DragEvent' && !C)
            C = win.MouseEvent;
        if (it.cls === 'PointerEvent' && !C)
            C = win.PointerEvent || win.MouseEvent;
        if (!C || it.cls === 'TouchEvent' || it.cls === 'ClipboardEvent')
            C = it.cls === 'TouchEvent' ? win.UIEvent : win.Event;
        const init = Object.assign({}, base, primitives, objs);
        if (C !== win.Event)
            init.view = win;
        let ev;
        try {
            ev = new C(it.type, init);
        }
        catch (e) {
            try {
                ev = new win.Event(it.type, base);
            }
            catch (e2) {
                ev = doc.createEvent('Event');
                ev.initEvent(it.type, base.bubbles, base.cancelable);
            }
        }
        const define = (k, v) => {
            try {
                if (ev[k] !== v)
                    Object.defineProperty(ev, k, { value: v, configurable: true });
            }
            catch (e) { /* noop */ }
        };
        Object.keys(primitives).forEach((k) => define(k, primitives[k]));
        Object.keys(objs).forEach((k) => define(k, objs[k]));
        Object.keys(touches).forEach((k) => define(k, Object.assign(touches[k].slice(), { item: (n) => touches[k][n] || null })));
        if (clipboard) {
            define('clipboardData', {
                types: ['text/plain'].concat(clipboard.html ? ['text/html'] : []),
                getData: (fmt) => (/^text(\/plain)?$/i.test(fmt) ? clipboard.text || '' : /html/i.test(fmt) ? clipboard.html || '' : ''),
                setData: () => undefined,
                clearData: () => undefined,
                files: [],
                items: []
            });
        }
        return ev;
    }
    applyResource(it) {
        const tgt = this.resolveTarget(it.tg, it);
        if (!tgt)
            return;
        this.dispatch(tgt, new win.Event(it.type));
    }
    applyMessage(it) {
        let source = null;
        const src = it.src || {};
        if (src.el) {
            const r = core.resolve(src.el, doc);
            if (!r) {
                this.divergence(`Llegó un postMessage de ${core.describe(src.el)} (origen ${it.origin}) pero ese iframe no existe en el test (t=${it.t} ms).`);
                return;
            }
            source = r.el.contentWindow || null;
        }
        else if (src.x === 'parent')
            source = win.parent;
        else if (src.x === 'opener')
            source = win.opener || null;
        else if (src.x === 'unknown')
            this.warn(`postMessage de origen desconocido (${it.origin}) reproducido sin "source".`);
        const appOrigin = this.rec.app && this.rec.app.origin;
        const origin = it.origin === appOrigin ? win.location.origin : it.origin;
        const data = decodeData(it.data);
        let ev;
        try {
            ev = new win.MessageEvent('message', { data, origin, source, lastEventId: it.lastEventId || '' });
        }
        catch (e) {
            ev = new win.MessageEvent('message', { data, origin, lastEventId: it.lastEventId || '' });
            try {
                Object.defineProperty(ev, 'source', { value: source });
            }
            catch (e2) { /* noop */ }
        }
        if (ev.source !== source) {
            try {
                Object.defineProperty(ev, 'source', { value: source });
            }
            catch (e) { /* noop */ }
        }
        this.dispatch(win, ev);
    }
    applyResize(it) {
        Object.assign(this.viewport, it.s || {});
        this.dispatch(win, new win.UIEvent('resize', { view: win }));
    }
    applyNav(it) {
        const u = new URL(it.url);
        const state = it.type === 'popstate' ? decodeData(it.state) : win.history.state;
        const oldUrl = win.location.href;
        win.history.replaceState(state, '', u.pathname + u.search + u.hash);
        if (it.type === 'popstate')
            this.dispatch(win, new win.PopStateEvent('popstate', { state }));
        else
            this.dispatch(win, new win.HashChangeEvent('hashchange', { oldURL: oldUrl, newURL: win.location.href }));
    }
    applyStorage(it) {
        const area = it.area === 'local' ? win.localStorage : win.sessionStorage;
        if (it.key == null)
            area.clear();
        else if (it.nv == null)
            area.removeItem(it.key);
        else
            area.setItem(it.key, it.nv);
        let ev;
        try {
            ev = new win.StorageEvent('storage', { key: it.key, oldValue: it.ov, newValue: it.nv, url: this.mapUrl(it.url), storageArea: area });
        }
        catch (e) {
            ev = new win.Event('storage');
        }
        this.dispatch(win, ev);
    }
    // ------------------------------------------------------------------ aserciones
    checkExpectation(exp) {
        const label = exp.label || exp.property || 'aserción';
        if (exp.cp && CONFIG.checkpoints !== 'off') {
            const fp = this.fp();
            if (fp.h !== exp.cp.h) {
                this.divergence(`La pantalla no coincide con la grabada en el momento de la aserción «${label}» (t=${exp.t} ms).`, diffSamples(exp.cp.s, fp.s));
                if (this.stopped)
                    return;
            }
        }
        const target = exp.target || {};
        // lo pinta un microfrontend: el test no lo carga, así que no puede comprobarse aquí
        const remoteTags = (this.rec.app && this.rec.app.remoteTags) || [];
        const inRemote = core.locInsideOpaque(target.loc, remoteTags, target.kind === 'component');
        if (inRemote) {
            const rt = remoteTags.find((x) => x.tag === inRemote) || {};
            this.warn(`La aserción «${label}» es sobre lo que pinta el microfrontend «${rt.remote || '?'}» (dentro de <${inRemote}>): el test no carga el microfrontend, así que no se comprueba. Para comprobarlo, prueba el componente del microfrontend (modo componente).`);
            return;
        }
        const r = core.resolve(target.loc, doc, this.resolveOpts);
        if (target.kind === 'component') {
            if (!r)
                return this.fail(`Aserción «${label}»: no se encontró el componente ${target.name || ''} ${core.describe(target.loc)}.`);
            const ng = win.ng;
            let comp = null;
            try {
                comp = ng && ng.getComponent ? ng.getComponent(r.el) : null;
            }
            catch (e) {
                comp = null;
            }
            if (!comp)
                return this.fail(`Aserción «${label}»: ${core.describe(target.loc)} no es un componente Angular en el test.`);
            const got = core.getAtPath(core.serialize(comp), exp.path || []);
            if (!got.found)
                return this.fail(`Aserción «${label}»: la propiedad ${(exp.path || []).join('.')} no existe en ${target.name}.`);
            return this.compare(label, got.value, exp.expected, exp.matcher);
        }
        if (!r) {
            if (exp.property === 'exists' && exp.expected === false)
                return undefined;
            return this.fail(`Aserción «${label}»: no se encontró el elemento ${core.describe(target.loc)}.`);
        }
        return this.compare(label, core.readProp(r.el, exp.property, this.rec.app && this.rec.app.remoteTags), exp.expected, exp.matcher);
    }
    compare(label, actual, expected, matcher) {
        let ok;
        if (matcher === 'contains')
            ok = String(actual).indexOf(String(expected)) >= 0;
        else
            ok = core.deepEqual(actual, expected);
        if (!ok)
            this.fail(`Aserción «${label}» (${matcher === 'contains' ? 'contiene' : 'igual a'}):\n    esperado: ${fmtValue(expected)}\n    obtenido: ${fmtValue(actual)}`);
    }
    // ------------------------------------------------------------------ comprobaciones finales
    finalChecks() {
        if (this.cm)
            this.componentChecks();
        const counts = {};
        for (const e of this.rec.errors || []) {
            const k = core.normError(e.m);
            counts[k] = (counts[k] || 0) + 1;
        }
        for (const e of this.testErrors) {
            const k = core.normError(e.m);
            if (counts[k]) {
                counts[k]--;
                continue;
            }
            const msg = `Error nuevo que no ocurrió al grabar [t=${Math.round(e.t)} ms]: ${e.m}`;
            if (CONFIG.newErrors === 'fail')
                this.fail(msg);
            else
                this.warn(msg);
        }
        const unused = this.cm ? [] : this.net.entries.filter((c) => !c.used && !(c.e.tReq > (this.rec.end || Infinity)));
        if (unused.length) {
            this.warn(`${unused.length} petición(es) grabada(s) no se usaron: ${unused.slice(0, 5).map((c) => `${c.e.method} ${shortUrl(c.e.url)}`).join(', ')}${unused.length > 5 ? '…' : ''}`);
        }
        const unusedWs = this.streams.ws.filter((c) => !c.used && !c.s.dev);
        if (unusedWs.length)
            this.warn(`${unusedWs.length} WebSocket(s) grabado(s) no se abrieron en el test.`);
    }
    // ------------------------------------------------------------------ limpieza
    teardown() {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.fixture) {
                try {
                    win.Zone.root.run(() => { this.fixture.destroy(); this.TB.resetTestingModule(); });
                }
                catch (e) { /* noop */ }
            }
            try {
                if (this.spec) {
                    let ngCore = null;
                    try {
                        ngCore = require('@angular/core');
                    }
                    catch (e) { /* noop */ }
                    const platform = ngCore && ngCore.getPlatform ? ngCore.getPlatform() : null;
                    if (platform && !platform.destroyed) {
                        win.Zone.root.run(() => { try {
                            platform.destroy();
                        }
                        catch (e) { /* noop */ } });
                    }
                    try {
                        this.spec.flushMicrotasks();
                    }
                    catch (e) { /* noop */ }
                }
            }
            catch (e) { /* noop */ }
            for (let i = this.restores.length - 1; i >= 0; i--) {
                try {
                    this.restores[i]();
                }
                catch (e) { /* noop */ }
            }
            this.restores = [];
        });
    }
}
/* ---------------------------------------------------------------------------
 * Red simulada
 * ------------------------------------------------------------------------- */
function createFakeXHR(ctx) {
    const ET = win.EventTarget;
    const HANDLERS = ['onreadystatechange', 'onloadstart', 'onprogress', 'onabort', 'onerror', 'onload', 'ontimeout', 'onloadend'];
    class XMLHttpRequest extends ET {
        constructor() {
            super();
            this.readyState = 0;
            this.status = 0;
            this.statusText = '';
            this.responseType = '';
            this.response = '';
            this._text = '';
            this.responseURL = '';
            this.responseXML = null;
            this.timeout = 0;
            this.withCredentials = false;
            this.upload = new ET();
            this._req = null;
            this._rh = {};
            this._task = null;
            this._sent = false;
            HANDLERS.forEach((h) => { this[h] = null; });
        }
        get responseText() {
            if (this.responseType !== '' && this.responseType !== 'text')
                throw new win.DOMException('responseText solo está disponible con responseType "" o "text"', 'InvalidStateError');
            return this._text;
        }
        open(method, url, async) {
            let abs;
            try {
                abs = new URL(String(url), win.location.href).href;
            }
            catch (e) {
                abs = String(url);
            }
            this._req = { method: String(method).toUpperCase(), url: abs, async: async !== false, headers: {} };
            this._sent = false;
            this._rh = {};
            this.status = 0;
            this._setState(1);
        }
        setRequestHeader(k, v) { if (this._req)
            this._req.headers[String(k).toLowerCase()] = String(v); }
        overrideMimeType() { }
        getResponseHeader(k) {
            if (this.readyState < 2)
                return null;
            const v = this._rh[String(k).toLowerCase()];
            return v == null ? null : v;
        }
        getAllResponseHeaders() {
            if (this.readyState < 2)
                return '';
            return Object.keys(this._rh).map((k) => `${k}: ${this._rh[k]}\r\n`).join('');
        }
        send(body) {
            const req = this._req;
            if (!req)
                throw new win.DOMException('open() no fue llamado', 'InvalidStateError');
            this._sent = true;
            const entry = ctx.net.take(req.method, req.url, ctx.bodyForMatch(body), 'XHR');
            this._fire('loadstart');
            if (!entry) {
                this._task = ctx.later(0, () => this._fail('error'));
                return;
            }
            if (entry.tRes == null)
                return; // en la grabación nunca llegó la respuesta
            if (!req.async) {
                this._deliver(entry);
                return;
            }
            this._task = ctx.later(ctx.net.delayFor(entry), () => this._deliver(entry));
        }
        abort() {
            if (this._task) {
                ctx.cancel(this._task);
                this._task = null;
            }
            if (this._sent && this.readyState > 0 && this.readyState < 4) {
                this._sent = false;
                this.status = 0;
                this._setState(4);
                this._fire('abort');
                this._fire('loadend');
            }
            this.readyState = 0;
        }
        _setState(s) {
            this.readyState = s;
            this._fire('readystatechange');
        }
        _fire(type) {
            let ev;
            try {
                ev = new win.ProgressEvent(type);
            }
            catch (e) {
                ev = new win.Event(type);
            }
            const h = this['on' + type];
            if (typeof h === 'function') {
                try {
                    h.call(this, ev);
                }
                catch (e) {
                    ctx.reportUncaught(e);
                }
            }
            this.dispatchEvent(ev);
        }
        _fail(kind) {
            this._task = null;
            this.status = 0;
            this.statusText = '';
            this._setState(4);
            this._fire(kind);
            this._fire('loadend');
        }
        _deliver(e) {
            this._task = null;
            if (e.outcome === 'abort')
                return; // la app lo abortó al grabar; aquí sigue pendiente
            ctx.applyCookies(e);
            if (e.outcome === 'error' || e.outcome === 'timeout' || !e.status)
                return this._fail(e.outcome === 'timeout' ? 'timeout' : 'error');
            this.status = e.status;
            this.statusText = e.statusText || '';
            this.responseURL = ctx.mapUrl(e.responseURL || e.url);
            this._rh = Object.assign({}, e.resHeaders || {});
            this._setState(2);
            const rt = this.responseType || '';
            const body = e.resBody;
            const text = ctx.bodyText(body);
            if (rt === '' || rt === 'text') {
                this._text = text;
                this.response = text;
            }
            else if (rt === 'json') {
                try {
                    this.response = text === '' ? null : JSON.parse(text);
                }
                catch (x) {
                    this.response = null;
                }
            }
            else if (rt === 'arraybuffer') {
                const b = ctx.bodyBytes(body);
                this.response = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
            }
            else if (rt === 'blob')
                this.response = new win.Blob([ctx.bodyBytes(body)], { type: (body && body.ct) || this._rh['content-type'] || '' });
            else if (rt === 'document') {
                this.response = new win.DOMParser().parseFromString(text, /xml/.test(this._rh['content-type'] || '') ? 'application/xml' : 'text/html');
                this.responseXML = this.response;
            }
            this._setState(3);
            this._fire('progress');
            this._setState(4);
            this._fire('load');
            this._fire('loadend');
        }
    }
    XMLHttpRequest.UNSENT = 0;
    XMLHttpRequest.OPENED = 1;
    XMLHttpRequest.HEADERS_RECEIVED = 2;
    XMLHttpRequest.LOADING = 3;
    XMLHttpRequest.DONE = 4;
    return XMLHttpRequest;
}
class FakeHeaders {
    constructor(init) {
        this._m = new Map();
        if (!init)
            return;
        if (typeof init.forEach === 'function' && !Array.isArray(init))
            init.forEach((v, k) => this.append(k, v));
        else if (Array.isArray(init))
            init.forEach(([k, v]) => this.append(k, v));
        else
            Object.keys(init).forEach((k) => this.append(k, init[k]));
    }
    append(k, v) { k = String(k).toLowerCase(); this._m.set(k, this._m.has(k) ? this._m.get(k) + ', ' + v : String(v)); }
    set(k, v) { this._m.set(String(k).toLowerCase(), String(v)); }
    get(k) { const v = this._m.get(String(k).toLowerCase()); return v == null ? null : v; }
    has(k) { return this._m.has(String(k).toLowerCase()); }
    delete(k) { this._m.delete(String(k).toLowerCase()); }
    forEach(fn, thisArg) { this._m.forEach((v, k) => fn.call(thisArg, v, k, this)); }
    entries() { return this._m.entries(); }
    keys() { return this._m.keys(); }
    values() { return this._m.values(); }
    [Symbol.iterator]() { return this._m.entries(); }
}
function createFakeResponse(ctx) {
    const HeadersC = () => win.Headers || FakeHeaders;
    class Response {
        constructor(body, init = {}, meta = {}) {
            this._body = body == null ? null : (typeof body === 'object' && body.t ? body : { t: 'text', v: String(body) });
            this.status = init.status != null ? init.status : 200;
            this.statusText = init.statusText || '';
            this.headers = new (HeadersC())(init.headers || {});
            this.url = meta.url || '';
            this.redirected = !!meta.redirected;
            this.type = meta.type || 'basic';
            this.bodyUsed = false;
            this.body = null;
        }
        get ok() { return this.status >= 200 && this.status < 300; }
        _use() {
            if (this.bodyUsed)
                return win.Promise.reject(new TypeError('Body already used'));
            this.bodyUsed = true;
            return null;
        }
        text() { return this._use() || win.Promise.resolve(ctx.bodyText(this._body)); }
        json() { return this._use() || win.Promise.resolve().then(() => JSON.parse(ctx.bodyText(this._body))); }
        arrayBuffer() { const b = ctx.bodyBytes(this._body); return this._use() || win.Promise.resolve(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
        blob() { return this._use() || win.Promise.resolve(new win.Blob([ctx.bodyBytes(this._body)], { type: this.headers.get('content-type') || '' })); }
        formData() { return this._use() || win.Promise.reject(new TypeError('formData() no soportado en ng-test-recorder')); }
        clone() {
            const c = new Response(null, { status: this.status, statusText: this.statusText }, { url: this.url, redirected: this.redirected, type: this.type });
            c._body = this._body;
            c.headers = this.headers;
            return c;
        }
    }
    return Response;
}
function createFakeRequest() {
    return class Request {
        constructor(input, init = {}) {
            const src = typeof input === 'object' && input && input.url ? input : null;
            this.url = new URL(String(src ? src.url : input), win.location.href).href;
            this.method = String(init.method || (src && src.method) || 'GET').toUpperCase();
            this.headers = new (win.Headers || FakeHeaders)(init.headers || (src && src.headers) || {});
            this._bodyInit = init.body != null ? init.body : src ? src._bodyInit : null;
            this.signal = init.signal || (src && src.signal) || null;
            this.credentials = init.credentials || 'same-origin';
        }
        clone() { return new Request(this); }
        text() { return win.Promise.resolve(this._bodyInit == null ? '' : String(this._bodyInit)); }
    };
}
function createFakeFetch(ctx) {
    return function fetch(input, init) {
        const P = win.Promise;
        return new P((resolve, reject) => {
            const isObj = input && typeof input === 'object' && 'url' in input && !(input instanceof win.URL);
            const url = new URL(String(isObj ? input.url : input), win.location.href).href;
            const method = String((init && init.method) || (isObj && input.method) || 'GET').toUpperCase();
            const body = init && init.body != null ? init.body : isObj ? input._bodyInit : null;
            const signal = (init && init.signal) || (isObj && input.signal) || null;
            const abortErr = () => { try {
                return new win.DOMException('The user aborted a request.', 'AbortError');
            }
            catch (e) {
                const x = new Error('AbortError');
                x.name = 'AbortError';
                return x;
            } };
            if (signal && signal.aborted)
                return reject(abortErr());
            const entry = ctx.net.take(method, url, ctx.bodyForMatch(body), 'fetch');
            if (!entry) {
                ctx.later(0, () => reject(new TypeError('Failed to fetch')));
                return;
            }
            if (entry.tRes == null)
                return;
            const task = ctx.later(ctx.net.delayFor(entry), () => {
                ctx.applyCookies(entry);
                if (entry.outcome === 'abort')
                    return;
                if (entry.outcome === 'error' || entry.status == null)
                    return reject(new TypeError(entry.errorMessage || 'Failed to fetch'));
                const R = win.Response && win.Response.prototype && win.Response.prototype._use ? win.Response : createFakeResponse(ctx);
                resolve(new R(entry.resBody || null, { status: entry.status, statusText: entry.statusText, headers: entry.resHeaders || {} }, { url: ctx.mapUrl(entry.responseURL || entry.url), redirected: entry.redirected, type: entry.resType }));
            });
            if (signal && signal.addEventListener) {
                signal.addEventListener('abort', () => { ctx.cancel(task); reject(abortErr()); });
            }
        });
    };
}
function createFakeWebSocket(ctx) {
    const ET = win.EventTarget;
    class WebSocket extends ET {
        constructor(url, protocols) {
            super();
            this.url = new URL(String(url), win.location.href).href.replace(/^http/, 'ws');
            this.readyState = 0;
            this.protocol = '';
            this.extensions = '';
            this.bufferedAmount = 0;
            this.binaryType = 'blob';
            this.onopen = this.onmessage = this.onclose = this.onerror = null;
            this._zone = win.Zone.current;
            this._tasks = [];
            const s = ctx.streamTake('ws', String(url));
            this._rec = s;
            this._sentIdx = 0;
            if (!s) {
                const msg = `WebSocket ${url} no estaba en la grabación.`;
                if (CONFIG.unmatchedRequests === 'fail')
                    ctx.fail(msg);
                else
                    ctx.warn(msg);
                this._tasks.push(ctx.later(0, () => { this._emit({ type: 'error' }); this._emit({ type: 'close', code: 1006, reason: '', wasClean: false }); }, win.Zone.root));
                return;
            }
            const now = ctx.now();
            for (const ev of s.ev) {
                const at = Math.max(ev.t, now + (ev.t - s.tCreate));
                this._tasks.push(ctx.later(at - now, () => this._emit(ev), win.Zone.root));
            }
        }
        send(d) {
            if (this.readyState !== 1)
                throw new win.DOMException('WebSocket no está abierto', 'InvalidStateError');
            const rec = this._rec && this._rec.sent ? this._rec.sent[this._sentIdx++] : null;
            if (rec && typeof d === 'string' && rec.data !== d && rec.data !== '[binario]')
                ctx.warn(`WebSocket envió un mensaje distinto al grabado: ${String(d).slice(0, 80)}`);
        }
        close(code, reason) {
            this._tasks.forEach((t) => ctx.cancel(t));
            this._tasks = [];
            if (this.readyState >= 2)
                return;
            this.readyState = 2;
            this._tasks.push(ctx.later(0, () => this._emit({ type: 'close', code: code || 1000, reason: reason || '', wasClean: true }), win.Zone.root));
        }
        _emit(ev) {
            let e;
            if (ev.type === 'open') {
                this.readyState = 1;
                this.protocol = ev.protocol || '';
                this.extensions = ev.extensions || '';
                e = new win.Event('open');
            }
            else if (ev.type === 'message') {
                let data = ev.data;
                if (ev.b64 != null) {
                    const bytes = core.b64ToBytes(ev.b64);
                    data = this.binaryType === 'arraybuffer' ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : new win.Blob([bytes]);
                }
                e = new win.MessageEvent('message', { data, origin: new URL(this.url).origin });
            }
            else if (ev.type === 'close') {
                this.readyState = 3;
                try {
                    e = new win.CloseEvent('close', { code: ev.code, reason: ev.reason, wasClean: ev.wasClean });
                }
                catch (x) {
                    e = new win.Event('close');
                }
            }
            else
                e = new win.Event('error');
            const h = this['on' + ev.type];
            if (typeof h === 'function')
                this._zone.run(() => { try {
                    h.call(this, e);
                }
                catch (x) {
                    ctx.reportUncaught(x);
                } });
            this.dispatchEvent(e);
        }
    }
    WebSocket.CONNECTING = 0;
    WebSocket.OPEN = 1;
    WebSocket.CLOSING = 2;
    WebSocket.CLOSED = 3;
    return WebSocket;
}
function createFakeEventSource(ctx) {
    const ET = win.EventTarget;
    class EventSource extends ET {
        constructor(url, init) {
            super();
            this.url = new URL(String(url), win.location.href).href;
            this.withCredentials = !!(init && init.withCredentials);
            this.readyState = 0;
            this.onopen = this.onmessage = this.onerror = null;
            this._zone = win.Zone.current;
            this._tasks = [];
            const s = ctx.streamTake('es', String(url));
            if (!s) {
                const msg = `EventSource ${url} no estaba en la grabación.`;
                if (CONFIG.unmatchedRequests === 'fail')
                    ctx.fail(msg);
                else
                    ctx.warn(msg);
                return;
            }
            const now = ctx.now();
            for (const ev of s.ev) {
                const at = Math.max(ev.t, now + (ev.t - s.tCreate));
                this._tasks.push(ctx.later(at - now, () => this._emit(ev), win.Zone.root));
            }
        }
        close() { this._tasks.forEach((t) => ctx.cancel(t)); this._tasks = []; this.readyState = 2; }
        _emit(ev) {
            if (this.readyState === 2)
                return;
            let e;
            if (ev.type === 'open') {
                this.readyState = 1;
                e = new win.Event('open');
            }
            else if (ev.type === 'error')
                e = new win.Event('error');
            else
                e = new win.MessageEvent(ev.type, { data: ev.data, lastEventId: ev.lastEventId || '', origin: new URL(this.url).origin });
            const h = this['on' + ev.type];
            if (typeof h === 'function')
                this._zone.run(() => { try {
                    h.call(this, e);
                }
                catch (x) {
                    ctx.reportUncaught(x);
                } });
            this.dispatchEvent(e);
        }
    }
    EventSource.CONNECTING = 0;
    EventSource.OPEN = 1;
    EventSource.CLOSED = 2;
    return EventSource;
}
/* ---------------------------------------------------------------------------
 * Web Animations con tiempos reales sobre el reloj virtual
 * ------------------------------------------------------------------------- */
/**
 * jsdom devuelve '' en las propiedades que nadie ha puesto (opacity, transform, height…); un
 * navegador da siempre su valor inicial. Las animaciones de Angular toman ese '' por «el elemento
 * ya no está»: se saltan la animación de salida y no retiran el elemento (p. ej. la lista de un
 * p-dropdown al cerrarse).
 */
const INITIAL_STYLE = (() => {
    const t = {
        opacity: '1', transform: 'none', transformOrigin: '0px 0px', filter: 'none', clipPath: 'none', boxShadow: 'none', visibility: 'visible',
        maxHeight: 'none', maxWidth: 'none', color: 'rgb(0, 0, 0)', backgroundColor: 'rgba(0, 0, 0, 0)', borderColor: 'rgb(0, 0, 0)',
        fontSize: '16px', letterSpacing: 'normal', lineHeight: 'normal', overflow: 'visible', zIndex: 'auto', position: 'static',
        top: 'auto', right: 'auto', bottom: 'auto', left: 'auto', flexGrow: '0', flexShrink: '1', strokeDashoffset: '0px'
    };
    for (const k of ['height', 'width', 'minHeight', 'minWidth', 'margin', 'padding', 'borderWidth', 'borderRadius', 'outlineWidth'])
        t[k] = '0px';
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
        t['margin' + side] = '0px';
        t['padding' + side] = '0px';
        t['border' + side + 'Width'] = '0px';
    }
    for (const k of Object.keys(t))
        t[k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())] = t[k];
    return t;
})();
function createComputedStyle(original) {
    return function getComputedStyle(el) {
        const cs = original.apply(win, arguments);
        // de un elemento fuera del documento, el navegador también devuelve ''
        if (!el || !el.isConnected)
            return cs;
        const initial = (k, v) => (v === '' && Object.prototype.hasOwnProperty.call(INITIAL_STYLE, k) ? INITIAL_STYLE[k] : v);
        return new Proxy(cs, {
            get(target, k) {
                if (k === 'getPropertyValue')
                    return (name) => initial(String(name), target.getPropertyValue(name));
                const v = target[k];
                return typeof v === 'function' ? v.bind(target) : typeof k === 'string' ? initial(k, v) : v;
            }
        });
    };
}
function createAnimate(ctx) {
    const ET = win.EventTarget;
    class Animation extends ET {
        constructor(el, keyframes, timing) {
            super();
            this._timing = timing;
            this.effect = {
                target: el,
                getKeyframes: () => keyframes || [],
                getTiming: () => Object.assign({}, timing),
                getComputedTiming: () => ({ activeDuration: this._active(), endTime: this._total(), localTime: this.currentTime, progress: null, currentIteration: null }),
                updateTiming: (t) => Object.assign(timing, t)
            };
            this.id = timing.id || '';
            this.playState = 'idle';
            this.pending = false;
            this.playbackRate = 1;
            this.startTime = null;
            this.timeline = null;
            this.replaceState = 'active';
            this.onfinish = null;
            this.oncancel = null;
            this.onremove = null;
            this._current = 0;
            this._startedAt = 0;
            this._timer = null;
            this._newFinished();
            this.ready = win.Promise.resolve(this);
        }
        _newFinished() {
            this.finished = new win.Promise((res, rej) => { this._res = res; this._rej = rej; });
            this.finished.catch(() => undefined);
        }
        _active() {
            const d = typeof this._timing.duration === 'number' ? this._timing.duration : 0;
            const it = this._timing.iterations == null ? 1 : this._timing.iterations;
            return d * it;
        }
        _total() { return (this._timing.delay || 0) + this._active() + (this._timing.endDelay || 0); }
        get currentTime() {
            return this.playState === 'running' ? this._current + (ctx.now() - this._startedAt) * this.playbackRate : this._current;
        }
        set currentTime(v) {
            this._current = Number(v) || 0;
            if (this.playState === 'running') {
                this._startedAt = ctx.now();
                this._schedule();
            }
        }
        _schedule() {
            if (this._timer) {
                win.Zone.root.run(() => win.clearTimeout(this._timer));
                this._timer = null;
            }
            const total = this._total();
            if (!isFinite(total))
                return;
            const remaining = Math.max(0, (total - this._current) / (this.playbackRate || 1));
            this._timer = win.Zone.root.run(() => win.setTimeout(() => this._complete(), remaining));
        }
        _fire(type) {
            const e = new win.Event(type);
            const h = this['on' + type];
            if (typeof h === 'function') {
                try {
                    h.call(this, e);
                }
                catch (x) {
                    ctx.reportUncaught(x);
                }
            }
            this.dispatchEvent(e);
        }
        _complete() {
            this._timer = null;
            this._current = this._total();
            this.playState = 'finished';
            this._fire('finish');
            this._res(this);
        }
        play() {
            if (this.playState === 'finished' || this._current >= this._total()) {
                this._current = 0;
                this._newFinished();
            }
            this.playState = 'running';
            this._startedAt = ctx.now();
            this.startTime = ctx.now();
            this._schedule();
        }
        pause() {
            if (this.playState === 'running')
                this._current = this.currentTime;
            if (this._timer) {
                win.Zone.root.run(() => win.clearTimeout(this._timer));
                this._timer = null;
            }
            this.playState = 'paused';
        }
        finish() {
            if (this._timer) {
                win.Zone.root.run(() => win.clearTimeout(this._timer));
                this._timer = null;
            }
            this._complete();
        }
        cancel() {
            if (this._timer) {
                win.Zone.root.run(() => win.clearTimeout(this._timer));
                this._timer = null;
            }
            const wasIdle = this.playState === 'idle';
            this._current = 0;
            this.playState = 'idle';
            this.startTime = null;
            if (!wasIdle) {
                this._fire('cancel');
                try {
                    this._rej(new win.DOMException('Animation cancelled', 'AbortError'));
                }
                catch (e) { /* noop */ }
                this._newFinished();
            }
        }
        reverse() { this.playbackRate = -this.playbackRate; }
        updatePlaybackRate(r) { this.playbackRate = r; }
        persist() { this.replaceState = 'persisted'; }
        commitStyles() { }
    }
    return function animate(keyframes, options) {
        const timing = typeof options === 'number' ? { duration: options } : Object.assign({}, options || {});
        const a = new Animation(this, keyframes, timing);
        a.play();
        return a;
    };
}
function encodeForClone(v, depth = 0) {
    if (v === undefined)
        return { $u: 1 };
    if (v === null || typeof v !== 'object' || depth > 50)
        return v;
    const tag = Object.prototype.toString.call(v);
    if (tag === '[object Date]')
        return { $d: v.getTime() };
    if (tag === '[object Map]')
        return { $m: Array.from(v).map((p) => [encodeForClone(p[0], depth + 1), encodeForClone(p[1], depth + 1)]) };
    if (tag === '[object Set]')
        return { $s: Array.from(v).map((x) => encodeForClone(x, depth + 1)) };
    if (Array.isArray(v))
        return v.map((x) => encodeForClone(x, depth + 1));
    const o = {};
    Object.keys(v).forEach((k) => { o[k.charAt(0) === '$' ? '$' + k : k] = encodeForClone(v[k], depth + 1); });
    return o;
}
/** Reproduce una grabación dentro del test de Jest en curso. Falla con el paso exacto si diverge. */
function playRecording(rec, options) {
    return __awaiter(this, void 0, void 0, function* () {
        CONFIG = Object.assign({}, DEFAULT_CONFIG, (options && options.config) || {});
        if (options && options.buildConfiguration !== undefined)
            CONFIG.buildConfiguration = options.buildConfiguration;
        if (options && options.project !== undefined)
            CONFIG.project = options.project;
        SPEC_DIR = (options && options.dir) || process.cwd();
        wsRootCache = null;
        NATIVE_ASYNC = !!(options && options.nativeAsync);
        LOAD_CLASSES = (options && options.classes) || null;
        // cada test reproduce su propia copia (el motor normaliza y modifica la grabación)
        yield new Replay(JSON.parse(JSON.stringify(rec))).run();
    });
}
exports.playRecording = playRecording;
exports.DEFAULTS = DEFAULT_CONFIG;
/**
 * Reproduce la grabación en Chrome real (sin ventana) con la app compilada por su propio build.
 * Para lo que jsdom no puede: microfrontends cargados de cualquier forma, canvas, workers, layout,
 * constantes o alias de webpack… Corre en otro proceso (replay/run.js).
 */
function playInChrome(files, options) {
    SPEC_DIR = options.dir;
    wsRootCache = null;
    const root = findWorkspaceRoot();
    const args = { json: path.resolve(options.dir, files.json), code: files.code ? path.resolve(options.dir, files.code) : null, root, target: options.target, browser: options.browser, realTime: options.realTime };
    const { execFile } = require('child_process');
    return new Promise((resolve, reject) => {
        execFile(realProcess.execPath, [path.join(__dirname, '..', 'replay', 'run.js'), JSON.stringify(args)], { maxBuffer: 64 * 1024 * 1024, windowsHide: true, env: Object.assign({}, realProcess.env) }, (err, stdout, stderr) => {
            const m = /\n__NGTR__(.*)\n/.exec(String(stdout));
            if (!m) {
                reject(new Error('ng-test-recorder: no se pudo reproducir en Chrome.\n' + String(stderr || (err && err.message) || stdout).slice(-4000)));
                return;
            }
            const r = JSON.parse(m[1]);
            if (r.ok) {
                resolve();
                return;
            }
            const lines = ['✗ La reproducción en Chrome NO coincide con lo grabado:', ''];
            r.results.filter((x) => x.kind === 'fail').forEach((x, i) => lines.push(`  ${i + 1}) ${x.text}`));
            if ((r.missing || []).length)
                lines.push('', '  Peticiones sin grabar:', ...r.missing.slice(0, 10).map((u) => '   · ' + u));
            if ((r.errors || []).length)
                lines.push('', '  Errores de la app:', ...r.errors.slice(0, 8).map((e) => '   · ' + String(e).split('\n').slice(0, 2).join(' ')));
            reject(new Error(lines.join('\n')));
        });
    });
}
exports.playInChrome = playInChrome;
