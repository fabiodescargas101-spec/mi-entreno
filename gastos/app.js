/* Mis Gastos — interfaz. Los datos se guardan solo en este dispositivo (localStorage). */
'use strict';
const KEY = 'mis-gastos';
const $ = (q, el = document) => el.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const today = () => Core.iso(new Date());
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

let state = load();
let filter = { method: '', q: '', shown: 100 };
let exp = { range: 'actual', from: '', to: '', methods: Core.METHODS.map((m) => m.id) };
let lastMethod = 'efectivo', picked = null, day = today();

function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); return Core.normalize(raw && JSON.parse(raw)); }
  catch { try { if (raw) localStorage.setItem(KEY + '-dañado', raw); } catch { /* sin espacio */ } return Core.normalize(null); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { toast('No se pudo guardar: el almacenamiento está lleno o bloqueado.'); return false; }
  syncWidget(); return true;
}
function syncWidget() {
  if (window.AndroidApp) window.AndroidApp.updateWidget(JSON.stringify(Core.widgetData(state, today())));
}
const cash = (n) => esc(Core.money(n, state.settings.currency));

let toastTimer;
function toast(msg, undo) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Deshacer</button>' : ''}`;
  if (undo) $('button', t).onclick = () => { undo(); t.className = ''; };
  t.className = 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ''; }, undo ? 7000 : 5000);
}

// ---------- Piezas ----------
const ICON = { ok: '✓', warn: '!', full: '✕', over: '✕', none: '' };
const badge = (l) => (l === 'none' ? '' : `<span class="badge ${l}"><i aria-hidden="true">${ICON[l]}</i>${Core.LEVEL[l]}</span>`);
function meterRow(m, color) {
  const right = !m.limit ? 'Sin límite' : m.left < 0 ? `Te pasaste ${cash(-m.left)}` : `Quedan ${cash(m.left)}`;
  return `<div class="meter"><div class="line"><b><i class="dot" style="background:${color}"></i>${m.name}</b>${badge(m.level)}</div>
    ${m.limit ? `<div class="track" role="img" aria-label="${m.name}: ${Math.round(m.pct)} % del límite usado"><span style="width:${Math.min(100, m.pct)}%;background:${m.pct >= 100 ? 'var(--bad)' : color}"></span></div>` : ''}
    <div class="line small"><span>${cash(m.spent)}${m.limit ? ` de ${cash(m.limit)} · ${Math.round(m.pct)} %` : ' gastados'}</span><span class="${m.left < 0 ? 'bad' : ''}">${right}</span></div></div>`;
}
const mColor = (id) => `var(--${id})`;

