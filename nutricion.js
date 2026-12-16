'use strict';
/* Nutrición: registro de comidas con base de alimentos latinoamericanos, Open Food Facts (código de barras y búsqueda)
 * y estimación por foto con IA (Gemini, con tu propia clave). Se carga antes de app.js y usa sus utilidades al ejecutarse. */

const FD = window.FOODS;
const MEALS = [['desayuno', '🌅 Desayuno'], ['comida', '🍽️ Comida'], ['cena', '🌙 Cena'], ['colacion', '🍎 Colaciones']];
const OFF_FIELDS = 'code,product_name,product_name_es,brands,nutriments,serving_size,serving_quantity,quantity,image_front_small_url';
let nutDay = null, nutQuery = '', nutCat = '', nutMeal = 'comida', nutPick = null, nutOnline = null, nutAI = null;

const r1n = (v) => Math.round(v * 10) / 10;
const foodsOn = (day) => (state.food && state.food[day]) || [];
function foodTotals(day) {
  return foodsOn(day).reduce((a, x) => ({ kcal: a.kcal + x.kcal, p: a.p + x.p, c: a.c + x.c, f: a.f + x.f }), { kcal: 0, p: 0, c: 0, f: 0 });
}
const eatenOn = (day) => foodTotals(day).kcal + ((state.days[day] || {}).kcalIn || 0);
function macroTargets() {
  const t = intakeTarget(), kcal = t ? t.target : 2000, kg = currentWeight(), g = goalInfo();
  const p = kg * (g.losing ? 1.8 : 1.6), f = kcal * 0.28 / 9, c = Math.max(0, (kcal - p * 4 - f * 9) / 4);
  return { kcal, p, c, f, why: t ? t.why : 'valor de referencia: completa tu perfil para personalizarlo' };
}
const allFoods = () => [...(state.customFoods || []), ...FD.FOODS];
const findFood = (id) => allFoods().find((x) => x.id === id) || (nutOnline || []).find((x) => x.id === id) || (nutAI && nutAI.items || []).find((x) => x.id === id);
const defaultMeal = () => { const h = new Date().getHours(); return h < 11 ? 'desayuno' : h < 17 ? 'comida' : h < 21 ? 'cena' : 'colacion'; };
const macroBar = (label, v, t, cls) => `<div class="mb"><div class="row between small"><span>${label}</span><span><b>${num(v, 0)}</b> / ${num(t, 0)} g</span></div><div class="bar thin ${cls}"><span style="width:${clamp(v / t * 100, 0, 100).toFixed(1)}%"></span></div></div>`;

