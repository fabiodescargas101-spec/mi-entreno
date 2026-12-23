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
    ${walletHtml(s)}
    <section><h2>Límites por forma de pago</h2>${s.methods.map((m) => meterRow(m, mColor(m.id))).join('')}
      ${s.limit ? '' : '<a class="btn" href="#limites">Definir límites</a>'}</section>
    <section><h2>Qué puedes hacer</h2><ul class="tips">${tips.map((x) => `<li class="${x.level}"><b>${esc(x.title)}</b><span>${esc(x.text)}</span></li>`).join('')}</ul></section>
    <section><h2>En qué se va</h2>${cats.length ? cats.map((c) => `<div class="cat"><div class="line"><span>${c.name}</span><b>${cash(c.spent)}</b></div>
      <div class="track thin"><span style="width:${(c.spent / max) * 100}%;background:var(--bar)"></span></div>${c.limit ? `<div class="line small"><span>Límite ${cash(c.limit)} · ${Math.round(c.pct)} %</span>${badge(c.level)}</div>` : ''}</div>`).join('') : '<p class="muted">Registra tu primer gasto con el botón «+ Gasto».</p>'}</section>
    ${historyHtml(p)}`;
}
function walletHtml(s) {
  const w = Core.walletOf(state), credit = s.methods.find((m) => m.id === 'credito').spent, fund = Core.fundOf(state.savings.moves);
  if (!w.ready) return `<section><h2>Mi dinero</h2><p class="muted">Anota cuánto tienes en efectivo y en débito. La app sumará el total y le restará cada gasto.</p><button type="button" class="btn" data-do="money">Anotar mi dinero</button></section>`;
  return `<section><h2>Mi dinero</h2><p class="total">${cash(w.total)}</p><p class="muted">Total en efectivo y débito</p>
    ${w.rows.map((r) => `<div class="line pair"><span><i class="dot" style="background:${mColor(r.id)}"></i>${r.name}</span><b class="${r.amount < 0 ? 'bad' : ''}">${r.amount === null ? 'Sin anotar' : cash(r.amount)}</b></div>`).join('')}
    ${credit ? `<div class="line pair"><span><i class="dot" style="background:${mColor('credito')}"></i>Gastado a crédito este periodo</span><b>${cash(credit)}</b></div>
    <div class="line pair"><span>Te quedaría tras pagarlo</span><b class="${w.total < credit ? 'bad' : ''}">${cash(Core.round2(w.total - credit))}</b></div>` : ''}
    ${fund ? `<div class="line pair"><span>Ahorrado, aparte</span><b>${cash(fund)}</b></div>` : ''}
    ${w.rows.some((r) => r.amount < 0) ? '<p class="bad small">Un saldo negativo indica que falta anotar un ingreso o corregir el total.</p>' : ''}
    <button type="button" class="btn ghost" data-do="money">Agregar o corregir dinero</button></section>`;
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
  const p = Core.periodOf(today(), state.settings), all = list.length ? `<div class="sum"><div><small>Total de este periodo</small><b>${cash(Core.sum(Core.inRange(list, p.start, p.end)))}</b></div><div><small>Total de siempre</small><b>${cash(Core.sum(list))}</b></div></div>` : '';
  if (!list.length) return `<p class="muted">${state.expenses.length ? 'Ningún gasto coincide.' : 'Todavía no hay gastos. Añade el primero con «+ Gasto».'}</p>`;
  const days = new Map(); for (const e of list) days.set(e.date, (days.get(e.date) || []).concat(e));
  let html = all, n = 0;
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

// ---------- Ahorro ----------
const SOURCE = { manual: 'Monto que tú fijaste.', gastos: 'Promedio de tus gastos necesarios en los últimos meses, sin gustos.', ingreso: 'Estimado como la mitad de tu ingreso. Se ajustará cuando registres más gastos.', pocos: 'Provisional: aún hay pocos gastos registrados.', nada: '' };
const PER = { semanal: 'semana', quincenal: 'quincena', mensual: 'mes' };
const monthYear = (d) => Core.longDate(d).replace(/^\d+ /, '');
function viewAhorro() {
  const p = Core.savingsPlan(state, today()), per = PER[state.settings.period], sv = state.savings;
  const setup = `<section><h2>Ajustar mi plan</h2><form id="plan" novalidate>
      <label class="field"><span>Gastos básicos al mes <small>(vacío: lo calcula la app)</small></span><input id="monthly" name="monthly" inputmode="decimal" autocomplete="off" value="${sv.monthly || ''}" placeholder="${p.monthly || 0}"></label>
      <label class="field"><span>Aportación por ${per} <small>(vacío: usa la sugerida)</small></span><input name="perPeriod" inputmode="decimal" autocomplete="off" value="${sv.perPeriod || ''}" placeholder="${p.suggested || 0}"></label>
      <label class="field"><span>Mi ingreso por ${per}</span><input name="income" inputmode="decimal" autocomplete="off" value="${state.settings.income || ''}" placeholder="0"></label>
      <p class="error" id="plan-error" role="alert"></p><button class="btn ghost">Guardar plan</button></form></section>`;
  const hero = `<header class="hero"><p>Fondo de contingencia</p><h1>${cash(p.fund)}</h1><p>${p.ready ? (p.covers >= 0.1 ? `Cubre ${p.covers.toFixed(1).replace('.0', '')} ${p.covers.toFixed(1) === '1.0' ? 'mes' : 'meses'} de tus gastos básicos` : 'Dinero para imprevistos, aparte del gasto diario') : 'Dinero para imprevistos, aparte del gasto diario'}</p></header>`;
  if (!p.ready) return `${hero}<section><h2>Empieza tu plan</h2><p class="muted">Escribe tu ingreso o cuánto gastas al mes en lo básico: comida, casa, servicios y transporte. Con eso la app calcula tus metas.</p></section>${setup}${challengesHtml()}`;
  const left = Core.round2(p.perPeriod - p.saved), cutTotal = p.cuts.reduce((a, c) => a + c.save, 0);
  return `${hero}
    <section><h2>Este periodo</h2><div class="line"><b>${left > 0 ? `Aparta ${cash(left)}` : 'Ahorro cumplido'}</b><span class="muted">${cash(p.saved)} de ${cash(p.perPeriod)}</span></div>
      <div class="track" role="img" aria-label="${Math.min(100, Math.round(p.perPeriod ? p.saved / p.perPeriod * 100 : 0))} % de la aportación"><span style="width:${p.perPeriod ? Math.min(100, p.saved / p.perPeriod * 100) : 0}%;background:var(--bar)"></span></div>
      <p class="muted small">${sv.perPeriod ? `Aportación que tú fijaste. La sugerida es ${cash(p.suggested)}.` : state.settings.income ? 'Es el 20 % de tu ingreso, según la regla 50/30/20.' : 'Es el 10 % de tus gastos básicos. Indica tu ingreso abajo para usar la regla 50/30/20.'}</p>
      ${p.fits ? '' : `<p class="small warnbox">${p.free > 0 ? `Normalmente te sobran ${cash(p.free)} por ${per}. Empieza con eso y sube` : 'Hoy tus gastos se llevan casi todo tu ingreso. Empieza con lo que puedas y sube'} hasta ${cash(p.perPeriod)} con los recortes de «Cómo lograrlo».</p>`}
      <div class="two"><button type="button" class="btn" data-do="save-in">Aportar</button><button type="button" class="btn ghost" data-do="save-out"${p.fund > 0 ? '' : ' disabled'}>Retirar</button></div></section>
    ${p.rule ? `<section><h2>Tu regla 50/30/20</h2>${p.rule.map((r) => { const save = r.id === 'save', over = !save && r.spent > r.limit, ok = save && r.spent >= r.limit;
      return `<div class="meter"><div class="line"><b>${r.name} · ${r.share} %</b>${over ? badge('over') : ok ? '<span class="badge ok"><i aria-hidden="true">✓</i>Cumplido</span>' : ''}</div>
      <div class="track" role="img" aria-label="${r.name}: ${Math.round(r.pct)} % de tu ingreso"><span style="width:${Math.min(100, r.spent / r.limit * 100)}%;background:${over ? 'var(--bad)' : 'var(--bar)'}"></span></div>
      <div class="line small"><span>${cash(r.spent)} de ${cash(r.limit)}</span><span class="${over ? 'bad' : ''}">${over ? `Te pasaste ${cash(Core.round2(r.spent - r.limit))}` : ok ? '' : `${save ? 'Faltan' : 'Quedan'} ${cash(Core.round2(r.limit - r.spent))}`}</span></div></div>`; }).join('')}
      <p class="muted small">Gustos: restaurantes, ropa, diversión y suscripciones. Lo demás cuenta como necesidad, incluidas las deudas.</p></section>` : ''}
    ${challengesHtml()}
    <section><h2>Tus tres metas</h2><p class="muted">Tus gastos básicos: ${cash(p.monthly)} al mes. ${SOURCE[p.source]}</p>
      ${p.stages.map((s) => `<div class="meter"><div class="line"><b>${s.name}</b><span>${s.done ? '<span class="badge ok"><i aria-hidden="true">✓</i>Lista</span>' : cash(s.target)}</span></div>
      <div class="track" role="img" aria-label="${s.name}: ${Math.round(s.pct)} %"><span style="width:${s.pct}%;background:var(--bar)"></span></div>
      <div class="line small"><span>${s.months} ${s.months === 1 ? 'mes' : 'meses'} de gastos básicos · ${Math.floor(s.pct)} %</span><span>${s.done ? '' : s.eta ? `Hacia ${monthYear(s.eta)}` : 'Más de 10 años'}</span></div></div>`).join('')}</section>
    <section><h2>Cómo lograrlo</h2><ol class="steps">
      <li><b>Aparta el dinero el día que cobras.</b> Son ${cash(p.perPeriod)} por ${per}, antes de gastar en otra cosa.</li>
      <li><b>Guárdalo aparte.</b> Usa otra cuenta de la que puedas sacarlo rápido, no la tarjeta que usas a diario.</li>
      ${p.cuts.length ? `<li><b>Recorta un 20 % en tus gustos.</b> Liberas unos ${cash(cutTotal)} por ${per}: ${p.cuts.map((c) => `${c.name.toLowerCase()}, ${cash(c.save)}`).join('; ')}.</li>` : ''}
      <li><b>Suma los extras.</b> Aparta al menos la mitad de aguinaldo, bonos o devoluciones.</li>
      <li><b>Si tienes deudas con intereses altos,</b> completa el colchón inicial, págalas y después sigue con las otras metas.</li></ol></section>
    <section><h2>Si hay una emergencia</h2><ol class="steps">
      <li><b>Úsalo solo si es urgente, necesario e inesperado:</b> salud, perder el trabajo o una reparación indispensable.</li>
      <li><b>Pausa los gustos</b> y quédate con lo básico: ${cash(p.monthly)} al mes.${p.covers >= 0.1 ? ` Hoy tu fondo alcanza para ${Math.floor(p.covers * 30)} días.` : ''}</li>
      <li><b>Saca solo lo que falte</b> y regístralo con «Retirar». Evita cubrirlo con crédito.</li>
      <li><b>Repón lo retirado</b> con tu aportación normal en cuanto vuelva tu ingreso.</li></ol></section>
    ${setup}
    ${sv.moves.length ? `<section><h2>Movimientos</h2>${[...sv.moves].map((m, i) => [m, i]).sort(([a, i], [b, j]) => (a.date === b.date ? j - i : a.date < b.date ? 1 : -1)).map(([m]) => `<div class="item"><span class="grow"><b>${esc(m.note || (m.out ? 'Retiro' : 'Aportación'))}</b><small>${Core.longDate(m.date)}${m.from ? ` · ${m.out ? 'a' : 'de'} ${Core.nameOf(Core.METHODS, m.from).toLowerCase()}` : ''}</small></span><b>${m.out ? '−' : '+'}${cash(m.amount)}</b><button type="button" class="x" data-do="move-del" data-id="${m.id}" aria-label="Eliminar movimiento de ${cash(m.amount)}">✕</button></div>`).join('')}</section>` : ''}`;
}
function challengesHtml() {
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  return `<section><h2>Retos</h2>${state.savings.challenges.length ? '' : '<p class="muted">Un extra para ahorrar poco a poco. Lo que aportes se suma a tu fondo.</p>'}
    ${state.savings.challenges.map((x) => { const c = Core.challenge(state, x, today()), late = c.pending.length, n = late ? c.pending[0] : c.next;
      return `<div class="challenge"><div class="line"><b>${c.name}</b><span class="muted small">${c.done.size} de ${c.n}</span></div>
      <div class="track" role="img" aria-label="${c.done.size} de ${c.n} aportaciones"><span style="width:${c.done.size / c.n * 100}%;background:var(--bar)"></span></div>
      <div class="line small"><span>${cash(c.saved)} de ${cash(c.total)}</span><span>Termina el ${Core.longDate(c.end)}</span></div>
      ${!n ? '<p class="badge ok"><i aria-hidden="true">✓</i>Reto completado</p>' : `<p>${late > 1 ? `Tienes ${late} aportaciones pendientes.` : late ? `Toca la ${c.unit === 'día' ? 'aportación del día' : 'semana'} ${n}.` : `Vas al día. Sigue: ${c.unit} ${n}, el ${Core.shortDate(c.dateOf(n))}.`}</p>
      <button type="button" class="btn${late ? '' : ' ghost'}" data-do="ch-pay" data-id="${c.id}:${n}">${late ? 'Aportar' : 'Adelantar'} ${cash(Core.stepAmount(c, n))}</button>
      ${late > 1 ? `<button type="button" class="btn ghost" data-do="ch-pay" data-id="${c.id}:all">Ponerme al día: ${cash(Core.stepsSum(c, c.pending))}</button>` : ''}`}
      <details><summary>Ver todas</summary><div class="grid">${Array.from({ length: c.n }, (_, i) => i + 1).map((i) => `<button type="button" data-do="ch-pay" data-id="${c.id}:${i}"${c.done.has(i) ? ' disabled' : ''} aria-label="${cap(c.unit)} ${i}: ${cash(Core.stepAmount(c, i))}${c.done.has(i) ? ', hecha' : ''}">${c.done.has(i) ? '✓' : cash(Core.stepAmount(c, i))}</button>`).join('')}</div>
      <button type="button" class="btn ghost bad" data-do="ch-del" data-id="${c.id}">Quitar reto</button></details></div>`; }).join('')}
    <button type="button" class="btn ghost" data-do="ch-new">Empezar un reto</button></section>`;
}
function openChallenge() {
  const d = $('#sheet');
  d.innerHTML = `<form id="challenge-form" class="sheet" novalidate><div class="line"><h2 id="sheet-title">Empezar un reto</h2><button type="button" class="x" data-do="close" aria-label="Cerrar">✕</button></div>
    <fieldset class="seg two-seg"><legend>Reto</legend>${radios('type', [['52', '52 semanas'], ['365', '365 días']], '52')}</fieldset>
    <label>Aportación más baja (${state.settings.currency})<input id="step" name="step" class="amount" inputmode="decimal" autocomplete="off" value="10"></label>
    <fieldset class="seg two-seg"><legend>Orden de las aportaciones</legend>${radios('order', [['up', 'De menor a mayor'], ['down', 'De mayor a menor']], 'up')}</fieldset>
    <p id="ch-info" role="status"></p><p class="error" role="alert"></p><button class="btn">Empezar hoy</button></form>`;
  if (!d.open) d.showModal();
  challengeInfo();
}
function readChallenge() {
  const f = new FormData($('#challenge-form'));
  return { id: newId(), type: f.get('type'), step: readAmount(f.get('step')), down: f.get('order') === 'down', start: today() };
}
function challengeInfo() {
  const x = readChallenge(), el = $('#ch-info');
  el.className = 'infobox'; el.textContent = '';
  if (!(x.step > 0) || x.step >= 1e8) return;
  const c = Core.challenge(state, x, today()), $m = (n) => Core.money(n, state.settings.currency), week = x.type === '52';
  el.textContent = `Empiezas con ${$m(Core.stepAmount(c, 1))} y terminas con ${$m(Core.stepAmount(c, c.n))}. Juntas ${$m(c.total)} el ${Core.longDate(c.end)}. ${x.down ? 'Las primeras' : 'Las últimas'} ${week ? '4 semanas' : '30 aportaciones'} suman ${$m(c.peak)}${c.heavy ? ', más del 20 % de tu ingreso mensual: prueba con un monto menor' : ''}.`;
  if (c.heavy) el.classList.add('warn');
}
function saveChallenge() {
  const c = readChallenge();
  if (!(c.step > 0) || c.step >= 1e8) { $('#challenge-form .error').textContent = 'Escribe un monto mayor que cero.'; $('#step').focus(); return; }
  const old = state.savings;
  state.savings = { ...old, challenges: old.challenges.concat(c) };
  if (!save()) { state.savings = old; return; }
  $('#sheet').close(); render(); toast('Reto iniciado. Hoy toca tu primera aportación.');
}
function removeChallenge(id) {
  const old = state.savings.challenges;
  state.savings = { ...state.savings, challenges: old.filter((c) => c.id !== id) };
  if (!save()) { state.savings = { ...state.savings, challenges: old }; return; }
  render(); toast('Reto quitado. Lo aportado sigue en tu fondo.', () => { state.savings = { ...state.savings, challenges: old }; save(); render(); });
}
function openPay(ref) {
  const [id, which] = ref.split(':'), x = state.savings.challenges.find((c) => c.id === id);
  if (!x) return;
  const c = Core.challenge(state, x, today()), ns = which === 'all' ? c.pending : [Number(which)];
  if (!ns.length || ns.some((n) => c.done.has(n))) return;
  openAmount('in', { ch: id, ns, amount: Core.stepsSum(c, ns), note: `${c.name}: ${ns.length > 1 ? `${ns.length} aportaciones` : `${c.unit} ${ns[0]}`}` });
}
function savePlan(form) {
  const f = new FormData(form), v = {};
  for (const k of ['monthly', 'perPeriod', 'income']) {
    v[k] = readAmount(f.get(k));
    if (!Number.isFinite(v[k]) || v[k] >= 1e12) { $('#plan-error').textContent = 'Hay un importe que no se entiende. Usa solo números.'; form.elements[k].focus(); return; }
  }
  const old = state;
  state = { ...state, savings: { ...state.savings, monthly: v.monthly, perPeriod: v.perPeriod }, settings: { ...state.settings, income: v.income } };
  if (!save()) { state = old; return; }
  render(); scrollTo(0, 0); toast('Plan guardado');
}
const radios = (name, list, cur) => list.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}"${v === cur ? ' checked' : ''}><span>${t}</span></label>`).join('');
// Formularios cortos: dinero disponible, aportar y retirar
let pay = null; // aportación de un reto: importe fijo
function openAmount(kind, forChallenge = null) {
  pay = forChallenge;
  const d = $('#sheet'), plan = Core.savingsPlan(state, today()), money = kind === 'money', ready = Core.walletOf(state).ready;
  const title = money ? 'Mi dinero' : pay ? 'Aportar al reto' : kind === 'in' ? 'Aportar al fondo' : 'Retirar del fondo';
  const def = kind === 'in' ? Math.max(0, Core.round2(plan.perPeriod - plan.saved)) || '' : '';
  d.innerHTML = `<form id="amount-form" class="sheet" data-kind="${kind}" novalidate><div class="line"><h2 id="sheet-title">${title}</h2><button type="button" class="x" data-do="close" aria-label="Cerrar">✕</button></div>
    ${money ? `<fieldset class="seg two-seg"><legend>¿Dónde está?</legend>${radios('from', [['efectivo', 'Efectivo'], ['debito', 'Débito']], 'efectivo')}</fieldset>
    <fieldset class="seg two-seg"><legend>¿Qué quieres hacer?</legend>${radios('mode', [['add', 'Agregar dinero'], ['set', 'Poner el total']], ready ? 'add' : 'set')}</fieldset>`
    : `<fieldset class="seg"><legend>${kind === 'in' ? '¿De dónde sale?' : '¿A dónde va?'}</legend>${radios('from', [['efectivo', 'Efectivo'], ['debito', 'Débito'], ['', kind === 'in' ? 'Ya lo tenía' : 'Otro']], 'debito')}</fieldset>`}
    <label>${pay ? esc(pay.note) : `Importe (${state.settings.currency})`}<input id="amount2" name="amount" class="amount" inputmode="decimal" autocomplete="off" placeholder="0" value="${pay ? pay.amount : def}"${pay ? ' readonly' : ''}></label>
    ${money ? '<p class="muted small">«Agregar» suma un ingreso. «Poner el total» sirve para anotar lo que tienes ahora mismo.</p>' : `${pay ? '' : '<label>Nota (opcional)<input name="note" maxlength="120" autocomplete="off"></label>'}<p class="muted small">No cuenta como gasto ni afecta tus límites.</p>`}
    <p class="error" role="alert"></p><button class="btn">Guardar</button></form>`;
  if (!d.open) d.showModal();
  if (!pay) $('#amount2').focus();
}
function saveAmount(form) {
  const f = new FormData(form), kind = form.dataset.kind, n = pay ? pay.amount : readAmount(f.get('amount')), from = f.get('from'), set = f.get('mode') === 'set';
  const bad = (t) => { $('.error', form).textContent = t; $('#amount2').focus(); };
  if (!Number.isFinite(n) || n >= 1e12 || (n <= 0 && !(set && f.get('amount').trim()))) return bad(set ? 'Escribe el total que tienes.' : 'Escribe un importe mayor que cero.');
  if (kind === 'out' && n > Core.fundOf(state.savings.moves)) return bad(`Tu fondo tiene ${Core.money(Core.fundOf(state.savings.moves), state.settings.currency)}.`);
  const old = state;
  state = { ...state, wallet: { ...state.wallet } };
  if (kind === 'money') (set ? Core.setBalance : Core.addMoney)(state, from, n, today());
  else state.savings = { ...state.savings, moves: state.savings.moves.concat({ id: newId(), date: today(), amount: n, out: kind === 'out', from, ...(pay ? { note: pay.note, ch: pay.ch, ns: pay.ns } : { note: f.get('note').trim() }) }) };
  if (!save()) { state = old; return; }
  $('#sheet').close(); render();
  toast(kind === 'money' ? `Total: ${Core.money(Core.walletOf(state).total, state.settings.currency)}` : kind === 'in' ? 'Ahorro registrado' : 'Retiro registrado');
}
function removeMove(id) {
  const old = state.savings, moves = old.moves.filter((m) => m.id !== id);
  if (Core.fundOf(moves) < 0) { toast('No se puede eliminar: ya retiraste parte de ese dinero.'); return; }
  state.savings = { ...old, moves };
  if (!save()) { state.savings = old; return; }
  render(); toast('Movimiento eliminado', () => { state.savings = { ...state.savings, moves: old.moves }; save(); render(); });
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
  const mids = new Set(state.savings.moves.map((m) => m.id)), sv = state.savings;
  state = { ...state, expenses: state.expenses.concat(add), wallet: { ...inc.wallet, ...state.wallet },
    savings: { monthly: sv.monthly || inc.savings.monthly, perPeriod: sv.perPeriod || inc.savings.perPeriod, moves: sv.moves.concat(inc.savings.moves.filter((m) => !mids.has(m.id))),
      challenges: sv.challenges.concat(inc.savings.challenges.filter((c) => !sv.challenges.some((x) => x.id === c.id))) }, settings: state.settings.limitsLog.length ? state.settings : inc.settings };
  if (!save()) { state = old; return; }
  render(); toast(`${add.length} gasto${add.length === 1 ? '' : 's'} recuperado${add.length === 1 ? '' : 's'}`);
}