// ---------- Resumen ----------
function viewResumen() {
  const t = today(), p = Core.periodOf(t, state.settings), s = Core.summarize(state, p);
  const n = Core.daysBetween(t, p.end) + 1;
  const worst = s.methods.concat(s.cats).filter((m) => ['over', 'full', 'warn'].includes(m.level));
  const cats = s.cats.filter((c) => c.spent || c.limit).sort((a, b) => b.spent - a.spent);
  const max = Math.max(1, ...cats.map((c) => c.spent));
  const tips = Core.tips(state, t);
  return `<header class="hero"><p>${Core.PERIODS[state.settings.period]} · ${Core.periodLabel(p)}</p>
      <h1>${!s.limit ? `Llevas ${cash(s.total)}` : s.left < 0 ? `Te pasaste ${cash(-s.left)}` : `Te quedan ${cash(s.left)}`}</h1>
      <p>${s.limit ? `Gastado: ${cash(s.total)} · Límites: ${cash(s.limit)}` : 'Aún no tienes límites por forma de pago'} · ${n === 1 ? 'último día' : `quedan ${n} días`}</p></header>
    ${worst.length ? `<section class="alert ${worst.some((m) => m.level !== 'warn') ? 'over' : 'warn'}" role="alert"><b>${worst.some((m) => m.level !== 'warn') ? 'Límite alcanzado' : 'Tu límite se está acabando'}</b>
      <span>${worst.map((m) => `${m.name}: ${m.left < 0 ? `excedido por ${cash(-m.left)}` : `quedan ${cash(m.left)}`}`).join(' · ')}</span></section>` : ''}
    <section><h2>Forma de pago</h2>${s.methods.map((m) => meterRow(m, mColor(m.id))).join('')}
      ${s.limit ? '' : '<a class="btn" href="#limites">Definir límites</a>'}</section>
    <section><h2>Qué puedes hacer</h2><ul class="tips">${tips.map((x) => `<li class="${x.level}"><b>${esc(x.title)}</b><span>${esc(x.text)}</span></li>`).join('')}</ul></section>
    <section><h2>En qué se va</h2>${cats.length ? cats.map((c) => `<div class="cat"><div class="line"><span>${c.name}</span><b>${cash(c.spent)}</b></div>
      <div class="track thin"><span style="width:${(c.spent / max) * 100}%;background:var(--bar)"></span></div>${c.limit ? `<div class="line small"><span>Límite ${cash(c.limit)} · ${Math.round(c.pct)} %</span>${badge(c.level)}</div>` : ''}</div>`).join('') : '<p class="muted">Registra tu primer gasto con el botón «+ Gasto».</p>'}</section>
    ${historyHtml(p)}`;
}
function historyHtml(p) {
  if (!state.expenses.some((e) => e.date < p.start)) return '';
  const list = [Core.summarize(state, p)];
  while (list.length < 6) list.unshift(Core.summarize(state, Core.prevPeriod(list[0].period, state.settings)));
  while (list.length > 2 && !list[0].total) list.shift();
  const max = Math.max(...list.map((s) => s.total), 1);
  const cur = list.find((s) => s.period.start === picked) || list[list.length - 1];
  return `<section><h2>Últimos periodos</h2>
    <div class="legend">${Core.METHODS.map((m) => `<span><i class="dot" style="background:${mColor(m.id)}"></i>${m.name}</span>`).join('')}</div>
    <div class="cols">${list.map((s) => `<button type="button" data-do="pick" data-id="${s.period.start}" aria-pressed="${s === cur}" aria-label="${Core.periodLabel(s.period)}: ${cash(s.total)}">
      <span class="col">${[...s.methods].reverse().filter((m) => m.spent).map((m) => `<i style="height:${(m.spent / max) * 100}%;background:${mColor(m.id)}"></i>`).join('')}</span><small>${Core.shortDate(s.period.start)}</small></button>`).join('')}</div>
    <p class="pickinfo"><b>${Core.periodLabel(cur.period)}: ${cash(cur.total)}</b><br>${cur.methods.map((m) => `${m.name} ${cash(m.spent)}${m.limit ? ` de ${cash(m.limit)}` : ''}`).join(' · ')}</p></section>`;
}

