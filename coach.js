'use strict';
/* Plan de mi coach: importa un plan semanal privado (archivo .json que te da tu entrenador o que preparas tú),
 * eliges tu nivel, tu condición del día y si entrenas en pista o en casa, y la app arma cada sesión con
 * calentamiento, parte principal y vuelta a la calma. El plan importado se guarda solo en tu teléfono y en tu Drive:
 * no forma parte del código de la app. Se carga antes de app.js. */

const COACH_R = {}; // sesiones generadas: id → misión
const COND = [['bien', '💪 Bien'], ['cansado', '😮‍💨 Cansado'], ['molestia', '🤕 Con molestia']];
const MODES = [['pista', '🏟️ Pista / afuera'], ['casa', '🏠 Casa (sin salir)']];
const LEVEL_COLORS = { gris: '#9aa0a6', blanca: '#f2f2f2', rosa: '#ff86c8', amarilla: '#ffd21a', naranja: '#ff8a1f', verde: '#22c55e', azul: '#3b82f6', roja: '#ef4444', negra: '#111111' };

const coachSt = () => state.coach || null;
const coachData = () => (state.coach && state.coach.data) || null;
const coachPlan = () => { const d = coachData(); return d && d.plans.find((p) => p.n === state.coach.plan); };
const secOf = (s) => { if (s == null) return null; if (typeof s === 'number') return s; const m = String(s).match(/(\d+):(\d{2})/); if (m) return +m[1] * 60 + +m[2]; const x = String(s).match(/(\d+)\s*s/); return x ? +x[1] : null; };
const planDot = (p) => { const c = LEVEL_COLORS[(p.color || '').toLowerCase()]; return c ? `<i class="cdot" style="background:${c}"></i>` : ''; };
const dayName = (iso) => parseDay(iso).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });

