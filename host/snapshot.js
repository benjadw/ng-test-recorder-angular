/*
 * ng-test-recorder · foto del estado del navegador al pulsar «Grabar»
 * --------------------------------------------------------------------
 * Lo que el grabador (en la página) no ve o no puede leer, capturado por CDP desde fuera:
 *   · cookies completas (también HttpOnly, con dominio, ruta, caducidad, SameSite…);
 *   · IndexedDB: cada base con su versión, almacenes (keyPath, autoIncrement), índices y
 *     TODOS los registros con sus claves;
 *   · Cache Storage: cada caché con sus peticiones y respuestas (estado, cabeceras, cuerpo);
 *   · service workers registrados, permisos, historial, referrer y window.name.
 * El motor de Jest lo restaura antes de arrancar la app y comprueba que quedó igual
 * (initialState.snapshot.digest) antes de reproducir nada.
 */
'use strict';
const createCore = require('../browser/shared/core.js');

const core = createCore();
const MAX_BODY = 4 * 1024 * 1024;

/** Se ejecuta en la página (mundo principal). Devuelve todo codificado en JSON. */
const PAGE_CAPTURE = `(async function () {
  var MAX_BODY = ${MAX_BODY};
  function b64(u8) { var s = ''; for (var i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  async function enc(v, depth) {
    if (depth > 60) return { $cut: 1 };
    if (v === undefined) return { $u: 1 };
    if (v === null || typeof v === 'boolean' || typeof v === 'string') return v;
    if (typeof v === 'number') return isFinite(v) ? v : { $n: String(v) };
    if (typeof v === 'bigint') return { $big: String(v) };
    if (typeof v !== 'object') return { $u: 1 };
    if (v instanceof Date) return { $d: v.getTime() };
    if (v instanceof RegExp) return { $re: [v.source, v.flags] };
    if (v instanceof ArrayBuffer) return { $ab: b64(new Uint8Array(v)) };
    if (ArrayBuffer.isView(v)) return { $ta: v.constructor.name, v: b64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) };
    if (typeof Blob !== 'undefined' && v instanceof Blob) return { $blob: v.type, file: (typeof File !== 'undefined' && v instanceof File) ? { name: v.name, lastModified: v.lastModified } : undefined, v: b64(new Uint8Array(await v.arrayBuffer())) };
    if (v instanceof Map) { var m = []; for (var e of v) m.push([await enc(e[0], depth + 1), await enc(e[1], depth + 1)]); return { $map: m }; }
    if (v instanceof Set) { var st = []; for (var x of v) st.push(await enc(x, depth + 1)); return { $set: st }; }
    if (Array.isArray(v)) { var a = []; for (var i = 0; i < v.length; i++) a.push(await enc(v[i], depth + 1)); return a; }
    var o = {}; var dollar = false;
    for (var k of Object.keys(v)) { if (k.charAt(0) === '$') dollar = true; o[k] = await enc(v[k], depth + 1); }
    return dollar ? { $obj: o } : o;
  }
  function req(r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  var out = { indexedDB: [], caches: [], serviceWorkers: [], permissions: {}, errors: [] };
  // ---- IndexedDB
  try {
    var dbs = indexedDB.databases ? await indexedDB.databases() : [];
    for (var info of dbs) {
      var db = await new Promise(function (res, rej) {
        var r = indexedDB.open(info.name);
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
        r.onblocked = function () { rej(new Error('bloqueada')); };
      });
      var d = { name: db.name, version: db.version, stores: [] };
      var names = Array.prototype.slice.call(db.objectStoreNames);
      if (names.length) {
        var tx = db.transaction(names, 'readonly');
        for (var sn of names) {
          var s = tx.objectStore(sn);
          var idx = Array.prototype.slice.call(s.indexNames).map(function (n) { var ix = s.index(n); return { name: n, keyPath: ix.keyPath, unique: ix.unique, multiEntry: ix.multiEntry }; });
          var keys = await req(s.getAllKeys());
          var vals = await req(s.getAll());
          var recs = [];
          for (var j = 0; j < vals.length; j++) recs.push([await enc(keys[j], 0), await enc(vals[j], 0)]);
          d.stores.push({ name: sn, keyPath: s.keyPath, autoIncrement: s.autoIncrement, indexes: idx, records: recs });
        }
      }
      db.close();
      out.indexedDB.push(d);
    }
  } catch (e) { out.errors.push('IndexedDB: ' + (e && e.message || e)); }
  // ---- Cache Storage
  try {
    if (self.caches) {
      for (var cn of await caches.keys()) {
        var c = await caches.open(cn);
        var entries = [];
        for (var rq of await c.keys()) {
          var rs = await c.match(rq);
          if (!rs) continue;
          var buf = new Uint8Array(await rs.clone().arrayBuffer());
          var hs = []; rs.headers.forEach(function (v, k) { hs.push([k, v]); });
          entries.push({ url: rq.url, method: rq.method, status: rs.status, statusText: rs.statusText, type: rs.type, headers: hs, body: buf.length <= MAX_BODY ? b64(buf) : null, size: buf.length });
        }
        out.caches.push({ name: cn, entries: entries });
      }
    }
  } catch (e) { out.errors.push('Cache Storage: ' + (e && e.message || e)); }
  // ---- service workers, permisos, historial
  try {
    if (navigator.serviceWorker) {
      for (var reg of await navigator.serviceWorker.getRegistrations()) {
        var w = reg.active || reg.waiting || reg.installing;
        out.serviceWorkers.push({ scope: reg.scope, scriptURL: w && w.scriptURL, state: w && w.state, controlling: !!navigator.serviceWorker.controller });
      }
    }
  } catch (e) { out.errors.push('Service workers: ' + (e && e.message || e)); }
  try {
    if (typeof Notification !== 'undefined') out.permissions.notifications = Notification.permission;
    if (navigator.permissions) {
      for (var p of ['geolocation', 'notifications', 'camera', 'microphone', 'clipboard-read', 'clipboard-write', 'persistent-storage']) {
        try { out.permissions[p] = (await navigator.permissions.query({ name: p })).state; } catch (e) { /* no soportado */ }
      }
    }
  } catch (e) { /* noop */ }
  out.history = { length: history.length, state: await enc(history.state, 0) };
  out.referrer = document.referrer;
  out.windowName = window.name;
  out.devicePixelRatio = window.devicePixelRatio;
  out.colorScheme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  out.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return JSON.stringify(out);
})()`;

