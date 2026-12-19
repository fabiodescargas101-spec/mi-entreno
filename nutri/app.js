'use strict';
/* Mi Plato: contador de calorías, peso y medidas. App aparte (sin ejercicios) pensada para iPhone:
 * se instala desde Safari con «Compartir → Agregar a pantalla de inicio». Reutiliza la base de alimentos (../foods.js)
 * y el módulo de nutrición (../nutricion.js) de Mi Entreno. Los datos se guardan solo en el teléfono. */
window.NUT_BASE = '../';

// ============ Utilidades (las mismas que usa nutricion.js) ============
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const todayStr = (d = new Date()) => d.toLocaleDateString('sv-SE');
const parseDay = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const num = (n, d = 1) => Number(n).toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: d });
const fmtDay = (s, opts = { day: 'numeric', month: 'short' }) => parseDay(s).toLocaleDateString('es-MX', opts);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const toNum = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
const DAY = 86400000;

// ============ Datos ============
const KEY = 'miplato:datos:v1', SYNC_KEY = 'miplato:ajustes:v1';
const defaults = () => ({ version: 1, app: 'miplato', profile: { name: '', sex: '', birthYear: '', heightCm: '', startWeight: '', goalWeight: '', activity: '1.375' },
  weights: [], measures: [], days: {}, food: {}, customFoods: [], updatedAt: 0 });
function normalize(s) {
  const d = defaults();
  return { ...d, ...s, app: 'miplato', profile: { ...d.profile, ...(s.profile || {}) }, weights: s.weights || [], measures: s.measures || [], days: s.days || {}, food: s.food || {}, customFoods: s.customFoods || [] };
}
function loadState() { try { const j = localStorage.getItem(KEY); return j ? normalize(JSON.parse(j)) : defaults(); } catch (e) { return defaults(); } }
let state = loadState();
let sync = (() => { try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || {}; } catch (e) { return {}; } })(); // clave de Gemini, solo en este teléfono
const saveSync = () => { try { localStorage.setItem(SYNC_KEY, JSON.stringify(sync)); } catch (e) {} };

