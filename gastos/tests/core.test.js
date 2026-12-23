// node --test gastos/tests/core.test.js
const test = require('node:test'), assert = require('node:assert/strict'), C = require('../core.js');
const st = (o = {}) => ({ ...C.initial().settings, ...o });
let n = 0;
const g = (date, amount, method = 'efectivo', cat = 'comida') => ({ id: 'e' + n++, date, amount, method, cat, note: '' });

test('periodos: mensual con día de inicio, quincenal y semanal', () => {
  assert.deepEqual(C.periodOf('2026-03-10', st()), { start: '2026-03-01', end: '2026-03-31' });
  assert.deepEqual(C.periodOf('2026-01-10', st({ startDay: 15 })), { start: '2025-12-15', end: '2026-01-14' });
  assert.deepEqual(C.periodOf('2028-02-20', st({ period: 'quincenal' })), { start: '2028-02-16', end: '2028-02-29' });
  assert.deepEqual(C.periodOf('2026-12-27', st({ period: 'semanal' })), { start: '2026-12-21', end: '2026-12-27' });
  assert.equal(C.periodsIn('2026-01-20', '2026-03-02', st()).length, 3);
});
test('niveles: en orden, por acabarse, alcanzado y excedido', () => {
  const s = C.normalize(null); C.setLimits(s.settings, { methods: { efectivo: 100 } }, '2026-03-05');
  const level = (x) => C.preview(s, g('2026-03-05', x)).method.level;
  assert.deepEqual([79.99, 80, 100, 100.01].map(level), ['ok', 'warn', 'full', 'over']);
});
test('cambiar límites no altera periodos pasados', () => {
  const t = st(); C.setLimits(t, { methods: { credito: 500 } }, '2026-01-10'); C.setLimits(t, { methods: { credito: 900 } }, '2026-03-10');
  const at = (d) => C.limitsFor(t, C.periodOf(d, t)).methods.credito;
  assert.deepEqual([at('2026-02-01'), at('2026-03-01'), at('2026-04-01')], [500, 900, 900]);
});
test('las sumas no arrastran decimales', () => assert.equal(C.sum([g('2026-01-01', 0.1), g('2026-01-01', 0.2)]), 0.3));
test('consejos: exceso primero y ritmo proyectado', () => {
  const s = C.normalize(null); C.setLimits(s.settings, { methods: { efectivo: 1000, credito: 100 } }, '2026-03-10');
  s.expenses = [g('2026-03-02', 600), g('2026-03-03', 150, 'credito')];
  const t = C.tips(s, '2026-03-10');
  assert.equal(t[0].level, 'over'); assert.match(t[0].title, /crédito/);
  assert.ok(t.some((x) => /A este ritmo/.test(x.title)));
});
test('widget: avisa y prepara el texto del periodo siguiente', () => {
  const s = C.normalize(null); C.setLimits(s.settings, { methods: { debito: 1000 } }, '2026-03-10'); s.expenses = [g('2026-03-02', 850, 'debito')];
  const w = C.widgetData(s, '2026-03-10');
  assert.equal(w.level, 'warn'); assert.match(w.alert, /Débito: solo quedan \$150/); assert.equal(w.items[1].reset, 'Quedan $1,000'); assert.equal(w.end, '2026-03-31');
  assert.equal(w.items[1].priv, '85 %'); assert.equal(w.privTotal, 'Usado: 85 %'); assert.equal(w.privAlert, 'Débito: 85 % usado hasta el 31 mar');
});
test('informe: suma límites de los periodos y marca los parciales', () => {
  const s = C.normalize(null); C.setLimits(s.settings, { methods: { efectivo: 1000 } }, '2026-01-10');
  s.expenses = [g('2026-01-05', 10), g('2026-01-20', 100), g('2026-02-20', 200), g('2026-02-21', 50, 'credito')];
  const r = C.report(s, '2026-01-15', '2026-02-28', ['efectivo']);
  assert.equal(r.total, 300); assert.equal(r.methods[0].limit, 2000); assert.equal(r.rows.length, 2); assert.match(r.rows[0].label, /parcial/);
});
test('normalize descarta datos inválidos o peligrosos', () => {
  const s = C.normalize({ expenses: [{ id: '"><img>', date: '2026-01-01', amount: 5, method: 'efectivo' }, { id: 'a', date: '2026-02-31', amount: 5, method: 'efectivo' }, { id: 'b', date: '2026-02-01', amount: '5', method: 'efectivo', cat: 'x' }], settings: { period: 'toString', currency: 'zz' } });
  assert.deepEqual(s.expenses.map((e) => [e.id, e.amount, e.cat]), [['b', 5, 'otros']]); assert.equal(s.settings.period, 'mensual'); assert.equal(s.settings.currency, 'MXN');
});
test('mi dinero: baja con gastos nuevos, no con los ya contados', () => {
  const s = C.normalize(null); s.expenses = [g('2026-03-09', 40), g('2026-03-10', 100)];
  C.setBalance(s, 'efectivo', 1000, '2026-03-10');
  assert.equal(C.balance(s, 'efectivo'), 1000);
  s.expenses.push(g('2026-03-10', 200), g('2026-03-08', 5), g('2026-03-11', 50, 'debito'));
  assert.equal(C.balance(s, 'efectivo'), 800);
  C.addMoney(s, 'efectivo', 300, '2026-03-12'); C.addMoney(s, 'debito', 500, '2026-03-12');
  s.savings.moves.push({ id: 'm', date: '2026-03-12', amount: 100, out: false, from: 'debito', note: '' });
  assert.deepEqual([C.walletOf(s).total, C.balance(s, 'debito')], [1500, 400]);
  assert.equal(C.walletOf(C.normalize(JSON.parse(JSON.stringify(s)))).total, 1500);
});
test('plan de ahorro: metas de 1, 3 y 6 meses y aportación según lo que sobra', () => {
  const s = C.normalize(null); s.settings.income = 10000;
  assert.equal(C.savingsPlan(s, '2026-03-30').source, 'ingreso');
  s.expenses = [g('2026-03-01', 6000), g('2026-03-15', 1000, 'credito', 'diversion')];
  let p = C.savingsPlan(s, '2026-03-30');
  assert.deepEqual([p.monthly, p.perPeriod, p.stages.map((x) => x.target)], [6000, 2000, [6000, 18000, 36000]]);
  assert.equal(p.stages[0].eta, '2026-06-29'); assert.equal(p.cuts[0].save, 200);
  s.expenses.push(g('2026-03-16', 2900, 'debito')); p = C.savingsPlan(s, '2026-03-30'); assert.deepEqual([p.perPeriod, p.free, p.fits], [2000, 100, false]);
  s.savings.moves = [{ id: 'a', date: '2026-03-20', amount: 9000, out: false }, { id: 'b', date: '2026-03-21', amount: 100, out: true }];
  p = C.savingsPlan(s, '2026-03-30'); assert.equal(p.fund, 8900); assert.equal(p.stages[0].done, true);
  assert.equal(C.savingsPlan(C.normalize(null), '2026-03-30').ready, false);
});
test('regla 50/30/20 sobre el ingreso', () => {
  const s = C.normalize(null); s.settings.income = 10000;
  s.expenses = [g('2026-03-01', 6000), g('2026-03-15', 1000, 'credito', 'diversion')];
  s.savings.moves = [{ id: 'a', date: '2026-03-20', amount: 500, out: false, from: 'debito' }];
  assert.deepEqual(C.savingsPlan(s, '2026-03-30').rule.map((r) => [r.spent, r.limit]), [[6000, 5000], [1000, 3000], [500, 2000]]);
});
test('retos: totales, pendientes, orden inverso y datos importados', () => {
  const s = C.normalize({ savings: { challenges: [{ id: 'w', type: '52', step: 10, start: '2026-01-01' }, { id: 'd', type: '365', step: 1, down: true, start: '2026-01-01' }, { id: 'x', type: 'toString', step: 1, start: '2026-01-01' }],
    moves: [{ id: 'm', date: '2026-01-02', amount: 10, from: 'debito', ch: 'w', ns: [1, 1, 999] }] } });
  assert.equal(s.savings.challenges.length, 2);
  const [w, d] = s.savings.challenges.map((c) => C.challenge(s, c, '2026-01-15'));
  assert.deepEqual([w.total, w.saved, w.due, w.pending, w.peak], [13780, 10, 3, [2, 3], 2020]);
  assert.deepEqual([d.total, d.due, C.stepAmount(d, 1), d.end], [66795, 15, 365, '2026-12-31']);
  assert.equal(C.challenge(s, s.savings.challenges[0], '2030-01-01').due, 52);
});