// ---------- Pestaña Nutrición ----------
function renderNutricion() {
  const day = nutDay || todayStr(), isToday = day === todayStr();
  const tot = foodTotals(day), quick = (state.days[day] || {}).kcalIn || 0, eaten = tot.kcal + quick, T = macroTargets();
  const left = T.kcal - eaten;
  const c = dayCalories(day);
  view().innerHTML = `
    <div class="row between page-head"><h1>Nutrición</h1><button class="icon round" data-action="nut-settings" aria-label="Ajustes de nutrición">⚙</button></div>
    <div class="day-nav"><button class="icon" data-action="nut-day" data-d="-1" aria-label="Día anterior">‹</button><b>${isToday ? 'Hoy' : fmtDay(day, { weekday: 'long', day: 'numeric', month: 'short' })}</b><button class="icon" data-action="nut-day" data-d="1" ${isToday ? 'disabled' : ''} aria-label="Día siguiente">›</button></div>
    <div class="card nut-sum">
      <button class="ring-wrap nut-ring" data-action="nut-info">${ringSvg(eaten / T.kcal, eaten > T.kcal ? 'over' : '')}<span class="ring-c"><small>${left >= 0 ? 'Te quedan' : 'Te pasaste'}</small><b>${num(Math.abs(left), 0)}</b><span>kcal de ${num(T.kcal, 0)}</span></span></button>
      <div class="nut-macros">
        <div class="row between small"><span>Comidas</span><b>${num(eaten, 0)} kcal</b></div>
        ${c ? `<div class="row between small muted"><span>Gastadas (estimado)</span><span>${num(c.total, 0)} kcal</span></div>` : ''}
        ${macroBar('Proteína', tot.p, T.p, 'mp')}${macroBar('Carbohidratos', tot.c, T.c, 'mc')}${macroBar('Grasa', tot.f, T.f, 'mf')}
      </div>
    </div>
    <div class="nut-actions">
      <button class="nact" data-action="nut-add" data-meal="${defaultMeal()}"><span>🔍</span>Buscar alimento</button>
      <button class="nact" data-action="nut-photo"><span>📷</span>Foto del plato</button>
      <button class="nact" data-action="nut-barcode"><span>▥</span>Código de barras</button>
      <button class="nact" data-action="nut-custom"><span>✍️</span>Alimento propio</button>
    </div>
    ${MEALS.map(([k, l]) => { const items = foodsOn(day).filter((x) => x.meal === k); const kc = items.reduce((a, x) => a + x.kcal, 0);
      return `<div class="card meal"><div class="row between"><h3>${l}</h3><span class="small">${kc ? `<b>${num(kc, 0)}</b> kcal` : ''}</span></div>
        ${items.length ? `<ul class="meal-list">${items.map((x) => `<li><button class="ml-main" data-action="nut-edit" data-id="${x.id}"><b>${esc(x.name)}</b><small class="muted">${esc(qtyLabel(x))} · P ${num(x.p, 0)} · C ${num(x.c, 0)} · G ${num(x.f, 0)}</small></button><span class="ml-k">${num(x.kcal, 0)}</span><button class="x" data-action="nut-del" data-id="${x.id}" aria-label="Quitar">✕</button></li>`).join('')}</ul>` : ''}
        <button class="link" data-action="nut-add" data-meal="${k}">+ Añadir a ${l.split(' ').slice(1).join(' ').toLowerCase()}</button></div>`; }).join('')}
    ${quick ? `<div class="card small"><div class="row between"><span>⚡ Calorías rápidas (sin detalle)</span><b>${num(quick, 0)} kcal</b></div><button class="link" data-action="log" data-k="quick">Cambiar</button></div>` : ''}
    <div class="card"><h3>Últimos 7 días</h3>${nutWeekBars(T.kcal)}<p class="muted small">Meta diaria ${num(T.kcal, 0)} kcal (${esc(T.why)}). Proteína ${num(T.p, 0)} g · carbohidratos ${num(T.c, 0)} g · grasa ${num(T.f, 0)} g.</p></div>
    <p class="muted small center">Base de alimentos: valores aproximados de tablas públicas (USDA, SMAE). Productos empaquetados: Open Food Facts (ODbL).</p>`;
}
function qtyLabel(x) { return x.qty === 1 ? x.portion : x.unit === 'g' ? `${num(x.g, 0)} g` : `${num(x.qty, 2)} × ${x.portion}`; }
function nutWeekBars(target) {
  const days = Array.from({ length: 7 }, (_, i) => todayStr(new Date(Date.now() - (6 - i) * DAY)));
  const vals = days.map((d) => eatenOn(d)), max = Math.max(target, ...vals, 1);
  return `<div class="bars kbars nut-bars">${days.map((d, i) => `<div class="bcol"><small>${vals[i] ? num(vals[i] / 1000, 1) + 'k' : ''}</small><div class="b2"><div class="b eat ${vals[i] > target ? 'over' : ''}" style="height:${(vals[i] / max * 100).toFixed(1)}%"></div></div><small class="muted">${parseDay(d).toLocaleDateString('es-ES', { weekday: 'narrow' })}</small></div>`).join('')}</div>`;
}

