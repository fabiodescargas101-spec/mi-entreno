/* Lógica de Mis Gastos: periodos, límites, avisos y consejos. Sin DOM, para poder probarla con Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const METHODS = [
    { id: 'efectivo', name: 'Efectivo' },
    { id: 'debito', name: 'Débito' },
    { id: 'credito', name: 'Crédito' },
  ];
  // want: gasto prescindible (para la regla 50/30/20 y los consejos)
  const CATS = [
    { id: 'comida', name: 'Despensa y comida' },
    { id: 'restaurantes', name: 'Restaurantes y cafés', want: true },
    { id: 'transporte', name: 'Transporte y gasolina' },
    { id: 'casa', name: 'Casa y renta' },
    { id: 'servicios', name: 'Servicios (luz, agua, internet)' },
    { id: 'salud', name: 'Salud' },
    { id: 'educacion', name: 'Educación' },
    { id: 'ropa', name: 'Ropa', want: true },
    { id: 'diversion', name: 'Diversión', want: true },
    { id: 'suscripciones', name: 'Suscripciones', want: true },
    { id: 'deudas', name: 'Deudas y préstamos' },
    { id: 'otros', name: 'Otros' },
  ];
  const PERIODS = { semanal: 'Semanal', quincenal: 'Quincenal', mensual: 'Mensual' };
  const CURRENCIES = ['MXN', 'USD', 'EUR', 'COP', 'ARS', 'CLP', 'PEN', 'GTQ', 'CRC', 'DOP', 'HNL', 'BOB', 'UYU'];
  const nameOf = (list, id) => (list.find((x) => x.id === id) || { name: id }).name;

  // ---------- Fechas (texto AAAA-MM-DD, siempre en hora local) ----------
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const validDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parse(s)) === s;
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const shortDate = (s) => { const [, m, d] = s.split('-').map(Number); return `${d} ${MES[m - 1]}`; };
  const longDate = (s) => `${shortDate(s)} ${s.slice(0, 4)}`;

  function periodOf(date, st) {
    const d = parse(date), y = d.getFullYear(), m = d.getMonth(), day = d.getDate();
    let start, end;
    if (st.period === 'semanal') {
      start = addDays(date, -((d.getDay() + 6) % 7)); end = addDays(start, 6);
    } else if (st.period === 'quincenal') {
      if (day <= 15) { start = iso(new Date(y, m, 1, 12)); end = iso(new Date(y, m, 15, 12)); }
      else { start = iso(new Date(y, m, 16, 12)); end = iso(new Date(y, m + 1, 0, 12)); }
    } else {
      const s = st.startDay || 1, off = day < s ? -1 : 0;
      start = iso(new Date(y, m + off, s, 12)); end = iso(new Date(y, m + off + 1, s - 1, 12));
    }
    return { start, end };
  }
  const prevPeriod = (p, st) => periodOf(addDays(p.start, -1), st);
  const periodLabel = (p) => p.start.slice(0, 4) === p.end.slice(0, 4)
    ? `${shortDate(p.start)} – ${longDate(p.end)}` : `${longDate(p.start)} – ${longDate(p.end)}`;
  function periodsIn(from, to, st) {
    const out = [];
    for (let p = periodOf(from, st); p.start <= to; p = periodOf(addDays(p.end, 1), st)) out.push(p);
    return out;
  }

  // ---------- Dinero (se suma en centavos para no arrastrar decimales) ----------
  const cents = (n) => Math.round(n * 100);
  const round2 = (n) => cents(n) / 100;
  const sum = (list) => list.reduce((a, e) => a + cents(e.amount), 0) / 100;
  function money(n, cur) {
    const whole = Math.abs(n - Math.round(n)) < 0.005;
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(n).replace(/\u00a0/g, ' ');
  }

  // ---------- Estado ----------
  const emptyLimits = () => ({ methods: {}, cats: {} });
  const initial = () => ({ v: 1, expenses: [], wallet: {}, savings: { monthly: 0, perPeriod: 0, moves: [], challenges: [] }, settings: { currency: 'MXN', period: 'mensual', startDay: 1, warnAt: 80, income: 0, limitsLog: [] } });
  const posNum = (x) => { const n = Number(x); return Number.isFinite(n) && n > 0 && n < 1e12 ? round2(n) : 0; };

  function cleanLimits(l) {
    const out = emptyLimits();
    for (const [k, list] of [['methods', METHODS], ['cats', CATS]])
      for (const { id } of list) { const n = posNum(l && l[k] && l[k][id]); if (n) out[k][id] = n; }
    return out;
  }
  // Acepta datos guardados o importados y descarta lo que no sea válido.
  function normalize(raw) {
    const s = initial();
    if (!raw || typeof raw !== 'object') return s;
    const ids = new Set();
    for (const e of Array.isArray(raw.expenses) ? raw.expenses : []) {
      if (!e || !validDate(e.date) || !posNum(e.amount) || !METHODS.some((m) => m.id === e.method)) continue;
      const id = String(e.id || '');
      if (!/^[\w-]{1,64}$/.test(id) || ids.has(id)) continue;
      ids.add(id);
      s.expenses.push({ id, date: e.date, amount: posNum(e.amount), method: e.method,
        cat: CATS.some((c) => c.id === e.cat) ? e.cat : 'otros', note: String(e.note || '').slice(0, 120) });
    }
    for (const m of CASH) {
      const w = raw.wallet && raw.wallet[m];
      if (w && validDate(w.date) && Number.isFinite(w.base) && Math.abs(w.base) < 1e12) s.wallet[m] = { base: round2(w.base), date: w.date };
    }
    const sv = raw.savings || {}, mids = new Set();
    s.savings.monthly = posNum(sv.monthly); s.savings.perPeriod = posNum(sv.perPeriod);
    for (const m of Array.isArray(sv.moves) ? sv.moves : []) {
      const id = String((m && m.id) || '');
      if (!/^[\w-]{1,64}$/.test(id) || mids.has(id) || !validDate(m.date) || !posNum(m.amount)) continue;
      mids.add(id);
      s.savings.moves.push({ id, date: m.date, amount: posNum(m.amount), out: m.out === true, from: CASH.includes(m.from) ? m.from : '', note: String(m.note || '').slice(0, 120),
        ...(/^[\w-]{1,64}$/.test(m.ch || '') && Array.isArray(m.ns) ? { ch: m.ch, ns: [...new Set(m.ns.filter((n) => Number.isInteger(n) && n > 0 && n <= 365))] } : {}) });
    }
    for (const c of Array.isArray(sv.challenges) ? sv.challenges : []) {
      if (!c || !/^[\w-]{1,64}$/.test(c.id || '') || s.savings.challenges.some((x) => x.id === c.id) || !Object.hasOwn(CHALLENGES, c.type) || !posNum(c.step) || !validDate(c.start)) continue;
      s.savings.challenges.push({ id: c.id, type: c.type, step: posNum(c.step), down: c.down === true, start: c.start });
    }
    const r = raw.settings || {}, t = s.settings;
    if (CURRENCIES.includes(r.currency)) t.currency = r.currency;
    if (Object.hasOwn(PERIODS, r.period)) t.period = r.period;
    if (Number.isInteger(r.startDay) && r.startDay >= 1 && r.startDay <= 28) t.startDay = r.startDay;
    if (Number.isInteger(r.warnAt) && r.warnAt >= 50 && r.warnAt <= 95) t.warnAt = r.warnAt;
    t.income = posNum(r.income);
    t.limitsLog = (Array.isArray(r.limitsLog) ? r.limitsLog : []).filter((l) => l && validDate(l.from))
      .map((l) => ({ from: l.from, ...cleanLimits(l) })).sort((a, b) => (a.from < b.from ? -1 : 1));
    return s;
  }

  // Los límites se guardan con la fecha desde la que rigen: cambiarlos hoy no altera los periodos pasados.
  function limitsFor(st, p) {
    const log = st.limitsLog; let hit = log[0];
    for (const l of log) if (l.from <= p.start) hit = l;
    return hit || emptyLimits();
  }
  function setLimits(st, limits, today) {
    const from = periodOf(today, st).start;
    st.limitsLog = st.limitsLog.filter((l) => l.from < from).concat({ from, ...cleanLimits(limits) });
  }

  // ---------- Resumen ----------
  const inRange = (list, a, b) => list.filter((e) => e.date >= a && e.date <= b);
  function meter(id, name, spent, limit, warnAt) {
    const left = limit ? round2(limit - spent) : null, pct = limit ? (spent / limit) * 100 : null;
    const level = !limit ? 'none' : left < 0 ? 'over' : left === 0 ? 'full' : pct >= warnAt ? 'warn' : 'ok';
    return { id, name, spent, limit: limit || 0, left, pct, level };
  }
  const LEVEL = { none: 'Sin límite', ok: 'En orden', warn: 'Por acabarse', full: 'Límite alcanzado', over: 'Excedido' };

  function summarize(state, p, range) {
    const st = state.settings, lim = limitsFor(st, p);
    const a = range && range.from > p.start ? range.from : p.start, b = range && range.to < p.end ? range.to : p.end;
    const list = inRange(state.expenses, a, b);
    const methods = METHODS.map((m) => meter(m.id, m.name, sum(list.filter((e) => e.method === m.id)), lim.methods[m.id], st.warnAt));
    const cats = CATS.map((c) => ({ ...meter(c.id, c.name, sum(list.filter((e) => e.cat === c.id)), lim.cats[c.id], st.warnAt), want: !!c.want }));
    const limited = methods.filter((m) => m.limit);
    return { period: p, from: a, to: b, partial: a !== p.start || b !== p.end, list, methods, cats, total: sum(list),
      limit: limited.reduce((x, m) => x + cents(m.limit), 0) / 100,
      left: limited.reduce((x, m) => x + cents(m.left), 0) / 100 };
  }

  // Qué pasaría con el límite si se guarda este gasto. replaceId: gasto que se está editando.
  function preview(state, e, replaceId) {
    const rest = state.expenses.filter((x) => x.id !== replaceId);
    const s = summarize({ ...state, expenses: rest.concat(e) }, periodOf(e.date, state.settings));
    return { method: s.methods.find((m) => m.id === e.method), cat: s.cats.find((c) => c.id === e.cat) };
  }

  // ---------- Mi dinero ----------
  // Se guarda una base y desde qué día cuenta; el saldo es la base menos lo gastado y ahorrado desde entonces.
  const CASH = ['efectivo', 'debito'];
  function outflow(state, method, date) {
    const spent = sum(state.expenses.filter((e) => e.method === method && e.date >= date));
    const mv = state.savings.moves.filter((m) => m.from === method && m.date >= date);
    return round2(spent + sum(mv.filter((m) => !m.out)) - sum(mv.filter((m) => m.out)));
  }
  const balance = (state, method) => { const w = state.wallet[method]; return w ? round2(w.base - outflow(state, method, w.date)) : null; };
  function setBalance(state, method, amount, today) { state.wallet[method] = { base: round2(amount + outflow(state, method, today)), date: today }; }
  function addMoney(state, method, amount, today) {
    if (state.wallet[method]) state.wallet[method] = { ...state.wallet[method], base: round2(state.wallet[method].base + amount) };
    else setBalance(state, method, amount, today);
  }
  function walletOf(state) {
    const rows = CASH.map((id) => ({ id, name: nameOf(METHODS, id), amount: balance(state, id) }));
    return { rows, ready: rows.some((r) => r.amount !== null), total: round2(rows.reduce((a, r) => a + (r.amount || 0), 0)) };
  }

  // ---------- Ahorro y fondo de contingencia ----------
  const PER_MONTH = { semanal: 52 / 12, quincenal: 2, mensual: 1 };
  const STAGES = [{ months: 1, name: 'Colchón inicial' }, { months: 3, name: 'Fondo de emergencia' }, { months: 6, name: 'Fondo completo' }];
  // Redondea hacia abajo a dos cifras: 1,873 -> 1,800
  const nice = (n) => { if (n < 1) return 0; const k = Math.max(1, 10 ** (Math.floor(Math.log10(n)) - 1)); return Math.floor(n / k) * k; };
  const fundOf = (moves) => round2(sum(moves.filter((m) => !m.out)) - sum(moves.filter((m) => m.out)));

  // ---------- Retos ----------
  const CHALLENGES = { 52: { name: 'Reto de 52 semanas', n: 52, days: 7, unit: 'semana' }, 365: { name: 'Reto de 365 días', n: 365, days: 1, unit: 'día' } };
  const stepAmount = (c, i) => round2(c.step * (c.down ? CHALLENGES[c.type].n + 1 - i : i));
  const stepsSum = (c, ns) => ns.reduce((a, i) => a + cents(stepAmount(c, i)), 0) / 100;
  // Lo hecho se deduce de los movimientos: borrar una aportación la vuelve a dejar pendiente
  function challenge(state, c, today) {
    const t = CHALLENGES[c.type], all = Array.from({ length: t.n }, (_, i) => i + 1);
    const done = new Set(state.savings.moves.filter((m) => m.ch === c.id && !m.out).flatMap((m) => m.ns));
    const due = Math.min(t.n, Math.max(0, Math.floor(daysBetween(c.start, today) / t.days) + 1));
    const left = all.filter((i) => !done.has(i)), pending = left.filter((i) => i <= due);
    // Lo más caro en un mes, para saber si cabe en el ingreso
    const peak = stepsSum(c, c.down ? all.slice(0, t.n === 52 ? 4 : 30) : all.slice(t.n === 52 ? -4 : -30));
    const st = state.settings, income = st.income * PER_MONTH[st.period];
    return { ...c, ...t, done, due, pending, next: left[0] || null, total: stepsSum(c, all), saved: stepsSum(c, all.filter((i) => done.has(i))), peak,
      heavy: income > 0 && peak > income * 0.2, end: addDays(c.start, t.n * t.days - 1), dateOf: (i) => addDays(c.start, (i - 1) * t.days) };
  }

  function savingsPlan(state, today) {
    const st = state.settings, sv = state.savings, k = PER_MONTH[st.period], p = periodOf(today, st);
    // Promedio mensual de los últimos 90 días (o desde el primer gasto)
    const list = inRange(state.expenses, addDays(today, -89), today);
    const first = list.reduce((a, e) => (e.date < a ? e.date : a), today), days = daysBetween(first, today) + 1;
    const month = (l) => round2(sum(l) * 30 / Math.max(30, days));
    const isWant = (e) => !!CATS.find((c) => c.id === e.cat).want;
    const enough = days >= 14, basics = month(list.filter((e) => !isWant(e))), spend = month(list) / k;
    const auto = enough && basics ? basics : st.income ? round2(st.income * k * 0.5) : basics;
    const source = sv.monthly ? 'manual' : enough && basics ? 'gastos' : st.income ? 'ingreso' : basics ? 'pocos' : 'nada';
    const monthly = sv.monthly || Math.round(auto);

    const free = st.income && enough ? round2(st.income - spend) : null;
    // Regla 50/30/20: necesidades, gustos y ahorro sobre el ingreso del periodo
    const suggested = st.income ? round2(st.income * 0.2) : nice(monthly / k * 0.1);
    const perPeriod = sv.perPeriod || suggested;

    const fund = fundOf(sv.moves), now = inRange(sv.moves, p.start, p.end).filter((m) => m.out || m.from); // «ya lo tenía» no es ahorro del periodo
    const stages = STAGES.map((s) => {
      const target = round2(monthly * s.months), left = Math.max(0, round2(target - fund));
      const n = perPeriod ? Math.ceil(left / perPeriod) : Infinity, d = n * 30.4375 / k;
      return { ...s, target, left, done: target > 0 && !left, periods: n, eta: d <= 3653 ? addDays(today, Math.round(d)) : null, pct: target ? Math.min(100, Math.max(0, fund / target * 100)) : 0 };
    });
    const cuts = CATS.filter((c) => c.want).map((c) => ({ name: c.name, spent: month(list.filter((e) => e.cat === c.id)) / k }))
      .map((c) => ({ ...c, save: nice(c.spent * 0.2) })).filter((c) => c.save > 0).sort((a, b) => b.save - a.save).slice(0, 3);
    const cur = summarize(state, p), wants = sum(cur.list.filter(isWant)), needs = round2(cur.total - wants), saved = Math.max(0, fundOf(now));
    const rule = st.income ? [['needs', 'Necesidades', 50, needs], ['wants', 'Gustos', 30, wants], ['save', 'Ahorro', 20, saved]]
      .map(([id, name, share, spent]) => ({ id, name, share, spent, limit: round2(st.income * share / 100), pct: spent / st.income * 100 })) : null;
    return { monthly, source, perPeriod, suggested, free, fits: free === null || free >= perPeriod, rule, fund, stages, next: stages.find((s) => !s.done) || null, cuts,
      covers: monthly ? Math.max(0, fund / monthly) : 0, saved, ready: monthly > 0 };
  }

  // ---------- Consejos ----------
  function tips(state, today) {
    const st = state.settings, cur = st.currency, $ = (n) => money(n, cur);
    const p = periodOf(today, st), s = summarize(state, p), out = [];
    const daysLeft = daysBetween(today, p.end) + 1, elapsed = daysBetween(p.start, today) + 1, total = elapsed + daysLeft - 1;
    const add = (level, title, text) => out.push({ level, title, text });
    const span = daysLeft === 1 ? 'hoy, último día del periodo' : `los ${daysLeft} días que quedan`;
    const hasLimits = s.methods.some((m) => m.limit) || s.cats.some((c) => c.limit);

    if (!hasLimits) add('info', 'Ponte un límite', 'Define cuánto quieres gastar en efectivo, débito y crédito. Con eso la app te avisa antes de que se acabe.');

    const wants = s.cats.filter((c) => c.want && c.spent > 0).sort((a, b) => b.spent - a.spent);
    for (const m of s.methods) {
      const how = m.name.toLowerCase();
      if (m.level === 'over' || m.level === 'full') {
        const other = s.methods.filter((x) => x.id !== m.id && x.id !== 'credito' && x.left > 0).sort((a, b) => b.left - a.left)[0];
        add('over', m.level === 'over' ? `Te pasaste ${$(-m.left)} en ${how}` : `Llegaste al límite de ${how}`,
          `Evita usar ${how} hasta el ${shortDate(p.end)}.` + (other ? ` Si es un gasto necesario, te quedan ${$(other.left)} en ${other.name.toLowerCase()}.` : ' Deja solo los gastos indispensables.'));
      } else if (m.level === 'warn') {
        add('warn', `Se está acabando tu límite de ${how}`,
          `Te quedan ${$(m.left)} para ${span}` + (daysLeft > 1 ? `: gasta como máximo ${$(Math.floor(m.left / daysLeft))} al día.` : '.')
          + (wants[0] ? ` Lo más fácil de recortar: ${wants[0].name.toLowerCase()} (${$(wants[0].spent)}).` : ''));
      } else if (m.level === 'ok' && daysLeft > 1 && elapsed >= Math.max(3, total / 4)) {
        const rate = m.spent / elapsed;
        if (rate * total > m.limit) add('warn', `A este ritmo no te alcanza en ${how}`,
          `Gastas ${$(Math.round(rate))} al día y tu límite se acabaría hacia el ${shortDate(addDays(today, Math.floor(m.left / rate)))}. Baja a ${$(Math.floor(m.left / daysLeft))} al día para llegar al ${shortDate(p.end)}.`);
      }
    }
    for (const c of s.cats) {
      if (c.level === 'over' || c.level === 'full') add('over', `${c.name}: ${LEVEL[c.level].toLowerCase()}`, `Llevas ${$(c.spent)} de ${$(c.limit)}. Pausa esta categoría hasta el ${shortDate(p.end)}.`);
      else if (c.level === 'warn') add('warn', `${c.name}: por acabarse`, `Llevas ${$(c.spent)} de ${$(c.limit)}. Te quedan ${$(c.left)} para ${span}.`);
    }

    // Comparación justa: los mismos días del periodo anterior
    const pp = prevPeriod(p, st), cut = addDays(pp.start, elapsed - 1);
    const before = inRange(state.expenses, pp.start, cut < pp.end ? cut : pp.end);
    const now = inRange(s.list, p.start, today), sofar = sum(now);
    const up = CATS.map((c) => ({ c, a: sum(before.filter((e) => e.cat === c.id)), b: sum(now.filter((e) => e.cat === c.id)) }))
      .filter((x) => x.a > 0 && x.b >= x.a * 1.3 && x.b - x.a >= sofar * 0.05).sort((x, y) => (y.b - y.a) - (x.b - x.a))[0];
    if (up) add('info', `${up.c.name}: gastas más que antes`, `Llevas ${$(up.b)}; a estas alturas del periodo anterior ibas en ${$(up.a)}. Revisa qué cambió.`);

    const ref = st.income || s.limit || s.total;
    const ants = s.list.filter((e) => e.amount <= ref * 0.015);
    if (ants.length >= 5 && sum(ants) >= s.total * 0.05) add('info', 'Cuida los gastos hormiga',
      `${ants.length} compras pequeñas ya suman ${$(sum(ants))}. Prueba ponerles un tope semanal o llevar café y comida de casa.`);

    const credit = s.methods[2].spent;
    if (credit > 0 && credit >= s.total * 0.4) add('info', 'Mucho gasto a crédito',
      `${Math.round((credit / s.total) * 100)} % de tu gasto va a la tarjeta (${$(credit)}). Aparta ese dinero desde hoy y paga el total antes de la fecha límite para no generar intereses.`);

    const plan = savingsPlan(state, today), pending = round2(plan.perPeriod - plan.saved);
    const started = state.savings.moves.length > 0 || state.savings.perPeriod > 0;
    if (started && plan.next && pending > 0) add('info', 'Falta tu ahorro de este periodo', `Aparta ${$(pending)} antes del ${shortDate(p.end)} para seguir con tu fondo de contingencia.`);
    else if (started && plan.perPeriod && pending <= 0) add('good', 'Ahorro del periodo cumplido', `Ya apartaste ${$(plan.saved)}. Tu fondo suma ${$(plan.fund)}.`);

    for (const c of state.savings.challenges.map((x) => challenge(state, x, today))) if (c.pending.length)
      add('info', `${c.name}: toca aportar`, c.pending.length === 1 ? `Aparta ${$(stepAmount(c, c.pending[0]))} de la aportación ${c.pending[0]}.` : `Tienes ${c.pending.length} aportaciones pendientes: ${$(stepsSum(c, c.pending))} en total.`);

    if (st.income) {
      const w = sum(s.list.filter((e) => CATS.find((c) => c.id === e.cat).want)), free = round2(st.income - s.total - plan.saved);
      if (s.total > st.income) add('over', 'Gastas más de lo que ganas', `Llevas ${$(round2(s.total - st.income))} por encima de tu ingreso del periodo. Frena los gastos no indispensables y evita cubrirlo con crédito.`);
      else if (w > st.income * 0.3) add('info', 'Gustos por encima del 30 %', `Llevas ${$(w)} en restaurantes, ropa, diversión y suscripciones. La regla 50/30/20 sugiere un máximo de ${$(st.income * 0.3)}.`);
      else if (started) { /* el plan de ahorro ya da su propio consejo */ }
      else if (free >= st.income * 0.2) add('good', 'Aparta tu ahorro', `Todavía puedes ahorrar el 20 % de tu ingreso (${$(round2(st.income * 0.2))}). Sepáralo ahora, no al final del periodo: tu plan está en la pestaña Ahorro.`);
      else add('info', 'Tu ahorro se está reduciendo', `De tu ingreso quedan ${$(free)}, menos del 20 % recomendado (${$(round2(st.income * 0.2))}).`);
    }
    if (hasLimits && !out.some((t) => t.level === 'over' || t.level === 'warn') && s.total > 0)
      add('good', 'Vas dentro de tus límites', s.limit && daysLeft > 1 ? `Puedes gastar hasta ${$(Math.floor(s.left / daysLeft))} al día y terminar bien el ${shortDate(p.end)}.` : 'Sigue así hasta el cierre del periodo.');
    const order = { over: 0, warn: 1, info: 2, good: 3 };
    return out.sort((a, b) => order[a.level] - order[b.level]);
  }

  // Datos para el widget de Android. Los textos van ya formateados; el widget solo elige cuál mostrar.
  function widgetData(state, today) {
    const st = state.settings, $ = (n) => money(n, st.currency), p = periodOf(today, st), s = summarize(state, p);
    const rank = { over: 0, full: 1, warn: 2 };
    const bad = s.methods.concat(s.cats).filter((m) => m.level in rank).sort((a, b) => rank[a.level] - rank[b.level] || b.pct - a.pct);
    const w = bad[0], end = shortDate(p.end);
    const alert = !s.methods.concat(s.cats).some((m) => m.limit) ? 'Toca para definir tus límites'
      : !w ? `Todo en orden hasta el ${end}`
        : (w.level === 'over' ? `${w.name}: te pasaste ${$(-w.left)}` : w.level === 'full' ? `${w.name}: límite alcanzado` : `${w.name}: solo quedan ${$(w.left)}`)
          + (bad.length > 1 ? ` · ${bad.length - 1} aviso${bad.length > 2 ? 's' : ''} más` : ` hasta el ${end}`);
    // Versión sin dinero: es la que se ve hasta poner el PIN
    const pc = (m) => `${Math.round(m.pct)} %`, limited = s.limit ? cents(s.limit - s.left) / cents(s.limit) * 100 : 0;
    const privAlert = !w ? alert : `${w.name}: ${w.level === 'over' ? 'límite excedido' : w.level === 'full' ? 'límite alcanzado' : `${pc(w)} usado`}`
      + (bad.length > 1 ? ` · ${bad.length - 1} aviso${bad.length > 2 ? 's' : ''} más` : ` hasta el ${end}`);
    return { v: 2, end: p.end, total: $(s.total), zero: $(0), alert, privAlert, privTotal: s.limit ? `Usado: ${Math.round(limited)} %` : 'Mis Gastos', level: !w ? 'ok' : w.level === 'warn' ? 'warn' : 'over',
      items: s.methods.map((m) => ({ id: m.id, name: m.name, level: m.level, pct: Math.min(100, Math.round(m.pct || 0)),
        text: !m.limit ? $(m.spent) : m.left < 0 ? `-${$(-m.left)}` : `Quedan ${$(m.left)}`,
        priv: m.limit ? pc(m) : 'Sin límite', reset: m.limit ? `Quedan ${$(m.limit)}` : $(0) })) };
  }

  // Datos de un informe para PDF y Excel
  function report(state, from, to, methodIds) {
    const st = state.settings, ms = METHODS.filter((m) => methodIds.includes(m.id));
    const view = { ...state, expenses: state.expenses.filter((e) => methodIds.includes(e.method)) };
    const list = inRange(view.expenses, from, to).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const sums = periodsIn(from, to, st).map((p) => summarize(view, p, { from, to }));
    const roll = (key, id, name) => {
      const rows = sums.map((s) => s[key].find((x) => x.id === id));
      // Con algún periodo sin límite, la suma de límites no sería comparable
      const lim = rows.every((r) => r.limit) ? rows.reduce((a, r) => a + cents(r.limit), 0) / 100 : 0;
      return meter(id, name, rows.reduce((a, r) => a + cents(r.spent), 0) / 100, lim, st.warnAt);
    };
    return { from, to, currency: st.currency, list, total: sum(list), count: list.length, periods: sums.length,
      methods: ms.map((m) => roll('methods', m.id, m.name)),
      cats: CATS.map((c) => roll('cats', c.id, c.name)).filter((c) => c.spent || c.limit),
      moves: inRange(state.savings.moves, from, to).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)), fund: fundOf(state.savings.moves),
      rows: sums.flatMap((s) => ms.map((m) => ({ label: periodLabel(s.period) + (s.partial ? ' (parcial)' : ''), ...s.methods.find((x) => x.id === m.id) }))) };
  }

  return { METHODS, CATS, PERIODS, CURRENCIES, LEVEL, nameOf, iso, parse, validDate, addDays, daysBetween, shortDate, longDate,
    periodOf, prevPeriod, periodLabel, periodsIn, money, round2, sum, initial, normalize, limitsFor, setLimits, posNum,
    inRange, CASH, balance, setBalance, addMoney, walletOf, fundOf, savingsPlan, CHALLENGES, challenge, stepAmount, stepsSum, summarize, preview, tips, widgetData, report };
});
