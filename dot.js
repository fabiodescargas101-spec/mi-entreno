'use strict';
/* Dot: asistente de nutrición y entrenamiento dentro de la app.
 * Piensa con Google Gemini (la misma clave gratuita de la foto del plato) usando tus datos del día como contexto.
 * Sin clave o sin internet responde las dudas más comunes con respuestas guardadas. Se carga antes de app.js. */

const DOT_KEY = 'mientreno:dot:v1'; // conversación: solo en este teléfono, no se sube a Drive
let dotMsgs = (() => { try { return JSON.parse(localStorage.getItem(DOT_KEY)) || []; } catch (e) { return []; } })();
let dotBusy = false;
const dotSave = () => { try { localStorage.setItem(DOT_KEY, JSON.stringify(dotMsgs.slice(-40))); } catch (e) {} };

// Icono propio: sonda flotante con una lente que observa, aletas y un halo de energía
function dotIcon(size = 44, cls = '') {
  return `<svg class="dot-icon ${cls}" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">
    <defs><radialGradient id="dotLens" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="#e8fffb"/><stop offset=".35" stop-color="#5ff2d6"/><stop offset="1" stop-color="#0d6f86"/></radialGradient>
      <linearGradient id="dotShell" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4a5e"/><stop offset="1" stop-color="#151d2a"/></linearGradient></defs>
    <ellipse cx="32" cy="58" rx="14" ry="3" fill="#36e3d0" opacity=".25" class="dot-shadow"/>
    <path d="M10 30 L2 22 L4 36 Z M54 30 L62 22 L60 36 Z" fill="#26344a" stroke="#6fb8ff" stroke-width="1"/>
    <path d="M20 46 L16 56 M32 48 L32 58 M44 46 L48 56" stroke="#6fb8ff" stroke-width="1.6" stroke-linecap="round" opacity=".7" class="dot-legs"/>
    <circle cx="32" cy="30" r="20" fill="url(#dotShell)" stroke="#5ff2d6" stroke-width="1.4"/>
    <path d="M14 26 Q32 14 50 26" fill="none" stroke="#ff6fcf" stroke-width="1.2" opacity=".7"/>
    <circle cx="32" cy="31" r="10.5" fill="#06121c" stroke="#2a8cff" stroke-width="1.2"/>
    <circle cx="32" cy="31" r="7.5" fill="url(#dotLens)" class="dot-eye"/>
    <circle cx="29" cy="28" r="2" fill="#fff" opacity=".85"/>
  </svg>`;
}

