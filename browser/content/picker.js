/*
 * ng-test-recorder · selector del componente a probar (mundo MAIN, bajo demanda)
 * ------------------------------------------------------------------
 * Se inyecta desde el panel ANTES de grabar: resalta el componente Angular bajo el
 * cursor y, al hacer clic, avisa al puente con su clase, etiqueta y localizador.
 * Mayús+rueda o las flechas arriba/abajo pasan a la capa de detrás/delante (componentes tapados por otros,
 * ver layers.js); con un filtro de etiquetas solo se resaltan los que coinciden.
 * Esc cancela. Los textos y el filtro llegan en window.__ngtrPickerText / __ngtrPickerFilter.
 */
(function () {
  'use strict';
  var core = window.__ngtrCore;
  var layers = window.__ngtrLayers;
  var send = function (ev) {
    document.dispatchEvent(new CustomEvent('__ngtr_from_picker', { detail: JSON.stringify(ev) }));
  };
  if (!core || !layers || !window.ng || typeof window.ng.getComponent !== 'function') {
    send({ type: 'cancel', reason: 'no-ng' });
    return;
  }
  if (window.__ngtrPickerActive) return;
  window.__ngtrPickerActive = true;

  var TEXT = window.__ngtrPickerText || {};
  if (typeof TEXT === 'string') TEXT = { banner: TEXT };
  var filter = String(window.__ngtrPickerFilter || '').trim();
  var cyc = new layers.Cycler('component', filter);

  var host = document.createElement('ngtr-root');
  host.setAttribute('data-ngtr', '');
  host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483647!important;display:block!important;';
  var sh = host.attachShadow({ mode: 'open' });
  sh.innerHTML = '<style>' + window.__ngtrTheme.css +
    '.box{display:none}' +
    '.lbl{position:fixed;left:0;top:0;max-width:calc(100vw - 8px);overflow:hidden;text-overflow:ellipsis;display:none;padding:3px 10px;font-size:13px;white-space:nowrap}' +
    '.lbl i{font-style:normal;color:var(--c4);margin-left:6px}' +
    '.ban{position:fixed;top:14px;left:50%;transform:translateX(-50%);padding:9px 18px;text-align:center}' +
    '.ban svg{color:var(--violet)}' +
    '.ban small{display:block}' +
    '</style><div class="box mark"></div><div class="lbl surface"></div><div class="ban surface"><span class="t"></span><small class="h"></small></div>';
  var box = sh.querySelector('.box');
  var lbl = sh.querySelector('.lbl');
  // iconos propios: llegan ya hechos con los textos (este mundo no carga shared/icons.js)
  var ICONS = TEXT.icons || {};
  sh.querySelector('.ban .t').innerHTML = (ICONS.puzzle || '') + ' ' + esc(TEXT.banner || 'Click the component to test · Esc to cancel');
  var hint = sh.querySelector('.ban .h');
  hint.innerHTML = TEXT.layers || 'Shift+wheel or arrow keys: component behind / in front';
  if (filter) {
    var f = document.createElement('span');
    f.innerHTML = ' · ' + esc(TEXT.filter || 'Only tags:') + ' <code>' + esc(filter) + '</code>';
    hint.appendChild(f);
  }
  document.documentElement.appendChild(host);
  var cursor = document.createElement('style');
  cursor.setAttribute('data-ngtr', '');
  cursor.textContent = '*{cursor:crosshair!important}';
  document.documentElement.appendChild(cursor);

  function esc(s) { return String(s).replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); }

  function show(c) {
    if (!c) {
      box.style.display = 'none';
      // con filtro, que se note que bajo el cursor no hay ninguno que coincida
      if (filter && cyc.x >= 0) {
        lbl.textContent = TEXT.none || 'No matching component here';
        lbl.style.display = 'block';
        lbl.style.top = Math.min(innerHeight - 30, cyc.y + 18) + 'px';
        lbl.style.left = Math.max(4, Math.min(cyc.x + 12, innerWidth - 280)) + 'px';
      } else lbl.style.display = 'none';
      return;
    }
    var r = c.el.getBoundingClientRect();
    lbl.textContent = (c.comp.constructor && c.comp.constructor.name || '?') + ' <' + c.el.localName + '>';
    var pos = cyc.position();
    if (pos) { var i = document.createElement('i'); i.innerHTML = esc(pos) + ' ' + (ICONS.layers || ''); lbl.appendChild(i); }
    box.style.display = lbl.style.display = 'block';
    var lr = lbl.getBoundingClientRect();
    var p = layers.place(r, lr.width, lr.height, sh.querySelector('.ban').getBoundingClientRect());
    box.style.left = p.left + 'px';
    box.style.top = p.top + 'px';
    box.style.width = p.width + 'px';
    box.style.height = p.height + 'px';
    lbl.style.left = p.x + 'px';
    lbl.style.top = p.y + 'px';
  }

  var BLOCK = ['mousedown', 'mouseup', 'click', 'dblclick', 'pointerdown', 'pointerup', 'contextmenu', 'keydown', 'keyup', 'keypress'];
  var opts = { capture: true, passive: false };
  function stop() {
    BLOCK.concat(['mousemove', 'wheel']).forEach(function (t) { window.removeEventListener(t, handler, opts); });
    host.remove();
    cursor.remove();
    window.__ngtrPickerActive = false;
  }
  function handler(e) {
    if (!e.isTrusted) return;
    if (e.type === 'mousemove') { cyc.track(e.clientX, e.clientY, function (c) { if (window.__ngtrPickerActive) show(c); }); return; }
    if (e.type === 'wheel') {
      // la rueda sola sigue desplazando la página; con Mayús cambia de capa
      if (!e.shiftKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      show(cyc.step((e.deltaY || e.deltaX) > 0 ? 1 : -1));
      return;
    }
    e.stopImmediatePropagation();
    if (e.cancelable) e.preventDefault();
    if (e.type === 'keydown') {
      if (e.key === 'Escape') { stop(); send({ type: 'cancel' }); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') show(cyc.step(e.key === 'ArrowDown' ? 1 : -1));
      return;
    }
    if (e.type !== 'click') return;
    // se elige la capa resaltada (no necesariamente la de delante)
    var c = cyc.x === e.clientX && cyc.y === e.clientY ? cyc.current() : cyc.move(e.clientX, e.clientY);
    if (!c) return;
    var loc = core.locate(c.el);
    stop();
    send({
      type: 'picked',
      target: { name: c.comp.constructor && c.comp.constructor.name || '?', tag: c.el.localName, key: core.locKey(loc), label: core.describe(loc) }
    });
  }
  BLOCK.concat(['mousemove', 'wheel']).forEach(function (t) { window.addEventListener(t, handler, opts); });
})();