// ---------- Formulario de gasto ----------
function openSheet(id) {
  const e = state.expenses.find((x) => x.id === id), d = $('#sheet');
  const v = e || { amount: '', method: lastMethod, cat: 'comida', date: today(), note: '' };
  d.innerHTML = `<form id="expense" class="sheet" data-id="${e ? e.id : ''}" novalidate><div class="line"><h2 id="sheet-title">${e ? 'Editar gasto' : 'Nuevo gasto'}</h2><button type="button" class="x" data-do="close" aria-label="Cerrar">✕</button></div>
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
const VIEWS = { resumen: viewResumen, gastos: viewGastos, limites: viewLimites, ahorro: viewAhorro, exportar: viewExportar };
const tab = () => { const h = location.hash.slice(1); return Object.hasOwn(VIEWS, h) ? h : 'resumen'; };
function render() {
  if (Pin.locked()) return; // bloqueada no se dibuja ningún dato
  $('#view').innerHTML = VIEWS[tab()]();
  document.querySelectorAll('nav a').forEach((a) => (a.hash === '#' + tab() ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  $('#add').hidden = tab() !== 'resumen' && tab() !== 'gastos';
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
  money: () => openAmount('money'), 'save-in': () => openAmount('in'), 'save-out': () => openAmount('out'), 'move-del': removeMove,
  'ch-new': openChallenge, 'ch-pay': openPay, 'ch-del': removeChallenge,
  export: doExport,
  backup: () => Exporter.save(new Blob([JSON.stringify(state)], { type: 'application/json' }), `mis-gastos-copia_${today()}.json`)
    .then(() => toast(window.AndroidApp ? 'Copia guardada en Descargas' : 'Copia descargada'), () => toast('No se pudo guardar la copia.')),
};
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-do]');
  if (b) DO[b.dataset.do](b.dataset.id, b);
  else if (ev.target === $('#sheet')) $('#sheet').close();
});
document.addEventListener('submit', (ev) => { ev.preventDefault(); if (ev.target.id === 'expense') saveExpense(); else if (ev.target.id === 'plan') savePlan(ev.target); else if (ev.target.id === 'challenge-form') saveChallenge(); else if (ev.target.id === 'amount-form') saveAmount(ev.target); else saveLimits(ev.target); });
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'q') { filter.q = ev.target.value; filter.shown = 100; $('#list').innerHTML = listHtml(); }
  else if (ev.target.closest('#expense')) hint();
  else if (ev.target.closest('#challenge-form')) {
    if (ev.target.name === 'type') $('#step').value = ev.target.value === '52' ? '10' : '1';
    challengeInfo();
  }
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
  if (!$('#sheet').open && tab() !== 'limites' && tab() !== 'ahorro') render();
});
// El botón atrás de Android cierra primero el formulario
window.appBack = () => { if (Pin.back()) return true; if (Pin.locked()) { lockApp(); window.AndroidApp.leave(); return true; } const d = $('#sheet'); if (!d.open) return false; d.close(); return true; };

lockApp(); route(); syncWidget();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && !window.AndroidApp) navigator.serviceWorker.register('sw.js').catch(() => {});
