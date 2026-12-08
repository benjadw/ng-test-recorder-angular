/*
 * ng-test-recorder · código que no es del proyecto (microfrontends, SDK, iframes…)
 * ---------------------------------------------------------------------------------
 * Mientras se graba, guarda por CDP lo que el navegador descargó y que una compilación del
 * proyecto no produce: remoteEntry.js y sus trozos, scripts de un CDN, fuentes, estilos,
 * documentos de iframes… Da igual cómo se cargue (script, import(), import maps, Native
 * Federation): se captura en la red. El test en Chrome lo sirve tal cual, sin el remoto levantado.
 */
'use strict';
const zlib = require('zlib');

const TYPES = /^(Document|Script|Stylesheet|Image|Font|Other|TextTrack|Manifest)$/;
const CODE_CT = /javascript|ecmascript|css|wasm|font|image\/|html/i;
const MAX_FILE = 25 * 1024 * 1024;
const KEEP_HEADERS = /^(content-type|access-control-allow-\w+|cross-origin-\w+-policy|content-security-policy)$/i;

class CodeRecorder {
  /** @param {{ cdp, assets: Set<string> }} o `assets`: ficheros que emite la compilación del proyecto */
  constructor(o) {
    Object.assign(this, o);
    this.files = new Map();
    this.pending = new Map();
    this.jobs = new Set();
    this.active = false;
    this.cdp.on((m) => this.onCdp(m));
  }

  async start(sessions, origin) {
    this.files.clear();
    this.pending.clear();
    this.origin = origin;
    this.active = true;
    for (const s of sessions) await this.watch(s);
  }

  async watch(sessionId) {
    if (!this.active) return;
    await this.cdp.send('Network.enable', { maxTotalBufferSize: 400 * 1024 * 1024, maxResourceBufferSize: 64 * 1024 * 1024 }, sessionId).catch(() => undefined);
    // sin caché: un 304 no trae el contenido
    await this.cdp.send('Network.setCacheDisabled', { cacheDisabled: true }, sessionId).catch(() => undefined);
  }

  async stop(sessions) {
    await Promise.all(Array.from(this.jobs));
    this.active = false;
    for (const s of sessions) {
      await this.cdp.send('Network.setCacheDisabled', { cacheDisabled: false }, s).catch(() => undefined);
      await this.cdp.send('Network.disable', {}, s).catch(() => undefined);
    }
  }

  /** ¿Lo produce la compilación del proyecto? (entonces el test usa la versión actual, no la grabada) */
  isOwn(url) {
    const u = new URL(url);
    if (u.origin !== this.origin) return false;
    const p = decodeURIComponent(u.pathname);
    for (let i = p.indexOf('/'); i >= 0; i = p.indexOf('/', i + 1)) if (this.assets.has(p.slice(i + 1))) return true;
    return false;
  }

  onCdp(m) {
    if (!this.active || !m.params) return;
    const key = m.sessionId + '|' + m.params.requestId;
    if (m.method === 'Network.responseReceived') {
      const { response: r, type, frameId } = m.params;
      if (!/^https?:/.test(r.url)) return;
      if (type === 'Document' && frameId === this.mainFrame) return;
      const ct = r.mimeType || '';
      if (!(TYPES.test(type) || (type === 'Fetch' && CODE_CT.test(ct)))) return;
      if (this.isOwn(r.url)) return;
      this.pending.set(key, { url: r.url, status: r.status, headers: r.headers, ct });
    } else if (m.method === 'Network.loadingFinished' && this.pending.has(key)) {
      const e = this.pending.get(key);
      this.pending.delete(key);
      if (m.params.encodedDataLength > MAX_FILE) return;
      const job = this.cdp.send('Network.getResponseBody', { requestId: m.params.requestId }, m.sessionId).then((b) => {
        const headers = Object.keys(e.headers).filter((k) => KEEP_HEADERS.test(k)).map((k) => [k, String(e.headers[k])]);
        if (!headers.some((h) => /^content-type$/i.test(h[0]))) headers.push(['content-type', e.ct || 'application/octet-stream']);
        this.files.set(e.url, { s: e.status, h: headers, t: b.base64Encoded ? undefined : b.body, b: b.base64Encoded ? b.body : undefined });
      }, () => undefined).finally(() => this.jobs.delete(job));
      this.jobs.add(job);
    }
  }

  /** Todo lo capturado, comprimido (va junto al test: <nombre>.rec.code.gz). */
  pack() { return zlib.gzipSync(JSON.stringify(Object.fromEntries(this.files)), { level: 9 }); }
}

module.exports = { CodeRecorder };
