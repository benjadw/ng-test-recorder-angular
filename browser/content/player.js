/*
 * ng-test-recorder · reproductor en el navegador (mundo MAIN, document_start, frame superior)
 * ------------------------------------------------------------------
 * Se registra solo mientras se reproduce un test. La grabación llega por
 * sessionStorage (la deja el service worker antes de recargar la página) y se
 * borra nada más leerla, antes de que arranque la app.
 *
 * Reproduce en tiempo real:
 *   · estado inicial: localStorage, sessionStorage y cookies de la grabación;
 *   · red simulada: XHR, fetch, WebSocket y EventSource responden con lo grabado
 *     (el mismo emparejado que el lanzador de Jest, desde el núcleo compartido);
 *   · Math.random, crypto, la fecha y confirm/prompt devuelven lo grabado;
 *   · las interacciones del usuario en su milisegundo, con un cursor dibujado.
 * Comprueba las aserciones y las huellas del DOM y muestra el resultado.
 * Lo que el navegador hace de verdad (layout, CSS, iframes, transiciones) no se
 * simula: el test de Jest sigue siendo la referencia.
 */
(function () {
  'use strict';
  if (window.__ngtrPlayer) return;
  var KEY = '__ngtr_play';
  var raw = null;
  // como test (replay/run.js) la grabación viene en una variable y las diferencias son fallos
  var TEST = window.__ngtrPlay || null;
  if (TEST) { raw = TEST.json; delete window.__ngtrPlay; }
  else try { raw = sessionStorage.getItem(KEY); } catch (e) { /* sin acceso */ }
  if (!raw) return;
  try { sessionStorage.removeItem(KEY); } catch (e) { /* noop */ }
  // textos traducidos (este mundo no tiene chrome.i18n): los deja el service worker junto a la grabación
  var MSGS = {};
  try { MSGS = JSON.parse(sessionStorage.getItem(KEY + '_msgs') || '{}') || {}; sessionStorage.removeItem(KEY + '_msgs'); } catch (e) { /* noop */ }
  /** Icono propio ya hecho (llega con los textos: este mundo no carga shared/icons.js). */
  if (TEST) MSGS = TEST.msgs || {};
  function ICON(name) { return (MSGS.__icons && MSGS.__icons[name]) || ''; }
  var RESULT_ICON = { ok: 'check', fail: 'cross', warn: 'warn' };
  function T(key) {
    var s = MSGS[key] || key;
    for (var i = 1; i < arguments.length; i++) s = s.split('{' + (i - 1) + '}').join(String(arguments[i]));
    return s;
  }
  var core = window.__ngtrCore;
  if (!core) {
    console.error('[ng-test-recorder] No se cargó el núcleo (shared/core.js) en la página: no se puede reproducir.');
    try { document.dispatchEvent(new CustomEvent('__ngtr_from_player', { detail: JSON.stringify({ type: 'end', ok: false }) })); } catch (e) { /* noop */ }
    return;
  }
  var rec;
  try { rec = core.normalizeRecording(JSON.parse(raw)); } catch (e) { console.error('[ng-test-recorder] grabación inválida', e); return; }
  Object.defineProperty(window, '__ngtrPlayer', { value: true, configurable: true, enumerable: false });

  // ------------------------------------------------------------------ nativos
  var pnow = performance.now.bind(performance);
  var nSetTimeout = window.setTimeout.bind(window);
  var nClearTimeout = window.clearTimeout.bind(window);
  var nRAF = window.requestAnimationFrame.bind(window);
  var nativeAdd = EventTarget.prototype.addEventListener;
  var nativeDispatch = EventTarget.prototype.dispatchEvent;
  var NCustomEvent = window.CustomEvent;
  var nGBCR = Element.prototype.getBoundingClientRect;
  var ODate = Date;
  var oNow = Date.now;

  var st = rec.initialState || {};
  var env = st.environment || {};
  var appOrigin = (rec.app && rec.app.origin) || location.origin;
  // lo que pinta un microfrontend no cuenta en las huellas (igual que al grabar y en Jest)
  var FP_OPTS = { opaque: rec.app && rec.app.remoteTags };
  var results = [];       // { kind: 'ok'|'fail'|'warn', text }
  var warnOnce = {};
  var stopped = false;
  var finished = false;
  var T0 = null;          // instante (performance.now) equivalente al arranque de la app al grabar

  function warn(key, text) {
    if (warnOnce[key]) return;
    warnOnce[key] = 1;
    addResult('warn', text);
  }

  function send(ev) {
    try { nativeDispatch.call(document, new NCustomEvent('__ngtr_from_player', { detail: JSON.stringify(ev) })); } catch (e) { /* noop */ }
  }

  // ------------------------------------------------------------------ estado inicial
  (function restoreState() {
    var vp = env.viewport || {};
    if (vp.innerWidth && (Math.abs(vp.innerWidth - innerWidth) > 2 || Math.abs(vp.innerHeight - innerHeight) > 2)) {
      warn('viewport', T('player_viewport', innerWidth + '×' + innerHeight, vp.innerWidth + '×' + vp.innerHeight));
    }
    var fill = function (name, data) {
      try {
        var s = window[name];
        s.clear();
        Object.keys(data || {}).forEach(function (k) { s.setItem(k, data[k]); });
      } catch (e) { /* noop */ }
    };
    fill('localStorage', st.storage && st.storage.local);
    fill('sessionStorage', st.storage && st.storage.session);
    try {
      var want = {};
      String(st.cookies || '').split(';').forEach(function (p) {
        var i = p.indexOf('=');
        var k = (i < 0 ? p : p.slice(0, i)).trim();
        if (k) want[k] = i < 0 ? '' : p.slice(i + 1).trim();
      });
      String(document.cookie || '').split(';').forEach(function (p) {
        var k = p.split('=')[0].trim();
        if (k && !(k in want)) document.cookie = k + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
      });
      Object.keys(want).forEach(function (k) { document.cookie = k + '=' + want[k] + '; path=/'; });
    } catch (e) { /* noop */ }
  })();

  // ------------------------------------------------------------------ arranque de la app (mismo criterio que el grabador)
  function markStart() { if (T0 == null) { T0 = pnow(); startTimeline(); } }
  try {
    if (!Object.prototype.hasOwnProperty.call(window, 'Zone')) {
      Object.defineProperty(window, 'Zone', {
        configurable: true, enumerable: false,
        get: function () { return undefined; },
        set: function (v) { delete window.Zone; window.Zone = v; markStart(); }
      });
    }
  } catch (e) { /* noop */ }
  nativeAdd.call(document, 'readystatechange', function () {
    if (document.readyState === 'interactive') nSetTimeout(markStart, 0);
  });
  // Test: un equipo cargado va por detrás de la grabación (arranca más tarde, pinta más
  // despacio). El reloj de la reproducción, que también es la hora que ve la app, no adelanta a lo
  // grabado: espera a que cargue la página, a la siguiente petición y (mustWait) a que la pantalla sea la
  // grabada. Si algo no llega en 10 s, es que ha cambiado: se deja de esperar. Los temporizadores de la app
  // van por este mismo reloj, para que un sondeo cada 5 s siga cayendo donde cayó.
  var patient = !!TEST;
  var PATIENCE = 10000;
  var lag = 0;
  var frozenAt = null;
  var holdKey = null;
  var holdSince = 0;
  var domReadyT = 0;
  (rec.timeline || []).some(function (it) { if (it.type === 'DOMContentLoaded') domReadyT = it.t; return !!domReadyT; });
  function ceiling() {
    var max = Infinity;
    var key = null;
    if (frozenAt != null) { max = frozenAt; key = 'screen'; }
    if (domReadyT && document.readyState === 'loading' && domReadyT < max) { max = domReadyT; key = 'dom'; }
    for (var i = 0; netEntries && i < netEntries.length; i++) {
      var c = netEntries[i];
      // 20 ms de margen: lo que provoca la petición puede estar apuntado un instante después que ella
      if (!c.used && c.e.tReq <= (rec.end || Infinity) && c.e.tReq + 20 < max) { max = c.e.tReq + 20; key = c; }
    }
    // ¿falta un temporizador de la app que cae justo después? Puede ser quien hace la petición
    if (key !== 'screen') {
      for (var j = 0; queue && j < queue.length && queue[j].t <= max + 500; j++) {
        if (queue[j].kind === 'app' && !queue[j].cancelled) { max = Math.max(max, queue[j].t); break; }
      }
    }
    return { max: max, key: key };
  }
  function elapsed() {
    if (T0 == null) return 0;
    var now = pnow();
    var t = now - T0 - lag;
    if (!patient) return t;
    var c = ceiling();
    var max = c.max;
    var key = c.key;
    if (t < max - 0.5) { holdKey = null; return t; }
    if (t < max) return t;
    if (holdKey !== key) { holdKey = key; holdSince = now; }
    if (now - holdSince > PATIENCE) { patient = false; return t; }
    lag += t - max;
    return max;
  }

  // ------------------------------------------------------------------ determinismo
  var det = rec.determinism || {};
  (function () {
    var rnd = det.random || [];
    var ri = 0;
    var oRandom = Math.random;
    Math.random = function random() { return ri < rnd.length ? rnd[ri++] : oRandom(); };

    var cryptoList = det.crypto || [];
    var ci = 0;
    var C = window.Crypto && window.Crypto.prototype;
    if (C && C.getRandomValues) {
      var oGRV = C.getRandomValues;
      C.getRandomValues = function getRandomValues(arr) {
        var e = cryptoList[ci];
        if (e && e.fn === 'getRandomValues' && e.len === arr.length && e.type === arr.constructor.name) {
          ci++;
          new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength).set(core.b64ToBytes(e.b64).subarray(0, arr.byteLength));
          return arr;
        }
        return oGRV.call(this, arr);
      };
    }
    if (C && C.randomUUID) {
      var oUUID = C.randomUUID;
      C.randomUUID = function randomUUID() {
        var e = cryptoList[ci];
        if (e && e.fn === 'randomUUID') { ci++; return e.v; }
        return oUUID.call(this);
      };
    }

    // Reloj: la hora de la grabación y, cuando es posible, el valor exacto que se leyó.
    var startEpoch = Number(st.startEpoch) || oNow.call(ODate);
    var dates = det.dates || [];
    var di = 0;
    var takeDate = function () {
      var t = elapsed();
      var ideal = Math.floor(startEpoch + t);
      if (dates.length && Array.isArray(dates[0])) {
        while (di < dates.length && dates[di][0] < t - 5) di++;
        if (di < dates.length && dates[di][0] <= t + 30) return dates[di++][1];
      }
      return ideal;
    };
    var NDate = function Date() {
      if (!new.target) return new ODate(takeDate()).toString();
      if (arguments.length === 0) return Reflect.construct(ODate, [takeDate()], new.target);
      return Reflect.construct(ODate, arguments, new.target);
    };
    NDate.prototype = ODate.prototype;
    NDate.now = function now() { return takeDate(); };
    NDate.parse = ODate.parse;
    NDate.UTC = ODate.UTC;
    try { Object.defineProperty(NDate, 'name', { value: 'Date' }); } catch (e) { /* noop */ }
    try { Object.defineProperty(ODate.prototype, 'constructor', { value: NDate, writable: true, configurable: true }); } catch (e) { /* noop */ }
    window.Date = NDate;

    var dialogs = (det.dialogs || []).slice();
    var take = function (fn, dflt) {
      var d = dialogs.shift();
      if (!d || d.fn !== fn) { warn('dialog', T('player_dialog', 'window.' + fn + '()')); return dflt; }
      return d.ret;
    };
    window.alert = function () { take('alert', undefined); };
    window.confirm = function () { return !!take('confirm', false); };
    window.prompt = function () { return take('prompt', null); };
  })();

  // ------------------------------------------------------------------ red simulada
  var netEntries = (rec.network || []).map(function (e) {
    return { e: e, used: false, n: core.normUrl(e.url, appOrigin, location.href) };
  });

  function shortUrl(u) { try { var x = new URL(u, location.href); return x.pathname + x.search; } catch (e) { return String(u); } }

  function bodyForMatch(body) {
    if (body == null) return null;
    if (typeof body === 'string') return { t: 'text', v: body };
    var tag = Object.prototype.toString.call(body);
    if (tag === '[object URLSearchParams]') return { t: 'text', v: body.toString() };
    if (tag === '[object FormData]') {
      var v = [];
      body.forEach(function (val, key) { v.push([key, typeof val === 'string' ? val : { file: val.name, type: val.type, size: val.size }]); });
      return { t: 'form', v: v };
    }
    if (tag === '[object ArrayBuffer]') return { t: 'b64', v: core.bytesToB64(new Uint8Array(body)) };
    if (ArrayBuffer.isView(body)) return { t: 'b64', v: core.bytesToB64(new Uint8Array(body.buffer, body.byteOffset, body.byteLength)) };
    if (tag === '[object Blob]' || tag === '[object File]') return { t: 'blob', v: null };
    return { t: 'text', v: String(body) };
  }

  var PENDING = { pending: true };
  function takeRequest(method, url, body, kind) {
    var n = core.normUrl(url, appOrigin, location.href);
    var best = null;
    var bestScore = -1;
    netEntries.forEach(function (c) {
      if (c.used || c.e.method !== method || c.n.base !== n.base) return;
      var qs = core.paramsScore(c.n.params, n.params);
      if (!qs) return;
      var score = qs * 10 + core.bodyScore(c.e.reqBody, body);
      if (score > bestScore) { best = c; bestScore = score; }
    });
    if (!best) {
      // Terminada la reproducción la app sigue viva (p. ej. un polling): lo que pida ya no
      // forma parte del test. Se deja sin respuesta para que la pantalla quede como acabó.
      // Igual que el lanzador de Jest, que se detiene justo al final grabado: lo que se pida
      // después (aunque la reproducción aún no haya cerrado) tampoco cuenta.
      if (finished || pastEnd()) return PENDING;
      addResult('fail', T('player_unrecordedReq', kind + ' ' + method + ' ' + shortUrl(url)));
      return null;
    }
    best.used = true;
    return best.e;
  }

  function bodyText(b) {
    if (!b) return '';
    if (b.t === 'b64') return new TextDecoder('utf-8').decode(core.b64ToBytes(b.v || ''));
    if (b.t === 'form') return JSON.stringify(b.v);
    return String(b.v == null ? '' : b.v);
  }
  function bodyBytes(b) {
    if (!b) return new Uint8Array(0);
    if (b.t === 'b64') return core.b64ToBytes(b.v || '');
    return new TextEncoder().encode(String(b.v == null ? '' : b.v));
  }
  function mapUrl(u) {
    return typeof u === 'string' && u.indexOf(appOrigin) === 0 ? location.origin + u.slice(appOrigin.length) : u;
  }
  function applyCookies(e) {
    if (!e || e.cookies == null) return;
    String(e.cookies).split(';').forEach(function (p) { if (p.trim()) document.cookie = p.trim() + '; path=/'; });
  }

  // XHR: se usan objetos XMLHttpRequest reales (así zone.js y el resto los tratan como
  // tales) pero nunca salen a la red: estado y respuesta se fijan en la propia instancia.
  (function patchXHR() {
    var P = XMLHttpRequest.prototype;
    var meta = new WeakMap();
    var own = function (xhr, k, v) { Object.defineProperty(xhr, k, { value: v, configurable: true, writable: true }); };
    var fire = function (xhr, type) {
      var ev;
      try { ev = new ProgressEvent(type); } catch (e) { ev = new Event(type); }
      nativeDispatch.call(xhr, ev);
    };
    var setState = function (xhr, s) { own(xhr, 'readyState', s); fire(xhr, 'readystatechange'); };
    P.open = function (method, url, async) {
      var abs;
      try { abs = new URL(String(url), location.href).href; } catch (e) { abs = String(url); }
      meta.set(this, { method: String(method).toUpperCase(), url: abs, async: async !== false, headers: {}, rh: {}, timer: null });
      own(this, 'status', 0);
      own(this, 'statusText', '');
      setState(this, 1);
    };
    P.setRequestHeader = function (k, v) { var m = meta.get(this); if (m) m.headers[String(k).toLowerCase()] = String(v); };
    P.getResponseHeader = function (k) { var m = meta.get(this); var v = m && m.rh[String(k).toLowerCase()]; return v == null ? null : v; };
    P.getAllResponseHeaders = function () {
      var m = meta.get(this);
      if (!m) return '';
      return Object.keys(m.rh).map(function (k) { return k + ': ' + m.rh[k] + '\r\n'; }).join('');
    };
    P.overrideMimeType = function () { /* noop */ };
    P.send = function (body) {
      var xhr = this;
      var m = meta.get(xhr);
      if (!m) return;
      var entry = takeRequest(m.method, m.url, bodyForMatch(body), 'XHR');
      fire(xhr, 'loadstart');
      var fail = function (kind) {
        own(xhr, 'status', 0);
        setState(xhr, 4);
        fire(xhr, kind);
        fire(xhr, 'loadend');
      };
      if (entry === PENDING) return;
      if (!entry) { m.timer = later(0, function () { fail('error'); }); return; }
      if (entry.tRes == null) return;
      var deliver = function () {
        m.timer = null;
        if (entry.outcome === 'abort') return;
        applyCookies(entry);
        if (entry.outcome === 'error' || entry.outcome === 'timeout' || !entry.status) { fail(entry.outcome === 'timeout' ? 'timeout' : 'error'); return; }
        m.rh = Object.assign({}, entry.resHeaders || {});
        own(xhr, 'status', entry.status);
        own(xhr, 'statusText', entry.statusText || '');
        own(xhr, 'responseURL', mapUrl(entry.responseURL || entry.url));
        setState(xhr, 2);
        var rt = xhr.responseType || '';
        var text = bodyText(entry.resBody);
        var response;
        if (rt === '' || rt === 'text') { response = text; own(xhr, 'responseText', text); }
        else if (rt === 'json') { try { response = text === '' ? null : JSON.parse(text); } catch (e) { response = null; } }
        else if (rt === 'arraybuffer') { var b = bodyBytes(entry.resBody); response = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }
        else if (rt === 'blob') response = new Blob([bodyBytes(entry.resBody)], { type: (entry.resBody && entry.resBody.ct) || m.rh['content-type'] || '' });
        else if (rt === 'document') { response = new DOMParser().parseFromString(text, 'text/html'); own(xhr, 'responseXML', response); }
        own(xhr, 'response', response);
        setState(xhr, 3);
        fire(xhr, 'progress');
        setState(xhr, 4);
        fire(xhr, 'load');
        fire(xhr, 'loadend');
      };
      if (!m.async) { deliver(); return; }
      m.timer = enqueue(entry.tRes, deliver, 'net');
    };
    P.abort = function () {
      var m = meta.get(this);
      if (m && m.timer) { cancelTask(m.timer); m.timer = null; }
      if (this.readyState > 0 && this.readyState < 4) {
        own(this, 'status', 0);
        setState(this, 4);
        fire(this, 'abort');
        fire(this, 'loadend');
      }
      own(this, 'readyState', 0);
    };
  })();

  (function patchFetch() {
    var nFetch = window.fetch;
    window.fetch = function fetch(input, init) {
      return new Promise(function (resolve, reject) {
        var isReq = typeof Request !== 'undefined' && input instanceof Request;
        var url = new URL(String(isReq ? input.url : input), location.href).href;
        var method = String((init && init.method) || (isReq && input.method) || 'GET').toUpperCase();
        var body = init && init.body != null ? init.body : null;
        var signal = (init && init.signal) || (isReq && input.signal) || null;
        var abortErr = function () { return new DOMException('The user aborted a request.', 'AbortError'); };
        if (signal && signal.aborted) { reject(abortErr()); return; }
        var entry = takeRequest(method, url, bodyForMatch(body), 'fetch');
        if (entry === PENDING) return;
        if (!entry) { later(0, function () { reject(new TypeError('Failed to fetch')); }); return; }
        if (entry.tRes == null) return;
        var timer = enqueue(entry.tRes, function () {
          applyCookies(entry);
          if (entry.outcome === 'abort') return;
          if (entry.outcome === 'error' || entry.status == null) { reject(new TypeError(entry.errorMessage || 'Failed to fetch')); return; }
          // código o recurso estático cuyo cuerpo no se grabó (core.ASSET_CT): se pide de verdad
          if (entry.resBody && entry.resBody.t === 'omit' && !entry.resBody.cap && nFetch) {
            nFetch.call(window, input, init).then(resolve, reject);
            return;
          }
          var res = new Response(entry.status === 204 || entry.status === 304 ? null : bodyBytes(entry.resBody), {
            status: entry.status, statusText: entry.statusText || '', headers: entry.resHeaders || {}
          });
          try {
            Object.defineProperty(res, 'url', { value: mapUrl(entry.responseURL || entry.url) });
            Object.defineProperty(res, 'redirected', { value: !!entry.redirected });
          } catch (e) { /* noop */ }
          resolve(res);
        });
        if (signal) signal.addEventListener('abort', function () { cancelTask(timer); reject(abortErr()); });
      });
    };
  })();

  var DEV_SOCKET = /ng-cli-ws|sockjs-node|webpack-dev-server|__vite|\/_next\/webpack-hmr|livereload/i;
  (function patchStreams() {
    var pools = {
      ws: (rec.sockets || []).map(function (s) { return { s: s, used: false, key: core.normUrl(s.url, appOrigin, location.href).base }; }),
      es: (rec.eventSources || []).map(function (s) { return { s: s, used: false, key: core.normUrl(s.url, appOrigin, location.href).base }; })
    };
    var takeStream = function (kind, url) {
      var key = core.normUrl(url, appOrigin, location.href).base;
      for (var i = 0; i < pools[kind].length; i++) {
        if (!pools[kind][i].used && pools[kind][i].key === key) { pools[kind][i].used = true; return pools[kind][i].s; }
      }
      return null;
    };
    var NWS = window.WebSocket;
    if (NWS) {
      var FakeWS = function WebSocket(url, protocols) {
        var abs = new URL(String(url), location.href).href;
        // el socket de recarga en caliente de ng serve sigue siendo real
        if (DEV_SOCKET.test(abs) && !TEST) return protocols === undefined ? new NWS(url) : new NWS(url, protocols);
        var ws = new EventTarget();
        Object.setPrototypeOf(ws, FakeWS.prototype);
        ws.url = abs.replace(/^http/, 'ws');
        ws.readyState = 0;
        ws.protocol = '';
        ws.extensions = '';
        ws.bufferedAmount = 0;
        ws.binaryType = 'blob';
        ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
        var s = takeStream('ws', String(url));
        var timers = [];
        var emit = function (ev) {
          var e;
          if (ev.type === 'open') { ws.readyState = 1; e = new Event('open'); }
          else if (ev.type === 'message') {
            var data = ev.data;
            if (ev.b64 != null) { var b = core.b64ToBytes(ev.b64); data = ws.binaryType === 'arraybuffer' ? b.buffer : new Blob([b]); }
            e = new MessageEvent('message', { data: data, origin: new URL(ws.url).origin });
          } else if (ev.type === 'close') { ws.readyState = 3; e = new CloseEvent('close', { code: ev.code, reason: ev.reason, wasClean: ev.wasClean }); }
          else e = new Event('error');
          var h = ws['on' + ev.type];
          if (typeof h === 'function') h.call(ws, e);
          nativeDispatch.call(ws, e);
        };
        if (!s && (finished || pastEnd() || DEV_SOCKET.test(abs))) {
          // tras la reproducción: se queda conectando, sin aviso
        } else if (!s) {
          addResult('fail', T('player_unrecorded', 'WebSocket ' + url));
          timers.push(later(0, function () { emit({ type: 'error' }); emit({ type: 'close', code: 1006, reason: '', wasClean: false }); }));
        } else {
          s.ev.forEach(function (ev) {
            timers.push(enqueue(ev.t, function () { emit(ev); }, 'net'));
          });
        }
        ws.send = function () { /* lo enviado no sale a la red */ };
        ws.close = function (code, reason) {
          timers.forEach(cancelTask);
          if (ws.readyState >= 2) return;
          ws.readyState = 2;
          later(0, function () { emit({ type: 'close', code: code || 1000, reason: reason || '', wasClean: true }); });
        };
        return ws;
      };
      FakeWS.prototype = Object.create(EventTarget.prototype);
      ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'].forEach(function (k, i) { FakeWS[k] = i; FakeWS.prototype[k] = i; });
      window.WebSocket = FakeWS;
    }
    if (window.EventSource) {
      var FakeES = function EventSource(url, init) {
        var es = new EventTarget();
        Object.setPrototypeOf(es, FakeES.prototype);
        es.url = new URL(String(url), location.href).href;
        es.withCredentials = !!(init && init.withCredentials);
        es.readyState = 0;
        es.onopen = es.onmessage = es.onerror = null;
        var timers = [];
        var s = takeStream('es', String(url));
        if (!s) { if (!finished && !pastEnd()) addResult('fail', T('player_unrecorded', 'EventSource ' + url)); }
        else {
          s.ev.forEach(function (ev) {
            timers.push(enqueue(ev.t, function () {
              if (es.readyState === 2) return;
              var e;
              if (ev.type === 'open') { es.readyState = 1; e = new Event('open'); }
              else if (ev.type === 'error') e = new Event('error');
              else e = new MessageEvent(ev.type, { data: ev.data, lastEventId: ev.lastEventId || '' });
              var h = es['on' + ev.type];
              if (typeof h === 'function') h.call(es, e);
              nativeDispatch.call(es, e);
            }));
          });
        }
        es.close = function () { timers.forEach(cancelTask); es.readyState = 2; };
        return es;
      };
      FakeES.prototype = Object.create(EventTarget.prototype);
      ['CONNECTING', 'OPEN', 'CLOSED'].forEach(function (k, i) { FakeES[k] = i; FakeES.prototype[k] = i; });
      window.EventSource = FakeES;
    }
  })();

  // ------------------------------------------------------------------ bloqueo de la interacción real
  // Durante la reproducción, lo que haga el usuario con ratón o teclado no llega a la app
  // (solo los eventos sintéticos del reproductor, que no son "trusted").
  var BLOCK = ['mousedown', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', 'pointerdown', 'pointerup',
    'keydown', 'keyup', 'keypress', 'touchstart', 'touchend', 'wheel', 'beforeinput', 'paste', 'cut', 'drop'];
  function fromOwn(e) {
    var path = e.composedPath ? e.composedPath() : [];
    for (var i = 0; i < path.length; i++) if (path[i] && path[i].nodeType === 1 && core.isOwn(path[i])) return true;
    return false;
  }
  BLOCK.forEach(function (type) {
    nativeAdd.call(window, type, function (e) {
      if (!e.isTrusted || finished || stopped || fromOwn(e)) return;
      if (e.altKey && e.shiftKey && e.code === 'KeyR') return; // atajo de la extensión
      e.stopImmediatePropagation();
      if (e.cancelable) e.preventDefault();
    }, true);
  });

  // Observador: huellas en la fase de captura y eventos que el navegador genera solo.
  var OBSERVED = ['mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'pointerdown', 'pointerup', 'keydown', 'keyup', 'keypress',
    'beforeinput', 'input', 'change', 'submit', 'reset', 'select', 'focus', 'blur', 'touchstart', 'touchend', 'copy', 'cut', 'paste', 'toggle'];
  var CHECKPOINT_TYPES = /^(mousedown|pointerdown|keydown|click|dblclick|contextmenu|input|change|submit|touchstart)$/;
  var own = new WeakSet();
  var observed = [];
  var dispatching = false;
  var current = null;
  var currentEvent = null;
  var cpDone = false;
  var causeT = 0;
  var expectSelf = null;
  OBSERVED.forEach(function (type) {
    nativeAdd.call(window, type, function (e) {
      var path = e.composedPath ? e.composedPath() : [];
      var target = path.length ? path[0] : e.target;
      if (own.has(e)) {
        if (e === currentEvent && current && current.cp && !cpDone) { cpDone = true; compareCheckpoint(current, core.fingerprint(document, FP_OPTS)); }
        return;
      }
      if (!dispatching) return;
      if (expectSelf && expectSelf.type === e.type && expectSelf.target === target) { expectSelf = null; return; }
      observed.push({ type: e.type, key: core.locKey(core.locate(target)), tCause: causeT, fp: CHECKPOINT_TYPES.test(e.type) ? core.fingerprint(document, FP_OPTS) : null });
    }, true);
  });

  // ------------------------------------------------------------------ línea de tiempo
  var items = (rec.timeline || []).map(function (it, i) { return { it: it, i: i }; });
  (rec.expectations || []).forEach(function (exp, j) { items.push({ it: { k: 'expect', t: exp.t, exp: exp }, i: 1e9 + j }); });
  items.sort(function (a, b) { return a.it.t - b.it.t || a.i - b.i; });
  var REPLAYED = /^(mousedown|mouseup|click|dblclick|auxclick|contextmenu|mousemove|mouseover|mouseout|mouseenter|mouseleave|pointer\w+|wheel|keydown|keyup|keypress|beforeinput|input|change|submit|reset|select|focus|blur|touch\w+|copy|cut|paste|composition\w+|toggle|scroll)$/;
  var step = 0;
  var total = Math.max(rec.end || 0, items.length ? items[items.length - 1].it.t : 0);
  function pastEnd() { return elapsed() > total; }

  // ---- Cola única ordenada por tiempo ------------------------------------------------
  // Eventos, respuestas de red, mensajes de sockets y el final pasan por aquí. Con
  // temporizadores independientes, el jitter del navegador podía disparar un evento
  // antes que la respuesta que lo precede por unos pocos ms. Cada tarea se ejecuta en
  // su propia tarea del navegador para que entre medias terminen promesas y renderizado.
  var queue = [];
  var qSeq = 0;
  var qTimer = null;
  var posted = false;
  var mc = new MessageChannel();
  nativeAdd.call(mc.port1, 'message', function () { posted = false; runDue(); });
  mc.port1.start();

  function enqueue(t, fn, kind) {
    var task = { t: t, s: qSeq++, fn: fn, kind: kind || 'net', cancelled: false };
    var i = queue.length;
    while (i > 0 && queue[i - 1].t > t) i--;
    queue.splice(i, 0, task);
    arm();
    return task;
  }
  function later(delay, fn) { return enqueue(elapsed() + Math.max(0, delay || 0), fn, 'net'); }
  function cancelTask(task) { if (task) task.cancelled = true; }
  function purge() { while (queue.length && queue[0].cancelled) queue.shift(); }
  function arm() {
    if (qTimer) { nClearTimeout(qTimer); qTimer = null; }
    purge();
    if (!queue.length || posted) return;
    var gap = queue[0].t - elapsed();
    qTimer = nSetTimeout(runDue, Math.max(0, gap));
    if (gap > 60) skipIdle();
  }
  // ---- Test: temporizadores de la app en el reloj de la reproducción y salto de los ratos muertos
  var frames = 0; // requestAnimationFrame que la app tiene pendientes
  var probing = false;
  var activity = 0;
  var nRaf = window.requestAnimationFrame.bind(window);
  if (TEST) (function () {
    var nClear = window.clearTimeout.bind(window);
    var live = {};
    var id = 1e9; // lejos de los identificadores nativos
    var start = function (repeat) {
      return function (fn, delay) {
        var args = Array.prototype.slice.call(arguments, 2);
        var me = ++id;
        var every = Math.max(repeat ? 1 : 0, Number(delay) || 0);
        var run = function () {
          if (repeat) live[me] = enqueue(Math.max(live[me].t + every, elapsed()), run, 'app'); else delete live[me];
          if (typeof fn === 'function') fn.apply(window, args); else (0, eval)(String(fn));
        };
        live[me] = enqueue(elapsed() + every, run, 'app');
        return me;
      };
    };
    window.setTimeout = start(false);
    window.setInterval = start(true);
    window.clearTimeout = window.clearInterval = function (h) {
      if (live[h]) { cancelTask(live[h]); delete live[h]; } else nClear(h);
    };
    var pending = {};
    var nCancel = window.cancelAnimationFrame.bind(window);
    window.requestAnimationFrame = function (cb) {
      var h = nRaf(function (ts) { delete pending[h]; frames--; activity++; cb(ts); });
      pending[h] = true;
      frames++;
      return h;
    };
    window.cancelAnimationFrame = function (h) { if (pending[h]) { delete pending[h]; frames--; } nCancel(h); };
    // un worker trabaja en tiempo real: con él no se salta nada
    if (window.Worker) {
      var NW = window.Worker;
      window.Worker = new Proxy(NW, { construct: function (C, a, nt) { TEST.skip = false; return Reflect.construct(C, a, nt === window.Worker ? C : nt); } });
    }
  })();

  function animating() {
    return document.getAnimations().some(function (a) {
      if (a.playState !== 'running' && !a.pending) return false;
      var e = a.effect && a.effect.getComputedTiming();
      return !e || isFinite(e.endTime);
    });
  }
  /** Tres fotogramas seguidos sin nada en marcha: el reloj pasa a lo siguiente que tenga que ocurrir. */
  function skipIdle() {
    if (probing || !TEST || !TEST.skip || !patient || T0 == null) return;
    probing = true;
    var quiet = 0;
    var seen = activity;
    var look = function () {
      if (!TEST.skip || !patient || finished) { probing = false; return; }
      if (frames || animating() || activity !== seen || document.readyState !== 'complete') { quiet = 0; seen = activity; } else quiet++;
      if (quiet < 3) { nRaf(look); return; }
      probing = false;
      purge();
      if (!queue.length) return;
      var to = Math.min(queue[0].t, ceiling().max);
      var d = to - elapsed();
      if (d > 5) { lag -= d; arm(); }
    };
    nRaf(look);
  }

  function runDue() {
    if (qTimer) { nClearTimeout(qTimer); qTimer = null; }
    purge();
    if (queue.length && queue[0].t <= elapsed() + 0.5) {
      if (mustWait(queue[0])) { qTimer = nSetTimeout(runDue, 20); return; }
      var task = queue.shift();
      activity++;
      try { task.fn(); } catch (e) { if (task.kind === 'app') reportError(e); else console.error('[ng-test-recorder] reproductor', e); }
      purge();
      if (queue.length && queue[0].t <= elapsed() + 0.5) {
        posted = true;
        mc.port2.postMessage(0);
        return;
      }
    }
    arm();
  }

  /** Antes de pulsar, teclear o comprobar: ¿la pantalla todavía no es la grabada? */
  function mustWait(task) {
    var it = task.it;
    if (!patient || !it || stopped) { frozenAt = null; return false; }
    var cp = it.k === 'expect' ? it.exp.cp : it.k === 'ev' && /^(pointerdown|mousedown|keydown|touchstart)$/.test(it.type) ? it.cp : null;
    if (!cp || core.fingerprint(document, FP_OPTS).h === cp.h) { frozenAt = null; return false; }
    if (frozenAt == null) frozenAt = elapsed();
    return true;
  }

  function startTimeline() {
    items.forEach(function (x) { enqueue(x.it.t, function () { if (!stopped) apply(x.it); }, 'tl').it = x.it; });
    enqueue(total + 50, finish, 'tl');
  }

  function apply(it) {
    step++;
    if (it.k === 'expect') return checkExpectation(it.exp);
    if (it.k === 'nav') return applyNav(it);
    if (it.k === 'storage') return applyStorage(it);
    if (it.k !== 'ev' || it.res) return; // mensajes, observers, matchMedia…: los produce el navegador real
    if (!REPLAYED.test(it.type)) return;   // transiciones, load…: también reales
    applyEvent(it);
  }

  function dispatch(target, ev) {
    own.add(ev);
    dispatching = true;
    try { nativeDispatch.call(target, ev); } catch (e) { console.error(e); } finally { dispatching = false; }
  }

  function applyEvent(it) {
    observed = observed.filter(function (o) { return it.t - o.tCause <= 100; });
    var itKey = core.locKey(it.tg);
    for (var i = 0; i < observed.length; i++) {
      if (observed[i].type === it.type && observed[i].key === itKey) {
        var o = observed.splice(i, 1)[0];
        if (it.cp && o.fp) compareCheckpoint(it, o.fp);
        return;
      }
    }
    var r = core.resolve(it.tg, document);
    if (!r) {
      if (it.type === 'blur' || (it.tg.p && it.tg.p[0].charAt(0) !== '@')) return;
      addResult('fail', T('player_notFound', step, core.describe(it.tg), it.type));
      return;
    }
    var tgt = r.el;
    visualize(it, tgt);
    if (it.type === 'focus' || it.type === 'blur') return applyFocus(it, tgt);
    if (it.type === 'scroll') return applyScroll(it, tgt);
    applyState(it, tgt);
    var ev = makeEvent(it, tgt);
    current = it;
    currentEvent = ev;
    cpDone = false;
    causeT = it.t;
    dispatch(tgt, ev);
    if (it.cp && !cpDone) compareCheckpoint(it, core.fingerprint(document, FP_OPTS));
    current = null;
    currentEvent = null;
  }

  function applyFocus(it, tgt) {
    var type = it.type;
    if (tgt === window) { dispatch(window, new FocusEvent(type)); return; }
    causeT = it.t;
    expectSelf = { type: type, target: tgt };
    dispatching = true;
    try {
      if (type === 'focus') {
        if (document.activeElement !== tgt && typeof tgt.focus === 'function') { tgt.focus(); if (document.activeElement === tgt) return; }
      } else if (!(it.s && it.s.hasFocus === false) && document.activeElement === tgt && typeof tgt.blur === 'function') {
        tgt.blur();
        return;
      }
    } finally { dispatching = false; expectSelf = null; }
    dispatch(tgt, new FocusEvent(type));
    dispatch(tgt, new FocusEvent(type === 'focus' ? 'focusin' : 'focusout', { bubbles: true }));
  }

  function applyScroll(it, tgt) {
    var s = it.s || {};
    // un scroll real: el navegador emite su propio evento scroll
    if (s.sy != null) window.scrollTo(s.sx || 0, s.sy);
    else if (tgt.nodeType === 1) { tgt.scrollTop = s.st || 0; tgt.scrollLeft = s.sl || 0; }
  }

  function applyState(it, el) {
    var s = it.s;
    if (!s || !el || el.nodeType !== 1) return;
    var type = it.type;
    if (type === 'toggle') { if (!!el.open !== !!s.open) el.open = !!s.open; return; }
    if (!/^(input|change|select|compositionend)$/.test(type)) return;
    var tag = el.localName;
    if (s.html != null && tag !== 'input' && tag !== 'textarea') { el.innerHTML = s.html; return; }
    if (tag === 'select') {
      if (s.sel) Array.prototype.forEach.call(el.options, function (o, i) { o.selected = s.sel.indexOf(i) >= 0; });
      else if (s.si != null) el.selectedIndex = s.si;
      return;
    }
    if (tag === 'input' || tag === 'textarea') {
      var ty = String(el.type || '').toLowerCase();
      if (s.ck != null) el.checked = s.ck;
      if (ty === 'file') { if (s.files) setFiles(el, s.files); }
      else if (s.v != null && el.value !== s.v) el.value = s.v;
      if (s.ss != null) { try { el.setSelectionRange(s.ss, s.se); } catch (e) { /* noop */ } }
    }
  }

  function setFiles(el, files) {
    try {
      var dt = new DataTransfer();
      files.forEach(function (f) { dt.items.add(new File([f.b64 ? core.b64ToBytes(f.b64) : new Uint8Array(0)], f.name, { type: f.type, lastModified: f.lastModified })); });
      el.files = dt.files;
    } catch (e) { warn('files', T('player_files')); }
  }

  function makeEvent(it, tgt) {
    var i = Object.assign({}, it.i || {});
    // con otro tamaño de ventana, la app también recibe las coordenadas equivalentes (deslizadores,
    // menús contextuales, arrastres…)
    if (tgt.nodeType === 1 && resized() && (i.clientX != null || i.clientY != null)) {
      var q = livePoint(it, tgt);
      var lr = nGBCR.call(tgt);
      var dx = q[0] - (i.clientX || 0);
      var dy = q[1] - (i.clientY || 0);
      i.clientX = q[0]; i.clientY = q[1];
      i.pageX = q[0] + window.scrollX; i.pageY = q[1] + window.scrollY;
      i.offsetX = q[0] - lr.left; i.offsetY = q[1] - lr.top;
      i.screenX = (i.screenX || 0) + dx; i.screenY = (i.screenY || 0) + dy;
    }
    var base = { bubbles: !!it.b, cancelable: !!it.c, composed: !!it.cm };
    var objs = {};
    if (i.relatedTarget) { var rr = core.resolve(i.relatedTarget, document); objs.relatedTarget = rr ? rr.el : null; delete i.relatedTarget; }
    if (i.submitter) { var rs = core.resolve(i.submitter, document); objs.submitter = rs ? rs.el : null; delete i.submitter; }
    var touches = {};
    ['touches', 'targetTouches', 'changedTouches'].forEach(function (k) {
      if (i[k]) { touches[k] = i[k]; delete i[k]; }
    });
    var clip = i.clipboard;
    delete i.clipboard;
    var init = Object.assign({}, base, i, objs);
    var C = window[it.cls] || Event;
    if (it.cls === 'TouchEvent') C = UIEvent;
    if (it.cls === 'ClipboardEvent' && clip) {
      try { var dt = new DataTransfer(); dt.setData('text/plain', clip.text || ''); if (clip.html) dt.setData('text/html', clip.html); init.clipboardData = dt; } catch (e) { /* noop */ }
    }
    if (C !== Event) init.view = window;
    var ev;
    try { ev = new C(it.type, init); } catch (e) { ev = new Event(it.type, base); }
    Object.keys(i).forEach(function (k) {
      try { if (ev[k] !== i[k]) Object.defineProperty(ev, k, { value: i[k], configurable: true }); } catch (e) { /* noop */ }
    });
    Object.keys(touches).forEach(function (k) {
      var list = touches[k].map(function (t) { var r = t.target ? core.resolve(t.target, document) : null; return Object.assign({}, t, { target: r ? r.el : tgt }); });
      try { Object.defineProperty(ev, k, { value: list }); } catch (e) { /* noop */ }
    });
    return ev;
  }

  function applyNav(it) {
    var u = new URL(it.url);
    var state = it.type === 'popstate' ? core.decodeData(it.state) : history.state;
    var oldUrl = location.href;
    history.replaceState(state, '', u.pathname + u.search + u.hash);
    if (it.type === 'popstate') dispatch(window, new PopStateEvent('popstate', { state: state }));
    else dispatch(window, new HashChangeEvent('hashchange', { oldURL: oldUrl, newURL: location.href }));
  }

  function applyStorage(it) {
    var area = it.area === 'local' ? localStorage : sessionStorage;
    if (it.key == null) area.clear();
    else if (it.nv == null) area.removeItem(it.key);
    else area.setItem(it.key, it.nv);
    dispatch(window, new StorageEvent('storage', { key: it.key, oldValue: it.ov, newValue: it.nv, url: location.href, storageArea: area }));
  }

  /** En un test no hay pantalla que mirar: el informe dice dónde empieza a cambiar el texto. */
  function textDiff(cp, fp) {
    if (!TEST) return '';
    var a = typeof cp.s === 'number' ? (rec.samples || [])[cp.s] : cp.s;
    var b = fp.s;
    if (typeof a !== 'string' || typeof b !== 'string') return '';
    if (a === b) return ' (mismo texto; ' + cp.n + ' nodos grabados, ' + fp.n + ' ahora)';
    var i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    i = Math.max(0, i - 20);
    return ' Grabado «…' + a.slice(i, i + 80) + '…», ahora «…' + b.slice(i, i + 80) + '…».';
  }

  function compareCheckpoint(it, fp) {
    if (!it.cp || fp.h === it.cp.h) return;
    addResult(TEST ? 'fail' : 'warn', T('player_screenDiffers', step, it.type, core.describe(it.tg)) + textDiff(it.cp, fp));
  }

  function checkExpectation(exp) {
    var label = exp.label || exp.property || T('player_check');
    var target = exp.target || {};
    // Igual que el lanzador: la pantalla entera debe coincidir con la grabada en la aserción.
    var fp = exp.cp && core.fingerprint(document, FP_OPTS);
    if (fp && fp.h !== exp.cp.h) {
      addResult('fail', T('player_expScreen', label) + textDiff(exp.cp, fp));
    }
    var r = core.resolve(target.loc, document);
    var actual;
    if (target.kind === 'component') {
      var comp = null;
      try { comp = r && window.ng && window.ng.getComponent ? window.ng.getComponent(r.el) : null; } catch (e) { comp = null; }
      if (!comp) { addResult('fail', T('player_expNoComp', label, target.name || '')); return; }
      var got = core.getAtPath(core.serialize(comp), exp.path || []);
      if (!got.found) { addResult('fail', T('player_expNoProp', label)); return; }
      actual = got.value;
    } else {
      if (!r) {
        if (exp.property === 'exists' && exp.expected === false) { addResult('ok', label); return; }
        addResult('fail', T('player_expNoEl', label));
        return;
      }
      actual = core.readProp(r.el, exp.property, FP_OPTS.opaque);
      if (r.el.nodeType === 1) highlight(r.el, 'expect');
    }
    var ok = exp.matcher === 'contains' ? String(actual).indexOf(String(exp.expected)) >= 0 : core.deepEqual(actual, exp.expected);
    if (ok) addResult('ok', label);
    else addResult('fail', T('player_expMismatch', label, short(exp.expected), short(actual)));
  }

  function short(v) {
    var s = JSON.stringify(v);
    if (s === undefined) return 'undefined';
    return s.length > 80 ? s.slice(0, 80) + '…' : s;
  }

  function finish() {
    if (finished) return;
    finished = true;
    var unused = netEntries.filter(function (c) { return !c.used && c.e.tReq <= (rec.end || Infinity); }).length;
    if (unused) addResult('warn', T('player_unused', unused));
    renderBar();
    showSummary();
    resultsClosed = true; // a partir de aquí la app sigue sola: nada más cuenta como resultado
    var ok = !results.some(function (r) { return r.kind === 'fail'; });
    send({ type: 'end', ok: ok });
    if (TEST && window.__ngtrDone) window.__ngtrDone(JSON.stringify({ ok: ok, results: results }));
  }

  function stop() {
    if (stopped || finished) return;
    stopped = true;
    queue.forEach(function (t) { if (t.kind === 'tl') t.cancelled = true; });
    addResult('warn', T('player_stopped', step));
    finish();
  }

  nativeAdd.call(document, '__ngtr_to_player', function (e) {
    var msg;
    try { msg = JSON.parse(e.detail); } catch (x) { return; }
    if (msg.cmd === 'stop') stop();
  });

  // ------------------------------------------------------------------ capa visual
  var ui = null;

  function ensureUi() {
    if (ui) return ui;
    if (!document.documentElement) return null;
    var host = document.createElement('ngtr-root');
    host.setAttribute('data-ngtr', '');
    host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483647!important;display:block!important;';
    var sh = host.attachShadow({ mode: 'open' });
    sh.innerHTML =
      '<style>' + window.__ngtrTheme.css +
      '.bar{position:fixed;left:50%;top:14px;transform:translateX(-50%);pointer-events:auto;padding:8px 8px 8px 14px;display:flex;align-items:center;gap:12px;min-width:360px;max-width:min(720px,calc(100vw - 30px))}' +
      '.bar b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:260px}' +
      '.play{flex:none;width:0;height:0;border-left:10px solid var(--violet);border-top:6px solid transparent;border-bottom:6px solid transparent}' +
      '.done .play{border:0;width:10px;height:10px;border-radius:50%;background:var(--green)}' +
      '.done.bad .play{background:var(--error)}' +
      '.prog{flex:1;min-width:80px;height:4px;border-radius:4px;overflow:hidden;background:var(--c6)}' +
      '.prog i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--g-brand))}' +
      '.time,.cnt{font:400 12.5px/1.5 var(--mono);color:var(--c4);white-space:nowrap}' +
      '.ok{color:var(--green)}.fail{color:var(--error)}.warn{color:var(--warn)}' +
      '.log{position:fixed;right:16px;bottom:16px;width:min(380px,calc(100vw - 32px));max-height:40vh;overflow:auto;pointer-events:auto;font-weight:400;font-size:13px;padding:14px 16px;display:none;scrollbar-width:thin;scrollbar-color:var(--c5) transparent}' +
      '.log.show{display:block}.bar,.log,.cursor{z-index:1}' +
      '.log h4{margin:0 0 8px;font:500 16px/1.35 var(--tight);letter-spacing:0}' +
      '.log li{padding:5px 0;list-style:none;border-top:1px solid var(--c6)}' +
      '.log ul{padding:0;margin:0}' +
      '.cursor{position:fixed;left:0;top:0;width:22px;height:22px;pointer-events:none;transition:transform .08s linear;filter:drop-shadow(0 1px 2px rgb(0 0 0 / .35))}' +
      '.ripple{position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;box-sizing:border-box;border:3px solid oklch(69.02% .277 332.77);border-radius:50%;pointer-events:none;animation:ngtr-rip .5s ease-out forwards}' +
      '@keyframes ngtr-rip{from{transform:scale(.3);opacity:1}to{transform:scale(1.4);opacity:0}}' +
      '.hl{transition:opacity .4s}' +
      '.hl.expect{border-color:oklch(60% .17 150);background:oklch(60% .17 150 / .1)}' +
      '.key{position:fixed;pointer-events:none;padding:4px 8px;font:400 13px/1.2 var(--mono);animation:ngtr-fade 1s ease forwards}' +
      '@keyframes ngtr-fade{0%,60%{opacity:1}100%{opacity:0}}' +
      '</style>' +
      '<div class="bar surface"><span class="play"></span><b></b><span class="prog"><i></i></span><span class="time"></span><span class="cnt"></span><button class="stop gbtn">' + ICON('stop') + ' ' + T('player_stop') + '</button><button class="toggle-log gbtn">' + T('player_results') + '</button></div>' +
      '<div class="log surface"><h4></h4><ul></ul><p style="margin:8px 0 0"><button class="close gbtn">' + T('player_close') + '</button></p></div>' +
      '<svg class="cursor" viewBox="0 0 22 22"><path d="M3 2 L3 18 L7.5 14 L10.5 20.5 L13 19.3 L10 13 L16 13 Z" fill="#fff" stroke="#151417" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(host);
    ui = {
      host: host, sh: sh,
      bar: sh.querySelector('.bar'), title: sh.querySelector('.bar b'), prog: sh.querySelector('.prog i'),
      time: sh.querySelector('.time'), cnt: sh.querySelector('.cnt'), log: sh.querySelector('.log'),
      logTitle: sh.querySelector('.log h4'), list: sh.querySelector('.log ul'), cursor: sh.querySelector('.cursor')
    };
    ui.title.textContent = rec.name || 'Test';
    sh.querySelector('.stop').addEventListener('click', stop);
    sh.querySelector('.toggle-log').addEventListener('click', function () { ui.log.classList.toggle('show'); });
    sh.querySelector('.close').addEventListener('click', function () { host.remove(); send({ type: 'close' }); });
    results.forEach(renderResult);
    tick();
    return ui;
  }

  function fmt(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function renderBar() {
    if (!ui) return;
    var t = finished ? total : Math.min(total, elapsed());
    ui.prog.style.width = (total ? (100 * t) / total : 100) + '%';
    ui.time.textContent = fmt(t) + ' / ' + fmt(total);
    var c = { ok: 0, fail: 0, warn: 0 };
    results.forEach(function (r) { c[r.kind]++; });
    ui.cnt.innerHTML = '<span class="ok">' + ICON('check') + c.ok + '</span> <span class="fail">' + ICON('cross') + c.fail + '</span> <span class="warn">' + ICON('warn') + c.warn + '</span>';
    if (finished) {
      ui.bar.classList.add('done');
      if (c.fail) ui.bar.classList.add('bad');
      ui.sh.querySelector('.stop').style.display = 'none';
    }
  }

  // ---- ratón equivalente: si la ventana no mide lo mismo que al grabar, cada punto se lleva a la
  // misma posición relativa dentro de su elemento, no al mismo píxel.
  var recVp = (rec.initialState && rec.initialState.environment && rec.initialState.environment.viewport) || {};
  function resized() {
    return !!recVp.innerWidth && (Math.abs(recVp.innerWidth - innerWidth) > 1 || Math.abs(recVp.innerHeight - innerHeight) > 1);
  }

  /** ¿Tiene posición? (un clic hecho con el teclado no la tiene) */
  function hasPoint(it) { return !!it.i && (it.i.clientX != null || it.i.clientY != null); }

  /** Punto de la ventana actual que equivale al grabado en el evento `it` sobre `el`. */
  function livePoint(it, el) {
    var i = it.i || {};
    var r = nGBCR.call(el);
    var x = i.clientX || 0;
    var y = i.clientY || 0;
    if (it.bx && it.bx[2] && it.bx[3]) {
      return [r.left + (x - it.bx[0]) / it.bx[2] * r.width, r.top + (y - it.bx[1]) / it.bx[3] * r.height];
    }
    // grabaciones sin la caja del elemento: la misma distancia a su esquina o, si no cabe, su centro
    var ox = i.offsetX || 0;
    var oy = i.offsetY || 0;
    return [r.left + (ox >= 0 && ox <= r.width ? ox : r.width / 2), r.top + (oy >= 0 && oy <= r.height ? oy : r.height / 2)];
  }

  // Cursor: sigue la pista grabada, corregida entre cada pulsación y la siguiente con lo que se ha
  // desplazado el elemento de cada una (así el recorrido termina justo encima del botón).
  var cursorTrack = rec.cursor || [];
  var ci = 0;
  var cursorPos = null;
  var ANCHOR = /^(pointerdown|pointerup|mousedown|mouseup|click|dblclick|contextmenu)$/;
  var anchors = (rec.timeline || []).filter(function (it) { return it.k === 'ev' && ANCHOR.test(it.type) && hasPoint(it) && it.tg && !it.tg.x; });
  var ai = 0;
  var shift = null; // desplazamiento en la última pulsación: { t, d: [dx, dy] }

  function shiftOf(it, el) {
    var q = livePoint(it, el);
    return [q[0] - (it.i.clientX || 0), q[1] - (it.i.clientY || 0)];
  }

  function cursorAt(t, x, y) {
    if (!resized()) return [x, y];
    while (ai < anchors.length && anchors[ai].t < t) ai++;
    var next = anchors[ai];
    var found = next && core.resolve(next.tg, document);
    // sin pulsaciones de referencia: proporcional a la ventana
    var from = shift ? shift.d : [x * (innerWidth / recVp.innerWidth - 1), y * (innerHeight / recVp.innerHeight - 1)];
    if (!found || !found.el || found.el.nodeType !== 1) return [x + from[0], y + from[1]];
    var to = shiftOf(next, found.el);
    var t0 = shift ? shift.t : 0;
    var k = Math.max(0, Math.min(1, (t - t0) / Math.max(1, next.t - t0)));
    return [x + from[0] + (to[0] - from[0]) * k, y + from[1] + (to[1] - from[1]) * k];
  }
  var trackAt = null;
  function tick() {
    if (!ui) return;
    if (!finished) {
      var t = elapsed();
      while (ci < cursorTrack.length && cursorTrack[ci][0] <= t) { trackAt = cursorTrack[ci]; ci++; ui.cursor.style.transition = ''; }
      if (trackAt) { cursorPos = cursorAt(Math.max(t, trackAt[0]), trackAt[1], trackAt[2]); trackAt = resized() ? trackAt : null; }
      if (cursorPos) ui.cursor.style.transform = 'translate(' + cursorPos[0] + 'px,' + cursorPos[1] + 'px)';
      renderBar();
      nRAF(tick);
    }
  }

  function visualize(it, tgt) {
    if (!ensureUi() || tgt === window || tgt.nodeType !== 1) return;
    var type = it.type;
    var i = it.i || {};
    if (/^(pointerdown|mousedown|touchstart|click|dblclick|contextmenu)$/.test(type)) {
      var press = /^(pointerdown|mousedown|touchstart)$/.test(type);
      if (press && resized()) reveal(tgt);
      var r = nGBCR.call(tgt);
      var x = i.clientX != null ? i.clientX : r.left + r.width / 2;
      var y = i.clientY != null ? i.clientY : r.top + r.height / 2;
      if (resized() && hasPoint(it)) { var q = livePoint(it, tgt); x = q[0]; y = q[1]; shift = { t: it.t, d: shiftOf(it, tgt) }; }
      // si el elemento no está donde se grabó, se apunta a su centro
      else if (x < r.left - 2 || x > r.right + 2 || y < r.top - 2 || y > r.bottom + 2) { x = r.left + r.width / 2; y = r.top + r.height / 2; }
      cursorPos = [x, y];
      trackAt = null;
      ui.cursor.style.transition = 'none'; // al pulsar, el puntero ya está encima (sin el retardo de la animación)
      ui.cursor.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      if (type === 'pointerdown' || type === 'mousedown' || type === 'touchstart') {
        var rip = document.createElement('div');
        rip.className = 'ripple';
        rip.style.left = x + 'px';
        rip.style.top = y + 'px';
        ui.sh.appendChild(rip);
        nSetTimeout(function () { rip.remove(); }, 600);
        highlight(tgt, '');
      }
    } else if (type === 'keydown' && i.key) {
      var rk = nGBCR.call(tgt);
      var k = document.createElement('div');
      k.className = 'key surface';
      if (i.key === ' ') k.innerHTML = ICON('space'); else k.textContent = i.key;
      k.style.left = Math.min(innerWidth - 60, rk.left + Math.min(rk.width, 260) - 10) + 'px';
      k.style.top = Math.max(4, rk.top - 26) + 'px';
      ui.sh.appendChild(k);
      nSetTimeout(function () { k.remove(); }, 1000);
    }
  }

  /** En una ventana más pequeña, lo que se va a pulsar puede quedar fuera de la vista. */
  function reveal(el) {
    var r = nGBCR.call(el);
    if (r.height > innerHeight || r.width > innerWidth) return;
    if (r.bottom > innerHeight || r.top < 0 || r.right > innerWidth || r.left < 0) el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  }

  function highlight(el, cls) {
    if (!ensureUi()) return;
    var r = nGBCR.call(el);
    var hl = document.createElement('div');
    hl.className = 'hl mark ' + cls;
    hl.style.left = (r.left - 3) + 'px';
    hl.style.top = (r.top - 3) + 'px';
    hl.style.width = (r.width + 6) + 'px';
    hl.style.height = (r.height + 6) + 'px';
    ui.sh.appendChild(hl);
    nSetTimeout(function () { hl.style.opacity = '0'; }, cls === 'expect' ? 1500 : 500);
    nSetTimeout(function () { hl.remove(); }, cls === 'expect' ? 2000 : 1000);
  }

  var resultsClosed = false;
  function addResult(kind, text) {
    if (resultsClosed) return;
    var r = { kind: kind, text: text, t: elapsed() };
    results.push(r);
    renderResult(r);
    if (kind === 'fail' && ui) ui.log.classList.add('show');
  }

  function renderResult(r) {
    if (!ui) return;
    var li = document.createElement('li');
    li.className = r.kind;
    li.innerHTML = '[' + fmt(r.t) + '] ' + ICON(RESULT_ICON[r.kind] || 'dot') + ' ';
    li.appendChild(document.createTextNode(r.text));
    ui.list.appendChild(li);
    renderBar();
  }

  function showSummary() {
    if (!ensureUi()) return;
    var c = { ok: 0, fail: 0, warn: 0 };
    results.forEach(function (r) { c[r.kind]++; });
    ui.logTitle.innerHTML = ICON(c.fail ? 'cross' : 'check') + ' ';
    ui.logTitle.appendChild(document.createTextNode(c.fail ? T('player_sumFail', c.fail) : T('player_sumOk', c.ok)));
    ui.log.classList.add('show');
  }

  if (document.readyState === 'loading') nativeAdd.call(document, 'DOMContentLoaded', function () { ensureUi(); });
  else ensureUi();
  send({ type: 'start', name: rec.name });
})();