// ---------- Buscar y añadir ----------
function foodResults() {
  const q = nutQuery.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  let list = allFoods();
  if (nutCat === '★') { const used = recentFoodIds(); list = used.map(findFood).filter(Boolean); }
  else if (nutCat) list = list.filter((x) => x.cat === nutCat);
  if (q) { const words = q.split(/\s+/); list = list.filter((x) => words.every((w) => norm(x.name + ' ' + x.cat).includes(w))); }
  return list.slice(0, 80);
}
function recentFoodIds() {
  const seen = []; Object.keys(state.food || {}).sort().reverse().forEach((d) => state.food[d].forEach((x) => { if (x.fid && !seen.includes(x.fid)) seen.push(x.fid); }));
  return seen.slice(0, 40);
}
const foodRow = (x) => `<button class="card ex-row food-row" data-action="nut-pick" data-id="${esc(x.id)}"><div class="grow"><b>${esc(x.name)}</b><small class="muted">${esc(x.portion)}${x.brand ? ' · ' + esc(x.brand) : ''}${x.src === 'off' ? ' · Open Food Facts' : x.src === 'mine' ? ' · mío' : ''}</small></div><div class="right"><b>${num(x.kcal, 0)}</b><small class="muted">kcal</small></div></button>`;
function addFoodModal(meal) {
  if (meal) nutMeal = meal;
  const recent = recentFoodIds().length;
  openModal(`<div class="food-head"><div class="row between"><h2 class="mb0">Añadir a ${esc(MEALS.find((m) => m[0] === nutMeal)[1])}</h2><button class="icon" data-action="close" aria-label="Cerrar">✕</button></div>
    <input id="food-q" type="search" placeholder="Busca: tacos, tortilla, frijoles, mango…" value="${esc(nutQuery)}" autocomplete="off">
    <div class="chips">${[...(recent ? [['★', '★ Recientes']] : []), ['', 'Todos'], ...FD.CATS.map((c) => [c, c])].map(([k, l]) => `<button class="chip ${nutCat === k ? 'on' : ''}" data-action="nut-cat" data-k="${esc(k)}">${esc(l)}</button>`).join('')}</div></div>
    <div id="food-list"></div>
    <div class="row"><button class="btn ghost small" data-action="nut-off">🌐 Buscar productos en Open Food Facts</button><button class="btn ghost small" data-action="nut-custom">✍️ Crear</button></div>
    <div id="off-list"></div>
    <button class="btn ghost block" data-action="close">Cerrar</button>`);
  renderFoodList();
  curView = () => addFoodModal();
}
function renderFoodList() {
  const box = $('#food-list'); if (!box) return;
  const sh = $('#modal-body'); if (sh && sh.scrollTop > 0) sh.scrollTop = 0; // los resultados nuevos empiezan arriba
  const list = foodResults();
  if (list.length) { box.innerHTML = list.map(foodRow).join(''); return; }
  const norm = (v) => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const words = norm(nutQuery).split(/\s+/).filter((w) => w.length > 3 && !['para', 'con', 'sin'].includes(w));
  const near = words.length ? allFoods().filter((x) => words.some((w) => norm(x.name).includes(w))).slice(0, 12) : [];
  box.innerHTML = `<p class="muted small">No está en la base. ${near.length ? 'Parecidos:' : 'Prueba 📷 Foto del plato, ✍️ Crear o 🌐 Open Food Facts (productos empaquetados).'}</p>${near.map(foodRow).join('')}`;
}
function qtyModal(food, entry) {
  nutPick = { food, entry };
  const qty = entry ? entry.qty : 1, meal = entry ? entry.meal : nutMeal;
  openModal(`<h2>${esc(food.name)}</h2>${food.brand ? `<p class="muted mt0">${esc(food.brand)}</p>` : ''}
    <p class="small muted">1 porción = ${esc(food.portion)}${food.g ? ` (${num(food.g, 0)} g)` : ''} · ${num(food.kcal, 0)} kcal</p>
    <div class="xs-dur"><b class="xs-lbl">PORCIONES</b><div class="stepper"><button data-action="nq" data-d="-0.25" aria-label="Menos">−</button><span><input id="q-n" type="text" inputmode="decimal" value="${num(qty, 2)}"></span><button data-action="nq" data-d="0.25" aria-label="Más">+</button></div></div>
    ${food.g ? `<label>…o escribe los gramos<input id="q-g" type="text" inputmode="decimal" placeholder="${num(food.g * qty, 0)} g"></label>` : ''}
    <label>Comida<select id="q-meal">${MEALS.map(([k, l]) => `<option value="${k}" ${k === meal ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <div class="q-prev" id="q-prev"></div>
    <div class="row"><button class="btn" data-action="nut-save">${entry ? 'Guardar' : 'Añadir'}</button><button class="btn ghost" data-action="nut-back">Volver</button></div>
    ${entry ? '' : `<button class="link" data-action="nut-fav" data-id="${esc(food.id)}">${food.src === 'off' || food.src === 'ai' ? '☆ Guardar en mis alimentos' : ''}</button>`}`);
  updateQtyPrev();
  modalBack = () => (nutPick.entry ? (closeModal()) : addFoodModal());
}
function qtyNow() {
  const f = nutPick.food, gIn = toNum($('#q-g')?.value);
  if (gIn && f.g) return { qty: gIn / f.g, unit: 'g' };
  return { qty: Math.max(0, toNum($('#q-n')?.value) || 0), unit: 'p' };
}
function updateQtyPrev() {
  const f = nutPick.food, { qty } = qtyNow();
  const el = $('#q-prev'); if (el) el.innerHTML = `<div class="stats">${stat(num(f.kcal * qty, 0), 'kcal')}${stat(num(f.p * qty, 1) + ' g', 'proteína')}${stat(num(f.c * qty, 1) + ' g', 'carbos')}${stat(num(f.f * qty, 1) + ' g', 'grasa')}</div>`;
}
function saveEntry() {
  const f = nutPick.food, { qty, unit } = qtyNow(), meal = $('#q-meal').value, day = nutDay || todayStr();
  if (!qty) return toast('Escribe una cantidad');
  const e = { id: nutPick.entry ? nutPick.entry.id : uid(), meal, fid: f.id, name: f.name, portion: f.portion, qty: r1n(qty * 100) / 100, unit, g: f.g ? r1n(f.g * qty) : 0,
    kcal: Math.round(f.kcal * qty), p: r1n(f.p * qty), c: r1n(f.c * qty), f: r1n(f.f * qty), src: f.src };
  if (f.src === 'off' || f.src === 'ai') rememberFood(f);
  state.food[day] = foodsOn(day).filter((x) => x.id !== e.id).concat([e]);
  save(); closeModal(); nutMeal = meal; if (tab === 'nutricion') render(); else go('nutricion');
  toast(`${f.name}: ${e.kcal} kcal`);
}
function rememberFood(f) { // guarda productos de Open Food Facts o de la foto para tenerlos sin conexión
  if (state.customFoods.some((x) => x.id === f.id)) return;
  state.customFoods.push({ ...f, src: f.src === 'off' ? 'off' : 'mine', cat: f.src === 'off' ? 'Productos' : 'Mis alimentos' });
}

// ---------- Alimento propio ----------
function customFoodModal() {
  openModal(`<h2>Alimento propio</h2><p class="muted small">Copia los datos de la etiqueta o de tu receta.</p>
    <label>Nombre<input id="cf-name" placeholder="Ej.: Tacos de la esquina"></label>
    <div class="row"><label>Porción<input id="cf-por" placeholder="1 pieza"></label><label>Gramos (opcional)<input id="cf-g" type="text" inputmode="decimal"></label></div>
    <div class="row"><label>Kcal<input id="cf-k" type="text" inputmode="decimal"></label><label>Proteína g<input id="cf-p" type="text" inputmode="decimal"></label></div>
    <div class="row"><label>Carbohidratos g<input id="cf-c" type="text" inputmode="decimal"></label><label>Grasa g<input id="cf-f" type="text" inputmode="decimal"></label></div>
    <div class="row"><button class="btn" data-action="nut-custom-save">Guardar y añadir</button><button class="btn ghost" data-action="close">Cancelar</button></div>`);
  modalBack = () => addFoodModal();
}

// ---------- Open Food Facts ----------
function offToFood(p) {
  const n = p.nutriments || {}, name = p.product_name_es || p.product_name;
  const k100 = n['energy-kcal_100g'] ?? (n.energy_100g ? n.energy_100g / 4.184 : null);
  if (!name || k100 == null) return null;
  const sq = toNum(p.serving_quantity);
  const g = sq && sq > 0 && sq < 2000 ? sq : 100, k = g / 100;
  return { id: 'off-' + p.code, name, brand: p.brands || '', cat: 'Productos', portion: sq ? (p.serving_size || `${g} g`) : '100 g', g,
    kcal: Math.round(k100 * k), p: r1n((n.proteins_100g || 0) * k), c: r1n((n.carbohydrates_100g || 0) * k), f: r1n((n.fat_100g || 0) * k), src: 'off' };
}
async function offFetch(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('Open Food Facts respondió ' + r.status);
  return r.json();
}
async function offSearch() {
  const q = ($('#food-q')?.value || nutQuery).trim(); const box = $('#off-list');
  if (!q) return toast('Escribe qué producto buscas');
  box.innerHTML = '<p class="muted small">Buscando productos en Open Food Facts…</p>';
  const tries = [ // buscador nuevo (más rápido) y, si falla, el clásico
    async () => { const base = `https://search.openfoodfacts.org/search?page_size=24&langs=es&fields=${OFF_FIELDS}&q=`;
      let d = await offFetch(base + encodeURIComponent(`${q} countries_tags:"en:mexico"`));
      if (!(d.hits || []).length) d = await offFetch(base + encodeURIComponent(q));
      return d.hits || []; },
    async () => { const qs = `search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=24&fields=${OFF_FIELDS}`;
      let d = await offFetch(`https://mx.openfoodfacts.org/cgi/search.pl?${qs}`);
      if (!(d.products || []).length) d = await offFetch(`https://world.openfoodfacts.org/cgi/search.pl?${qs}`);
      return d.products || []; },
  ];
  let list = null, err = null;
  for (const t of tries) { try { list = await t(); if (list.length) break; } catch (e) { err = e; } }
  if (!list && err) {
    box.innerHTML = `<p class="warn-text small">Open Food Facts no respondió (${esc(err.message)}). Su servidor a veces se satura: inténtalo en unos minutos.</p>
      <p class="muted small">Si es un platillo casero (caldo, guisado…), no estará ahí: usa 📷 Foto del plato o ✍️ Crear.</p>`; return;
  }
  nutOnline = (list || []).map(offToFood).filter(Boolean);
  box.innerHTML = nutOnline.length ? `<p class="muted small">${nutOnline.length} productos empaquetados (valores de la etiqueta)</p>` + nutOnline.map(foodRow).join('')
    : '<p class="muted small">No encontré productos empaquetados con ese nombre. Open Food Facts solo tiene productos con etiqueta; para platillos usa 📷 Foto del plato o ✍️ Crear.</p>';
}
async function offByCode(code) {
  toast('Buscando el código ' + code + '…');
  try {
    const d = await offFetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`);
    const f = d.status === 1 || d.product ? offToFood({ code, ...d.product }) : null;
    if (!f) { toast('Ese producto no está en Open Food Facts. Créalo con ✍️.'); return customFoodModal(); }
    nutOnline = [f]; nutMeal = defaultMeal(); qtyModal(f);
  } catch (e) { toast('No se pudo consultar el código: ' + e.message); }
}

// ---------- Código de barras (foto) ----------
const loadScript = (src) => (document.querySelector(`script[src="${src}"]`) ? Promise.resolve() : new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar el lector')); document.head.appendChild(s); }));
function pickImage(capture) {
  return new Promise((res) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.hidden = true; if (capture) i.setAttribute('capture', 'environment');
    i.onchange = () => { res(i.files[0] || null); i.remove(); };
    document.body.appendChild(i); i.click();
  });
}
async function scanBarcode() {
  const file = await pickImage(true); if (!file) return;
  const url = URL.createObjectURL(file);
  try {
    let code = null;
    if ('BarcodeDetector' in window) {
      try { const bmp = await createImageBitmap(file); const r = await new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] }).detect(bmp); code = r[0]?.rawValue || null; } catch (e) {}
    }
    if (!code) await loadScript((window.NUT_BASE || '') + 'vendor/zxing.min.js');
    if (!code && window.ZXing) { const reader = new ZXing.BrowserMultiFormatReader(); const r = await reader.decodeFromImageUrl(url); code = r.getText(); }
    if (!code) throw new Error();
    offByCode(code.replace(/\D/g, '') || code);
  } catch (e) {
    const code = prompt('No pude leer el código. Acércate más y con buena luz, o escribe los números:');
    if (code) offByCode(code.replace(/\D/g, ''));
  } finally { URL.revokeObjectURL(url); }
}

// ---------- Foto del plato con IA (Gemini) ----------
const AI_PROMPT = `Eres nutriólogo. Identifica cada alimento y bebida de la foto (cocina mexicana y latinoamericana cuando aplique).
Estima la porción que se ve y sus valores nutrimentales. Responde SOLO JSON con esta forma:
{"alimentos":[{"nombre":"Taco al pastor","porcion":"2 tacos","gramos":170,"kcal":320,"proteina":18,"carbohidratos":30,"grasa":14}],"nota":"comentario breve en español"}
Usa números, no texto, en gramos, kcal, proteina, carbohidratos y grasa. Si no hay comida, devuelve {"alimentos":[],"nota":"..."}.`;
function aiKey() { return sync.geminiKey || ''; }
function aiModel() { return sync.geminiModel || 'gemini-flash-latest'; }

// ---------- Conexión con Gemini (compartida por la foto del plato y Dot) ----------
const GEM = 'https://generativelanguage.googleapis.com/v1beta/';
async function geminiModels(force) { // pregunta a Google qué modelos «flash» tiene disponibles tu clave
  if (!force && sync.geminiModels && sync.geminiModelsAt > Date.now() - 7 * DAY) return sync.geminiModels;
  try {
    const r = await fetch(GEM + 'models?pageSize=200', { headers: { 'x-goog-api-key': aiKey() } });
    const j = await r.json().catch(() => ({})); if (!r.ok) return null;
    const ver = (n) => parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || 0);
    const list = (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent')).map((m) => m.name.replace('models/', ''))
      .filter((n) => /flash/.test(n) && !/image|tts|audio|live|embed|native|exp/.test(n))
      .sort((a, b) => (/latest/.test(b) - /latest/.test(a)) || (/lite/.test(a) - /lite/.test(b)) || (/preview/.test(a) - /preview/.test(b)) || ver(b) - ver(a));
    sync.geminiModels = list; sync.geminiModelsAt = Date.now(); saveSync(); return list;
  } catch (e) { return null; }
}
async function geminiCall(payload) { // devuelve el texto; si falla, lanza un error explicado
  let models = [...new Set([aiModel(), 'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite'])];
  let discovered = false, lastErr = '';
  for (let i = 0; i < models.length; i++) {
    const m = models[i];
    let r;
    try { r = await fetch(`${GEM}models/${encodeURIComponent(m)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': aiKey() }, body: JSON.stringify(payload) }); }
    catch (e) { throw new Error('Sin conexión a internet o la red bloqueó a Google.'); }
    const j = await r.json().catch(() => ({}));
    if (r.ok) {
      const c = j.candidates && j.candidates[0];
      const t = (c && c.content && c.content.parts || []).filter((x) => !x.thought).map((x) => x.text || '').join('').trim();
      if (t) { if (m !== aiModel()) { sync.geminiModel = m; saveSync(); } return t; }
      lastErr = `${m}: respuesta vacía${c && c.finishReason ? ' (' + c.finishReason + ')' : j.promptFeedback && j.promptFeedback.blockReason ? ' (bloqueada: ' + j.promptFeedback.blockReason + ')' : ''}`;
    } else {
      const msg = (j.error && j.error.message) || 'error ' + r.status;
      if (r.status === 400 && /api.?key/i.test(msg)) throw new Error('La clave de Gemini no es válida. Cópiala de nuevo en ⚙.');
      if (r.status === 403) throw new Error('Tu clave no tiene permiso para Gemini. Créala en aistudio.google.com/apikey (no en Google Cloud).');
      lastErr = `${m}: ${msg.slice(0, 160)}`; // modelo retirado, límite de ese modelo o falla del servidor: probar otro
    }
    if (!discovered && i === models.length - 1) { discovered = true; const list = await geminiModels(true); if (list) models = models.concat(list.filter((x) => !models.includes(x))); }
  }
  throw new Error(/429|quota|exhausted/i.test(lastErr) ? 'Se acabó el límite gratuito de Gemini por ahora (por minuto o por día). Prueba en un rato.' : 'Gemini no respondió. ' + lastErr);
}
async function geminiTest() {
  if (!aiKey()) return toast('Primero pega tu clave de Gemini');
  toast('Probando conexión con Gemini…');
  try { const t = await geminiCall({ contents: [{ role: 'user', parts: [{ text: 'Responde solo: OK' }] }], generationConfig: { maxOutputTokens: 512 } });
    alert(`✅ Gemini responde (modelo ${aiModel()}): ${t.slice(0, 40)}`); }
  catch (e) { alert('❌ ' + e.message); }
}
async function photoFood() {
  if (!aiKey()) return nutSettings(true);
  const file = await pickImage(false); if (!file) return;
  let dataUrl;
  try { dataUrl = await shrinkImage(file, 1024); } catch (e) { return toast('No se pudo abrir la foto. Prueba con otra o desde la galería.'); }
  nutAI = { img: dataUrl, items: null, busy: true };
  aiModal();
  try {
    const txt = await geminiCall({ contents: [{ role: 'user', parts: [{ text: AI_PROMPT }, { inline_data: { mime_type: 'image/jpeg', data: dataUrl.split(',')[1] } }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.2 } });
    const j = JSON.parse(txt.replace(/^```json|```$/g, '').trim());
    nutAI.items = (j.alimentos || []).map((a) => ({ id: 'ai-' + uid(), name: String(a.nombre || 'Alimento'), portion: String(a.porcion || '1 porción'), g: toNum(a.gramos) || 0,
      kcal: Math.round(toNum(a.kcal) || 0), p: r1n(toNum(a.proteina) || 0), c: r1n(toNum(a.carbohidratos) || 0), f: r1n(toNum(a.grasa) || 0), src: 'ai', cat: 'Mis alimentos', on: true }));
    nutAI.note = j.nota || '';
  } catch (e) { nutAI.error = e.message; }
  nutAI.busy = false; aiModal();
}
function shrinkImage(file, max) {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.82)); };
    img.onerror = () => rej(new Error('No se pudo abrir la foto')); img.src = url;
  });
}
function aiModal() {
  const a = nutAI;
  const tot = (a.items || []).filter((x) => x.on).reduce((s, x) => s + x.kcal, 0);
  openModal(`<h2>📷 Foto del plato</h2><img class="ai-img" src="${a.img}" alt="Tu foto">
    ${a.busy ? '<p class="center">Analizando la foto… <span class="spin"></span></p>' : a.error ? `<p class="warn-text">No se pudo analizar: ${esc(a.error)}</p><div class="row"><button class="btn" data-action="nut-photo">Probar de nuevo</button><button class="btn ghost" data-action="nut-settings">Clave de Gemini</button></div>` : `
      ${a.items.length ? `<p class="muted small">Revisa y corrige: es una estimación por foto. Desmarca lo que no comiste.</p>
      <ul class="ai-list">${a.items.map((x, i) => `<li><label class="switch"><input type="checkbox" data-ai-on="${i}" ${x.on ? 'checked' : ''}> <span><b>${esc(x.name)}</b><small class="muted">${esc(x.portion)}${x.g ? ` · ~${num(x.g, 0)} g` : ''}</small></span></label>
        <input class="ai-k" data-ai-k="${i}" type="text" inputmode="numeric" value="${x.kcal}" aria-label="kcal"><small>kcal</small></li>`).join('')}</ul>
      <p class="small">Total: <b>${num(tot, 0)} kcal</b></p>
      ${a.note ? `<p class="tip">💡 ${esc(a.note)}</p>` : ''}
      <label>Añadir a<select id="ai-meal">${MEALS.map(([k, l]) => `<option value="${k}" ${k === defaultMeal() ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <button class="btn block" data-action="nut-ai-save">Añadir ${a.items.filter((x) => x.on).length} alimentos</button>` : `<p>No reconocí comida en la foto. ${esc(a.note || '')}</p>`}`}
    <button class="btn ghost block" data-action="close">Cerrar</button>`);
}
function nutSettings(needKey) {
  openModal(`<h2>Ajustes de nutrición</h2>
    ${needKey ? '<p class="tip">Para calcular calorías con una foto necesitas una clave gratuita de Google Gemini (una sola vez).</p>' : ''}
    <h3>Foto del plato (IA)</h3>
    <ol class="steps small"><li>Entra en <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> con tu Gmail.</li><li>Pulsa <b>Create API key</b> y cópiala.</li><li>Pégala aquí. Se guarda solo en este teléfono, no en Drive.</li></ol>
    <label>Clave de Gemini<input id="g-key" value="${esc(aiKey())}" placeholder="AIza…" autocomplete="off" spellcheck="false"></label>
    <label>Modelo<input id="g-model" value="${esc(aiModel())}" autocomplete="off" spellcheck="false"></label>
    <p class="muted small">La foto se envía a Google para analizarla. El plan gratuito tiene un límite diario de consultas.</p>
    <div class="row"><button class="btn" data-action="nut-key-save">Guardar</button><button class="btn ghost" data-action="gem-test">Probar conexión</button></div>
    <h3>Mis alimentos</h3>
    ${state.customFoods.length ? `<ul class="log">${state.customFoods.map((f) => `<li><span class="grow">${esc(f.name)}</span><small>${num(f.kcal, 0)} kcal</small><button class="x" data-action="nut-cf-del" data-id="${esc(f.id)}" aria-label="Borrar">✕</button></li>`).join('')}</ul>` : '<p class="muted small">Aún no guardas alimentos propios.</p>'}
    <button class="btn ghost block" data-action="close">Cerrar</button>`);
}

// ---------- Acciones ----------
function nutAction(a, el) {
  switch (a) {
    case 'nut-day': { const d = parseDay(nutDay || todayStr()); d.setDate(d.getDate() + +el.dataset.d); const s = todayStr(d); if (s > todayStr()) return true; nutDay = s === todayStr() ? null : s; render(); return true; }
    case 'nut-add': nutQuery = ''; nutCat = recentFoodIds().length ? '★' : ''; addFoodModal(el.dataset.meal); setTimeout(() => $('#food-q')?.focus(), 60); return true;
    case 'nut-cat': nutCat = el.dataset.k; addFoodModal(); return true;
    case 'nut-pick': { const f = findFood(el.dataset.id); if (f) qtyModal(f); return true; }
    case 'nq': { const i = $('#q-n'); i.value = num(Math.max(0.25, (toNum(i.value) || 0) + +el.dataset.d), 2); if ($('#q-g')) $('#q-g').value = ''; updateQtyPrev(); return true; }
    case 'nut-save': saveEntry(); return true;
    case 'nut-back': if (nutPick && nutPick.entry) closeModal(); else addFoodModal(); return true;
    case 'nut-fav': rememberFood(nutPick.food); save(); toast('Guardado en mis alimentos'); return true;
    case 'nut-edit': { const e = foodsOn(nutDay || todayStr()).find((x) => x.id === el.dataset.id); if (!e) return true;
      const f = findFood(e.fid) || { id: e.fid, name: e.name, portion: e.portion, g: e.qty ? e.g / e.qty : 0, kcal: e.kcal / (e.qty || 1), p: e.p / (e.qty || 1), c: e.c / (e.qty || 1), f: e.f / (e.qty || 1), src: e.src };
      qtyModal(f, e); return true; }
    case 'nut-del': { const day = nutDay || todayStr(); state.food[day] = foodsOn(day).filter((x) => x.id !== el.dataset.id); save(); render(); return true; }
    case 'nut-off': offSearch(); return true;
    case 'nut-barcode': scanBarcode(); return true;
    case 'nut-photo': photoFood(); return true;
    case 'nut-settings': nutSettings(); return true;
    case 'gem-test': if ($('#g-key')) { sync.geminiKey = $('#g-key').value.trim(); saveSync(); } geminiTest(); return true;
    case 'nut-key-save': sync.geminiModels = null; sync.geminiKey = $('#g-key').value.trim(); sync.geminiModel = $('#g-model').value.trim() || 'gemini-flash-latest'; saveSync(); closeModal(); toast('Clave guardada en este teléfono'); return true;
    case 'nut-cf-del': state.customFoods = state.customFoods.filter((f) => f.id !== el.dataset.id); save(); nutSettings(); return true;
    case 'nut-custom': customFoodModal(); return true;
    case 'nut-custom-save': {
      const name = $('#cf-name').value.trim(), k = toNum($('#cf-k').value);
      if (!name || k == null) return toast('Pon al menos nombre y kcal'), true;
      const f = { id: 'mine-' + uid(), name, cat: 'Mis alimentos', portion: $('#cf-por').value.trim() || '1 porción', g: toNum($('#cf-g').value) || 0, kcal: k,
        p: toNum($('#cf-p').value) || 0, c: toNum($('#cf-c').value) || 0, f: toNum($('#cf-f').value) || 0, src: 'mine' };
      state.customFoods.push(f); save(); qtyModal(f); return true;
    }
    case 'nut-ai-save': {
      const meal = $('#ai-meal').value, day = nutDay || todayStr();
      const add = nutAI.items.filter((x) => x.on).map((x) => ({ id: uid(), meal, fid: x.id, name: x.name, portion: x.portion, qty: 1, unit: 'p', g: x.g, kcal: x.kcal, p: x.p, c: x.c, f: x.f, src: 'ai' }));
      state.food[day] = foodsOn(day).concat(add); save(); closeModal(); if (tab !== 'nutricion') go('nutricion'); else render(); toast(`Añadido: ${add.reduce((s, x) => s + x.kcal, 0)} kcal`); return true;
    }
    case 'nut-info': openModal(`<h2>Calorías del día</h2><p>La meta sale de tu gasto estimado de la última semana y tu objetivo de peso (Progreso › Calorías). Los macros: proteína ${goalInfo().losing ? '1,8' : '1,6'} g por kg de peso, grasa 28 % de las calorías y el resto carbohidratos.</p><p class="muted small">Si comes menos de lo que gastas, bajas de peso; si comes más, subes. Ajusta según cómo cambie tu báscula.</p><button class="btn ghost block" data-action="close">Cerrar</button>`); return true;
  }
  return false;
}
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'food-q') { nutQuery = ev.target.value; if (nutQuery && nutCat === '★') { nutCat = ''; document.querySelectorAll('[data-action="nut-cat"]').forEach((b) => b.classList.toggle('on', b.dataset.k === '')); } renderFoodList(); }
  if (ev.target.id === 'q-n') { if ($('#q-g')) $('#q-g').value = ''; updateQtyPrev(); }
  if (ev.target.id === 'q-g') updateQtyPrev();
  if (ev.target.dataset.aiK != null) { nutAI.items[+ev.target.dataset.aiK].kcal = Math.round(toNum(ev.target.value) || 0); }
});
document.addEventListener('change', (ev) => {
  if (ev.target.dataset.aiOn != null) { nutAI.items[+ev.target.dataset.aiOn].on = ev.target.checked; aiModal(); }
});
document.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.id === 'food-q' && !foodResults().length) offSearch(); });
