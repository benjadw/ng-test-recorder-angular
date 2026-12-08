/*
 * ng-test-recorder · núcleo compartido
 * ------------------------------------------------------------------
 * Este código se ejecuta en DOS sitios y debe comportarse igual en ambos:
 *   1) En el navegador (mundo MAIN de la página) mientras se graba.
 *   2) Dentro del lanzador de Jest (jsdom) al reproducir la grabación.
 * El panel de la extensión inserta este bloque (entre los marcadores) en el
 * lanzador al descargarlo, de modo que localizadores, huellas del DOM y
 * serialización del estado son idénticos en grabación y reproducción.
 */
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
      h1 ^= c; h1 = Math.imul(h1, 16777619);
      h2 ^= c; h2 = Math.imul(h2, 0x5bd1e995); h2 ^= h2 >>> 15;
    }
    return ('0000000' + (h1 >>> 0).toString(16)).slice(-8) + ('0000000' + (h2 >>> 0).toString(16)).slice(-8);
  }

  // ---------------------------------------------------------------- localizadores
  function parentOf(el) {
    var p = el.parentNode;
    if (!p) return null;
    if (p.nodeType === 11 && p.host) return { el: p.host, shadow: true };
    if (p.nodeType === 1) return { el: p, shadow: false };
    return null;
  }

  function segOf(el) {
    var tag = el.localName;
    var n = 1;
    for (var s = el.previousElementSibling; s; s = s.previousElementSibling) {
      if (s.localName === tag && !isOwn(s)) n++;
    }
    return tag + ':' + n;
  }

  // Anclas: la raíz de Angular y el contenedor de overlays del CDK. Las rutas se
  // calculan desde la ancla más cercana, así los nodos que inyectan otras
  // extensiones del navegador en <body> no desplazan los índices.
  function anchorSeg(el) {
    if (el.hasAttribute && el.hasAttribute('ng-version')) return '@root:' + el.localName;
    if (el.classList && el.classList.contains('cdk-overlay-container')) return '@overlay';
    return null;
  }

  /** Firma de un overlay colgado de <body> (p. ej. el panel de un p-dropdown): etiqueta + primera clase. */
  function overlaySig(el) {
    // las clases que genera Angular (ng-tns-c16-1, ng-star-inserted…) no son estables
    var cls = '';
    var list = el.classList || [];
    for (var i = 0; i < list.length; i++) if (!/^ng-/.test(list[i])) { cls = list[i]; break; }
    return el.localName + (cls ? '.' + cls : '');
  }

  /** Hijos de <body> candidatos a overlay (sin nodos propios ni el contenedor indicado). */
  function bodyOverlays(doc, exclude) {
    var out = [];
    for (var c = doc.body ? doc.body.firstElementChild : null; c; c = c.nextElementSibling) {
      if (isOwn(c) || c === exclude || SKIP_TAGS[c.localName]) continue;
      out.push(c);
    }
    return out;
  }

  function findAnchor(doc, seg, opts) {
    // modo componente: «@host» es el elemento del componente montado y «@body:firma:n»
    // el n-ésimo overlay de <body> con esa firma (los que el componente añade fuera de sí)
    if (seg === '@host') return opts && opts.host || null;
    if (seg.indexOf('@body:') === 0) {
      var rest = seg.slice(6);
      var cut = rest.lastIndexOf(':');
      var sig = rest.slice(0, cut);
      var n = +rest.slice(cut + 1);
      var k = 0;
      var list = bodyOverlays(doc, opts && opts.exclude);
      for (var j = 0; j < list.length; j++) if (overlaySig(list[j]) === sig && ++k === n) return list[j];
      return null;
    }
    if (seg === '@overlay') return doc.querySelector('.cdk-overlay-container');
    if (seg.indexOf('@root:') === 0) {
      var tag = seg.slice(6);
      var list = doc.querySelectorAll('[ng-version]');
      for (var i = 0; i < list.length; i++) if (list[i].localName === tag) return list[i];
    }
    return null;
  }

  function pathOf(el) {
    var doc = el.ownerDocument;
    var body = doc && doc.body;
    if (!body) return null;
    var segs = [];
    var cur = el;
    while (cur && cur !== body) {
      if (isOwn(cur)) return null;
      var a = anchorSeg(cur);
      if (a) { segs.push(a); return segs.reverse(); }
      var p = parentOf(cur);
      if (!p) return null;
      segs.push(segOf(cur));
      if (p.shadow) segs.push('#shadow');
      cur = p.el;
    }
    if (cur !== body) return null;
    return segs.reverse();
  }

  function walkPath(doc, segs, opts) {
    var cur = doc.body;
    if (!cur) return null;
    var intoShadow = false;
    for (var i = 0; i < segs.length; i++) {
      var s = segs[i];
      if (s.charAt(0) === '@') {
        if (i !== 0) return null;
        cur = findAnchor(doc, s, opts);
        if (!cur) return null;
        continue;
      }
      if (s === '#shadow') {
        if (!cur.shadowRoot) return null;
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
        if (c.localName === tag && !isOwn(c) && ++k === n) { found = c; break; }
      }
      if (!found) return null;
      cur = found;
    }
    return cur;
  }

  function srcKey(v, el) {
    try { return new URL(v, el.baseURI).pathname; } catch (e) { return String(v); }
  }

  function hintsOf(el) {
    var h = { t: el.localName };
    var v;
    if (el.id) h.id = el.id;
    if ((v = el.getAttribute('name'))) h.n = v;
    if ((v = el.getAttribute('formcontrolname'))) h.fc = v;
    if ((v = el.getAttribute('type'))) h.ty = v;
    if ((v = el.getAttribute('aria-label'))) h.al = v;
    if ((v = el.getAttribute('placeholder'))) h.ph = v;
    if ((el.localName === 'iframe' || el.localName === 'img') && (v = el.getAttribute('src'))) h.src = srcKey(v, el);
    if (el.childElementCount <= 2) {
      var t = normText(el.textContent);
      if (t) h.tx = t.slice(0, 40);
    }
    return h;
  }

  /** Ruta desde root (excluido) hasta el; null si el no está dentro de root. */
  function pathFrom(root, el) {
    var segs = [];
    var cur = el;
    while (cur && cur !== root) {
      if (isOwn(cur)) return null;
      var p = parentOf(cur);
      if (!p) return null;
      segs.push(segOf(cur));
      if (p.shadow) segs.push('#shadow');
      cur = p.el;
    }
    return cur === root ? segs.reverse() : null;
  }

  /**
   * Localizador relativo al componente probado: dentro de su elemento («@host») o de un
   * overlay suyo colgado de <body> («@body:firma:n»). null si el elemento no es de ellos.
   */
  function locateIn(target, host, overlays) {
    if (!target || target.nodeType !== 1) return null;
    var rel = pathFrom(host, target);
    if (target === host) rel = [];
    if (rel) return { p: ['@host'].concat(rel), h: hintsOf(target) };
    var doc = target.ownerDocument;
    for (var i = 0; i < (overlays || []).length; i++) {
      var o = overlays[i];
      var r2 = o === target ? [] : pathFrom(o, target);
      if (!r2) continue;
      var sig = overlaySig(o);
      var n = 0;
      var list = bodyOverlays(doc, null);
      for (var j = 0; j < list.length; j++) {
        if (overlaySig(list[j]) === sig && overlays.indexOf(list[j]) >= 0) n++;
        if (list[j] === o) break;
      }
      return { p: ['@body:' + sig + ':' + n].concat(r2), h: hintsOf(target) };
    }
    return null;
  }

  function locate(target) {
    if (!target) return null;
    if (target.window === target) return { x: 'window' };
    if (target.nodeType === 9) return { x: 'document' };
    if (target.nodeType === 3) target = target.parentNode;
    if (!target || target.nodeType !== 1) return null;
    var doc = target.ownerDocument;
    if (target === doc.documentElement) return { x: 'html' };
    if (target === doc.body) return { x: 'body' };
    if (target === doc.head) return { x: 'head' };
    var p = pathOf(target);
    if (!p) return null;
    return { p: p, h: hintsOf(target) };
  }

  function locKey(loc) {
    if (!loc) return '';
    return loc.x ? '@' + loc.x : loc.p.join('/');
  }

  // Clave rápida (solo ruta) usada para las lecturas de layout.
  function keyOf(el) {
    if (!el || el.nodeType !== 1) return '';
    var doc = el.ownerDocument;
    if (el === doc.documentElement) return '@html';
    if (el === doc.body) return '@body';
    var p = pathOf(el);
    return p ? p.join('/') : '';
  }

  function strongOk(el, h, lax) {
    if (!el || el.localName !== h.t) return false;
    // en modo componente los ids con números suelen salir de contadores globales
    // (pr_id_3, mat-input-2…) que dependen de lo que se creó antes en la app
    if (h.id != null && el.id !== h.id && !(lax && /\d/.test(h.id))) return false;
    if (h.n != null && el.getAttribute('name') !== h.n) return false;
    if (h.fc != null && el.getAttribute('formcontrolname') !== h.fc) return false;
    if (h.ty != null && el.getAttribute('type') !== h.ty) return false;
    if (h.al != null && el.getAttribute('aria-label') !== h.al) return false;
    if (h.ph != null && el.getAttribute('placeholder') !== h.ph) return false;
    if (h.src != null && srcKey(el.getAttribute('src') || '', el) !== h.src) return false;
    return true;
  }

  function allElements(doc, tag) {
    var out = [];
    var visit = function (root) {
      var list = root.querySelectorAll('*');
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        if (isOwn(e)) continue;
        if (!tag || e.localName === tag) out.push(e);
        if (e.shadowRoot) visit(e.shadowRoot);
      }
    };
    visit(doc);
    return out;
  }

  function resolve(loc, doc, opts) {
    if (!loc) return null;
    if (loc.x) {
      var map = { window: doc.defaultView, document: doc, html: doc.documentElement, body: doc.body, head: doc.head };
      return map[loc.x] ? { el: map[loc.x], how: 'special' } : null;
    }
    var el = walkPath(doc, loc.p, opts);
    if (el && loc.p.length === 1 && loc.p[0] === '@host') return { el: el, how: 'path' };
    var lax = !!(opts && opts.host);
    if (el && strongOk(el, loc.h, lax)) return { el: el, how: 'path' };
    var hasStrong = STRONG_HINTS.some(function (k) { return loc.h[k] != null; });
    if (hasStrong) {
      var c = allElements(doc, loc.h.t).filter(function (e) { return strongOk(e, loc.h, lax); });
      if (c.length > 1 && loc.h.tx != null) {
        c = c.filter(function (e) { return normText(e.textContent).slice(0, 40) === loc.h.tx; });
      }
      if (c.length === 1) return { el: c[0], how: 'hints' };
    }
    return null;
  }

  function describe(loc) {
    if (!loc) return '(desconocido)';
    if (loc.x) return loc.x;
    var h = loc.h;
    var s = '<' + h.t;
    if (h.id) s += ' #' + h.id;
    if (h.fc) s += ' formControlName=' + h.fc;
    if (h.n) s += ' name=' + h.n;
    if (h.ty) s += ' type=' + h.ty;
    s += '>';
    if (h.tx) s += ' "' + h.tx + '"';
    return s;
  }

  // ---------------------------------------------------------------- huella del DOM
  /**
   * Etiquetas «opacas»: elementos cuyo contenido pinta código de un microfrontend (Module
   * Federation, otro origen). El test no carga ese código, así que de ellos solo cuenta el
   * propio elemento. Admite la lista de la grabación ([{ tag }…] o ['tag'…]) o un mapa.
   */
  function opaqueSet(list) {
    if (!list) return null;
    if (!Array.isArray(list)) return Object.keys(list).length ? list : null;
    var o = {};
    list.forEach(function (x) { var t = typeof x === 'string' ? x : x && x.tag; if (t) o[String(t).toLowerCase()] = 1; });
    return Object.keys(o).length ? o : null;
  }

  /** `el`, o una copia sin el contenido de sus descendientes opacos (para leer texto/HTML). */
  function withoutOpaque(el, list) {
    var opaque = opaqueSet(list);
    if (!opaque || !el || typeof el.querySelectorAll !== 'function') return el;
    var sel = Object.keys(opaque).join(',');
    if (!el.querySelector(sel)) return el;
    var copy = el.cloneNode(true);
    var inner = copy.querySelectorAll(sel);
    for (var i = 0; i < inner.length; i++) while (inner[i].firstChild) inner[i].removeChild(inner[i].firstChild);
    return copy;
  }

  /**
   * Etiqueta opaca (de un microfrontend) por la que pasa un localizador: el elemento está dentro
   * de lo que pinta el remoto (con `self`, también si es el propio anfitrión). null si no.
   */
  function locInsideOpaque(loc, list, self) {
    var opaque = opaqueSet(list);
    if (!opaque || !loc || !Array.isArray(loc.p)) return null;
    for (var i = 0; i < loc.p.length; i++) {
      var s = loc.p[i];
      var tag = s.indexOf('@root:') === 0 ? s.slice(6) : s.charAt(0) === '@' || s === '#shadow' ? null : s.slice(0, s.lastIndexOf(':'));
      if (tag && opaque[tag] && (i < loc.p.length - 1 || self)) return tag;
    }
    return null;
  }

  function fpRoots(doc) {
    var all = doc.querySelectorAll('[ng-version], .cdk-overlay-container');
    var roots = [];
    for (var i = 0; i < all.length; i++) {
      var e = all[i];
      if (isOwn(e)) continue;
      var inside = false;
      for (var j = 0; j < roots.length; j++) if (roots[j].contains(e)) { inside = true; break; }
      if (!inside) roots.push(e);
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
        if (t) { parts.push('"' + t); texts.push(t); }
        return;
      }
      if (n.nodeType !== 1 || isOwn(n)) return;
      var tag = n.localName;
      if (SKIP_TAGS[tag]) return;
      // lo pinta un microfrontend (otro origen): en el test no se carga, solo cuenta el elemento
      if (opaque && opaque[tag]) { parts.push('<' + tag, '>'); return; }
      var s = '<' + tag;
      if (tag === 'input' || tag === 'textarea' || tag === 'select') {
        var ty = String(n.type || '').toLowerCase();
        if (ty === 'checkbox' || ty === 'radio') s += n.checked ? '[x]' : '[ ]';
        else if (ty === 'password') s += '=*' + String(n.value || '').length;
        else if (ty !== 'file') s += '=' + normText(n.value);
      }
      parts.push(s);
      var c;
      if (n.shadowRoot && !opts.noShadow) for (c = n.shadowRoot.firstChild; c; c = c.nextSibling) walk(c);
      for (c = n.firstChild; c; c = c.nextSibling) walk(c);
      parts.push('>');
    };
    var roots = opts.roots || fpRoots(doc);
    for (var i = 0; i < roots.length; i++) {
      // modo componente: del elemento del componente solo cuenta su interior (en el test
      // el host es el contenedor que crea TestBed, con otra etiqueta)
      if (i === 0 && opts.inner) { for (var c0 = roots[0].firstChild; c0; c0 = c0.nextSibling) walk(c0); }
      else walk(roots[i]);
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
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(revive);
    if ('$undefined' in v) return undefined;
    if ('$date' in v) return new Date(v.$date);
    if ('$num' in v) return Number(v.$num);
    if ('$bigint' in v && typeof BigInt === 'function') return BigInt(v.$bigint);
    if ('$map' in v) return new Map((v.$map || []).map(function (e) { return [revive(e[0]), revive(e[1])]; }));
    if ('$set' in v) return new Set((v.$set || []).map(revive));
    var out = {};
    Object.keys(v).forEach(function (k) { if (k !== '$class') out[k] = revive(v[k]); });
    return out;
  }

  // ---------------------------------------------------------------- serialización de estado
  function ctorOf(v) {
    try { var p = Object.getPrototypeOf(v); return p && p.constructor; } catch (e) { return null; }
  }

  function isSignal(f) {
    try {
      var syms = Object.getOwnPropertySymbols(f);
      for (var i = 0; i < syms.length; i++) if (String(syms[i].description || syms[i].toString()).indexOf('SIGNAL') >= 0) return true;
    } catch (e) { /* noop */ }
    return false;
  }

  function isControl(v) {
    return typeof v.setValue === 'function' && typeof v.patchValue === 'function' && 'status' in v && 'valueChanges' in v;
  }

  function serialize(value, root) {
    var budget = { n: 0 };
    var ser = function (v, depth, seen, isRoot) {
      if (v === null) return null;
      var t = typeof v;
      if (t === 'undefined') return { $undefined: true };
      if (t === 'string' || t === 'boolean') return v;
      if (t === 'number') return isFinite(v) ? v : { $num: String(v) };
      if (t === 'bigint') return { $bigint: String(v) };
      if (t === 'symbol') return { $symbol: String(v.description || '') };
      if (t === 'function') {
        if (isSignal(v)) {
          try { return { $signal: ser(v(), depth + 1, seen, false) }; } catch (e) { return { $signal: { $error: String(e && e.message) } }; }
        }
        return undefined;
      }
      if (++budget.n > MAX_NODES) return { $truncated: true };
      if (depth > MAX_DEPTH) return { $truncated: true };
      if (seen.indexOf(v) >= 0) return { $circular: true };
      var tag = Object.prototype.toString.call(v);
      if (tag === '[object Date]') return { $date: isNaN(v.getTime()) ? 'Invalid Date' : v.toISOString() };
      if (tag === '[object RegExp]') return { $regexp: String(v) };
      if (typeof v.nodeType === 'number' && typeof v.nodeName === 'string') return { $node: String(v.nodeName).toLowerCase() };
      if (v.window === v) return { $window: true };
      if (tag === '[object Promise]') return { $promise: true };
      var C = ctorOf(v);
      var cn = (C && C.name) || '';
      if (!isRoot) {
        if (C && (C.ɵcmp || C.ɵdir)) return { $component: cn };
        if (C && (C.ɵprov || C.ɵfac || C.__NG_ELEMENT_ID__ || C.ɵinj)) return { $ref: cn };
        if (cn && REF_CLASS.test(cn)) return { $ref: cn };
        if (v.nativeElement && typeof v.nativeElement.nodeType === 'number') return { $elementRef: String(v.nativeElement.nodeName).toLowerCase() };
      }
      var s2 = seen.concat([v]);
      if (typeof v.subscribe === 'function') {
        if (typeof v.getValue === 'function') {
          try { return { $subject: ser(v.getValue(), depth + 1, s2, false) }; } catch (e) { return { $subject: { $error: String(e && e.message) } }; }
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
        if (v.controls) ctl.controls = ser(v.controls, depth + 1, s2, false);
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
        if (len > MAX_ITEMS) out.push({ $more: len - MAX_ITEMS });
        return out;
      }
      if (tag === '[object Map]') {
        return { $map: Array.from(v.entries()).slice(0, MAX_ITEMS).map(function (e) { return [ser(e[0], depth + 1, s2, false), ser(e[1], depth + 1, s2, false)]; }) };
      }
      if (tag === '[object Set]') {
        return { $set: Array.from(v.values()).slice(0, MAX_ITEMS).map(function (e) { return ser(e, depth + 1, s2, false); }) };
      }
      out = {};
      if (cn && cn !== 'Object') out.$class = cn;
      var keys;
      try { keys = Object.keys(v); } catch (e) { return { $error: 'keys' }; }
      var count = 0;
      for (i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (k.indexOf('__') === 0 || k.charAt(0) === 'ɵ') continue;
        var val;
        try { val = v[k]; } catch (e) { continue; }
        if (val === undefined) continue;
        var sv = ser(val, depth + 1, s2, false);
        if (sv === undefined) continue;
        out[k] = sv;
        if (++count >= MAX_ITEMS) { out.$more = true; break; }
      }
      return out;
    };
    var r = ser(value, 0, [], root !== false);
    return r === undefined ? { $undefined: true } : r;
  }

  function getAtPath(tree, path) {
    var cur = tree;
    for (var i = 0; i < path.length; i++) {
      if (cur == null || typeof cur !== 'object') return { found: false };
      if (!Object.prototype.hasOwnProperty.call(cur, path[i])) return { found: false };
      cur = cur[path[i]];
    }
    return { found: true, value: cur };
  }

  function deepEqual(a, b) {
    if (a === b) return true;
    if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    var ka = Object.keys(a);
    var kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (var i = 0; i < ka.length; i++) {
      if (!Object.prototype.hasOwnProperty.call(b, ka[i])) return false;
      if (!deepEqual(a[ka[i]], b[ka[i]])) return false;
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
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'option' || tag === 'button') add('value', 'Valor (value)', String(el.value));
    if (tag === 'input' && /^(checkbox|radio)$/i.test(el.type || '')) add('checked', 'Marcado (checked)', !!el.checked);
    if (tag === 'select') add('selectedText', 'Opción seleccionada (texto)', readProp(el, 'selectedText'));
    if ('disabled' in el) add('disabled', 'Deshabilitado (disabled)', !!el.disabled);
    add('html', 'HTML interno (normalizado)', normHtml(vis.innerHTML));
    add('childCount', 'Número de elementos hijo', el.childElementCount);
    for (var i = 0; i < el.attributes.length; i++) {
      var a = el.attributes[i];
      if (/^(_ngcontent|_nghost|ng-reflect-|ng-version)/.test(a.name)) continue;
      add('attr:' + a.name, 'Atributo «' + a.name + '»', a.name === 'class' ? normClass(a.value) : a.value);
    }
    add('exists', 'Existe en el DOM', true);
    return out;
  }

  function readProp(el, k, opaque) {
    if (k === 'exists') return !!el;
    if (!el) return undefined;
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
      if (!el.hasAttribute(name)) return null;
      var v = el.getAttribute(name);
      return name === 'class' ? normClass(v) : v;
    }
    return undefined;
  }

  // ---------------------------------------------------------------- errores de consola
  function fmtOne(e) {
    if (e && typeof e === 'object' && 'message' in e) return (e.name || 'Error') + ': ' + e.message;
    try { return typeof e === 'string' ? e : JSON.stringify(e); } catch (x) { return String(e); }
  }

  function formatArgs(args) {
    var out = [];
    for (var i = 0; i < args.length; i++) out.push(fmtOne(args[i]));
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
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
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
    if (key && VOLATILE_KEYS.test(key)) return true;
    var v = String(value);
    return RE_EPOCH.test(v) || RE_ISO.test(v) || RE_UUID.test(v) || (/^[0-9a-z_-]{20,}$/i.test(v) && /\d/.test(v) && /[a-z]/i.test(v));
  }

  /** URL normalizada: el origen de la app se sustituye por {app} y los parámetros se ordenan. */
  function normUrl(url, appOrigin, baseHref) {
    var u;
    try { u = new URL(String(url), baseHref); } catch (e) { return { base: String(url), params: [] }; }
    var here;
    try { here = new URL(baseHref).origin; } catch (e) { here = ''; }
    var origin = u.origin === appOrigin || u.origin === here ? '{app}' : u.origin;
    var params = [];
    u.searchParams.forEach(function (v, k) { params.push([k, v]); });
    params.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
    return { base: origin + u.pathname, params: params };
  }

  /** 2 = parámetros idénticos, 1 = solo difieren en valores volátiles, 0 = distintos. */
  function paramsScore(a, b) {
    if (a.length !== b.length) return 0;
    var tolerant = false;
    for (var i = 0; i < a.length; i++) {
      if (a[i][0] !== b[i][0]) return 0;
      if (a[i][1] !== b[i][1]) {
        if (isVolatile(a[i][0], a[i][1]) || isVolatile(b[i][0], b[i][1])) tolerant = true;
        else return 0;
      }
    }
    return tolerant ? 1 : 2;
  }

  function tolerantEqual(a, b, key) {
    if (a === b) return true;
    if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
      if ((typeof a === 'string' || typeof a === 'number') && (typeof b === 'string' || typeof b === 'number')) {
        return isVolatile(key, a) && isVolatile(key, b);
      }
      return false;
    }
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    var ka = Object.keys(a);
    var kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return ka.every(function (k) { return Object.prototype.hasOwnProperty.call(b, k) && tolerantEqual(a[k], b[k], Array.isArray(a) ? key : k); });
  }

  /** Compara cuerpos de petición {t, v}: 2 = iguales, 1 = iguales salvo valores volátiles, 0 = distintos. */
  function bodyScore(rec, test) {
    if (!rec && !test) return 2;
    if (!rec || !test) return 0;
    if (rec.t === test.t && JSON.stringify(rec.v) === JSON.stringify(test.v)) return 2;
    if (rec.t === 'text' && test.t === 'text') {
      try { if (tolerantEqual(JSON.parse(rec.v), JSON.parse(test.v), '')) return 1; } catch (e) { /* no es JSON */ }
      if (/=/.test(rec.v) && !/\s/.test(rec.v)) {
        var pa = Array.from(new URLSearchParams(rec.v)).sort(function (x, y) { return x[0] < y[0] ? -1 : 1; });
        var pb = Array.from(new URLSearchParams(test.v)).sort(function (x, y) { return x[0] < y[0] ? -1 : 1; });
        if (paramsScore(pa, pb)) return 1;
      }
    }
    if (test.t === 'blob') return 1;
    return 0;
  }

  // ---------------------------------------------------------------- datos de postMessage / history.state
  function decodeData(v) {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(decodeData);
    var keys = Object.keys(v);
    if (keys.length && keys[0].charAt(0) === '$' && keys[0].charAt(1) !== '$') {
      var b;
      if ('$u' in v) return undefined;
      if ('$n' in v) return Number(v.$n);
      if ('$bi' in v) return BigInt(v.$bi);
      if ('$d' in v) return new Date(v.$d);
      if ('$ab' in v) { b = b64ToBytes(v.$ab); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }
      if ('$ta' in v) { b = b64ToBytes(v.b); var C = (typeof window !== 'undefined' && window[v.$ta]) || Uint8Array; return new C(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
      if ('$m' in v) return new Map(v.$m.map(function (p) { return [decodeData(p[0]), decodeData(p[1])]; }));
      if ('$s' in v) return new Set(v.$s.map(decodeData));
      if ('$unsupported' in v) return null;
    }
    var o = {};
    for (var i = 0; i < keys.length; i++) o[keys[i].indexOf('$$') === 0 ? keys[i].slice(1) : keys[i]] = decodeData(v[keys[i]]);
    return o;
  }

  // ---------------------------------------------------------------- formato de grabación
  // Respuestas que son código o recursos estáticos (las piden con fetch los cargadores de
  // módulos: es-module-shims, Native Federation…). No se guarda su cuerpo: el reproductor
  // del navegador las pide de verdad y el lanzador de Jest no ejecuta ese código.
  var ASSET_CT = /^\s*(text\/(javascript|css)|application\/(x-)?(javascript|ecmascript|wasm|font-[\w.+-]+|vnd\.ms-fontobject)|font\/|image\/(?!svg)|audio\/|video\/)/i;

  /** Recorre las posiciones de una lista donde la v3 guarda localizadores como índices. */
  function eachLocSlot(it, fn) {
    if (it.tg != null) it.tg = fn(it.tg);
    if (it.i) {
      if (it.i.relatedTarget != null) it.i.relatedTarget = fn(it.i.relatedTarget);
      if (it.i.submitter != null) it.i.submitter = fn(it.i.submitter);
      ['touches', 'targetTouches', 'changedTouches'].forEach(function (k) {
        (it.i[k] || []).forEach(function (t) { if (t.target != null) t.target = fn(t.target); });
      });
    }
    if (it.s && it.s.active != null) it.s.active = fn(it.s.active);
    if (it.src && it.src.el != null) it.src.el = fn(it.src.el);
    (it.k === 'obs' && it.entries || []).forEach(function (e) { if (e.target != null) e.target = fn(e.target); });
  }

  /** Posiciones del bloque «component» con valores de la app (argumentos, respuestas, emisiones…). */
  function eachCmValue(cm, fn) {
    (cm.calls || []).forEach(function (c) {
      ['a', 'r', 'x'].forEach(function (k) { if (c[k] !== undefined) c[k] = fn(c[k]); });
      if (c.p && c.p.v !== undefined) c.p.v = fn(c.p.v);
    });
    Object.keys(cm.streams || {}).forEach(function (id) {
      cm.streams[id].forEach(function (s) { (s.ev || []).forEach(function (e) { if (e.length > 2) e[2] = fn(e[2]); }); });
    });
    (cm.inputs || []).concat(cm.outputs || [], cm.tokens || []).forEach(function (x) { if (x.v !== undefined) x.v = fn(x.v); });
    (cm.ext || []).forEach(function (x) { if (x.detail !== undefined) x.detail = fn(x.detail); });
  }

  /** [[t, v]…] → { t: [Δµs…], v: [Δ…] } (enteros pequeños; se deshace sin perder un bit). */
  // En `v` una racha de n ≥ 3 incrementos nulos (lecturas en el mismo milisegundo) va como "n".
  function packDates(list) {
    if (!Array.isArray(list) || !list.length || !Array.isArray(list[0])) return list;
    var dt = [], dv = [], pt = 0, pv = 0, zeros = 0;
    var flush = function () {
      if (zeros >= 3) dv.push(String(zeros));
      else for (; zeros > 0; zeros--) dv.push(0);
      zeros = 0;
    };
    for (var i = 0; i < list.length; i++) {
      var t = Math.round(list[i][0] * 1000);
      var v = list[i][1];
      if (t / 1000 !== list[i][0] || typeof v !== 'number' || v !== Math.floor(v)) return list;
      dt.push(t - pt);
      if (v === pv) zeros++;
      else { flush(); dv.push(v - pv); }
      pt = t; pv = v;
    }
    flush();
    return { t: dt, v: dv };
  }
  function unpackDates(o) {
    if (!o || Array.isArray(o) || !Array.isArray(o.t)) return o;
    var out = [], t = 0, v = 0, j = 0, zeros = 0;
    for (var i = 0; i < o.t.length; i++) {
      t += o.t[i];
      if (zeros > 0) zeros--;
      else {
        var d = o.v[j++];
        if (typeof d === 'string') zeros = Number(d) - 1;
        else v += d;
      }
      out.push([t / 1000, v]);
    }
    return out;
  }
  /** Números de Math.random: binario float64 en base64 (exacto y la mitad de largo que en texto). */
  function packNumbers(list) {
    if (!Array.isArray(list) || list.length < 8 || typeof DataView === 'undefined') return list;
    var dv = new DataView(new ArrayBuffer(list.length * 8));
    for (var i = 0; i < list.length; i++) {
      if (typeof list[i] !== 'number') return list;
      dv.setFloat64(i * 8, list[i], true);
    }
    return { f64: bytesToB64(new Uint8Array(dv.buffer)) };
  }
  function unpackNumbers(o) {
    if (!o || Array.isArray(o) || typeof o.f64 !== 'string') return o;
    var b = b64ToBytes(o.f64);
    var dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    var out = [];
    for (var i = 0; i + 8 <= b.byteLength; i += 8) out.push(dv.getFloat64(i, true));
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
        if (!idx.has(k)) { idx.set(k, list.length); list.push(x); }
        return idx.get(k);
      };
    };
    rec.locators = rec.locators || [];
    var L = table(rec.locators);
    var loc = function (l) { return l && typeof l === 'object' ? L(l) : l; };
    rec.samples = [];
    var S = table(rec.samples);
    var cp = function (c) { if (c && typeof c.s === 'string') c.s = S(c.s); };
    (rec.timeline || []).forEach(function (it) { eachLocSlot(it, loc); cp(it.cp); cp(it.cpc); });
    (rec.expectations || []).forEach(function (e) { cp(e.cp); if (e.cm) cp(e.cm.cp); });
    rec.paths = [];
    var P = table(rec.paths);
    (rec.layout || []).forEach(function (l) { if (typeof l.p === 'string') l.p = P(l.p); });
    rec.bodies = [];
    var B = table(rec.bodies);
    (rec.network || []).forEach(function (e) {
      var b = e.resBody;
      if (b && typeof b === 'object') e.resBody = B(b, b.t + '\u0000' + (b.ct || '') + '\u0000' + (b.n || '') + '\u0000' + (typeof b.v === 'string' ? b.v : JSON.stringify(b.v)));
    });
    var det = rec.determinism;
    if (det) { det.dates = packDates(det.dates); det.random = packNumbers(det.random); }
    rec.timers = packTimers(rec.timers);
    var cm = rec.component;
    if (cm) {
      cm.dates = packDates(cm.dates);
      cm.random = packNumbers(cm.random);
      cm.timers = packTimers(cm.timers);
      cm.vals = [];
      var V = table(cm.vals);
      eachCmValue(cm, function (v) {
        if (v === null || typeof v !== 'object') return v;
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
    if (!rec || !(rec.version >= 2)) return rec;
    var pick = function (list) { return function (x) { return typeof x === 'number' && list ? list[x] : x; }; };
    var L = pick(rec.locators);
    var S = function (c) { if (c && typeof c.s === 'number' && rec.samples) c.s = rec.samples[c.s]; };
    (rec.timeline || []).forEach(function (it) {
      if (rec.version >= 3) { eachLocSlot(it, L); S(it.cp); S(it.cpc); } else if (typeof it.tg === 'number') it.tg = L(it.tg);
    });
    if (rec.version < 3) return rec;
    (rec.expectations || []).forEach(function (e) { S(e.cp); if (e.cm) S(e.cm.cp); });
    var P = pick(rec.paths);
    (rec.layout || []).forEach(function (l) { l.p = P(l.p); });
    var B = pick(rec.bodies);
    (rec.network || []).forEach(function (e) { e.resBody = B(e.resBody); });
    var det = rec.determinism;
    if (det) { det.dates = unpackDates(det.dates); det.random = unpackNumbers(det.random); }
    rec.timers = unpackTimers(rec.timers);
    var cm = rec.component;
    if (cm) {
      cm.dates = unpackDates(cm.dates);
      cm.random = unpackNumbers(cm.random);
      cm.timers = unpackTimers(cm.timers);
      if (cm.vals) eachCmValue(cm, function (v) { return v && typeof v === 'object' && typeof v.$ngtrVal === 'number' && Object.keys(v).length === 1 ? cm.vals[v.$ngtrVal] : v; });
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

if (typeof window !== 'undefined' && !window.__ngtrCore) {
  Object.defineProperty(window, '__ngtrCore', { value: createNgtrCore(), configurable: true, enumerable: false });
}
// herramientas de Node (tools/): require('extension/shared/core.js')()
if (typeof module !== 'undefined' && module.exports) module.exports = createNgtrCore;
