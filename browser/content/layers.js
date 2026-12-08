/*
 * ng-test-recorder · capas bajo el cursor (mundo MAIN; lo usan los dos selectores)
 * ------------------------------------------------------------------
 * Un componente tapado por otro (un overlay, un panel posicionado, un contenedor que lo
 * cubre…) no se puede señalar con el ratón: el clic llega siempre al de delante. Aquí se
 * calculan todas las capas que hay bajo un punto, de delante hacia atrás, con
 * document.elementsFromPoint (entrando en los Shadow DOM abiertos), y cada selector deja
 * recorrerlas con Mayús+rueda o las flechas arriba/abajo. Opcionalmente se filtran por etiqueta.
 */
(function () {
  'use strict';
  if (window.__ngtrLayers) return;
  var core = window.__ngtrCore;
  // el nativo: se carga antes que el grabador, que envuelve requestAnimationFrame para grabarlo
  var nRAF = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : function (f) { return setTimeout(f, 16); };

  /** Filtro de etiquetas: «app-user», «mfe-*», «*-card, app-search*» (sin distinguir mayúsculas). */
  function tagMatcher(filter) {
    var parts = String(filter || '').toLowerCase().split(/[\s,]+/).filter(Boolean);
    if (!parts.length) return null;
    var res = parts.map(function (p) {
      if (p.indexOf('*') < 0) return { sub: p };
      return { re: new RegExp('^' + p.split('*').map(function (s) { return s.replace(/[.+?^${}()|[\]\\]/g, '\\$&'); }).join('.*') + '$') };
    });
    return function (tag) {
      tag = String(tag || '').toLowerCase();
      return res.some(function (m) { return m.re ? m.re.test(tag) : tag.indexOf(m.sub) >= 0; });
    };
  }

  /** Elementos bajo (x, y) de delante hacia atrás, también los de dentro de Shadow DOM abiertos. */
  function elementsAt(x, y) {
    var out = [];
    var seen = new Set();
    var visit = function (root, depth) {
      var list = [];
      try { list = root.elementsFromPoint(x, y); } catch (e) { list = []; }
      for (var i = 0; i < list.length; i++) {
        var el = list[i];
        if (seen.has(el) || (core && core.isOwn(el))) continue;
        // lo de dentro del Shadow DOM está delante de su anfitrión
        if (el.shadowRoot && depth < 8) visit(el.shadowRoot, depth + 1);
        if (seen.has(el)) continue;
        seen.add(el);
        out.push(el);
      }
    };
    visit(document, 0);
    return out;
  }

  function parentOf(el) {
    if (el.parentElement) return el.parentElement;
    var rn = el.getRootNode && el.getRootNode();
    return rn && rn.host ? rn.host : null;
  }

  /** Componente Angular más cercano que contiene a `el` (él mismo o un antecesor). */
  function componentOf(el) {
    var ng = window.ng;
    if (!ng || typeof ng.getComponent !== 'function') return null;
    for (var cur = el; cur; cur = parentOf(cur)) {
      if (core && core.isOwn(cur)) return null;
      var c = null;
      try { c = ng.getComponent(cur); } catch (e) { c = null; }
      if (c) return { el: cur, comp: c };
    }
    return null;
  }

  /**
   * Capas bajo (x, y), de delante hacia atrás.
   *   kind 'component': cada componente Angular distinto que pinta algo en ese punto y,
   *                     detrás, los componentes que contienen al primero;
   *   kind 'element':   cada elemento.
   * Con `filter` solo quedan las de etiqueta coincidente.
   */
  function at(x, y, kind, filter) {
    var match = tagMatcher(filter);
    var els = elementsAt(x, y);
    var out = [];
    var hosts = new Set();
    var add = function (c) {
      if (!c || hosts.has(c.el)) return;
      hosts.add(c.el);
      if (!match || match(c.el.localName)) out.push(c);
    };
    if (kind === 'element') {
      els.forEach(function (el) { if (el !== document.documentElement && el !== document.body) add({ el: el }); });
      return out;
    }
    var first = null;
    els.forEach(function (el) {
      var c = componentOf(el);
      if (c && !first) first = c;
      add(c);
    });
    // contenedores del de delante que no pintan nada propio (sin caja o con display: contents)
    for (var cur = first && parentOf(first.el); cur; cur = parentOf(cur)) add(componentOf(cur));
    return out;
  }

  /**
   * Estado de un selector: las capas bajo el cursor y cuál está elegida. Al mover el ratón
   * se vuelve a la de delante si cambia lo que hay bajo él; Mayús+rueda y las flechas cambian de capa.
   */
  function Cycler(kind, filter) {
    this.kind = kind;
    this.filter = filter || '';
    this.list = [];
    this.i = 0;
    this.x = -1;
    this.y = -1;
  }
  Cycler.prototype.move = function (x, y) {
    var top = this.list[0] && this.list[0].el;
    var cur = this.current();
    this.x = x;
    this.y = y;
    this.list = at(x, y, this.kind, this.filter);
    // misma pila bajo el cursor (la misma capa delante): se conserva la elegida
    var keep = cur && this.list[0] && this.list[0].el === top ? this.list.findIndex(function (c) { return c.el === cur.el; }) : -1;
    this.i = keep >= 0 ? keep : 0;
    return this.current();
  };
  /** Como move(), pero como mucho una vez por fotograma: mousemove llega muchas más veces. */
  Cycler.prototype.track = function (x, y, cb) {
    this.px = x;
    this.py = y;
    if (this.raf) return;
    var self = this;
    this.raf = true;
    nRAF(function () { self.raf = false; cb(self.move(self.px, self.py)); });
  };
  Cycler.prototype.step = function (d) {
    if (!this.list.length) return null;
    this.i = Math.max(0, Math.min(this.list.length - 1, this.i + d));
    return this.current();
  };
  Cycler.prototype.current = function () { return this.list[this.i] || null; };
  /** «2/4» si hay más de una capa. */
  Cycler.prototype.position = function () { return this.list.length > 1 ? (this.i + 1) + '/' + this.list.length : ''; };

  /**
   * Dónde dibujar el recuadro y la etiqueta de un elemento, contando solo lo que se ve de él: el
   * recuadro se recorta a la ventana y la etiqueta va encima, debajo o, si el elemento ocupa toda
   * la altura (p. ej. el componente raíz), dentro. Nunca bajo el aviso superior (`ban`).
   */
  function place(r, lw, lh, ban) {
    var M = 4;
    var left = Math.max(M, r.left - 3);
    var top = Math.max(M, r.top - 3);
    var right = Math.min(innerWidth - M, r.right + 3);
    var bottom = Math.min(innerHeight - M, r.bottom + 3);
    var x = Math.max(M, Math.min(left, innerWidth - lw - M));
    var under = function (y) { return ban && y < ban.bottom + M && y + lh > ban.top - M && x < ban.right + M && x + lw > ban.left - M; };
    var y = top - lh - 5;
    if (y < M || under(y)) y = bottom + 5;
    if (y + lh > innerHeight - M || under(y)) {
      y = top + 6;
      x = Math.max(M, Math.min(left + 6, innerWidth - lw - M));
      if (under(y)) y = ban.bottom + 6;
      y = Math.max(M, Math.min(y, innerHeight - lh - M));
    }
    return { left: left, top: top, width: Math.max(4, right - left), height: Math.max(4, bottom - top), x: x, y: y };
  }

  Object.defineProperty(window, '__ngtrLayers', {
    value: { place: place, at: at, componentOf: componentOf, tagMatcher: tagMatcher, Cycler: Cycler },
    configurable: true,
    enumerable: false
  });
})();