const Backup = { // copia en IndexedDB por si Safari borra el almacenamiento simple
  db() { return this._db || (this._db = new Promise((res, rej) => { const r = indexedDB.open('miplato', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); },
  async put(json) { try { const db = await this.db(); db.transaction('kv', 'readwrite').objectStore('kv').put(json, 'state'); } catch (e) {} },
  async get() { try { const db = await this.db(); return await new Promise((res) => { const r = db.transaction('kv').objectStore('kv').get('state'); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch (e) { return null; } },
};
function save() {
  state.updatedAt = Date.now(); const json = JSON.stringify(state);
  try { localStorage.setItem(KEY, json); } catch (e) { toast('No se pudo guardar en el teléfono'); }
  Backup.put(json);
}
(async () => { // si el almacenamiento simple se perdió, recupera la copia
  if (state.updatedAt) return; const j = await Backup.get(); if (!j) return;
  try { const s = JSON.parse(j); if (s.updatedAt) { state = normalize(s); localStorage.setItem(KEY, j); render(); toast('Datos recuperados de la copia'); } } catch (e) {}
})();
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}

// ============ Cálculos ============
const sortedWeights = () => [...state.weights].sort((a, b) => a.date.localeCompare(b.date));
const currentWeight = () => { const w = sortedWeights(); return w.length ? w[w.length - 1].kg : (toNum(state.profile.startWeight) || 70); };
function goalInfo() {
  const w = sortedWeights(), p = state.profile, goal = toNum(p.goalWeight);
  const current = w.length ? w[w.length - 1].kg : toNum(p.startWeight);
  const start = toNum(p.startWeight) ?? (w.length ? w[0].kg : null);
  const info = { current, start, goal, hasGoal: goal != null && current != null && start != null };
  const h = toNum(p.heightCm); if (current != null && h) info.bmi = current / ((h / 100) ** 2);
  if (!info.hasGoal) return info;
  info.losing = goal < start; info.remaining = info.losing ? current - goal : goal - current; info.done = info.remaining <= 0;
  info.pct = Math.abs(start - goal) ? clamp(1 - Math.max(0, info.remaining) / Math.abs(start - goal), 0, 1) : 1;
  return info;
}
function bmrNow() {
  const p = state.profile, h = toNum(p.heightCm), y = toNum(p.birthYear);
  if (!h || !y || !p.sex) return null;
  return 10 * currentWeight() + 6.25 * h - 5 * (new Date().getFullYear() - y) + (p.sex === 'h' ? 5 : -161); // Mifflin-St Jeor
}
const ACTIVITY_LEVELS = [['1.2', 'Sedentario: oficina, casi sin caminar'], ['1.375', 'Ligero: caminas algo o ejercicio 1–3 días'], ['1.55', 'Moderado: ejercicio 3–5 días o mucho de pie'], ['1.725', 'Activo: ejercicio 6–7 días o trabajo físico'], ['1.9', 'Muy activo: trabajo físico duro y entrenas']];
function dayCalories(day = todayStr()) {
  const bmr = bmrNow(); if (!bmr) return null;
  const factor = toNum(state.profile.activity) || 1.375, extra = (state.days[day] || {}).kcalOut || 0;
  return { bmr, neat: bmr * (factor - 1), ex: extra, total: bmr * factor + extra, eaten: eatenOn(day) };
}
function intakeTarget() {
  const c = dayCalories(); if (!c) return null;
  const g = goalInfo(), base = bmrNow() * (toNum(state.profile.activity) || 1.375);
  let adj = 0, why = 'para mantener tu peso';
  if (g.hasGoal && !g.done) { adj = g.losing ? -Math.min(550, base * 0.25) : 350; why = `para ${g.losing ? 'bajar ~0,5' : 'subir ~0,3'} kg por semana`; }
  const floor = g.losing ? (state.profile.sex === 'm' ? 1200 : 1500) : 0;
  return { avg: base, target: Math.max(floor, base + adj), why };
}
const MEASURES = [['neck', 'Cuello'], ['chest', 'Pecho'], ['arm', 'Brazo'], ['waist', 'Cintura'], ['hip', 'Cadera'], ['thigh', 'Muslo'], ['calf', 'Pantorrilla']];
const sortedMeasures = () => [...state.measures].sort((a, b) => a.date.localeCompare(b.date));
function bodyFat(m) { // método de la Marina de EE. UU.
  if (!m) return null; if (m.fat) return m.fat;
  const h = toNum(state.profile.heightCm), sx = state.profile.sex;
  if (!h || !m.neck || !m.waist) return null;
  if (sx === 'h' && m.waist > m.neck) return 495 / (1.0324 - 0.19077 * Math.log10(m.waist - m.neck) + 0.15456 * Math.log10(h)) - 450;
  if (sx === 'm' && m.hip && m.waist + m.hip > m.neck) return 495 / (1.29579 - 0.35004 * Math.log10(m.waist + m.hip - m.neck) + 0.221 * Math.log10(h)) - 450;
  return null;
}
const fatLabel = (f, sx) => { const t = sx === 'm' ? [21, 25, 32] : [14, 18, 25]; return f < t[0] ? 'Atlético' : f < t[1] ? 'En forma' : f < t[2] ? 'Normal' : 'Alto'; };

// ============ Interfaz ============
let tab = 'nutricion', modalBack = null, curView = null;
const view = () => $('#view');
function ringSvg(frac, cls = '') {
  const r = 52, c = 2 * Math.PI * r, f = clamp(frac, 0, 1);
  return `<svg viewBox="0 0 130 130" class="ring ${cls}" aria-hidden="true"><circle cx="65" cy="65" r="${r}" class="ring-bg"/><circle cx="65" cy="65" r="${r}" class="ring-fg" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 65 65)"/></svg>`;
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 3200); }
function openModal(html) { modalBack = null; curView = null; $('#modal-body').innerHTML = html; $('#modal').classList.add('open'); $('#modal').scrollTop = 0; $('#modal-body').scrollTop = 0; }
function closeModal() { modalBack = null; curView = null; $('#modal').classList.remove('open'); }
function go(t) { tab = t; closeModal(); render(); window.scrollTo(0, 0); }
function render() {
  document.documentElement.dataset.theme = 'nebula';
  document.querySelectorAll('.nav button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  if (!state.profile.sex && tab === 'nutricion' && !render._asked) { render._asked = true; setTimeout(() => toast('Completa tu perfil para calcular tus calorías'), 600); }
  ({ nutricion: renderNutricion, cuerpo: renderCuerpo, perfil: renderPerfil })[tab]();
}
const stat = (val, label) => `<div class="stat"><b>${val}</b><small>${label}</small></div>`;
function sparkline(vals) {
  if (vals.length < 2) return '';
  const mn = Math.min(...vals), mx = Math.max(...vals), w = 300, h = 70, sp = mx - mn || 1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1) * w).toFixed(1)},${(h - 6 - (v - mn) / sp * (h - 12)).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" class="spark" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

// ---------- Cuerpo: peso, medidas y calorías ----------
function renderCuerpo() {
  const g = goalInfo(), c = dayCalories(), t = intakeTarget(), ms = sortedMeasures(), last = ms[ms.length - 1], first = ms[0];
  const w = sortedWeights(), bf = bodyFat(last);
  const delta = (k) => (first && last && first !== last && first[k] != null && last[k] != null ? last[k] - first[k] : null);
  view().innerHTML = `
    <div class="row between page-head"><h1>Cuerpo</h1></div>
    <div class="card"><div class="row between"><h3>⚖️ Peso</h3><button class="btn small" data-action="weight">+ Registrar</button></div>
      ${g.current != null ? `<div class="stats">${stat(`${num(g.current)} kg`, 'actual')}${g.hasGoal ? stat(`${num(g.goal)} kg`, 'meta') : ''}${g.bmi ? stat(num(g.bmi), 'IMC') : ''}</div>
        ${g.hasGoal ? `<div class="bar"><span style="width:${(g.pct * 100).toFixed(1)}%"></span></div><p class="small">${g.done ? '🎉 ¡Meta conseguida!' : `Te faltan <b>${num(g.remaining)} kg</b> para tu meta.`}</p>` : '<p class="muted small">Pon tu peso meta en Perfil.</p>'}
        ${sparkline(w.slice(-30).map((x) => x.kg))}` : '<p class="muted">Registra tu peso para empezar.</p>'}
      ${w.length ? `<ul class="log">${w.slice(-5).reverse().map((x) => `<li><span class="grow">${fmtDay(x.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span><b>${num(x.kg)} kg</b><button class="x" data-action="weight-del" data-date="${x.date}" aria-label="Borrar">✕</button></li>`).join('')}</ul>` : ''}</div>

    <div class="card"><div class="row between"><h3>📏 Medidas</h3><button class="btn small" data-action="measure">+ Medir</button></div>
      ${last ? `<p class="muted small mt0">Última: ${fmtDay(last.date, { day: 'numeric', month: 'long' })}${first !== last ? ` · cambios desde el ${fmtDay(first.date)}` : ''}</p>
        <div class="meas-grid">${MEASURES.filter(([k]) => last[k] != null).map(([k, l]) => { const d = delta(k); return `<div class="meas"><small>${l}</small><b>${num(last[k])} cm</b>${d != null ? `<span class="${d < 0 ? 'down' : d > 0 ? 'up' : ''}">${d > 0 ? '+' : ''}${num(d)}</span>` : ''}</div>`; }).join('')}</div>
        ${bf ? `<p class="tip">Grasa corporal estimada: <b>${num(bf)} %</b> (${fatLabel(bf, state.profile.sex)}) · masa grasa ${num(currentWeight() * bf / 100)} kg · masa magra ${num(currentWeight() * (1 - bf / 100))} kg</p>` : '<p class="muted small">Con cuello, cintura (y cadera, en mujer) más tu altura y sexo en Perfil, calculo tu % de grasa.</p>'}
        <button class="link" data-action="measure-hist">Ver historial</button>` : '<p class="muted small">Cuello, pecho, brazo, cintura, cadera, muslo y pantorrilla. Mide cada 1–2 semanas, por la mañana.</p>'}</div>

    <div class="card"><h3>🔥 Calorías</h3>
      ${c ? `<div class="stats">${stat(num(c.bmr, 0), 'basal')}${stat(num(c.total, 0), 'gasto del día')}${stat(num(t.target, 0), 'meta a comer')}</div>
        <p class="muted small">Basal: lo que gastas en reposo (fórmula Mifflin-St Jeor con tu peso, altura, edad y sexo). Gasto del día: basal × tu nivel de actividad${c.ex ? ` + ${num(c.ex, 0)} kcal de ejercicio anotado` : ''}. Meta: ${esc(t.why)}.</p>
        <button class="btn ghost small" data-action="kcal-out">🏃 Anotar calorías de ejercicio de hoy${c.ex ? ` (${num(c.ex, 0)})` : ''}</button>`
        : '<p class="muted">Completa sexo, año de nacimiento y altura en Perfil para calcularlas.</p><button class="btn ghost" data-action="tab" data-tab="perfil">Ir a Perfil</button>'}</div>`;
}
function weightModal() {
  openModal(`<h2>Registrar peso</h2><label>Fecha<input type="date" id="w-date" value="${todayStr()}" max="${todayStr()}"></label>
    <label>Peso (kg)<input id="w-kg" inputmode="decimal" placeholder="${num(currentWeight())}" autofocus></label>
    <button class="btn block" data-action="weight-save">Guardar</button><button class="btn ghost block" data-action="close">Cancelar</button>`);
}
function measureModal() {
  const l = sortedMeasures().slice(-1)[0] || {};
  openModal(`<h2>Medidas (cm)</h2><label>Fecha<input type="date" id="m-date" value="${todayStr()}" max="${todayStr()}"></label>
    <div class="grid2">${MEASURES.map(([k, n]) => `<label>${n}<input id="m-${k}" inputmode="decimal" placeholder="${l[k] != null ? num(l[k]) : ''}"></label>`).join('')}
    <label>% grasa (si lo sabes)<input id="m-fat" inputmode="decimal" placeholder="opcional"></label></div>
    <p class="muted small">Mide con cinta, sin apretar. Cintura a la altura del ombligo; cadera en la parte más ancha; cuello bajo la nuez.</p>
    <button class="btn block" data-action="measure-save">Guardar</button><button class="btn ghost block" data-action="close">Cancelar</button>`);
}
function measureHist() {
  const ms = sortedMeasures().reverse();
  openModal(`<h2>Historial de medidas</h2>${ms.map((m) => `<div class="card small"><div class="row between"><b>${fmtDay(m.date, { day: 'numeric', month: 'long', year: 'numeric' })}</b><button class="x" data-action="measure-del" data-date="${m.date}" aria-label="Borrar">✕</button></div>
    <p class="small mt0">${MEASURES.filter(([k]) => m[k] != null).map(([k, l]) => `${l} ${num(m[k])}`).join(' · ')}${bodyFat(m) ? ` · grasa ${num(bodyFat(m))} %` : ''}</p></div>`).join('')}
    <button class="btn ghost block" data-action="close">Cerrar</button>`);
}

// ---------- Perfil ----------
function renderPerfil() {
  const p = state.profile;
  view().innerHTML = `
    <div class="row between page-head"><h1>Perfil</h1></div>
    <div class="card"><h3>Tus datos</h3>
      <label>Nombre<input data-p="name" value="${esc(p.name)}" placeholder="Opcional"></label>
      <label>Sexo<select data-p="sex"><option value="">—</option><option value="h" ${p.sex === 'h' ? 'selected' : ''}>Hombre</option><option value="m" ${p.sex === 'm' ? 'selected' : ''}>Mujer</option></select></label>
      <div class="grid2"><label>Año de nacimiento<input data-p="birthYear" inputmode="numeric" value="${esc(p.birthYear)}" placeholder="1990"></label>
      <label>Altura (cm)<input data-p="heightCm" inputmode="decimal" value="${esc(p.heightCm)}" placeholder="170"></label>
      <label>Peso inicial (kg)<input data-p="startWeight" inputmode="decimal" value="${esc(p.startWeight)}"></label>
      <label>Peso meta (kg)<input data-p="goalWeight" inputmode="decimal" value="${esc(p.goalWeight)}"></label></div>
      <label>Nivel de actividad<select data-p="activity">${ACTIVITY_LEVELS.map(([v, l]) => `<option value="${v}" ${String(p.activity) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <p class="muted small">Con estos datos calculo tu gasto y tu meta de calorías y macros.</p></div>
    <div class="card"><h3>📷 Foto del plato con IA</h3><p class="muted small">Opcional: con una clave gratuita de Gemini, la app reconoce el plato de una foto y estima sus calorías.</p>
      <button class="btn ghost" data-action="nut-settings">Configurar clave</button></div>
    <div class="card"><h3>💾 Respaldo</h3>
      <p class="muted small">Tus datos viven solo en este teléfono. Guarda una copia de vez en cuando (por ejemplo en Archivos o iCloud Drive).</p>
      <div class="row"><button class="btn" data-action="export">⬇ Guardar copia</button><label class="btn ghost file">⬆ Restaurar copia<input type="file" id="import" accept="*/*" hidden></label></div>
      <p class="muted small">También puedes restaurar aquí un respaldo de <b>Mi Entreno</b> (Android): se traen tus comidas, peso y medidas.</p></div>
    <div class="card"><h3>📲 Instalar en iPhone</h3><ol class="steps small"><li>Abre esta página en <b>Safari</b>.</li><li>Toca <b>Compartir</b> (cuadro con flecha ↑).</li><li>Elige <b>Agregar a pantalla de inicio</b> → <b>Agregar</b>.</li></ol></div>
    <p class="muted small center">Mi Plato · base de alimentos: valores aproximados (USDA, SMAE) · productos: Open Food Facts (ODbL). Orientativo: no sustituye a un profesional de la salud.</p>`;
}
async function exportData() {
  const json = JSON.stringify(state), name = `mi-plato-respaldo-${todayStr()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Respaldo Mi Plato' }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function importData(f) {
  const fr = new FileReader();
  fr.onload = () => { try {
    const t = String(fr.result).replace(/^\uFEFF/, ''); const s = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
    if (!s.food && !s.weights && !s.measures) throw new Error();
    if (!confirm('¿Reemplazar los datos de este teléfono por los del archivo?')) return;
    const keep = ['profile', 'weights', 'measures', 'days', 'food', 'customFoods'];
    state = normalize(Object.fromEntries(keep.filter((k) => s[k]).map((k) => [k, s[k]])));
    if (s.profile) state.profile = { ...defaults().profile, ...Object.fromEntries(Object.keys(defaults().profile).map((k) => [k, s.profile[k] ?? defaults().profile[k]])) };
    save(); render(); toast('Datos restaurados');
  } catch (e) { toast('Ese archivo no es un respaldo válido'); } };
  fr.readAsText(f, 'utf-8');
}

// ============ Eventos ============
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-action],[data-tab]');
  if (!el) { if (ev.target.id === 'modal') closeModal(); return; }
  if (el.matches('.nav button')) return go(el.dataset.tab);
  const a = el.dataset.action;
  switch (a) {
    case 'tab': return go(el.dataset.tab);
    case 'close': return closeModal();
    case 'weight': return weightModal();
    case 'weight-save': { const kg = toNum($('#w-kg').value), date = $('#w-date').value || todayStr(); if (!kg || kg < 20 || kg > 400) return toast('Escribe tu peso en kg');
      state.weights = state.weights.filter((x) => x.date !== date).concat({ date, kg }); if (!toNum(state.profile.startWeight)) state.profile.startWeight = kg; save(); closeModal(); render(); return toast('Peso guardado'); }
    case 'weight-del': if (confirm('¿Borrar este peso?')) { state.weights = state.weights.filter((x) => x.date !== el.dataset.date); save(); render(); } return;
    case 'measure': return measureModal();
    case 'measure-save': { const date = $('#m-date').value || todayStr(), m = { date };
      MEASURES.forEach(([k]) => { const v = toNum($(`#m-${k}`).value); if (v) m[k] = v; }); const f = toNum($('#m-fat').value); if (f) m.fat = f;
      if (Object.keys(m).length < 2) return toast('Escribe al menos una medida');
      state.measures = state.measures.filter((x) => x.date !== date).concat(m); save(); closeModal(); render(); return toast('Medidas guardadas'); }
    case 'measure-hist': return measureHist();
    case 'measure-del': if (confirm('¿Borrar estas medidas?')) { state.measures = state.measures.filter((x) => x.date !== el.dataset.date); save(); closeModal(); render(); } return;
    case 'kcal-out': { const d = todayStr(), cur = (state.days[d] || {}).kcalOut || '';
      const v = prompt('Calorías de ejercicio de hoy (de tu reloj o app). Deja vacío para quitar:', cur); if (v === null) return;
      state.days[d] = { ...(state.days[d] || {}), kcalOut: Math.max(0, Math.round(toNum(v) || 0)) }; save(); return render(); }
    case 'log': { const d = nutDay || todayStr(), cur = (state.days[d] || {}).kcalIn || '';
      const v = prompt('Calorías rápidas (sin detalle). Deja vacío para quitar:', cur); if (v === null) return;
      state.days[d] = { ...(state.days[d] || {}), kcalIn: Math.max(0, Math.round(toNum(v) || 0)) }; save(); return render(); }
    case 'export': return exportData();
    default: if (a) nutAction(a, el);
  }
});
document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.dataset.p) { state.profile[t.dataset.p] = t.value.trim(); save(); }
  if (t.id === 'import' && t.files[0]) { importData(t.files[0]); t.value = ''; }
});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
render();
