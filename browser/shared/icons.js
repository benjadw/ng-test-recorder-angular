/*
 * ng-test-recorder · iconos propios
 * ------------------------------------------------------------------
 * Trazos de línea limpia en una cuadrícula de 20×20. El color es el del texto (currentColor),
 * así cada sitio los colorea con su CSS.
 *
 *   icon(nombre, { size, title, color })  → <svg>…</svg> (cadena)
 *   draw(ctx, nombre, x, y, tamaño, color) → lo pinta en un canvas (iconos de la barra)
 *
 * Se carga en el mundo aislado (panel) y en el service worker; el grabador, los selectores y
 * el reproductor (mundo de la página) reciben ya hechos los que necesitan, junto a sus textos.
 */
(function (root) {
  'use strict';
  if (root.__ngtrIcons) return;

  // d: trazos; f: partes rellenas (en el color del trazo)
  var ICONS = {
    check: { d: 'M4 10.5l4 4 8-9' },
    cross: { d: 'M5 5l10 10M15 5L5 15' },
    warn: { d: 'M10 3l7.5 13.5h-15zM10 8v4M10 13.5v1.3' },
    info: { d: 'M10 2.75a7.25 7.25 0 100 14.5 7.25 7.25 0 000-14.5zM10 9v5M10 6v1.4' },
    search: { d: 'M8.5 3.5a5 5 0 100 10 5 5 0 000-10zM12.2 12.2L17 17' },
    puzzle: { d: 'M3.5 6.5h4V5a1.8 1.8 0 013.6 0v1.5h4v4h.9a1.8 1.8 0 010 3.6h-.9v3H3.5v-3.2h1a1.7 1.7 0 000-3.4h-1z' },
    target: { d: 'M10 4.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM10 2v4M10 14v4M2 10h4M14 10h4' },
    globe: { d: 'M10 2.75a7.25 7.25 0 100 14.5 7.25 7.25 0 000-14.5zM3 10h14M10 3c-4 4-4 10 0 14 4-4 4-10 0-14z' },
    wrench: { d: 'M16.5 6.5a4.2 4.2 0 01-5.6 4L5.4 16 4 14.6l5.5-5.5a4.2 4.2 0 015.4-5.4L12.5 6 14 7.5z' },
    tools: { d: 'M3 6h7M14 6h3M3 14h3M10 14h7M12 4v4M8 12v4' },
    play: { f: 'M6.5 4.5v11l9-5.5z' },
    stop: { f: 'M5.5 5.5h9v9h-9z' },
    record: { f: 'M10 5a5 5 0 100 10 5 5 0 000-10z' },
    folder: { d: 'M3 5h5l2 2h7v8.5H3z' },
    stethoscope: { d: 'M5 3v4.5a3.5 3.5 0 007 0V3M8.5 11v2a3.5 3.5 0 007 0v-2M15.5 7.8a1.5 1.5 0 100 3 1.5 1.5 0 000-3z' },
    reload: { d: 'M15.8 11.5A6 6 0 1114.5 6L16 7.5M16 3.5v4h-4' },
    download: { d: 'M10 3v9.5M6 8.7l4 4 4-4M4 16.5h12' },
    arrowLeft: { d: 'M16 10H4.5M9 5.2L4.2 10 9 14.8' },
    arrowRight: { d: 'M4 10h11.5M11 5.2l4.8 4.8-4.8 4.8' },
    arrowUp: { d: 'M10 16V4.5M5.2 9L10 4.2 14.8 9' },
    arrowDown: { d: 'M10 4v11.5M5.2 11l4.8 4.8 4.8-4.8' },
    caretRight: { d: 'M7.5 5l5 5-5 5' },
    layers: { d: 'M10 3.5L17 7.5l-7 4-7-4zM3 11.5l7 4 7-4' },
    space: { d: 'M4 8.5v4h12v-4' },
    code: { d: 'M6.8 5.5L2.5 10l4.3 4.5M13.2 5.5l4.3 4.5-4.3 4.5' },
    braces: { d: 'M8 3.5H6.5a1 1 0 00-1 1V8L3.5 10l2 2v3.5a1 1 0 001 1H8M12 3.5h1.5a1 1 0 011 1V8l2 2-2 2v3.5a1 1 0 01-1 1H12' },
    key: { d: 'M6.5 7a3 3 0 100 6 3 3 0 000-6zM9.5 10H17v3M14 10v2.5' },
    dot: { f: 'M10 8.3a1.7 1.7 0 100 3.4 1.7 1.7 0 000-3.4z' }
  };

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /** <svg> en línea del icono (todo en atributos: vale dentro de cualquier Shadow DOM). */
  function icon(name, opts) {
    var ic = ICONS[name];
    if (!ic) return '';
    opts = opts || {};
    var size = opts.size || '1.25em';
    var a11y = opts.title ? ' role="img" aria-label="' + esc(opts.title) + '"><title>' + esc(opts.title) + '</title' : ' aria-hidden="true"';
    var color = opts.color ? 'color:' + opts.color + ';' : '';
    var out = '<svg class="ngtr-ico ngtr-ico-' + name + '" viewBox="0 0 20 20" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" ' +
      'style="' + color + 'display:inline-block;vertical-align:-.25em;flex:none;overflow:visible"' + a11y + '>';
    if (ic.d) out += '<path d="' + ic.d + '" stroke-width="1.5"/>';
    if (ic.f) out += '<path d="' + ic.f + '" fill="currentColor" stroke="none"/>';
    return out + '</svg>';
  }

  /** Lo mismo en un canvas 2D (también OffscreenCanvas en el service worker). */
  function draw(ctx, name, x, y, size, color) {
    var ic = ICONS[name];
    if (!ic || typeof Path2D !== 'function') return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 20, size / 20);
    ctx.strokeStyle = ctx.fillStyle = color || '#2b2622';
    ctx.lineCap = ctx.lineJoin = 'round';
    if (ic.d) { ctx.lineWidth = 2.6; ctx.stroke(new Path2D(ic.d)); }
    if (ic.f) { var p = new Path2D(ic.f); ctx.fill(p); ctx.lineWidth = 1; ctx.stroke(p); }
    ctx.restore();
  }

  /** SVG como data: URL (para máscaras CSS). */
  function dataUrl(name) {
    var ic = ICONS[name];
    if (!ic) return '';
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
      (ic.d ? '<path d="' + ic.d + '"/>' : '') + (ic.f ? '<path d="' + ic.f + '" fill="black"/>' : '') + '</svg>';
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }

  var api = { icon: icon, draw: draw, dataUrl: dataUrl, names: Object.keys(ICONS) };
  try { Object.defineProperty(root, '__ngtrIcons', { value: api, configurable: true, enumerable: false }); } catch (e) { root.__ngtrIcons = api; }
})(typeof window !== 'undefined' ? window : self);