// ---------- Generar la sesión del día ----------
function coachRoutine(day, mode, cond) {
  const d = coachData(), p = coachPlan(); if (!d || !p) return null;
  const id = `coach:${p.n}:${day.date}:${mode}:${cond}`;
  if (COACH_R[id]) return COACH_R[id];
  const casa = mode === 'casa', tired = cond === 'cansado', walkPlan = !!p.walk;
  const scale = (n) => Math.max(1, Math.round(n * (tired ? 0.67 : 1)));
  const art = [{ ex: 'arm-circles', n: 20 }, { ex: 'leg-swing', n: 8 }, { ex: 'cat-cow', n: 20 }];
  const easyEx = casa ? 'march-in-place' : walkPlan ? 'walk-recovery' : 'jog-easy';
  const warmMin = day.warmMin || p.warmMin || (walkPlan ? 5 : 10);
  const warmup = [...art, { ex: easyEx, n: warmMin * 60 }];
  if (!walkPlan && p.strides && day.kind === 'intervalos' && day.strides !== 0) for (let i = 0; i < (tired ? 2 : p.strides); i++) warmup.push({ ex: casa ? 'high-knees' : 'strides', n: casa ? 15 : 20 }, { ex: casa ? 'march-in-place' : 'walk-recovery', n: 40 });
  const stretch = [{ ex: 'quad-stretch', n: 30 }, { ex: 'hamstring-stretch', n: 30 }, { ex: 'down-dog', n: 30 }, { ex: 'hip-flexor-stretch', n: 30 }];
  const coolEasy = { ex: easyEx, n: (walkPlan ? warmMin : 5) * 60 };
  let r = { id, level: walkPlan ? 1 : p.levelN || 2, rest: 0, rounds: 1, ability: 'sprint', tags: ['coach'], coachDate: day.date, desc: day.text, outdoor: !casa && ['intervalos', 'cuestas'].includes(day.kind) };
  const title = `${day.label}${casa && ['intervalos', 'cuestas'].includes(day.kind) ? ' · en casa' : ''}`;

  if (cond === 'molestia' && day.kind !== 'descanso') {
    r = { ...r, name: `${day.label} → movilidad`, ability: 'shield', outdoor: false, desc: 'Hoy tienes molestias: en lugar de la sesión, movilidad suave. Si la molestia sigue o aumenta, consulta a tu coach o a un profesional.',
      items: [{ ex: 'cat-cow', n: 45 }, { ex: 'child-pose', n: 45 }, { ex: 'glute-bridge', n: 10 }, { ex: 'bird-dog', n: 8 }, { ex: 'figure-four', n: 30 }, { ex: 'hip-flexor-stretch', n: 30 }, { ex: 'down-dog', n: 30 }] };
  } else if (day.kind === 'intervalos' || day.kind === 'cuestas') {
    const reps = scale(day.reps || 4);
    const on = secOf(day.on) || (day.kind === 'cuestas' ? 45 : 60), off = secOf(day.off) || (day.kind === 'cuestas' ? 90 : 60);
    let onEx = day.onEx || (day.kind === 'cuestas' ? 'hill-150' : 'track-400');
    let offEx = day.offEx || 'walk-recovery';
    if (casa) { // misma duración y esfuerzo sin salir de casa
      onEx = ({ 'track-600': 'run-in-place', 'fartlek-fast': 'run-in-place', 'track-400': 'run-in-place', 'track-200': 'high-knees', 'hill-150': 'step-up', 'power-hike': 'step-up', 'walk-fast': 'march-in-place', 'jog-easy': 'run-in-place', 'walk-recovery': 'march-in-place' })[onEx] || onEx;
      offEx = ({ 'walk-recovery': 'march-in-place', 'jog-easy': 'march-in-place' })[offEx] || offEx;
    }
    r = { ...r, name: title, rounds: reps, items: [{ ex: onEx, t: on }, { ex: offEx, n: off }], warmup, cooldown: [coolEasy, ...stretch] };
  } else if (day.kind === 'fuerza') {
    const list = (p.strength && p.strength[day.routine]) || [];
    const pre = p.strengthPre ? [{ ex: casa || walkPlan ? 'march-in-place' : 'jog-easy', n: p.strengthPre * 60 }] : [{ ex: 'march-in-place', n: 240 }];
    r = { ...r, name: title, ability: 'lock', rest: 60, rounds: tired ? 1 : (state.coach.sets || 1), outdoor: false, items: list.map((it) => ({ ex: it.ex, n: scale(it.n) })), warmup: [...art, ...pre], cooldown: walkPlan ? [{ ex: 'march-in-place', n: 120 }, ...stretch.slice(0, 2)] : [{ ex: 'march-in-place', n: 300 }, ...stretch] };
  } else if (day.kind === 'continuo') { // trote o caminata continua (recuperación, trote suave)
    const min = Math.max(5, Math.round((day.minutes || 30) * (tired ? 0.67 : 1)));
    const ex = casa ? (day.easy ? 'march-in-place' : 'run-in-place') : day.onEx || (day.easy ? 'recovery-run' : 'jog-easy');
    r = { ...r, name: title, outdoor: !casa, items: [{ ex, n: min * 60 }], warmup: art, cooldown: stretch };
  } else if (day.kind === 'estiramientos') {
    const base = [{ ex: 'calf-raise', n: 10 }, { ex: 'quad-stretch', n: 30 }, { ex: 'hamstring-stretch', n: 30 }, { ex: 'figure-four', n: 30 }, { ex: 'hip-flexor-stretch', n: 30 }, { ex: 'cat-cow', n: 40 }, { ex: 'child-pose', n: 40 }, { ex: 'down-dog', n: 30 }];
    const per = base.reduce((a, it) => a + (EX[it.ex].type === 'time' ? it.n * (EX[it.ex].perSide ? 2 : 1) : it.n * (EX[it.ex].secPerRep || 3)) + 10, 0);
    r = { ...r, name: title, ability: 'shield', rest: 10, outdoor: false, rounds: clamp(Math.round((day.minutes || 25) * 60 / per), 1, 4), items: base, warmup: art.slice(0, 2) };
  } else if (day.kind === 'tecnica') {
    const base = walkPlan ? [{ ex: 'cat-cow', n: 40 }, { ex: 'arm-circles', n: 30 }, { ex: 'march-in-place', n: 60 }, { ex: 'leg-swing', n: 10 }, { ex: 'thoracic-rotation', n: 6 }, { ex: 'calf-raise', n: 12 }]
      : [{ ex: 'cat-cow', n: 40 }, { ex: 'arm-circles', n: 30 }, { ex: 'march-in-place', n: 60 }, { ex: 'a-skip', n: 20 }, { ex: 'leg-swing', n: 10 }, { ex: 'butt-kicks', n: 20 }, { ex: 'thoracic-rotation', n: 6 }, { ex: 'calf-raise', n: 12 }];
    const per = base.reduce((a, it) => a + (EX[it.ex].type === 'time' ? it.n : it.n * (EX[it.ex].secPerRep || 3) * (EX[it.ex].perSide ? 2 : 1)) + 10, 0);
    r = { ...r, name: title, ability: 'shield', rest: 10, outdoor: false, rounds: clamp(Math.round((day.minutes || 20) * 60 / per), 1, 4), items: base };
  } else { // descanso
    r = { ...r, name: `${day.label} · movilidad opcional`, ability: 'shield', outdoor: false, items: [{ ex: 'cat-cow', n: 40 }, { ex: 'child-pose', n: 40 }, { ex: 'figure-four', n: 30 }, { ex: 'hamstring-stretch', n: 30 }] };
  }
  const casaNote = casa && ['intervalos', 'cuestas'].includes(day.kind) && cond !== 'molestia' ? ' · EN CASA: cada serie se hace en el sitio con la misma duración y esfuerzo; el calentamiento es marcha en el sitio.' : '';
  r.desc = `${p.name} · ${dayName(day.date)} · ${day.text}${casaNote}${tired && cond !== 'molestia' ? ' · Ajustado: hoy vas cansado, se reduce el volumen.' : ''}`;
  COACH_R[id] = r;
  return r;
}