// ---------- Gastos ----------
function viewGastos() {
  return `<header class="hero slim"><h1>Gastos</h1></header><section>
    <div class="chips" role="group" aria-label="Forma de pago">${[{ id: '', name: 'Todos' }, ...Core.METHODS].map((m) => `<button type="button" data-do="filter" data-id="${m.id}" aria-pressed="${filter.method === m.id}">${m.name}</button>`).join('')}</div>
    <input id="q" type="search" placeholder="Buscar por nota o categoría" aria-label="Buscar" value="${esc(filter.q)}"><div id="list">${listHtml()}</div></section>`;
}
function listHtml() {
  const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), q = plain(filter.q.trim());
  const list = state.expenses.map((e, i) => [e, i]).filter(([e]) => (!filter.method || e.method === filter.method) && (!q || plain(e.note + ' ' + Core.nameOf(Core.CATS, e.cat)).includes(q)))
    .sort(([a, i], [b, j]) => (a.date === b.date ? j - i : a.date < b.date ? 1 : -1)).map(([e]) => e);
  if (!list.length) return `<p class="muted">${state.expenses.length ? 'Ningún gasto coincide.' : 'Todavía no hay gastos. Añade el primero con «+ Gasto».'}</p>`;
  const days = new Map(); for (const e of list) days.set(e.date, (days.get(e.date) || []).concat(e));
  let html = '', n = 0;
  for (const [d, es] of days) {
    if (n >= filter.shown) break;
    n += es.length;
    html += `<h3 class="line"><span>${d === today() ? 'Hoy' : Core.longDate(d)}</span><span>${cash(Core.sum(es))}</span></h3>` + es.map((e) => `<button type="button" class="item" data-do="edit" data-id="${e.id}">
      <i class="dot" style="background:${mColor(e.method)}"></i><span class="grow"><b>${esc(e.note || Core.nameOf(Core.CATS, e.cat))}</b><small>${Core.nameOf(Core.METHODS, e.method)}${e.note ? ' · ' + Core.nameOf(Core.CATS, e.cat) : ''}</small></span><b>${cash(e.amount)}</b></button>`).join('');
  }
  return html + (n < list.length ? '<button type="button" class="btn ghost" data-do="more">Ver más</button>' : '');
}