/**
 * Se ejecuta en la página (con IndexedDB y Cache Storage del origen ya vacíos): recrea cada base
 * con su versión, almacenes, índices y registros, y cada caché con sus respuestas. Lo usa el
 * reproductor del navegador para empezar con el mismo estado que al grabar.
 */
function pageRestore(snap) {
  return `(async function (snap) {
  function bytes(b64) { var s = atob(b64), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function dec(v) {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(dec);
    if (v.$u) return undefined;
    if (v.$n !== undefined) return Number(v.$n);
    if (v.$big !== undefined) return BigInt(v.$big);
    if (v.$d !== undefined) return new Date(v.$d);
    if (v.$re) return new RegExp(v.$re[0], v.$re[1]);
    if (v.$ab !== undefined) return bytes(v.$ab).buffer;
    if (v.$ta) { var C = self[v.$ta] || Uint8Array; var b = bytes(v.v); return new C(b.buffer, 0, b.byteLength / (C.BYTES_PER_ELEMENT || 1)); }
    if (v.$blob !== undefined) return v.file ? new File([bytes(v.v)], v.file.name, { type: v.$blob, lastModified: v.file.lastModified }) : new Blob([bytes(v.v)], { type: v.$blob });
    if (v.$map) return new Map(v.$map.map(function (e) { return [dec(e[0]), dec(e[1])]; }));
    if (v.$set) return new Set(v.$set.map(dec));
    var src = v.$obj || v, o = {};
    for (var k of Object.keys(src)) o[k] = dec(src[k]);
    return o;
  }
  var out = { dbs: 0, records: 0, caches: 0, errors: [] };
  for (var d of snap.indexedDB || []) {
    try {
      await new Promise(function (res, rej) {
        var r = indexedDB.open(d.name, d.version);
        r.onupgradeneeded = function () {
          var db = r.result;
          for (var s of d.stores) {
            var st = db.createObjectStore(s.name, { keyPath: s.keyPath == null ? undefined : s.keyPath, autoIncrement: !!s.autoIncrement });
            for (var ix of s.indexes || []) st.createIndex(ix.name, ix.keyPath, { unique: !!ix.unique, multiEntry: !!ix.multiEntry });
            for (var rec of s.records) { if (s.keyPath == null) st.put(dec(rec[1]), dec(rec[0])); else st.put(dec(rec[1])); out.records++; }
          }
        };
        r.onsuccess = function () { r.result.close(); out.dbs++; res(); };
        r.onerror = function () { rej(r.error); };
        r.onblocked = function () { rej(new Error('la base está abierta en otra pestaña')); };
      });
    } catch (e) { out.errors.push('IndexedDB «' + d.name + '»: ' + (e && e.message || e)); }
  }
  for (var c of snap.caches || []) {
    try {
      var cache = await caches.open(c.name);
      out.caches++;
      for (var e of c.entries) {
        if (e.body == null || e.method !== 'GET') continue;
        var noBody = e.status === 204 || e.status === 304 || e.status < 200;
        await cache.put(new Request(e.url), new Response(noBody ? null : bytes(e.body), { status: e.status >= 200 && e.status <= 599 ? e.status : 200, statusText: e.statusText || '', headers: e.headers || [] }));
      }
    } catch (e2) { out.errors.push('Cache Storage «' + c.name + '»: ' + (e2 && e2.message || e2)); }
  }
  return JSON.stringify(out);
})(${JSON.stringify(snap)})`;
}