// ---------- Contexto con tus datos ----------
function dotContext() {
  const p = state.profile, g = goalInfo(), T = macroTargets(), today = todayStr(), tot = foodTotals(today);
  const y = toNum(p.birthYear), age = y ? new Date().getFullYear() - y : null;
  const meals = foodsOn(today).map((x) => `${x.name} (${Math.round(x.kcal)} kcal, P${Math.round(x.p)} C${Math.round(x.c)} G${Math.round(x.f)})`).join('; ') || 'nada registrado';
  const last = [...state.sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4).map((s) => `${new Date(s.date).toLocaleDateString('es-MX')}: ${s.routineName} ${Math.round(s.durationSec / 60)} min`).join('; ') || 'ninguno';
  const trainedToday = sessionsOn(today).length > 0;
  const ap = activeProg();
  return [
    `Fecha y hora: ${new Date().toLocaleString('es-MX', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}.`,
    `Usuario: ${p.name || 'sin nombre'}, ${p.sex === 'h' ? 'hombre' : p.sex === 'm' ? 'mujer' : 'sexo no indicado'}${age ? `, ${age} años` : ''}${p.heightCm ? `, ${p.heightCm} cm` : ''}, peso actual ${num(currentWeight())} kg.`,
    g.hasGoal ? `Meta de peso: ${num(g.goal)} kg (${g.losing ? 'bajar' : 'subir'}); faltan ${num(Math.max(0, g.remaining))} kg.` : 'Sin meta de peso definida.',
    `Meta diaria: ${Math.round(T.kcal)} kcal, proteína ${Math.round(T.p)} g, carbohidratos ${Math.round(T.c)} g, grasa ${Math.round(T.f)} g.`,
    `Hoy lleva: ${Math.round(tot.kcal + ((state.days[today] || {}).kcalIn || 0))} kcal, P ${Math.round(tot.p)} g, C ${Math.round(tot.c)} g, G ${Math.round(tot.f)} g. Comidas de hoy: ${meals}.`,
    `¿Entrenó hoy?: ${trainedToday ? 'sí' : 'no'}. Últimos entrenos: ${last}.`,
    ap ? `Campaña activa: ${ap.p.name}, día ${ap.st.day + 1} de ${ap.p.days.length}. Se prepara para subir un cerro.` : 'Objetivo deportivo: prepararse para subir un cerro y correr mejor.',
    `Vive en México (Chiapas); prefiere alimentos mexicanos y latinoamericanos.`,
  ].join('\n');
}
const DOT_SYSTEM = `Eres Dot, la inteligencia artificial de apoyo de la app "Mi Entreno". Tu estilo: tranquila, precisa y amable, como una IA de misión que acompaña a su soldado; usa ocasionalmente lenguaje de misión ("afirmativo", "recomendación táctica") sin exagerar.
Respondes en español de México, breve y práctico (máximo unas 8 líneas o una lista corta), sobre nutrición, hidratación, sueño y entrenamiento.
Usa los datos del usuario que te paso para personalizar (calorías y proteína que le faltan hoy, si entrenó, su meta). Da cantidades concretas cuando ayude (gramos, porciones, kcal).
Desmiente mitos con calma (por ejemplo: comer carbohidratos de noche no engorda por sí mismo; lo que cuenta es el total del día).
No diagnostiques enfermedades ni recetes medicamentos o suplementos en dosis médicas; si menciona síntomas, embarazo, diabetes, problemas de riñón u otra condición, recomienda consultar a un profesional de salud.
Si no sabes algo, dilo.`;

// ---------- Respuestas sin conexión ----------
const DOT_FAQ = [
  [/prote[ií]na.*(noche|dormir|cenar)|(noche|dormir).*prote[ií]na/i, () => { const T = macroTargets(), p = foodTotals(todayStr()).p, f = Math.max(0, T.p - p);
    return `Afirmativo: puedes tomar tu proteína con agua en la noche aunque no hayas entrenado. Lo que importa es llegar a tu proteína del día; hoy llevas ${Math.round(p)} g de ${Math.round(T.p)} g${f > 5 ? ` (te faltan unos ${Math.round(f)} g)` : ''}.\n- Un scoop suele dar 24–27 g y unas 110–120 kcal: cuéntalo en Nutrición.\n- Con agua tiene menos calorías que con leche.\n- Si te cae pesado o te quita el sueño (algunos sabores llevan cafeína o café), tómala más temprano.`; }],
  [/arroz.*(noche|cena)|(noche|cena).*arroz|carbo.*noche|noche.*carbo|cenar.*(tortilla|pan|pasta)/i, () => { const T = macroTargets(), c = foodTotals(todayStr()).c;
    return `Sí puedes comer arroz en la noche. Comer carbohidratos de noche no engorda por sí mismo: lo que cuenta es el total de calorías del día.\n- Hoy llevas ${Math.round(c)} g de carbohidratos de ${Math.round(T.c)} g.\n- Una porción razonable: 1/2 a 1 taza de arroz cocido (120–240 kcal) con proteína (pollo, huevo, frijoles) y verdura.\n- Si mañana entrenas o subes el cerro, esos carbohidratos te dan energía.`; }],
  [/agua|hidrat/i, () => `Recomendación táctica: unos 35 ml por kg de peso al día, unos ${num(currentWeight() * 35 / 1000, 1)} litros para ti, y medio litro más por cada hora de entrenamiento o cerro. Anótalo en Base con el botón +250 ml.`],
  [/cu[aá]nt.*(prote[ií]na|calor)|c[oó]mo voy|me falta/i, () => { const T = macroTargets(), t = foodTotals(todayStr());
    return `Estado de la misión de hoy: ${Math.round(t.kcal)} de ${Math.round(T.kcal)} kcal, proteína ${Math.round(t.p)} de ${Math.round(T.p)} g, carbohidratos ${Math.round(t.c)} de ${Math.round(T.c)} g y grasa ${Math.round(t.f)} de ${Math.round(T.f)} g.`; }],
];
function dotOffline(q) {
  const hit = DOT_FAQ.find(([re]) => re.test(q));
  if (hit) return hit[1]();
  return `Sin enlace con mi núcleo (Gemini) no puedo razonar esa pregunta. ${aiKey() ? 'Revisa tu conexión a internet.' : 'Pon tu clave gratuita de Gemini en ⚙ para que pueda responder cualquier duda.'}\nSin conexión sé responder: proteína en la noche, arroz o carbohidratos de noche, cuánta agua tomar y cómo vas hoy.`;
}

