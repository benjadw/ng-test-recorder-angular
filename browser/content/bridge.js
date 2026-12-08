/*
 * ng-test-recorder · puente (mundo aislado, document_start, todos los frames)
 * ------------------------------------------------------------------
 *  - Hace de intermediario entre el grabador (mundo MAIN) y el service worker.
 *  - En el frame superior pinta la UI: borde rojo de grabación y el panel, dentro
 *    de un Shadow DOM propio cuyos eventos no se propagan a la app.
 */
(function () {
  'use strict';
  if (window.__ngtrBridge) return;
  window.__ngtrBridge = true;

  var isTop = window === window.top;
  var hookReady = false;
  var mode = null;
  var seq = 0;
  var pending = new Map();

  function T(key) {
    var s = chrome.i18n.getMessage(key) || key;
    for (var i = 1; i < arguments.length; i++) s = s.split('{' + (i - 1) + '}').join(arguments[i]);
    return s;
  }

  // ---------------------------------------------------------------- canal con el grabador
  function toHook(msg) {
    document.dispatchEvent(new CustomEvent('__ngtr_to_hook', { detail: JSON.stringify(msg) }));
  }

  // Grabaciones exportadas: el grabador manda el JSON tal cual (sin envolverlo en otro JSON)
  // y aquí se guarda hasta que el service worker lo pide por trozos (blob:get), porque un
  // mensaje de chrome.runtime no puede pasar de 64 MB.
  var CHUNK = 4 * 1024 * 1024;
  var rawJson = null;
  var blobs = new Map();
  var blobSeq = 0;
  document.addEventListener('__ngtr_from_hook_raw', function (e) {
    if (typeof e.detail === 'string') rawJson = e.detail;
  });

  document.addEventListener('__ngtr_from_hook', function (e) {
    var msg;
    try { msg = JSON.parse(e.detail); } catch (x) { return; }
    if (msg.type === 'ready') {
      if (!hookReady) { hookReady = true; hello(); }
      else if (mode) toHook({ cmd: 'mode', record: mode.record, msgs: mode.msgs });
    } else if (msg.type === 'reply') {
      var done = pending.get(msg.rid);
      var data = msg.data;
      if (data && data.raw) {
        // el JSON llegó justo antes por __ngtr_from_hook_raw: se responde con su descriptor
        var json = rawJson;
        rawJson = null;
        if (typeof json !== 'string') data = { error: T('bridge_hookTimeout') };
        else {
          var id = 'b' + (++blobSeq);
          blobs.set(id, json);
          data = { blob: id, size: json.length, chunks: Math.max(1, Math.ceil(json.length / CHUNK)) };
        }
      }
      if (done) { pending.delete(msg.rid); done(data); }
    } else if (msg.type === 'event') {
      chrome.runtime.sendMessage({ type: 'hook:event', ev: msg.ev }).catch(function () {});
    }
  });
  document.dispatchEvent(new CustomEvent('__ngtr_bridge_ready'));

  // Sin icono de extensión: el frame superior pide su UI (panel abierto, botón flotante…) en
  // cada carga, aunque no se esté grabando (el grabador solo se inyecta al grabar).
  if (isTop) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loadFonts, { once: true });
    else loadFonts();
    chrome.runtime.sendMessage({ type: 'bridge:ui' }).then(function (res) {
      if (res && res.ui && !hookReady) applyUi(res.ui);
    }).catch(function () {});
  }

  // Reproductor (mundo MAIN): sus avisos van al service worker
  document.addEventListener('__ngtr_from_player', function (e) {
    var ev;
    try { ev = JSON.parse(e.detail); } catch (x) { return; }
    chrome.runtime.sendMessage({ type: 'player:event', ev: ev }).catch(function () {});
  });

  // Selector del componente a probar (mundo MAIN, antes de grabar)
  document.addEventListener('__ngtr_from_picker', function (e) {
    var ev;
    try { ev = JSON.parse(e.detail); } catch (x) { return; }
    chrome.runtime.sendMessage({ type: 'picker:event', ev: ev }).catch(function () {});
  });

  // Alt+Shift+R dentro de la página = pulsar el icono de la extensión. (Si Chrome tiene
  // asignado ese atajo al comando de la extensión, ni siquiera llega aquí.)
  // El grabador ignora esta combinación; aquí se corta para que la app no la vea.
  function isToggleKey(e) { return e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyR'; }
  ['keydown', 'keypress', 'keyup'].forEach(function (type) {
    window.addEventListener(type, function (e) {
      if (!e.isTrusted || !isToggleKey(e)) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (type === 'keydown' && !e.repeat) chrome.runtime.sendMessage({ type: 'bridge:toggle' }).catch(function () {});
    }, true);
  });

  /**
   * Fuentes del panel (incluidas en el paquete, con nombres propios «ngtr …» que la app no usa).
   * Un @font-face dentro de un Shadow DOM no funciona: van a document.fonts, desde memoria, así
   * que la política de seguridad (CSP) de la app no las bloquea.
   */
  function loadFonts() {
    try { CSS.registerProperty({ name: '--ngtr-angle', syntax: '<angle>', inherits: false, initialValue: '90deg' }); } catch (e) { /* ya registrada */ }
    chrome.runtime.sendMessage({ type: 'bridge:fonts' }).then(function (res) {
      ((res && res.fonts) || []).forEach(function (f) {
        var bin = atob(f.data);
        var u = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        document.fonts.add(new FontFace(f.family, u.buffer, { weight: f.weight }));
      });
    }).catch(function () { /* sin ellas se usan las del sistema */ });
  }

  function hello() {
    chrome.runtime.sendMessage({ type: 'bridge:hello', top: isTop, url: location.href }).then(function (res) {
      if (!res || res.error) return;
      // el grabador corre en el mundo MAIN (sin chrome.i18n): recibe sus textos ya traducidos
      mode = { record: !!res.record, msgs: res.msgs || null };
      toHook({ cmd: 'mode', record: mode.record, msgs: mode.msgs });
      if (isTop && res.ui) applyUi(res.ui);
    }).catch(function () {});
  }

  function callHook(cmd) {
    return new Promise(function (resolve) {
      var rid = 'r' + (++seq);
      pending.set(rid, resolve);
      toHook(Object.assign({ rid: rid }, cmd));
      setTimeout(function () {
        if (pending.has(rid)) { pending.delete(rid); resolve({ error: T('bridge_hookTimeout') }); }
      }, 60000);
    });
  }

  chrome.runtime.onMessage.addListener(function (msg, _sender, sendResponse) {
    switch (msg.type) {
      case 'ping':
        sendResponse({ pong: true, top: isTop, panel: !!panelUnmount || panelWanted !== null });
        return false;
      case 'ui':
        if (isTop) applyUi(msg.ui);
        sendResponse({ ok: isTop });
        return false;
      case 'player':
        document.dispatchEvent(new CustomEvent('__ngtr_to_player', { detail: JSON.stringify(msg.cmd) }));
        sendResponse({ ok: true });
        return false;
      case 'hook':
        if (!hookReady) { sendResponse({ error: T('bridge_noHook') }); return false; }
        callHook(msg.cmd).then(sendResponse);
        return true;
      case 'blob:get': {
        var b = blobs.get(msg.id);
        if (b == null) sendResponse({ error: 'blob' });
        else sendResponse({ data: b.slice(msg.i * CHUNK, (msg.i + 1) * CHUNK) });
        return false;
      }
      case 'blob:drop':
        blobs.delete(msg.id);
        sendResponse({ ok: true });
        return false;
      default:
        return false;
    }
  });

  // ---------------------------------------------------------------- UI (solo frame superior)
  var host = null;
  var shadow = null;
  var borderEl = null;
  var recEl = null;
  var launcherEl = null;
  var recTimer = null;
  var startedAt = 0;

  function ensureHost() {
    if (host && host.isConnected) return;
    host = document.createElement('ngtr-root');
    host.setAttribute('data-ngtr', '');
    host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483647!important;display:block!important;';
    shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML =
      '<style>' + window.__ngtrTheme.css +
      '.ngtr-border{position:fixed;inset:0;pointer-events:none;border:4px solid;border-image:linear-gradient(90deg,var(--g-vivid)) 1}' +
      '.ngtr-recbar{position:fixed;top:14px;left:50%;transform:translateX(-50%);pointer-events:none;padding:8px 14px;transition:opacity .15s;white-space:nowrap;display:flex;align-items:center;gap:10px}' +
      '.ngtr-dot{width:9px;height:9px;border-radius:50%;background:oklch(61.42% .238 15.34);animation:ngtr-pulse 1.4s ease-in-out infinite}' +
      '@keyframes ngtr-pulse{50%{opacity:.35}}' +
      '.ngtr-time{font:400 13px/1.5 var(--mono);color:var(--c4)}' +
      '.ngtr-recbar.ngtr-away{opacity:0}' +
      '.ngtr-launcher{position:fixed;right:16px;bottom:16px;pointer-events:auto;padding:9px 16px;box-shadow:0 0 10px rgb(0 0 0 / .15)}' +
      '@media (prefers-reduced-motion:reduce){.ngtr-dot{animation:none}}' +
      '</style>';
    document.documentElement.appendChild(host);
    // Lo que ocurre en el panel no debe llegar a la app (listeners de document/window).
    PANEL_EVENTS.forEach(function (type) {
      host.addEventListener(type, function (e) { e.stopPropagation(); });
    });
  }

  var PANEL_EVENTS = ['click', 'dblclick', 'auxclick', 'contextmenu', 'mousedown', 'mouseup', 'mouseover', 'mouseout', 'mousemove',
    'pointerdown', 'pointerup', 'pointerover', 'pointerout', 'pointermove', 'wheel', 'keydown', 'keyup', 'keypress',
    'beforeinput', 'input', 'change', 'submit', 'focusin', 'focusout', 'touchstart', 'touchmove', 'touchend', 'copy', 'cut', 'paste'];

  var panelCss = null;
  function loadPanelCss() {
    if (!panelCss) {
      // lo lee el service worker: así panel.css no tiene que ser accesible desde las webs
      panelCss = chrome.runtime.sendMessage({ type: 'bridge:css' }).then(function (r) {
        if (!r || typeof r.css !== 'string') { panelCss = null; throw new Error((r && r.error) || 'panel.css'); }
        return r.css;
      });
    }
    return panelCss;
  }

  var panelUnmount = null;
  var panelStyle = null;
  var panelWanted = null; // tabId mientras se espera al CSS
  function showPanel(tabId) {
    if (panelUnmount) return;
    var first = panelWanted === null;
    panelWanted = tabId;
    if (!first) return;
    // se monta cuando el CSS ya está aplicado: sin él, el logo (SVG sin tamaño)
    // ocuparía toda la pantalla durante un instante
    loadPanelCss().then(function (css) {
      var id = panelWanted;
      panelWanted = null;
      if (id === null || panelUnmount) return;
      if (!panelStyle) {
        panelStyle = document.createElement('style');
        panelStyle.textContent = css;
        shadow.appendChild(panelStyle);
      }
      try {
        panelUnmount = window.__ngtrPanel.mount(shadow, id);
      } catch (e) {
        console.error('[ng-test-recorder] no se pudo mostrar el panel', e);
        panelUnmount = null;
      }
    }, function (e) {
      panelWanted = null;
      console.error('[ng-test-recorder] no se pudo cargar el estilo del panel', e);
    });
  }
  function hidePanel() {
    panelWanted = null;
    if (panelUnmount) { panelUnmount(); panelUnmount = null; }
  }

  function fmtElapsed() {
    var s = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  var pendingUi = null;
  function applyUi(ui) {
    if (!ui) return;
    // En document_start aún no existen <head>/<body>: se espera al DOM para no alterarlo.
    if (document.readyState === 'loading') {
      if (!pendingUi) {
        document.addEventListener('DOMContentLoaded', function () { var u = pendingUi; pendingUi = null; applyUi(u); }, { once: true });
      }
      pendingUi = ui;
      return;
    }
    if (!ui.panel && !ui.border && ui.launcher) {
      // panel cerrado: un botón flotante lo vuelve a abrir (no hay icono de extensión)
      hidePanel();
      ensureHost();
      if (borderEl) { borderEl.remove(); borderEl = null; }
      if (recEl) { recEl.remove(); recEl = null; }
      if (!launcherEl) {
        launcherEl = document.createElement('button');
        launcherEl.type = 'button';
        launcherEl.className = 'ngtr-launcher gbtn';
        launcherEl.title = T('cmd_toggle') + ' (Alt+Shift+R)';
        launcherEl.innerHTML = 'ng test recorder';
        launcherEl.addEventListener('click', function () { chrome.runtime.sendMessage({ type: 'bridge:toggle' }).catch(function () {}); });
        shadow.appendChild(launcherEl);
      }
      return;
    }
    if (launcherEl) { launcherEl.remove(); launcherEl = null; }
    if (!ui.panel && !ui.border) {
      hidePanel();
      if (host) host.remove();
      host = shadow = borderEl = recEl = panelStyle = null;
      if (recTimer) { clearInterval(recTimer); recTimer = null; }
      return;
    }
    ensureHost();
    if (ui.border) {
      startedAt = ui.startedAt || startedAt || Date.now();
      if (!borderEl) {
        borderEl = document.createElement('div');
        borderEl.className = 'ngtr-border';
        shadow.appendChild(borderEl);
        recEl = document.createElement('div');
        recEl.className = 'ngtr-recbar surface';
        shadow.appendChild(recEl);
        recTimer = setInterval(function () { renderRec(); }, 1000);
      }
      renderRec();
    } else if (borderEl) {
      borderEl.remove();
      if (recEl) recEl.remove();
      borderEl = recEl = null;
      if (recTimer) { clearInterval(recTimer); recTimer = null; }
    }
    if (ui.panel) showPanel(ui.tabId);
    else hidePanel();
  }

  // La barra de grabación no recibe el ratón (los clics llegan a lo que tiene detrás) y se oculta
  // mientras el cursor está encima, para ver qué se va a pulsar.
  if (isTop) {
    window.addEventListener('mousemove', function (e) {
      if (!recEl) return;
      var r = recEl.getBoundingClientRect();
      recEl.classList.toggle('ngtr-away', e.clientX > r.left - 16 && e.clientX < r.right + 16 && e.clientY > r.top - 16 && e.clientY < r.bottom + 16);
    }, { capture: true, passive: true });
  }

  function renderRec() {
    if (!recEl) return;
    var time = recEl.querySelector('.ngtr-time');
    if (time) { time.textContent = fmtElapsed(); return; }
    recEl.innerHTML = '<span class="ngtr-dot"></span><b>' + T('rec_badge') + '</b><span class="ngtr-time">' + fmtElapsed() +
      '</span><small>' + T('lib_stop') + '</small><kbd>Alt+Shift+R</kbd>';
  }
})();