// ---------- Límites y ajustes ----------
function viewLimites() {
  const st = state.settings, lim = Core.limitsFor(st, Core.periodOf(today(), st));
  const field = (k, x) => `<label class="field"><span>${x.name}</span><input inputmode="decimal" autocomplete="off" name="${k}.${x.id}" value="${lim[k][x.id] || ''}" placeholder="Sin límite"></label>`;
  const opt = (v, t, cur) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${t}</option>`;
  return `<header class="hero slim"><h1>Límites</h1></header><form id="limits" novalidate>
    <section><h2>Mi periodo</h2>
      <label class="field"><span>Controlo mis gastos</span><select id="period" name="period">${Object.entries(Core.PERIODS).map(([v, t]) => opt(v, t, st.period)).join('')}</select></label>
      <label class="field" id="startday"${st.period === 'mensual' ? '' : ' hidden'}><span>El mes empieza el día</span><select name="startDay">${Array.from({ length: 28 }, (_, i) => opt(i + 1, i + 1, st.startDay)).join('')}</select></label>
      <label class="field"><span>Moneda</span><select name="currency">${Core.CURRENCIES.map((c) => opt(c, c, st.currency)).join('')}</select></label>
      <label class="field"><span>Avisarme al usar este % del límite</span><select name="warnAt">${[50, 60, 70, 75, 80, 85, 90, 95].map((n) => opt(n, n + ' %', st.warnAt)).join('')}</select></label>
      <label class="field"><span>Ingreso por periodo <small>(opcional, mejora los consejos)</small></span><input inputmode="decimal" autocomplete="off" name="income" value="${st.income || ''}" placeholder="0"></label></section>
    <section><h2>Límite por forma de pago</h2>${Core.METHODS.map((m) => field('methods', m)).join('')}</section>
    <section><h2>Límite por categoría</h2><p class="muted">Opcional. Deja vacío lo que no quieras limitar.</p>${Core.CATS.map((c) => field('cats', c)).join('')}
      <p class="muted">Los cambios valen desde el periodo actual; los anteriores conservan sus límites.</p>
      <p class="error" id="lim-error" role="alert"></p><button class="btn">Guardar límites</button></section></form>
    <section><h2>Privacidad</h2><p class="muted">La app pide tu PIN al abrirla y tras un minuto fuera de ella.</p><button type="button" class="btn ghost" data-do="change-pin">Cambiar PIN</button></section>`;
}
// Admite 1,500.50 · 1500.50 · 1500,50 · 1.500,50 · 1.500. Devuelve NaN si no se entiende.
function readAmount(text) {
  let s = text.replace(/[\s$€]/g, '');
  if (!s) return 0;
  if (!/^[\d.,]+$/.test(s)) return NaN;
  const i = Math.max(s.lastIndexOf('.'), s.lastIndexOf(',')), dec = s.length - i - 1;
  if (i >= 0) {
    const mixed = s.includes('.') && s.includes(','), many = s.split(s[i]).length > 2;
    s = dec === 3 && !mixed || many ? s.replace(/[.,]/g, '') : s.slice(0, i).replace(/[.,]/g, '') + '.' + s.slice(i + 1);
  }
  return s === '.' ? NaN : Core.round2(Number(s));
}
function saveLimits(form) {
  const f = new FormData(form), st = state.settings, lim = { methods: {}, cats: {} };
  const err = $('#lim-error'); err.textContent = '';
  for (const [k, v] of f) {
    if (k !== 'income' && !k.includes('.')) continue;
    const n = readAmount(v);
    if (!Number.isFinite(n) || n >= 1e12) { err.textContent = 'Hay un importe que no se entiende. Usa solo números.'; form.elements[k].focus(); return; }
    if (k !== 'income') { const [a, b] = k.split('.'); lim[a][b] = n; }
  }
  const period = f.get('period'), startDay = Number(f.get('startDay'));
  const old = structuredClone(st);
  // Con otro tipo de periodo los límites anteriores ya no son comparables
  if (period !== st.period || (period === 'mensual' && startDay !== st.startDay)) st.limitsLog = [];
  Object.assign(st, { period, startDay, currency: f.get('currency'), warnAt: Number(f.get('warnAt')), income: readAmount(f.get('income')) });
  Core.setLimits(st, lim, today());
  if (!save()) { state.settings = old; return; }
  toast('Límites guardados'); location.hash = 'resumen';
}

// ---------- Exportar ----------
const RANGES = { actual: 'Este periodo', anterior: 'Periodo anterior', tres: 'Últimos 3 meses', anio: 'Este año', todo: 'Todo', otro: 'Elegir fechas' };
function rangeOf() {
  const t = today(), st = state.settings, p = Core.periodOf(t, st);
  if (exp.range === 'actual') return [p.start, p.end];
  if (exp.range === 'anterior') { const q = Core.prevPeriod(p, st); return [q.start, q.end]; }
  if (exp.range === 'tres') { const d = Core.parse(t); return [Core.iso(new Date(d.getFullYear(), d.getMonth() - 2, 1, 12)), p.end]; }
  if (exp.range === 'anio') return [t.slice(0, 4) + '-01-01', p.end];
  if (exp.range === 'todo') return [state.expenses.reduce((a, e) => (e.date < a ? e.date : a), p.start), p.end];
  return [exp.from, exp.to];
}
function viewExportar() {
  const [a, b] = rangeOf(), ok = Core.validDate(a) && Core.validDate(b) && a <= b && exp.methods.length;
  const list = ok ? Core.inRange(state.expenses, a, b).filter((e) => exp.methods.includes(e.method)) : [];
  return `<header class="hero slim"><h1>Exportar</h1></header>
    <section><h2>Periodo</h2><div class="chips">${Object.entries(RANGES).map(([k, t]) => `<button type="button" data-do="range" data-id="${k}" aria-pressed="${exp.range === k}">${t}</button>`).join('')}</div>
      ${exp.range === 'otro' ? `<div class="two"><label>Desde<input type="date" id="from" value="${a}"></label><label>Hasta<input type="date" id="to" value="${b}"></label></div>` : ''}
      <h2>Forma de pago</h2><div class="chips">${Core.METHODS.map((m) => `<button type="button" data-do="exp-method" data-id="${m.id}" aria-pressed="${exp.methods.includes(m.id)}">${m.name}</button>`).join('')}</div>
      <p>${!exp.methods.length ? 'Elige al menos una forma de pago.' : !ok ? 'Elige una fecha inicial y una final válidas.' : `<b>${list.length} gasto${list.length === 1 ? '' : 's'} · ${cash(Core.sum(list))}</b><br><span class="muted">${Core.longDate(a)} – ${Core.longDate(b)}</span>`}</p>
      <div class="two"><button type="button" class="btn" data-do="export" data-id="pdf"${ok ? '' : ' disabled'}>PDF</button><button type="button" class="btn" data-do="export" data-id="xlsx"${ok ? '' : ' disabled'}>Excel</button></div>
      <p class="muted">Incluye gastos, categorías y los límites de cada periodo: usado, disponible y excedido.</p></section>
    <section><h2>Copia de seguridad</h2><p class="muted">Tus gastos se guardan solo en este dispositivo. La copia y los informes no llevan PIN: guárdalos en un lugar seguro. Descarga una copia de vez en cuando, o úsala para pasar tus datos a otro teléfono.</p>
      <div class="two"><button type="button" class="btn ghost" data-do="backup">Descargar copia</button><label class="btn ghost file">Restaurar copia<input type="file" id="restore" accept=".json,application/json"></label></div></section>`;
}
async function doExport(kind, btn) {
  const [a, b] = rangeOf(), text = btn.textContent;
  btn.disabled = true; btn.textContent = 'Generando…';
  try {
    await Exporter.save(await Exporter[kind](Core.report(state, a, b, exp.methods)), `gastos_${a}_${b}.${kind}`);
    toast(window.AndroidApp ? 'Guardado en Descargas' : 'Informe descargado');
  } catch (e) { console.error(e); toast('No se pudo crear el archivo. Inténtalo de nuevo.'); }
  btn.disabled = false; btn.textContent = text;
}
async function restore(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { data = null; }
  if (!data || !Array.isArray(data.expenses)) { toast('Ese archivo no es una copia de Mis Gastos.'); return; }
  const inc = Core.normalize(data), have = new Set(state.expenses.map((e) => e.id)), add = inc.expenses.filter((e) => !have.has(e.id)), old = state;
  // Se combinan los gastos; los ajustes de la copia solo se usan si aquí no hay límites
  state = { ...state, expenses: state.expenses.concat(add), settings: state.settings.limitsLog.length ? state.settings : inc.settings };
  if (!save()) { state = old; return; }
  render(); toast(`${add.length} gasto${add.length === 1 ? '' : 's'} recuperado${add.length === 1 ? '' : 's'}`);
}

// ---------- Formulario de gasto ----------
function openSheet(id) {
  const e = state.expenses.find((x) => x.id === id), d = $('#sheet');
  const v = e || { amount: '', method: lastMethod, cat: 'comida', date: today(), note: '' };
  d.innerHTML = `<form id="expense" data-id="${e ? e.id : ''}" novalidate><div class="line"><h2 id="sheet-title">${e ? 'Editar gasto' : 'Nuevo gasto'}</h2><button type="button" class="x" data-do="close" aria-label="Cerrar">✕</button></div>
    <label>Importe (${state.settings.currency})<input id="amount" name="amount" class="amount" inputmode="decimal" autocomplete="off" placeholder="0" value="${v.amount}"></label>
    <fieldset class="seg"><legend>Forma de pago</legend>${Core.METHODS.map((m) => `<label><input type="radio" name="method" value="${m.id}"${m.id === v.method ? ' checked' : ''}><span>${m.name}</span></label>`).join('')}</fieldset>
    <div class="two"><label>Categoría<select name="cat">${Core.CATS.map((c) => `<option value="${c.id}"${c.id === v.cat ? ' selected' : ''}>${c.name}</option>`).join('')}</select></label>
    <label>Fecha<input type="date" name="date" max="${today()}" value="${v.date}"></label></div>
    <label>Nota (opcional)<input name="note" maxlength="120" autocomplete="off" value="${esc(v.note)}"></label>
    <p id="hint" role="status"></p>
    <button class="btn">Guardar</button>${e ? `<button type="button" class="btn ghost bad" data-do="delete" data-id="${e.id}">Eliminar</button>` : ''}</form>`;
  if (!d.open) d.showModal();
  hint(); if (!e) $('#amount').focus();
}
function readForm() {
  const form = $('#expense'), f = new FormData(form);
  return { id: form.dataset.id || newId(), amount: readAmount(f.get('amount')), method: f.get('method'), cat: f.get('cat'), date: f.get('date'), note: f.get('note').trim() };
}
const describe = (m) => (m.left < 0 ? `te pasas ${Core.money(-m.left, state.settings.currency)} del límite` : m.left === 0 ? 'llegas justo al límite' : `te quedan ${Core.money(m.left, state.settings.currency)}`);
function hint() {
  const e = readForm(), h = $('#hint');
  if (!(e.amount > 0) || !Core.validDate(e.date)) { h.textContent = ''; h.className = ''; return; }
  const p = Core.preview(state, e, e.id), ms = [p.method, p.cat].filter((m) => m.limit);
  h.textContent = ms.length ? 'Con este gasto: ' + ms.map((m) => `${m.name.toLowerCase()}, ${describe(m)}`).join('; ') + '.' : '';
  h.className = ms.some((m) => m.level === 'over' || m.level === 'full') ? 'over' : ms.some((m) => m.level === 'warn') ? 'warn' : '';
}
function saveExpense() {
  const e = readForm(), h = $('#hint'), bad = (t) => { h.textContent = t; h.className = 'over'; };
  if (!(e.amount > 0) || e.amount >= 1e12) { bad('Escribe un importe mayor que cero.'); $('#amount').focus(); return; }
  if (!Core.validDate(e.date) || e.date > today()) { bad('Elige una fecha válida, de hoy o anterior.'); return; }
  const old = state.expenses, i = old.findIndex((x) => x.id === e.id);
  state.expenses = i < 0 ? old.concat(e) : old.map((x) => (x.id === e.id ? e : x));
  if (!save()) { state.expenses = old; return; }
  lastMethod = e.method; $('#sheet').close(); render();
  const p = Core.preview(state, e, e.id), hot = [p.method, p.cat].filter((m) => ['warn', 'full', 'over'].includes(m.level));
  toast(hot.length ? `Atención. ${hot.map((m) => `${m.name}: ${describe(m)}`).join('. ')}.` : 'Gasto guardado');
}
function removeExpense(id) {
  const i = state.expenses.findIndex((e) => e.id === id), e = state.expenses[i];
  if (!e) return;
  state.expenses = state.expenses.filter((x) => x.id !== id);
  if (!save()) { state.expenses.splice(i, 0, e); return; }
  $('#sheet').close(); render();
  toast('Gasto eliminado', () => { state.expenses.splice(i, 0, e); save(); render(); });
}

// ---------- Navegación y eventos ----------
const VIEWS = { resumen: viewResumen, gastos: viewGastos, limites: viewLimites, exportar: viewExportar };
const tab = () => { const h = location.hash.slice(1); return Object.hasOwn(VIEWS, h) ? h : 'resumen'; };
function render() {
  if (Pin.locked()) return; // bloqueada no se dibuja ningún dato
  $('#view').innerHTML = VIEWS[tab()]();
  document.querySelectorAll('nav a').forEach((a) => (a.hash === '#' + tab() ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  $('#add').hidden = tab() === 'limites' || tab() === 'exportar';
}
let pendingNew = false;
function route() {
  const h = location.hash;
  if (h === '#nuevo' || h === '#ver') window.history.replaceState(null, '', '#resumen');
  if (h === '#ver') { lockApp(true); return; } // el widget pide el PIN para mostrar los montos
  if (Pin.locked()) { pendingNew = pendingNew || h === '#nuevo'; return; }
  if (h === '#nuevo') { render(); openSheet(); return; }
  if ($('#sheet').open) $('#sheet').close();
  render(); scrollTo(0, 0);
}

// ---------- Bloqueo con PIN ----------
const GRACE = 60000; // tras un minuto fuera de la app se vuelve a pedir
let hiddenAt = 0;
function lockApp(forWidget) {
  $('#view').innerHTML = ''; $('#toast').className = ''; $('#toast').textContent = '';
  if ($('#sheet').open) $('#sheet').close();
  $('#sheet').innerHTML = '';
  Pin.ask({ forWidget, done: () => {
    // Desde el widget solo se muestran sus montos; la app sigue bloqueada
    if (forWidget && window.AndroidApp) { lockApp(); window.AndroidApp.revealWidget(); return; }
    render(); scrollTo(0, 0);
    if (pendingNew) { pendingNew = false; openSheet(); }
  } });
}
document.addEventListener('visibilitychange', () => {
  document.body.classList.toggle('away', document.hidden && !Pin.locked());
  if (document.hidden) { hiddenAt = Date.now(); if (Pin.forWidget()) lockApp(); }
  else if (!Pin.locked() && Math.abs(Date.now() - hiddenAt) >= GRACE) lockApp();
});

const DO = {
  'change-pin': () => Pin.change(() => toast('PIN cambiado')),
  new: () => openSheet(), edit: (id) => openSheet(id), close: () => $('#sheet').close(), delete: removeExpense,
  pick: (id) => { picked = id; render(); },
  filter: (id) => { filter.method = id; filter.shown = 100; render(); },
  more: () => { filter.shown += 200; $('#list').innerHTML = listHtml(); },
  range: (id) => { if (id === 'otro' && !exp.from) [exp.from, exp.to] = rangeOf(); exp.range = id; render(); },
  'exp-method': (id) => { exp.methods = exp.methods.includes(id) ? exp.methods.filter((m) => m !== id) : exp.methods.concat(id); render(); },
  export: doExport,
  backup: () => Exporter.save(new Blob([JSON.stringify(state)], { type: 'application/json' }), `mis-gastos-copia_${today()}.json`)
    .then(() => toast(window.AndroidApp ? 'Copia guardada en Descargas' : 'Copia descargada'), () => toast('No se pudo guardar la copia.')),
};
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-do]');
  if (b) DO[b.dataset.do](b.dataset.id, b);
  else if (ev.target === $('#sheet')) $('#sheet').close();
});
document.addEventListener('submit', (ev) => { ev.preventDefault(); if (ev.target.id === 'expense') saveExpense(); else saveLimits(ev.target); });
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'q') { filter.q = ev.target.value; filter.shown = 100; $('#list').innerHTML = listHtml(); }
  else if (ev.target.closest('#expense')) hint();
});
document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.id === 'period') $('#startday').hidden = t.value !== 'mensual';
  else if (t.id === 'from' || t.id === 'to') { exp[t.id] = t.value; render(); }
  else if (t.id === 'restore' && t.files[0]) { restore(t.files[0]); t.value = ''; }
});
window.addEventListener('hashchange', route);
window.addEventListener('storage', (ev) => { if (ev.key === KEY) { state = load(); if (!$('#sheet').open) render(); } });
document.addEventListener('visibilitychange', () => {
  if (document.hidden || day === today()) return;
  day = today(); syncWidget(); // cambió el día con la app abierta
  if (!$('#sheet').open && tab() !== 'limites') render();
});
// El botón atrás de Android cierra primero el formulario
window.appBack = () => { if (Pin.back()) return true; if (Pin.locked()) { lockApp(); window.AndroidApp.leave(); return true; } const d = $('#sheet'); if (!d.open) return false; d.close(); return true; };

lockApp(); route(); syncWidget();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && !window.AndroidApp) navigator.serviceWorker.register('sw.js').catch(() => {});