// ---------- Llamada a Gemini ----------
async function dotAsk(q) {
  if (!aiKey()) return dotOffline(q);
  const recent = dotMsgs.slice(-12); while (recent.length && recent[0].r !== 'u') recent.shift(); // Gemini pide empezar con el usuario
  const history = recent.map((m) => ({ role: m.r === 'u' ? 'user' : 'model', parts: [{ text: m.t }] }));
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: DOT_SYSTEM + '\n\nDatos del usuario ahora mismo:\n' + dotContext() }] },
    contents: history, generationConfig: { temperature: 0.5, maxOutputTokens: 700 },
  });
  const models = [...new Set([aiModel(), 'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash'])];
  let lastErr = null;
  for (const m of models) {
    let r;
    try { r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': aiKey() }, body }); }
    catch (e) { return dotOffline(q) + '\n\n(Sin conexión: respuesta guardada.)'; }
    const j = await r.json().catch(() => ({}));
    if (r.ok) { const t = j.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim(); if (t) return t; lastErr = 'Respuesta vacía'; continue; }
    const msg = (j.error && j.error.message) || 'error ' + r.status;
    if (r.status === 400 && /api key/i.test(msg)) return 'Mi enlace falla: la clave de Gemini no es válida. Revísala en ⚙.';
    if (r.status === 429) return 'Agoté el límite gratuito de consultas por ahora. Inténtalo en un rato.\n\n' + dotOffline(q);
    lastErr = msg;
  }
  return `No pude contactar con mi núcleo (${lastErr}).\n\n` + dotOffline(q);
}