/** Resumen comparable (el motor de Jest calcula lo mismo tras restaurar). */
function digest(snap) {
  const d = { indexedDB: {}, caches: {} };
  for (const db of snap.indexedDB || []) {
    for (const s of db.stores) d.indexedDB[`${db.name}/${s.name}`] = { n: s.records.length, h: core.hash(JSON.stringify(s.records)) };
  }
  for (const c of snap.caches || []) d.caches[c.name] = c.entries.map((e) => e.method + ' ' + e.url).sort();
  d.cookies = (snap.cookies || []).filter((c) => !c.httpOnly).map((c) => c.name).sort();
  return d;
}

/**
 * Toma la foto. `evalMain(expr)` evalúa en el mundo principal del frame superior;
 * `cdp`/`url` para las cookies (todas, también HttpOnly).
 */
async function takeSnapshot({ cdp, sessionId, evalMain, url, log }) {
  const t0 = Date.now();
  let snap = {};
  try { snap = JSON.parse(await evalMain(PAGE_CAPTURE)); } catch (e) { snap = { errors: ['página: ' + (e && e.message || e)] }; }
  try {
    const r = await cdp.send('Network.getCookies', { urls: [url] }, sessionId);
    snap.cookies = (r.cookies || []).map((c) => ({
      name: c.name, value: c.value, domain: c.domain, path: c.path, expires: c.expires, httpOnly: c.httpOnly,
      secure: c.secure, sameSite: c.sameSite, session: c.session
    }));
  } catch (e) { (snap.errors = snap.errors || []).push('cookies: ' + (e && e.message || e)); }
  snap.takenAt = new Date().toISOString();
  snap.digest = digest(snap);
  const n = (snap.indexedDB || []).reduce((a, db) => a + db.stores.reduce((b, s) => b + s.records.length, 0), 0);
  if (log) log(`Foto del estado: ${(snap.cookies || []).length} cookies, ${(snap.indexedDB || []).length} bases IndexedDB (${n} registros), ${(snap.caches || []).length} cachés, ${(snap.serviceWorkers || []).length} service workers (${Date.now() - t0} ms)`);
  return snap;
}

/** Avisos para el panel a partir de la foto. */
function snapshotWarnings(snap) {
  const w = [];
  for (const sw of snap.serviceWorkers || []) {
    w.push(`Hay un service worker registrado (${sw.scope}). Jest no lo ejecuta: si intercepta peticiones, el test verá las respuestas grabadas, no las suyas.`);
  }
  for (const e of snap.errors || []) w.push(`No se pudo capturar parte del estado: ${e}`);
  for (const c of snap.caches || []) for (const e of c.entries) if (e.body == null) w.push(`La respuesta en caché ${e.url} (${e.size} bytes) es demasiado grande y no se guarda.`);
  return w;
}

module.exports = { takeSnapshot, digest, snapshotWarnings, pageRestore, PAGE_CAPTURE };