// ---------- Interfaz ----------
function coachCardHtml() {
  const st = coachSt(), d = coachData();
  if (!d) return `<div class="card mycoach"><div class="row between"><h3>📋 Plan de mi coach</h3></div>
    <p class="muted small">¿Tu entrenador te da un plan por semana? Impórtalo y la app arma cada sesión con calentamiento, eligiendo tu nivel, cómo te sientes y si entrenas en pista o en casa.</p>
    <label class="btn ghost small file">📥 Importar plan (.json)<input type="file" id="coach-import" accept="*/*" hidden></label> <button class="btn ghost small" data-action="coach-paste">📋 Pegar el plan</button></div>`;
  const p = coachPlan();
  const days = p ? p.days : [], t = todayStr();
  const today = days.find((x) => x.date === t) || days.find((x) => x.date > t) || days[days.length - 1];
  const mode = st.mode || 'pista', cond = st.cond || 'bien';
  return `<div class="card mycoach">
    <small class="kicker">📋 ${esc(d.club || 'Plan de mi coach')}</small>
    <div class="row between"><b class="coach-title">${esc(d.title || '')}</b></div>
    <p class="muted small mt0">${esc(d.week || '')}</p>
    ${p ? `<button class="coach-plan" data-action="coach-pick">${planDot(p)}<span><b>Plan ${String(p.n).padStart(2, '0')} · ${esc(p.name)}</b><small>${esc(p.level || '')}${p.effort ? ' · esfuerzo ' + esc(p.effort) : ''} · cambiar</small></span></button>`
      : '<button class="btn block" data-action="coach-pick">Elegir mi plan</button>'}
    <div class="seg small-seg">${MODES.map(([k, l]) => `<button class="${mode === k ? 'on' : ''}" data-action="coach-mode" data-k="${k}">${l}</button>`).join('')}</div>
    <div class="chips">${COND.map(([k, l]) => `<button class="chip ${cond === k ? 'on' : ''}" data-action="coach-cond" data-k="${k}">${l}</button>`).join('')}</div>
    ${p && today ? `<div class="coach-today"><small class="muted">${today.date === t ? 'Hoy' : today.date > t ? 'Próxima' : 'Última'} · ${dayName(today.date)}</small><b>${esc(today.label)}</b><p class="small">${esc(today.text)}</p>
      <button class="btn block" data-action="coach-day" data-date="${today.date}">${today.kind === 'descanso' ? '🧘 Ver movilidad opcional' : '▶ Ver y comenzar'}</button></div>` : ''}
    ${p ? `<ul class="coach-week">${days.map((x) => `<li class="${x.date === t ? 'cur' : ''} ${st.done && st.done[x.date] ? 'done' : ''}"><button data-action="coach-day" data-date="${x.date}"><span class="cw-d">${st.done && st.done[x.date] ? '✓' : dayName(x.date).split(' ')[0]}</span><span class="grow"><b>${esc(x.label)}</b><small class="muted">${dayName(x.date)}</small></span></button></li>`).join('')}</ul>` : ''}
    <div class="row"><button class="btn ghost small" data-action="coach-info">📖 Protocolo y rutinas</button><button class="btn ghost small" data-action="coach-menu">⋯</button></div>
    <p class="muted small">Plan de ${esc(d.coach || 'tu entrenador')}. Uso personal: se guarda solo en tu teléfono y tu Drive.</p></div>`;
}
function coachPick() {
  const d = coachData(); if (!d) return;
  const groups = [...new Set(d.plans.map((p) => p.level))];
  openModal(`<h2>Elige tu plan</h2>
    <p class="muted small">Escribe tu tiempo del chequeo (el que hiciste, no tu tiempo objetivo) y te sugiero el plan. O elígelo de la lista.</p>
    <div class="row"><label>Distancia<select id="ck-d"><option value="k1">1 km</option><option value="k3">3 km</option><option value="k5" selected>5 km</option></select></label><label>Tiempo (min:seg)<input id="ck-t" inputmode="numeric" placeholder="28:30"></label></div>
    <button class="btn block" data-action="coach-suggest">Sugerir mi plan</button><div id="ck-res"></div>
    ${groups.map((g) => `<h3 class="phase-h">${esc(g)}</h3><div class="plan-list">${d.plans.filter((p) => p.level === g).map((p) => `<button class="plan-opt ${state.coach.plan === p.n ? 'on' : ''}" data-action="coach-set" data-n="${p.n}">${planDot(p)}<span class="grow"><b>${String(p.n).padStart(2, '0')} · ${esc(p.name)}</b><small class="muted">1K ${esc(p.check?.k1 || '')} · 3K ${esc(p.check?.k3 || '')} · 5K ${esc(p.check?.k5 || '')}</small></span></button>`).join('')}</div>`).join('')}
    <button class="btn ghost block" data-action="close">Cerrar</button>`);
}
function coachSuggest() {
  const d = coachData(), dist = $('#ck-d').value, t = secOf($('#ck-t').value.trim().replace(/^(\d+)$/, '$1:00'));
  if (!t) return toast('Escribe el tiempo como 28:30');
  const inRange = (r) => { const s = String(r || ''); const n = s.match(/\d+:\d{2}/g) || []; if (/o más/.test(s)) return t >= secOf(n[0]); if (n.length === 2) return t >= secOf(n[0]) && t <= secOf(n[1]) + 0.99; return false; };
  let p = d.plans.find((x) => inRange(x.check && x.check[dist]));
  if (!p) { const first = d.plans[d.plans.length - 1]; p = t < secOf((first.check[dist].match(/\d+:\d{2}/) || [])[0]) ? first : null; }
  $('#ck-res').innerHTML = p ? `<p class="tip">Tu plan: ${planDot(p)} <b>${String(p.n).padStart(2, '0')} · ${esc(p.name)}</b> (${esc(p.level)}). <button class="link" data-action="coach-set" data-n="${p.n}">Usar este plan</button></p>` : '<p class="warn-text small">No encontré un plan para ese tiempo. Consulta a tu coach.</p>';
}
function coachInfo() {
  const p = coachPlan(), d = coachData(); if (!p) return coachPick();
  openModal(`<h2>${esc(p.name)}</h2>${d.notes ? `<p class="tip">${esc(d.notes)}</p>` : ''}
    ${(p.texts || []).map(([h, tx]) => `<h3 class="xs-lbl">${esc(h)}</h3><p class="small">${esc(tx)}</p>`).join('')}
    <h3 class="xs-lbl">En casa (sin salir)</h3><p class="small">Las series de pista se cambian por carrera o marcha en el sitio con la misma duración y esfuerzo; las cuestas, por subidas rápidas al escalón. Mismas repeticiones y descansos.</p>
    <h3 class="xs-lbl">Tu condición</h3><p class="small">Cansado: un tercio menos de repeticiones. Con molestia: solo movilidad suave ese día.</p>
    <button class="btn ghost block" data-action="close">Cerrar</button>`);
}
function coachParse(t) {
  t = String(t || '').replace(/^\uFEFF/, '').trim();
  const i = t.indexOf('{'), k = t.lastIndexOf('}');
  if (i < 0 || k < i) throw new Error('no contiene un plan (no hay datos JSON)');
  let j = JSON.parse(t.slice(i, k + 1));
  if (j && j.coach && j.coach.data) j = j.coach.data; // respaldo completo de la app
  if (!j || j.type !== 'coach-plan' || !Array.isArray(j.plans) || !j.plans.length) throw new Error('el archivo no es un plan de coach');
  return j;
}
function coachLoad(j) {
  const old = state.coach || {};
  state.coach = { ...old, data: j, plan: j.plans.some((p) => p.n === old.plan) ? old.plan : null, mode: old.mode || 'pista', cond: 'bien', done: old.done || {} };
  Object.keys(COACH_R).forEach((k) => delete COACH_R[k]);
  save(); closeModal(); render(); toast(`Plan importado: ${j.title || 'plan del coach'}`); if (!state.coach.plan) coachPick();
}
function coachImport(file) {
  const fr = new FileReader(); // FileReader funciona también en WebView antiguos (file.text() no)
  fr.onload = () => { try { coachLoad(coachParse(fr.result)); } catch (e) {
    toast(`No pude leer «${file.name || 'archivo'}» (${Math.round((file.size || 0) / 1024)} KB): ${e.message || 'formato no válido'}`); } };
  fr.onerror = () => toast('No pude abrir el archivo. Prueba con «Pegar el plan».');
  fr.readAsText(file, 'utf-8');
}
function coachPaste() {
  openModal(`<h2>Pegar el plan</h2><p class="muted small">Abre el archivo .json con cualquier visor de texto, cópialo completo y pégalo aquí.</p>
    <textarea id="coach-paste" rows="8" style="width:100%" placeholder='{"type":"coach-plan", ...}'></textarea>
    <button class="btn block" data-action="coach-paste-ok">Importar</button><button class="btn ghost block" data-action="close">Cancelar</button>`);
}
function coachAction(a, el) {
  const st = state.coach;
  switch (a) {
    case 'coach-pick': coachPick(); return true;
    case 'coach-paste': coachPaste(); return true;
    case 'coach-paste-ok': try { coachLoad(coachParse($('#coach-paste').value)); } catch (e) { toast('No se pudo: ' + e.message); } return true;
    case 'coach-suggest': coachSuggest(); return true;
    case 'coach-set': st.plan = +el.dataset.n; save(); closeModal(); render(); toast('Plan elegido'); return true;
    case 'coach-mode': st.mode = el.dataset.k; save(); render(); return true;
    case 'coach-cond': st.cond = el.dataset.k; save(); render(); return true;
    case 'coach-info': coachInfo(); return true;
    case 'coach-day': { const p = coachPlan(); if (!p) return coachPick(), true; const day = p.days.find((x) => x.date === el.dataset.date);
      const r = coachRoutine(day, st.mode || 'pista', st.cond || 'bien'); if (r) showRoutine(r.id, false, null); return true; }
    case 'coach-menu': openModal(`<h2>Plan de mi coach</h2>
      <label>Series de fuerza<select id="coach-sets"><option value="1" ${(st.sets || 1) === 1 ? 'selected' : ''}>1 serie</option><option value="2" ${st.sets === 2 ? 'selected' : ''}>2 series (si ya estás habituado)</option></select></label>
      <label class="btn ghost block file">📥 Importar plan nuevo (otra semana)<input type="file" id="coach-import" accept="*/*" hidden></label>
      <button class="btn ghost block" data-action="coach-paste">📋 Pegar el plan</button>
      <button class="btn ghost block danger" data-action="coach-remove">Quitar plan</button><button class="btn ghost block" data-action="close">Cerrar</button>`); return true;
    case 'coach-remove': if (confirm('¿Quitar el plan del coach de la app? Tus entrenos guardados se quedan.')) { state.coach = null; save(); closeModal(); render(); } return true;
  }
  return false;
}
document.addEventListener('change', (ev) => {
  if (ev.target.id === 'coach-import' && ev.target.files[0]) { coachImport(ev.target.files[0]); ev.target.value = ''; }
  if (ev.target.id === 'coach-sets') { state.coach.sets = +ev.target.value; Object.keys(COACH_R).forEach((k) => delete COACH_R[k]); save(); }
});
