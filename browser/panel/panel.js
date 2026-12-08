/*
 * ng-test-recorder · panel
 * Se monta dentro de un Shadow DOM propio en la página (lo hace bridge.js):
 * estilos aislados y sus eventos no llegan a la app. Renderiza cada fase del
 * flujo y habla con el service worker. Los textos salen de _locales (chrome.i18n).
 */
(function () {
  'use strict';

  /** Texto traducido; {0}, {1}… se sustituyen por los argumentos. */
  function T(key) {
    let s = chrome.i18n.getMessage(key) || key;
    for (let i = 1; i < arguments.length; i++) s = s.split('{' + (i - 1) + '}').join(arguments[i]);
    return s;
  }

  const MARKUP = () => `
  <div class="wrap" lang="${chrome.i18n.getUILanguage()}">
  <main id="card" class="card">
    <header class="head">
      <div class="brand">
        <svg class="logo" viewBox="0 0 48 48" aria-hidden="true">
          <defs><linearGradient id="ngtr-logo" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ff4f1f"/><stop offset=".5" stop-color="#f637e3"/><stop offset="1" stop-color="#8514f5"/></linearGradient></defs>
          <path d="M24 4 L41 10 L38 36 L24 44 L10 36 L7 10 Z" fill="url(#ngtr-logo)"/>
          <path d="M16 25 l6 6 l11 -13" class="logo-check"/>
        </svg>
        <h1>ng test recorder</h1>
      </div>
      <button id="close" class="icon-btn" type="button" title="${T('panel_close')}" aria-label="${T('panel_close')}">
        <svg viewBox="0 0 20 20"><path d="M4 4.5 L16 15.5 M15.5 4 L4.5 16"/></svg>
      </button>
    </header>
    <ol class="steps" id="steps" aria-label="${T('steps_aria')}">
      <li data-step="setup"><span class="num">1</span>${T('step_setup')}</li>
      <li data-step="recording"><span class="num">2</span>${T('step_record')}</li>
      <li data-step="result"><span class="num">3</span>${T('step_result')}</li>
      <li data-step="done"><span class="num">4</span>${T('step_done')}</li>
    </ol>
    <section id="view" aria-live="polite"></section>
  </main>
  </div>`;

  /** Monta el panel en `root` (ShadowRoot o elemento). Devuelve una función para desmontarlo. */
  function mount(root, tabId) {
  // (un ShadowRoot no tiene insertAdjacentHTML)
  const holder = document.createElement('div');
  holder.innerHTML = MARKUP();
  const wrap = holder.querySelector('.wrap');
  root.appendChild(wrap);
  const $ = (sel, r) => (r || root).querySelector(sel);
  const $$ = (sel, r) => Array.from((r || root).querySelectorAll(sel));
  const view = $('#view');
  const card = $('#card');

  let state = null;
  let probe = null;
  let json = null;
  let busy = false;
  const local = { name: '', description: '', prop: null, matcher: 'equals', path: null, expanded: new Set(['[]']), pickId: null, needPerm: false };

  /** Icono propio (shared/icons.js) como <svg> en línea. */
  const I = (name, opts) => (window.__ngtrIcons ? window.__ngtrIcons.icon(name, opts) : '');

  const api = (type, extra) => chrome.runtime.sendMessage(Object.assign({ type, tabId }, extra || {}));

  // Las grabaciones viajan por trozos: un mensaje de chrome.runtime no puede pasar de 64 MB
  // (y uno grande bloquea el navegador mientras se copia). Ver CHUNK en background.js.
  const CHUNK = 4 * 1024 * 1024;
  async function upload(text) {
    const id = 'u' + Date.now() + Math.random().toString(36).slice(2);
    const n = Math.max(1, Math.ceil(text.length / CHUNK));
    for (let i = 0; i < n; i++) {
      const r = await api('blob:put', { id, i, n, data: text.slice(i * CHUNK, (i + 1) * CHUNK) });
      if (!r || r.error) throw new Error((r && r.error) || 'blob:put');
    }
    return id;
  }
  async function downloadJson() {
    const head = await api('panel:json');
    if (!head || !head.n) return null;
    const parts = [];
    for (let i = 0; i < head.n; i++) {
      const r = await api('panel:jsonChunk', { i });
      if (!r || typeof r.data !== 'string') return null;
      parts.push(r.data);
    }
    return parts.join('');
  }

  // ---------------------------------------------------------------- utilidades
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function short(v, n) {
    const s = JSON.stringify(v);
    if (s === undefined) return 'undefined';
    return s.length > (n || 90) ? s.slice(0, n || 90) + '…' : s;
  }

  function fmtMs(ms) {
    if (ms == null) return '—';
    return ms < 1000 ? Math.round(ms) + ' ms' : (ms / 1000).toFixed(1) + ' s';
  }

  function fmtBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
    return (n / 1024 / 1024).toFixed(1) + ' MB';
  }

  function slug(s) {
    return String(s || 'test').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'test';
  }

  /** Los iframes de otro origen no pueden usar confirm(): se confirma con un segundo clic. */
  function confirmClick(btn, question, action) {
    let armed = false;
    let timer = null;
    const label = btn.querySelector('b, span:not(.dot)') || btn;
    const original = label.innerHTML;
    btn.addEventListener('click', () => {
      if (!question || armed) { clearTimeout(timer); action(); return; }
      armed = true;
      label.textContent = question;
      timer = setTimeout(() => { armed = false; label.innerHTML = original; }, 3500);
    });
  }

  /** Avisos plegados: solo se ve el título con el número. */
  function warningsBox(title, list) {
    if (!list.length) return '';
    return `<details class="warn-box"><summary>${I('warn')} ${title} <span class="count">${list.length}</span></summary>
      <ul class="warnings">${list.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></details>`;
  }


  function toast(msg) {
    let t = $('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; wrap.appendChild(t); }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove('show'), 1800);
  }

  /** Errores que devuelve el service worker: algunos son códigos que se explican aquí. */
  function errorText(r) {
    if (r.error === 'origin') return T('err_openFirst', r.origin);
    return r.error;
  }

  function getAtPath(tree, path) {
    let cur = tree;
    for (const k of path) {
      if (cur == null || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, k)) return { found: false };
      cur = cur[k];
    }
    return { found: true, value: cur };
  }

  function pathLabel(path) {
    let s = '';
    for (const k of path) {
      if (k === '$signal') s += '()';
      else if (k === '$control' || k === '$subject') continue;
      else if (typeof k === 'number') s += `[${k}]`;
      else s += (s ? '.' : '') + k;
    }
    return s || T('path_whole');
  }

  /** Nombre de una propiedad de elemento (el grabador solo manda la clave). */
  function propLabel(k) {
    if (k.indexOf('attr:') === 0) return T('prop_attr', k.slice(5));
    const key = 'prop_' + k;
    const s = chrome.i18n.getMessage(key);
    return s || k;
  }

  // ---------------------------------------------------------------- pasos
  function updateSteps(phase) {
    const order = ['setup', 'recording', 'result', 'done'];
    const current = phase === 'choose' || phase === 'diag' || phase === 'diagResult' ? 'result' : phase;
    const idx = order.indexOf(current);
    $$('#steps li').forEach((li, i) => {
      li.classList.toggle('done', i < idx);
      li.classList.toggle('current', i === idx);
    });
    card.classList.toggle('recording', phase === 'recording');
  }

  // ---------------------------------------------------------------- render
  function render() {
    if (!state) { view.innerHTML = `<p><span class="spinner"></span> ${T('loading')}</p>`; return; }
    updateSteps(state.phase);
    const r = {
      setup: renderSetup,
      recording: renderRecording,
      result: renderResult,
      choose: renderChoose,
      diag: renderDiag,
      diagResult: renderDiagResult,
      done: renderDone
    }[state.phase] || renderSetup;
    r();
  }

  // ---- permiso de acceso a los sitios (se pide al grabar o reproducir)
  function permBox() {
    if (!local.needPerm) return '';
    return `<div class="box perm"><span class="icon">${I('key')}</span><div>
      ${T('perm_text')}
      <div class="row"><button id="grant" class="btn small"><span>${T('perm_button')}</span></button></div>
    </div></div>`;
  }

  function bindPerm() {
    const g = $('#grant');
    if (g) g.addEventListener('click', () => api('panel:grant'));
  }

  // ---- 1. preparar
  /** Aviso visible solo si algo no va bien (o vacío mientras se comprueba). */
  function detectBox() {
    if (probe === null) return '';
    const ng = probe.find((f) => f.angular);
    if (!ng) {
      return `<div class="box detect bad"><span class="icon">${I('cross')}</span><div>
        ${T('detect_none')}<br>
        <small>${T('detect_noneHint')}</small></div></div>`;
    }
    const where = ng.top ? T('detect_whereTop') : T('detect_whereIframe');
    if (!ng.devMode) {
      return `<div class="box detect bad"><span class="icon">!</span><div>
        ${T('detect_noDev', esc(ng.ngVersion), where)}<br>
        <small>${T('detect_noDevHint')}</small></div></div>`;
    }
    return '';
  }

  /**
   * Filtro opcional por etiqueta para los selectores («app-user», «mfe-*», «*-card, li»): solo se
   * resaltan y se pueden elegir los que coinciden. Se recuerda entre sesiones.
   */
  /** Campo del filtro (en Herramientas): su etiqueta es el título de la sección (`labelId`). */
  function tagFilterField(seed, labelId) {
    return `<div class="tag-filter"><span class="input-wrap"><input id="tag-filter-${seed}" class="tag-filter-input" type="text" spellcheck="false" autocomplete="off"
        aria-labelledby="${labelId}" placeholder="${esc(T('pick_filterPh'))}" value="${esc(local.tagFilter || '')}"></span></div>`;
  }
  /** Recordatorio discreto, solo si hay un filtro puesto (el campo está plegado en Herramientas). */
  function activeFilterNote() {
    const v = String(local.tagFilter || '').trim();
    return v ? `<p class="filter-note muted">${I('search')} ${T('pick_filterOn')} <code>${esc(v)}</code></p>` : '';
  }
  function bindTagFilter() {
    $$('.tag-filter-input').forEach((i) => i.addEventListener('input', () => {
      local.tagFilter = i.value;
      try { chrome.storage.local.set({ 'ngtr.tagFilter': i.value }); } catch (e) { /* noop */ }
    }));
    // al salir del campo se redibuja: así aparece (o desaparece) la nota del filtro activo
    $$('.tag-filter-input').forEach((i) => i.addEventListener('change', () => render()));
  }

  /** ¿Qué se graba? Un componente (test aislado) o toda la app. Se recuerda entre sesiones. */
  function scopeNow() {
    if (state.target) return 'cmp';
    return local.scope || 'cmp';
  }

  function scopeBox() {
    const sc = scopeNow();
    const t = state.target;
    const opt = (key, icon, title, hint) => `
      <button class="seg-btn${sc === key ? ' on' : ''}" type="button" data-scope="${key}" aria-pressed="${sc === key}">
        <span class="seg-ico">${icon}</span><b>${title}</b><small>${hint}</small>
      </button>`;
    let detail = '';
    if (sc === 'cmp') {
      detail = t
        ? `<div class="cm-target"><span class="cm-chip">${I('puzzle')} <b>${esc(t.name)}</b> <code>&lt;${esc(t.tag)}&gt;</code></span>
            <button id="cm-change" class="btn small" type="button"><span>${T('cm_change')}</span></button>
            <small class="muted">${T('cm_hint')}</small></div>${activeFilterNote()}`
        : `<button id="cm-pick" class="btn small cm-pick" type="button"><span>${I('target')} ${T('cm_pickNow')}</span></button>${activeFilterNote()}`;
    }
    return `<div class="scope">
      <span class="scope-label">${T('setup_scope')}</span>
      <div class="seg" role="group">
        ${opt('cmp', I('puzzle'), T('scope_cmp'), T('scope_cmpHint'))}
        ${opt('app', I('globe'), T('scope_app'), T('scope_appHint'))}
      </div>
      ${detail}
    </div>`;
  }

  function cmLine() {
    const t = state.target;
    return t ? `<p class="cm-line">${I('puzzle')} ${T('cm_mode', `<b>${esc(t.name)}</b>`)}</p>` : '';
  }

  function setScope(sc) {
    local.scope = sc;
    try { chrome.storage.local.set({ 'ngtr.scope': sc }); } catch (e) { /* noop */ }
  }

  function bindScope() {
    $$('[data-scope]').forEach((b) => b.addEventListener('click', () => {
      const sc = b.getAttribute('data-scope');
      setScope(sc);
      if (sc === 'app') {
        if (state.target) api('panel:clearTarget'); else render();
      } else if (!state.target) {
        api('panel:pickTarget', { filter: local.tagFilter || '' });
      } else render();
    }));
    bindTagFilter();
    const pick = $('#cm-pick');
    if (pick) pick.addEventListener('click', () => api('panel:pickTarget', { filter: local.tagFilter || '' }));
    const change = $('#cm-change');
    if (change) change.addEventListener('click', () => api('panel:pickTarget', { filter: local.tagFilter || '' }));
  }

  /** Herramientas (plegadas): reproducir un test guardado, diagnóstico e información detallada. */
  function toolsBox() {
    const ng = probe && probe.find((f) => f.angular && f.devMode);
    const detect = probe === null
      ? `<div class="detect"><span class="spinner"></span><div>${T('detect_searching')}</div></div>`
      : ng
        ? `<div class="detect ok"><span class="icon">${I('check')}</span><div>
            ${T('detect_ok', esc(ng.ngVersion), ng.top ? T('detect_whereTop') : T('detect_whereIframe'))}<br>
            <small>${T('detect_okDetail', ng.zone ? T('detect_zoneYes') : T('detect_zoneNo'))}</small></div></div>`
        : '';
    const open = local.toolsOpen || !!local.play;
    return `<details class="tools"${open ? ' open' : ''}>
      <summary><span class="tools-title">${I('tools')} ${T('tools_summary')}</span></summary>
      <section class="tool">
        <h3>${I('play')} ${T('play_title')}</h3>
        <p class="muted tool-text">${T('play_text')}</p>
        <label class="btn small file"><span>${I('folder')} ${T('play_load')}</span><input type="file" id="playfile" accept=".json,application/json" hidden></label>
        ${playCard()}
      </section>
      <section class="tool">
        <h3>${I('stethoscope')} ${T('diag_heading')}</h3>
        <p class="muted tool-text">${T('diag_short')}</p>
        <button id="diag" class="btn small" type="button"><span>${T('diag_run')}</span></button>
      </section>
      <section class="tool">
        <h3 id="tag-filter-title">${I('search')} ${T('pick_filterTitle')}</h3>
        <p class="muted tool-text">${T('pick_filterText')}</p>
        ${tagFilterField(26, 'tag-filter-title')}
      </section>
      <section class="tool">
        <h3>${I('info')} ${T('info_summary')}</h3>
        ${detect}
        <div class="note"><span class="icon">${I('reload')}</span><span>${T('info_record')}</span></div>
      </section>
    </details>`;
  }

  function renderSetup() {
    const err = state.error ? `<p class="error">${I('warn')} ${esc(state.error)}</p>` : '';
    const needTarget = scopeNow() === 'cmp' && !state.target;
    const hint = () => (!local.name.trim() ? T('setup_hintName') : needTarget ? T('setup_hintPick') : T('setup_hintStop'));
    view.innerHTML = `
      <p class="lead">${T('setup_lead')}</p>
      ${err}
      ${permBox()}
      ${detectBox()}
      <label class="field"><span>${T('setup_name')}</span>
        <span class="input-wrap"><input id="name" maxlength="120" placeholder="${esc(T('setup_namePh'))}" value="${esc(local.name)}" autocomplete="off"></span>
      </label>
      <label class="field"><span>${T('setup_desc')} <small>${T('setup_optional')}</small></span>
        <span class="input-wrap"><textarea id="desc" rows="2" placeholder="${esc(T('setup_descPh'))}">${esc(local.description)}</textarea></span>
      </label>
      ${scopeBox()}
      <div class="row rec-row">
        <button id="rec" class="btn primary rec" ${local.name.trim() && !needTarget ? '' : 'disabled'}><span class="dot"></span><b>${T('setup_record')}</b></button>
        <span class="hint" id="hint">${I('arrowLeft')} ${hint()}</span>
      </div>
      ${toolsBox()}`;
    bindPlay();
    bindPerm();
    bindScope();
    const tools = $('details.tools');
    tools.addEventListener('toggle', () => { local.toolsOpen = tools.open; });
    const name = $('#name');
    const desc = $('#desc');
    const rec = $('#rec');
    name.addEventListener('input', () => {
      local.name = name.value;
      saveDraft();
      rec.disabled = !local.name.trim() || needTarget;
      $('#hint').innerHTML = I('arrowLeft') + ' ' + esc(hint());
    });
    desc.addEventListener('input', () => { local.description = desc.value; saveDraft(); });
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !rec.disabled) rec.click(); });
    rec.addEventListener('click', async () => {
      rec.disabled = true;
      rec.querySelector('b').textContent = T('setup_reloading');
      const r = await api('panel:start', { name: local.name.trim(), description: local.description.trim() });
      if (r && r.error) {
        rec.disabled = false;
        rec.querySelector('b').textContent = T('setup_record');
        if (r.error === 'permission') { local.needPerm = true; render(); } else toast(errorText(r));
      }
    });
    $('#diag').addEventListener('click', async () => {
      const r = await api('panel:start', { name: T('diag_name'), description: '', diag: true });
      if (r && r.error) {
        if (r.error === 'permission') { local.needPerm = true; render(); } else toast(errorText(r));
      }
    });
    if (!local.name) setTimeout(() => name.focus(), 50);
  }

  // ---- diagnóstico del modo componente
  function renderDiag() {
    const err = state.error ? `<p class="error">${I('warn')} ${esc(state.error)}</p>` : '';
    view.innerHTML = `
      <h2>${I('stethoscope')} ${T('diag_title')}</h2>
      <p>${T('diag_text')}</p>
      ${err}
      <div class="row">
        <button id="diag-pick" class="btn primary"><b>${T('diag_pick')}</b></button>
        <span class="spacer"></span>
        <button id="diag-cancel" class="btn ghost">${T('choose_cancel')}</button>
      </div>`;
    $('#diag-pick').addEventListener('click', () => api('panel:pick', { kind: 'component', filter: local.tagFilter || '' }));
    $('#diag-cancel').addEventListener('click', () => api('panel:reset'));
  }

  /** Líneas del informe: [nivel, texto] con nivel ok | warn | bad | info. */
  function diagLines(rep) {
    const L = [];
    if (!rep) return [['bad', T('diag_noReport')]];
    if (!rep.devMode) return [['bad', T('diag_noDev')]];
    L.push(['ok', T('diag_ng', rep.ngVersion || '?')]);
    const d = rep.defs;
    L.push([d.cmp ? 'ok' : 'bad', T('diag_defs', d.cmp, d.prov, d.dir, d.pipe, d.mod)]);
    if (rep.missed.count) L.push(['warn', T('diag_missed', rep.missed.count, rep.missed.names.slice(0, 6).join(', '))]);
    else L.push(['ok', T('diag_missedNone')]);
    const c = rep.comp;
    if (!c) { L.push(['bad', T('diag_noComp')]); return L; }
    L.push(['info', T('diag_comp', c.name, c.tag) + ' · ' + (c.standalone ? T('diag_standalone') : T('diag_module'))]);
    if (!c.trapped) L.push(['bad', T('diag_compMissed')]);
    L.push(['info', T('diag_io', c.inputs.join(', ') || '—', c.outputs.join(', ') || '—')]);
    L.push(['info', c.tokens.length ? T('diag_tokens', c.tokens.map((t) => t.token).join(', ')) : T('diag_tokensNone')]);
    c.services.forEach((sv) => L.push([sv.trapped ? 'ok' : 'warn', sv.trapped ? T('diag_svcOk', sv.cls, sv.field) : T('diag_svcProxy', sv.cls, sv.field)]));
    const known = c.services.map((sv) => sv.cls);
    c.tokens.filter((t) => known.indexOf(t.token) < 0).forEach((t) => L.push(['info', T('diag_token', t.token)]));
    if (c.children.length) {
      L.push(['info', T('diag_children', c.children.map((k) => k.name).join(', '))]);
      const lost = c.children.filter((k) => !k.trapped).map((k) => k.name);
      if (lost.length) L.push(['warn', T('diag_childrenMissed', lost.join(', '))]);
    }
    if (c.webComponents.length) L.push(['warn', T('diag_wc', c.webComponents.join(', '))]);
    if (c.iframes) L.push(['warn', T('diag_iframes', c.iframes)]);
    if (c.projection) L.push(['warn', T('diag_projection')]);
    return L;
  }

  function renderDiagResult() {
    const rep = state.diagReport;
    const lines = diagLines(rep);
    const worst = lines.some((l) => l[0] === 'bad') ? 'bad' : lines.some((l) => l[0] === 'warn') ? 'warn' : 'ok';
    const icon = { ok: I('check'), warn: I('warn'), bad: I('cross'), info: I('dot') };
    // en el texto que se copia al portapapeles van marcas de texto
    const mark = { ok: '✓', warn: '!', bad: '✗', info: '·' };
    const err = state.error ? `<p class="error">${I('warn')} ${esc(state.error)}</p>` : '';
    view.innerHTML = `
      <h2>${I('stethoscope')} ${T('diag_reportTitle')}</h2>
      ${err}
      <p class="diag-verdict ${worst}"><b>${{ ok: T('diag_verdict_ok'), warn: T('diag_verdict_warn'), bad: T('diag_verdict_bad', I('cross')) }[worst]}</b></p>
      <ul class="diag">${lines.map((l) => `<li class="${l[0]}"><span class="icon">${icon[l[0]]}</span><span>${esc(l[1])}</span></li>`).join('')}</ul>
      <div class="row">
        <button id="diag-copy" class="btn primary"><b>${T('diag_copy')}</b></button>
        <button id="diag-again" class="btn small"><span>${T('choose_other')}</span></button>
        <span class="spacer"></span>
        <button id="diag-done" class="btn ghost">${T('diag_done')}</button>
      </div>`;
    $('#diag-copy').addEventListener('click', async () => {
      const text = lines.map((l) => mark[l[0]] + ' ' + l[1]).join('\n') + '\n\n' + JSON.stringify(rep, null, 2);
      try { await navigator.clipboard.writeText(text); } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;left:-9999px';
        wrap.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      toast(T('diag_copied'));
    });
    $('#diag-again').addEventListener('click', () => api('panel:pick', { kind: 'component', filter: local.tagFilter || '' }));
    $('#diag-done').addEventListener('click', () => api('panel:reset'));
  }

  // ---- reproductor: cargar un test guardado
  function playCard() {
    const p = local.play;
    if (!p) return '';
    if (p.error) return `<p class="error">${I('warn')} ${esc(p.error)}</p>`;
    const m = p.meta;
    const sameOrigin = m.origin === location.origin;
    return `
      <div class="box play-card">
        <b>${esc(m.name)}</b>${m.description ? `<br><small>${esc(m.description)}</small>` : ''}
        <p class="muted" style="font-size:12.5px;margin:4px 0">${T('play_meta', fmtMs(m.end), m.events, m.requests, m.checks, m.version)}</p>
        ${sameOrigin
          ? `<div class="row">
              <button id="play" class="btn primary"><b>${I('play')} ${T('play_here')}</b></button>
            </div>`
          : `<p class="error" style="font-size:13px">${T('play_otherOrigin', `<code>${esc(m.origin)}</code>`, `<code>${esc(location.origin)}</code>`)}</p>
             <button id="goto" class="btn small"><span>${T('play_open', esc(m.origin))}</span></button>
             <small class="muted">${T('play_thenReopen')}</small>`}
      </div>`;
  }

  function bindPlay() {
    const input = $('#playfile');
    if (input) {
      input.addEventListener('change', () => {
        const f = input.files && input.files[0];
        if (!f) return;
        const fr = new FileReader();
        fr.onload = () => {
          const text = String(fr.result);
          try {
            const rec = JSON.parse(text);
            if (!rec || rec.format !== 'ng-test-recorder') throw new Error(T('play_notRecording'));
            local.play = {
              json: text,
              meta: {
                name: rec.name || f.name, description: rec.description || '', end: rec.end, version: rec.version,
                events: (rec.timeline || []).length, requests: (rec.network || []).length, checks: (rec.expectations || []).length,
                origin: rec.app && rec.app.origin, url: rec.app && rec.app.url
              }
            };
          } catch (e) {
            local.play = { error: `${f.name}: ${e.message}` };
          }
          render();
        };
        fr.readAsText(f);
      });
    }
    const play = $('#play');
    if (play) {
      play.addEventListener('click', async () => {
        play.disabled = true;
        play.querySelector('b').textContent = T('play_preparing');
        let r;
        try { r = await api('panel:play', { upload: await upload(local.play.json) }); } catch (e) { r = { error: String(e && e.message || e) }; }
        if (r && r.error) {
          play.disabled = false;
          play.querySelector('b').innerHTML = I('play') + ' ' + esc(T('play_here'));
          if (r.error === 'permission') { local.needPerm = true; render(); } else toast(errorText(r));
        } else {
          local.play = null;
        }
      });
    }
    const go = $('#goto');
    if (go) go.addEventListener('click', () => api('panel:navigate', { url: local.play.meta.url }));
  }

  // ---- 2. grabando (normalmente el panel está oculto)
  function renderRecording() {
    view.innerHTML = `
      <h2>${T('rec_title')}</h2>
      <p>${T('rec_text')}</p>
      <div class="note"><span class="icon">${I('stop')}</span><span>${T('rec_stop')}</span></div>`;
  }

  // ---- 3. resultado
  function renderResult() {
    const s = state.summary || {};
    const exps = state.expectations || [];
    const warnings = (s.warnings || []).slice();
    if (s.foreignEvents) warnings.push(T('result_foreign', s.foreignEvents));
    const err = state.error ? `<p class="error">${I('warn')} ${esc(state.error)}</p>` : '';
    view.innerHTML = `
      <h2>${T('result_title')}</h2>
      ${cmLine()}
      <p class="muted">${T('result_meta', fmtMs(s.duration), (s.counts && s.counts.timeline) || 0, (s.counts && s.counts.network) || 0)}</p>
      ${err}
      <div class="choices">
        <button class="choice" data-kind="element">
          <span class="glyph">${I('code')}</span><b>${T('result_element')}</b><small>${T('result_elementHint')}</small>
        </button>
        <button class="choice" data-kind="component" ${s.devMode === false ? `disabled title="${esc(T('result_needsDev'))}"` : ''}>
          <span class="glyph">${I('braces')}</span><b>${T('result_component')}</b><small>${T('result_componentHint')}</small>
        </button>
      </div>
      ${activeFilterNote()}
      <h3>${T('result_checks', exps.length)}</h3>
      <ul class="exps">
        ${exps.length ? exps.map((e, i) => `
          <li><span class="check">${I('check')}</span><details class="what"><summary>${esc(e.label)}${e.remote ? ` <span class="exp-remote" role="img" title="${esc(T('exp_remoteOnly', e.remote.remote))}" aria-label="${esc(T('exp_remoteOnly', e.remote.remote))}">${I('puzzle')}</span>` : ''}</summary>
            <div class="exp-val"><small>${e.matcher === 'contains' ? T('match_contains') : T('match_equals')}</small><code title="${esc(short(e.expected, 2000))}">${esc(short(e.expected, 2000))}</code></div></details>
            <button class="icon-btn" data-remove="${i}" title="${esc(T('result_remove'))}"><svg viewBox="0 0 20 20"><path d="M5 5 L15 15 M15 5 L5 15"/></svg></button></li>`).join('')
          : `<li class="empty">${T('result_none')}</li>`}
      </ul>
      <div class="row">
        <button id="gen" class="btn primary" ${busy ? 'disabled' : ''}><b>${busy ? `<span class="spinner"></span> ${T('result_generating')}` : `${T('result_generate')} ${I('arrowRight')}`}</b></button>
        <span class="spacer"></span>
        <button id="discard" class="btn ghost">${T('result_discard')}</button>
      </div>
      ${warningsBox(T('result_warnings'), warnings)}`;
    $$('.choice').forEach((b) => b.addEventListener('click', () => {
      local.prop = null;
      local.path = null;
      local.matcher = 'equals';
      local.expanded = new Set(['[]']);
      api('panel:pick', { kind: b.getAttribute('data-kind'), filter: local.tagFilter || '' });
    }));
    $$('[data-remove]').forEach((b) => b.addEventListener('click', () => api('panel:removeExpectation', { index: Number(b.getAttribute('data-remove')) })));
    confirmClick($('#gen'), exps.length ? null : T('result_confirmNoChecks'), async () => {
      busy = true;
      render();
      const r = await api('panel:finalize');
      busy = false;
      if (r && r.error) { toast(errorText(r)); render(); }
    });
    confirmClick($('#discard'), T('confirm_again'), () => api('panel:reset'));
  }

  // ---- 3b. elegir propiedad
  function renderChoose() {
    const pick = state.pick;
    if (!pick) { renderResult(); return; }
    const pickId = pick.kind + ':' + pick.t;
    if (local.pickId !== pickId) {
      local.pickId = pickId;
      local.prop = pick.kind === 'element' ? 'text' : null;
      local.path = null;
      local.matcher = 'equals';
      local.expanded = new Set(['[]']);
    }
    if (pick.kind === 'element') renderChooseElement(pick);
    else renderChooseComponent(pick);
  }

  function matcherBlock(value) {
    const canContain = typeof value === 'string';
    if (!canContain && local.matcher === 'contains') local.matcher = 'equals';
    return `<div class="matchers">
      <label><input type="radio" name="m" value="equals" ${local.matcher === 'equals' ? 'checked' : ''}> ${T('match_equals')}</label>
      ${canContain ? `<label><input type="radio" name="m" value="contains" ${local.matcher === 'contains' ? 'checked' : ''}> ${T('match_contains')}</label>` : ''}
    </div>`;
  }

  function bindMatchers(onChange) {
    $$('input[name=m]').forEach((r) => r.addEventListener('change', () => { local.matcher = r.value; if (onChange) onChange(); }));
  }

  function footer(canAdd) {
    return `<div class="row">
      <button id="add" class="btn primary" ${canAdd ? '' : 'disabled'}><b>${T('choose_add')}</b></button>
      <button id="again" class="btn small"><span>${T('choose_other')}</span></button>
      <span class="spacer"></span>
      <button id="cancel" class="btn ghost">${T('choose_cancel')}</button>
    </div>`;
  }

  /** Aviso al elegir algo que pinta un microfrontend: Jest no lo carga y no podrá comprobarlo. */
  function remotePickNote(pick) {
    if (!pick.remote) return '';
    return `<div class="pick-note" role="note"><b>${I('puzzle')} ${T('pick_remoteTitle', esc(pick.remote.remote))}</b><p>${T('pick_remoteText', `<code>&lt;${esc(pick.remote.tag)}&gt;</code>`)}</p></div>`;
  }

  function bindFooter(pick, buildExp) {
    $('#add').addEventListener('click', () => {
      const exp = buildExp();
      if (exp) api('panel:addExpectation', { exp });
    });
    $('#again').addEventListener('click', () => api('panel:pick', { kind: pick.kind, filter: local.tagFilter || '' }));
    $('#cancel').addEventListener('click', () => api('panel:backToResult'));
  }

  function renderChooseElement(pick) {
    const props = pick.props || [];
    const sel = props.find((p) => p.k === local.prop) || props[0];
    if (sel) local.prop = sel.k;
    view.innerHTML = `
      <h2>${T('choose_propTitle')}</h2>
      <div class="target">${esc(pick.label || pick.tag)}</div>
      ${remotePickNote(pick)}
      <div class="props">
        ${props.map((p) => `
          <label class="prop"><input type="radio" name="prop" value="${esc(p.k)}" ${p.k === local.prop ? 'checked' : ''}>
            <span><span class="pname">${esc(propLabel(p.k))}</span><code>${esc(short(p.v, 400))}</code></span></label>`).join('')}
      </div>
      ${matcherBlock(sel && sel.v)}
      ${footer(!!sel)}`;
    $$('input[name=prop]').forEach((r) => r.addEventListener('change', () => { local.prop = r.value; render(); }));
    bindMatchers();
    bindFooter(pick, () => {
      const p = props.find((x) => x.k === local.prop);
      if (!p) return null;
      return {
        t: pick.t,
        target: { kind: 'element', loc: pick.loc, label: pick.label, tag: pick.tag },
        property: p.k,
        label: T('exp_label', propLabel(p.k).replace(/\s*\(.*\)$/, ''), pick.label || pick.tag),
        matcher: local.matcher,
        expected: p.v,
        cp: pick.cp,
        cm: pick.cm,
        remote: pick.remote
      };
    });
  }

  const LEAF_MARKERS = ['$ref', '$date', '$undefined', '$num', '$bigint', '$truncated', '$circular', '$observable', '$node', '$elementRef', '$component', '$promise', '$window', '$regexp', '$symbol', '$error'];

  function nodeInfo(v) {
    if (v === null) return { kind: '', val: 'null', leaf: true };
    if (typeof v !== 'object') return { kind: '', val: JSON.stringify(v), leaf: true };
    if (Array.isArray(v)) return { kind: `Array(${v.length})`, val: '', leaf: v.length === 0 };
    const keys = Object.keys(v);
    const marker = keys.find((k) => LEAF_MARKERS.indexOf(k) >= 0);
    if (marker) {
      const m = v[marker];
      const val = marker === '$date' ? m : marker === '$undefined' ? 'undefined' : marker === '$num' ? m : typeof m === 'string' ? m : '';
      return { kind: marker.slice(1), val, leaf: true };
    }
    if ('$signal' in v) return { kind: 'signal', val: '', leaf: false };
    if ('$control' in v) return { kind: 'FormControl', val: '', leaf: false };
    if ('$subject' in v) return { kind: 'BehaviorSubject', val: '', leaf: false };
    if ('$map' in v) return { kind: 'Map', val: '', leaf: false };
    if ('$set' in v) return { kind: 'Set', val: '', leaf: false };
    const n = keys.filter((k) => k !== '$class').length;
    return { kind: v.$class || 'Object', val: n ? '' : '{}', leaf: n === 0 };
  }

  function treeHtml(value, path, key) {
    const info = nodeInfo(value);
    const id = JSON.stringify(path);
    const open = local.expanded.has(id);
    const selected = local.path && JSON.stringify(local.path) === id;
    let html = `<li><div class="node${selected ? ' sel' : ''}" data-path='${esc(id)}'>` +
      `<span class="tog${open ? ' open' : ''}" data-tog='${esc(id)}'>${info.leaf ? '' : I('caretRight')}</span>` +
      (key != null ? `<span class="key">${esc(key)}:</span>` : `<span class="key">${T('tree_component')}</span>`) +
      (info.kind ? `<span class="kind">${esc(info.kind)}</span>` : '') +
      (info.val ? `<span class="val">${esc(info.val)}</span>` : '') + '</div>';
    if (!info.leaf && open) {
      const entries = Array.isArray(value)
        ? value.map((v, i) => [i, v])
        : Object.keys(value).filter((k) => k !== '$class').map((k) => [k, value[k]]);
      html += '<ul>' + entries.map(([k, v]) => treeHtml(v, path.concat([k]), typeof k === 'number' ? `[${k}]` : k)).join('') + '</ul>';
    }
    return html + '</li>';
  }

  function renderChooseComponent(pick) {
    const got = local.path ? getAtPath(pick.state, local.path) : { found: false };
    view.innerHTML = `
      <h2>${T('choose_compTitle', esc(pick.name))}</h2>
      <div class="target">&lt;${esc(pick.tag)}&gt; · ${esc(pick.name)}</div>
      ${remotePickNote(pick)}
      <div class="tree"><ul>${treeHtml(pick.state, [], null)}</ul></div>
      ${got.found
        ? `<p style="margin:8px 0 2px"><b>${esc(pick.name)}.${esc(pathLabel(local.path))}</b></p><div class="preview">${esc(JSON.stringify(got.value, null, 2).slice(0, 4000))}</div>${matcherBlock(got.value)}`
        : `<p class="muted" style="font-size:13px">${T('choose_treeHint', I('caretRight'))}</p>`}
      ${footer(got.found)}`;
    $$('.tree [data-tog]').forEach((t) => t.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = t.getAttribute('data-tog');
      if (local.expanded.has(id)) local.expanded.delete(id); else local.expanded.add(id);
      render();
    }));
    $$('.tree .node').forEach((n) => n.addEventListener('click', () => {
      local.path = JSON.parse(n.getAttribute('data-path'));
      local.expanded.add(JSON.stringify(local.path));
      render();
    }));
    bindMatchers();
    bindFooter(pick, () => {
      if (!local.path) return null;
      const g = getAtPath(pick.state, local.path);
      if (!g.found) return null;
      return {
        t: pick.t,
        target: { kind: 'component', loc: pick.loc, name: pick.name, tag: pick.tag },
        path: local.path,
        label: `${pick.name}.${pathLabel(local.path)}`,
        matcher: local.matcher,
        expected: g.value,
        cp: pick.cp,
        cm: pick.cm,
        remote: pick.remote
      };
    });
  }

  // ---- 4. test generado
  function highlight(src) {
    return esc(src).replace(/(&quot;(?:[^&]|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/g, (m, str, colon, lit, num) => {
      if (str) return colon ? `<span class="k">${str}</span>${colon}` : `<span class="s">${str}</span>`;
      if (lit) return `<span class="b">${lit}</span>`;
      if (num) return `<span class="n">${num}</span>`;
      return m;
    });
  }

  async function ensureJson() {
    if (json) return json;
    json = await downloadJson();
    return json;
  }

  /**
   * Microfrontends cuyo código necesita el test: el componente probado, su módulo o un servicio
   * que sustituye vienen de un remoto (Module Federation). { nombre: { url, classes } }
   */
  function remotesNeeded(data) {
    const cm = data && data.component;
    const out = {};
    if (!cm) return out;
    const add = (remote, cls) => {
      if (!remote || !remote.remote) return;
      const r = out[remote.remote] || (out[remote.remote] = { url: remote.url, classes: [] });
      if (cls && r.classes.indexOf(cls) < 0) r.classes.push(cls);
    };
    add(cm.remote, cm.name);
    if (cm.module) add(cm.module.remote, cm.module.name);
    Object.keys(cm.services || {}).forEach((id) => add(cm.services[id].remote, cm.services[id].cls));
    return out;
  }

  /**
   * Indicación destacada dentro de «Cómo usarlo», solo cuando hay que tocar algo para que este
   * test funcione (hoy: CONFIG.remotes en el lanzador). Vacío si no hace falta nada.
   */
  function specialSetup(data) {
    const remotes = remotesNeeded(data);
    const names = Object.keys(remotes);
    if (!names.length) return '';
    const what = names.map((n) => `<p>${T('howto_remoteWhat', remotes[n].classes.map((c) => `<b>${esc(c)}</b>`).join(', '), `<b>${esc(n)}</b>`, `<code>${esc(remotes[n].url || '?')}</code>`)}</p>`).join('');
    const snippet = 'remotes: { ' + names.map((n) => `'${n}': '${T('howto_remotePath', n)}'`).join(', ') + ' }';
    return `<div class="howto-special" role="note">
      <b>${I('wrench')} ${T('howto_specialTitle')}</b>
      ${what}
      <p>${T('howto_remoteWhere')}</p>
      <pre class="code">${esc(snippet)}</pre>
      <small>${T('howto_remoteOnce')}</small>
    </div>`;
  }

  function renderDone() {
    const v = state.verify || { status: 'running' };
    const name = esc(state.name || '');
    const files = (v.files || []).map((f) => `<code>${esc(f)}</code>`).join('<br>');
    const report = v.report ? `<details class="json" open><summary>${T('lib_report')}</summary><pre class="code report">${esc(String(v.report).replace(/^Error:\s*/, ''))}</pre></details>` : '';
    const warnings = warningsBox(T('done_warnings'), v.warnings || []);
    const again = `<button id="again" class="btn small"><span>${I('record')} ${T('done_new')}</span></button>`;
    const replay = `<button id="replay" class="btn small"><span>${I('play')} ${T('done_replay')}</span></button>`;
    if (v.status === 'running') {
      view.innerHTML = `
        <h2>${T('lib_verifyTitle')}</h2>
        <p><b>${name}</b></p>
        <p><span class="spinner"></span> ${T('lib_verifying')}</p>
        <p class="muted"><small>${T('lib_verifyingHint')}</small></p>`;
      return;
    }
    if (v.status === 'passed' || v.status === 'pending' || v.status === 'kept') {
      const title = v.status === 'passed' ? T('lib_savedTitle') : T('lib_pendingTitle');
      view.innerHTML = `
        <div class="done-title"><svg class="big-check" viewBox="0 0 40 40"><path d="M7 21 l9 9 l18 -20"/></svg><h2>${title}</h2></div>
        <p><b>${name}</b>${v.duration != null ? ` <small>· ${T('lib_jestTime', fmtMs(v.duration))}</small>` : ''}</p>
        <div class="box howto"><div><small>${v.status === 'passed' ? T('lib_savedIn') : T('lib_pendingIn')}</small><br>${files}</div></div>
        ${v.status === 'passed' ? `<p class="muted"><small>${T('lib_runHint', `<code>${esc(v.command || 'npx jest')}</code>`)}</small></p>` : ''}
        ${warnings}
        <div class="row" style="margin-top:10px">${replay}${again}</div>`;
    } else if (v.status === 'discarded') {
      view.innerHTML = `
        <h2>${T('lib_discardedTitle')}</h2>
        <div class="row" style="margin-top:10px">${again}</div>`;
    } else {
      // failed | error
      view.innerHTML = `
        <h2 class="error">${I('cross')} ${v.status === 'failed' ? T('lib_failedTitle') : T('lib_errorTitle')}</h2>
        <p><b>${name}</b></p>
        <p>${v.status === 'failed' ? T('lib_failedText') : esc(v.message || '')}</p>
        ${report}
        ${warnings}
        <div class="row" style="margin-top:10px;flex-wrap:wrap;gap:6px">
          <button id="retry" class="btn small"><span>${I('play')} ${T('lib_retry')}</span></button>
          <button id="keep" class="btn small"><span>${I('download')} ${T('lib_keepPending')}</span></button>
          ${replay}
          <button id="discard" class="btn small"><span>${I('cross')} ${T('lib_discard')}</span></button>
        </div>`;
      $('#retry').addEventListener('click', () => api('panel:verifyAction', { action: 'retry' }));
      $('#keep').addEventListener('click', () => api('panel:verifyAction', { action: 'keepPending' }));
      confirmClick($('#discard'), T('confirm_again'), () => api('panel:verifyAction', { action: 'discard' }));
    }
    const rp = $('#replay');
    if (rp) rp.addEventListener('click', async () => {
      const r = await api('panel:playLast');
      if (r && r.error) toast(errorText(r));
    });
    const ag = $('#again');
    if (ag) ag.addEventListener('click', () => { json = null; local.name = ''; local.description = ''; api('panel:reset'); });
  }

  /**
   * JSON compacto pero legible: una línea por elemento de las listas largas.
   * (Igual que core.formatRecording; el núcleo no se puede cargar en el mundo
   * aislado, ver background.js → ensureBridge.)
   */
  function formatRecording(rec) {
    const LISTS = { timeline: 1, network: 1, layout: 1, timers: 1, locators: 1, sockets: 1, eventSources: 1, expectations: 1, errors: 1, cursor: 1, bodies: 1, samples: 1, paths: 1 };
    const parts = Object.keys(rec).map((k) => {
      const v = rec[k];
      if (LISTS[k] && Array.isArray(v) && v.length) {
        return '  ' + JSON.stringify(k) + ': [\n' + v.map((x) => '    ' + JSON.stringify(x)).join(',\n') + '\n  ]';
      }
      if (k === 'app' || k === 'initialState' || k === 'determinism') {
        return '  ' + JSON.stringify(k) + ': {\n' + Object.keys(v || {}).map((kk) => '    ' + JSON.stringify(kk) + ': ' + JSON.stringify(v[kk])).join(',\n') + '\n  }';
      }
      return '  ' + JSON.stringify(k) + ': ' + JSON.stringify(v);
    });
    return '{\n' + parts.join(',\n') + '\n}\n';
  }

  function download(filename, text, mime) {
    const url = URL.createObjectURL(new Blob([text], { type: mime + ';charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    wrap.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast(T('toast_downloaded', filename));
  }

  // ---------------------------------------------------------------- arranque
  $('#close').addEventListener('click', () => api('panel:close'));
  wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state && state.phase === 'setup') api('panel:close'); });

  const signature = (st) => st ? st.phase + JSON.stringify(st.expectations || []) + (st.pick ? st.pick.t : '') + (st.error || '') + (st.permGranted || '') + (st.diagReport ? JSON.stringify(st.diagReport).length : '') + (st.target ? st.target.key : '') + (st.verify ? st.verify.status + (st.verify.files || []).join() : '') : '';
  const onMessage = (msg) => {
    if (msg.type !== 'state' || msg.tabId !== tabId) return;
    const prev = signature(state);
    const hadPerm = state && state.permGranted;
    state = msg.state;
    if (state.permGranted && state.permGranted !== hadPerm && local.needPerm) {
      local.needPerm = false;
      toast(T('perm_granted'));
    }
    const next = signature(state);
    if (state.phase !== 'done') json = null;
    if (prev !== next) render();
    if (state.phase === 'setup' && prev && prev.indexOf('setup') !== 0) runProbe();
  };
  chrome.runtime.onMessage.addListener(onMessage);

  render();
  try {
    chrome.storage.local.get('ngtr.scope').then((r) => {
      if (r && r['ngtr.scope'] && !local.scope) { local.scope = r['ngtr.scope']; if (state && state.phase === 'setup') render(); }
    }).catch(() => undefined);
    chrome.storage.local.get('ngtr.tagFilter').then((r) => {
      if (r && typeof r['ngtr.tagFilter'] === 'string' && local.tagFilter == null) { local.tagFilter = r['ngtr.tagFilter']; if (state) render(); }
    }).catch(() => undefined);
  } catch (e) { /* noop */ }
  api('panel:get').then((r) => {
    state = (r && r.state) || { phase: 'setup' };
    // lo que se había escrito antes de ocultar el panel (p. ej. para elegir el componente)
    if (r && r.draft && !local.name && !local.description) {
      local.name = r.draft.name || '';
      local.description = r.draft.description || '';
    }
    render();
    if (state.phase === 'setup') runProbe();
  });

  /** Guarda el borrador del nombre y la descripción (el panel se desmonta al elegir el componente). */
  function saveDraft() {
    api('panel:draft', { name: local.name, description: local.description }).catch(() => undefined);
  }

  function runProbe() {
    api('panel:probe').then((p) => {
      probe = (p && p.frames) || [];
      if (state && state.phase === 'setup') render();
    });
  }

  return function unmount() {
    chrome.runtime.onMessage.removeListener(onMessage);
    wrap.remove();
  };
  }

  window.__ngtrPanel = { mount };
})();
