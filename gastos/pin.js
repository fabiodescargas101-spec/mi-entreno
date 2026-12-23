/* PIN de 4 dígitos. Es una barrera de privacidad, no cifrado: evita miradas, no a quien tenga acceso técnico al dispositivo. */
const Pin = (() => {
  const KEY = 'mis-gastos-pin', TRIES = 5, WAIT = 30000;
  let mode = null, digits = '', first = '', opts = {}, busy = false, msg = '', timer;
  const box = () => document.getElementById('lock');
  function read() {
    try { const p = JSON.parse(localStorage.getItem(KEY)); return p && typeof p.salt === 'string' && typeof p.hash === 'string' ? p : null; } catch { return null; }
  }
  const write = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); return true; } catch { return false; } };
  async function hash(pin, salt) {
    const enc = new TextEncoder(), k = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 }, k, 256);
    return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  const waiting = () => { const p = read(), left = p && p.until ? p.until - Date.now() : 0; return left > 0 && left <= WAIT ? Math.ceil(left / 1000) : 0; };
  const asks = () => mode === 'unlock' || mode === 'check';

  const TITLE = { unlock: 'Escribe tu PIN', check: 'Escribe tu PIN actual', new: 'Crea un PIN de 4 dígitos', repeat: 'Repite el PIN' };
  function start(m, text = '') { mode = m; digits = ''; msg = text; draw(); }
  function draw() {
    const b = box();
    b.hidden = !mode; document.getElementById('view').inert = !!mode;
    clearTimeout(timer);
    if (!mode) { b.innerHTML = ''; return; }
    const w = asks() ? waiting() : 0;
    if (w) timer = setTimeout(draw, 1000);
    const info = w ? `Demasiados intentos. Espera ${w} s.` : msg || (mode === 'new' ? 'Te lo pediremos al abrir la app y para ver los montos en el widget.' : opts.forWidget && mode === 'unlock' ? 'Los montos se verán en el widget durante un minuto.' : '');
    if (!b.firstChild) {
      b.innerHTML = `<h1 id="lock-title"></h1><div class="pins" aria-hidden="true">${'<i></i>'.repeat(4)}</div><p role="status"></p>
        <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-key="${n}">${n}</button>`).join('')}<span></span><button type="button" data-key="0">0</button><button type="button" data-key="back" aria-label="Borrar">⌫</button></div>
        <button type="button" class="link"></button>`;
    }
    b.querySelector('h1').textContent = TITLE[mode];
    b.querySelectorAll('.pins i').forEach((x, i) => x.classList.toggle('on', i < digits.length));
    const p = b.querySelector('p'); if (p.textContent !== info) p.textContent = info;
    b.querySelectorAll('.keys button').forEach((x) => { x.disabled = !!w; });
    const link = b.querySelector('.link');
    link.textContent = opts.cancel ? 'Cancelar' : mode === 'unlock' ? 'Olvidé mi PIN' : mode === 'repeat' ? 'Empezar de nuevo' : '';
    link.hidden = !link.textContent;
  }
  function finish() { const o = opts; mode = null; opts = {}; digits = first = msg = ''; draw(); if (o.done) o.done(); }

  async function complete() {
    const pin = digits;
    if (mode === 'new') { first = pin; start('repeat'); return; }
    if (mode === 'repeat') {
      if (pin !== first) { start('new', 'Los PIN no coinciden. Inténtalo otra vez.'); return; }
      const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
      if (write({ salt, hash: await hash(pin, salt), fails: 0 })) finish(); else start('new', 'No se pudo guardar el PIN: revisa el espacio del dispositivo.');
      return;
    }
    const p = read();
    if (p && (await hash(pin, p.salt)) === p.hash) {
      write({ salt: p.salt, hash: p.hash, fails: 0 });
      if (mode === 'check') start('new'); else finish();
      return;
    }
    const fails = ((p && p.fails) || 0) + 1, left = TRIES - fails;
    write({ ...p, fails: left > 0 ? fails : 0, until: left > 0 ? 0 : Date.now() + WAIT });
    start(mode, left > 0 ? `PIN incorrecto. ${left === 1 ? 'Queda 1 intento' : `Quedan ${left} intentos`}.` : '');
  }
  async function press(k) {
    if (!mode || busy || (asks() && waiting())) return;
    if (k === 'back') digits = digits.slice(0, -1); else digits += k;
    msg = ''; draw();
    if (digits.length < 4) return;
    busy = true;
    try { await complete(); } catch (e) { console.error(e); start(mode, 'No se pudo comprobar el PIN.'); } finally { busy = false; }
  }
  function forgot() {
    if (window.AndroidApp && window.AndroidApp.confirmOwner()) return; // al confirmar, Android llama a Pin.reset()
    if (!confirm('Sin el PIN solo puedes empezar de cero: se borrarán todos los gastos y límites de este dispositivo. Podrás restaurar una copia de seguridad si la tienes.\n\n¿Borrar todo?')) return;
    localStorage.removeItem('mis-gastos'); localStorage.removeItem('mis-gastos-dañado'); localStorage.removeItem(KEY);
    location.reload();
  }
  document.addEventListener('click', (e) => {
    const k = e.target.closest('#lock [data-key]');
    if (k) press(k.dataset.key);
    else if (e.target.closest('#lock .link') && !busy) { if (opts.cancel) cancel(); else if (mode === 'repeat') start('new'); else forgot(); }
  });
  document.addEventListener('keydown', (e) => {
    if (!mode || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('back'); else if (e.key === 'Escape') cancel();
  });
  function cancel() { if (!mode || !opts.cancel) return false; opts = {}; mode = null; draw(); return true; }

  return {
    locked: () => !!mode && !opts.cancel,
    forWidget: () => !!mode && !!opts.forWidget,
    ask(o) { opts = o; start(read() ? 'unlock' : 'new'); },
    change(done) { opts = { done, cancel: true }; start('check'); },
    reset() { if (mode === 'unlock') start('new'); },
    back: cancel,
  };
})();