// ---------- Interfaz ----------
const DOT_SUGGEST = ['¿Puedo tomar proteína con agua en la noche sin entrenar?', '¿Puedo comer arroz en la noche?', '¿Qué ceno para completar mi proteína?', '¿Cómo voy hoy?', '¿Qué como antes de subir el cerro?'];
function dotFormat(t) { // mini markdown seguro: **negritas**, listas y saltos de línea
  return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^\s*[-*•]\s+(.*)$/gm, '<li>$1</li>').replace(/(<li>.*<\/li>\n?)+/g, (m) => `<ul>${m.replace(/\n/g, '')}</ul>`).replace(/\n/g, '<br>');
}
function dotRenderMsgs() {
  const box = $('#dot-msgs'); if (!box) return;
  box.innerHTML = (dotMsgs.length ? '' : `<div class="dot-msg d"><p>Enlace establecido. Soy <b>Dot</b>, tu IA de apoyo. Pregúntame lo que quieras de comida, proteína, agua, sueño o entrenamiento: uso tus datos de hoy para responder.</p></div>`) +
    dotMsgs.map((m) => `<div class="dot-msg ${m.r}">${m.r === 'd' ? `<div class="dm">${dotFormat(m.t)}</div><button class="dot-say" data-action="dot-say" data-i="${dotMsgs.indexOf(m)}" aria-label="Escuchar">🔊</button>` : `<p>${esc(m.t)}</p>`}</div>`).join('') +
    (dotBusy ? `<div class="dot-msg d busy"><p><span class="spin"></span> Procesando…</p></div>` : '');
  box.scrollTop = box.scrollHeight;
  const ic = $('#dot-head-icon'); if (ic) ic.classList.toggle('thinking', dotBusy);
}
function dotOpen() {
  openModal(`<div class="dot-panel">
    <div class="dot-head"><span id="dot-head-icon" class="dot-head-icon">${dotIcon(46)}</span><div class="grow"><b>Dot</b><small class="muted">IA de apoyo · nutrición y entrenamiento${aiKey() ? '' : ' · sin conexión a Gemini'}</small></div>
      <button class="icon" data-action="dot-menu" aria-label="Opciones">⋯</button><button class="icon" data-action="close" aria-label="Cerrar">✕</button></div>
    <div id="dot-msgs" class="dot-msgs"></div>
    <div class="chips dot-chips">${DOT_SUGGEST.map((s) => `<button class="chip" data-action="dot-q" data-q="${esc(s)}">${esc(s)}</button>`).join('')}</div>
    <div class="dot-input"><input id="dot-in" placeholder="Pregúntale a Dot…" autocomplete="off" enterkeyhint="send"><button class="btn small" data-action="dot-send" aria-label="Enviar">➤</button></div>
    <p class="muted small center">Dot orienta, no sustituye a un nutriólogo o médico. Tus preguntas se envían a Google Gemini.</p></div>`);
  $('#modal').classList.add('dot-mode');
  dotRenderMsgs();
}
async function dotSend(q) {
  q = (q || '').trim(); if (!q || dotBusy) return;
  dotMsgs.push({ r: 'u', t: q }); dotBusy = true; dotSave(); dotRenderMsgs();
  const inp = $('#dot-in'); if (inp) inp.value = '';
  let a; try { a = await dotAsk(q); } catch (e) { a = dotOffline(q); }
  dotMsgs.push({ r: 'd', t: a }); dotBusy = false; dotSave(); dotRenderMsgs();
}
function dotAction(a, el) {
  switch (a) {
    case 'dot-open': dotOpen(); setTimeout(() => $('#dot-in')?.focus(), 80); return true;
    case 'dot-send': dotSend($('#dot-in')?.value); return true;
    case 'dot-q': dotSend(el.dataset.q); return true;
    case 'dot-say': { const m = dotMsgs[+el.dataset.i]; if (m) { const was = state.settings.voice; state.settings.voice = true; say(m.t.replace(/[*#•-]/g, ' ')); state.settings.voice = was; } return true; }
    case 'dot-menu': openModal(`<h2>Dot</h2><div class="center">${dotIcon(90)}</div>
      <p class="muted">Dot usa tu clave gratuita de Gemini (la misma de la foto del plato). Tu conversación se guarda solo en este teléfono.</p>
      <button class="btn block" data-action="nut-settings">🔑 Clave de Gemini</button>
      <button class="btn ghost block danger" data-action="dot-clear">Borrar conversación</button>
      <button class="btn ghost block" data-action="dot-open">Volver al chat</button>`); return true;
    case 'dot-clear': if (confirm('¿Borrar la conversación con Dot?')) { dotMsgs = []; dotSave(); dotOpen(); } return true;
  }
  return false;
}
document.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.id === 'dot-in') { ev.preventDefault(); dotSend(ev.target.value); } });
// botón flotante de Dot
{ const f = document.getElementById('dot-fab'); if (f) f.innerHTML = dotIcon(52, 'float'); }
