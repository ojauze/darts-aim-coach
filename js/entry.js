// Dart entry, shared by the aim coach and Play & Train (spec 001 plan, entry.js).
// A dart is { ring: 'S'|'D'|'T'|'SB'|'DB'|'M', n } from the keypad, or { x, y } in mm from a tap.
var Entry = (function () {
  const VIEW = window.Darts.VIEW;

  // Per-dart keypad: Single / Double / Treble, 1–20, 25, Bull, Miss, Undo.
  // `numbers` limits the number keys (Cricket: 15–20, spec 002 T007); Miss then also stands for any other number.
  function keypad(el, { onDart, onUndo, numbers }) {
    const list = numbers || Array.from({ length: 20 }, (_, i) => i + 1);
    const nums = list.map(n => `<button class="k" data-n="${n}">${n}</button>`).join('');
    el.innerHTML =
      `<div class="row mult" role="group" aria-label="Ring">
        <button class="k" data-m="1" aria-pressed="true">Single</button>
        <button class="k" data-m="2" aria-pressed="false">Double</button>
        <button class="k" data-m="3" aria-pressed="false">Treble</button>
      </div>
      <div class="row${numbers ? ' few' : ''}" style="${numbers ? `grid-template-columns:repeat(${list.length},minmax(0,1fr))` : ''}">${nums}</div>
      <div class="row tail">
        <button class="k" data-k="25">25</button>
        <button class="k word" data-k="bull">Bull</button>
        <button class="k word" data-k="miss"${numbers ? ' aria-label="Miss or another number"' : ''}>${numbers ? 'Miss / other' : 'Miss'}</button>
        <button class="k word" data-k="undo">Undo</button>
      </div>`;
    let mult = 1;
    const setMult = m => {
      mult = m;
      el.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.m === m)));
      el.querySelector('[data-k="25"]').disabled = m === 3; // there is no treble 25
    };
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      const k = b.dataset.k;
      if (b.dataset.m) { setMult(+b.dataset.m); return; }
      if (k === 'undo') { onUndo(); return; }
      if (b.dataset.n) onDart({ ring: mult === 1 ? 'S' : mult === 2 ? 'D' : 'T', n: +b.dataset.n });
      else if (k === '25') onDart(mult === 2 ? { ring: 'DB', n: 50 } : { ring: 'SB', n: 25 });
      else if (k === 'bull') onDart({ ring: 'DB', n: 50 });
      else if (k === 'miss') onDart({ ring: 'M', n: 0 });
      setMult(1);
    });
    setMult(1);
    return { reset: () => setMult(1) };
  }

  // Tap entry on a board canvas: touch where the dart landed, slide to adjust, let go to record.
  // On touch the point sits 34 px above the finger so it stays visible.
  function tap(cv, { enabled, onMove, onDart }) {
    let active = false, lift = 0, pt = null;
    const pos = e => {
      const r = cv.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / r.width - 0.5) * 2 * VIEW,
        y: -((e.clientY - r.top) / r.height - 0.5) * 2 * VIEW + lift * (2 * VIEW / r.height),
      };
    };
    cv.addEventListener('pointerdown', e => {
      if (!enabled()) return;
      active = true; lift = e.pointerType === 'touch' ? 34 : 0; cv.setPointerCapture(e.pointerId);
      pt = pos(e); onMove(pt);
    });
    cv.addEventListener('pointermove', e => { if (!active) return; pt = pos(e); onMove(pt); });
    const end = commit => () => {
      if (!active) return; active = false;
      const p = pt; pt = null;
      if (commit && p) onDart({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
      onMove(null);
    };
    cv.addEventListener('pointerup', end(true)); cv.addEventListener('pointercancel', end(false));
  }

  // Visit-total keypad (spec 001 FR-010): type 0–180, then Enter. Validation messages come from the caller.
  // Returns { clear(), message(text), key(k) }; key() takes '0'–'9', 'Backspace' or 'Enter' from a hardware keyboard.
  function visitPad(el, { onEnter, onUndo }) {
    el.classList.add('vpad');
    el.innerHTML =
      `<div class="vp-display"><b aria-live="polite" aria-label="Typed score">–</b><span class="vp-msg" role="status"></span>
        <button class="ghost sm" type="button" data-k="undo">Undo</button></div>
      <div class="grid">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button class="k" data-d="${n}">${n}</button>`).join('')}
        <button class="k word" data-k="del" aria-label="Delete last digit">⌫</button><button class="k" data-d="0">0</button><button class="k enter" data-k="enter">Enter</button>
      </div>`;
    const show = el.querySelector('b'), msg = el.querySelector('.vp-msg');
    let typed = '';
    const render = () => { show.textContent = typed || '–'; };
    const message = t => { msg.textContent = t || ''; };
    const press = k => {
      const b = k === 'Backspace' ? el.querySelector('[data-k=del]') : k === 'Enter' ? el.querySelector('[data-k=enter]') : el.querySelector(`[data-d="${k}"]`);
      if (b) b.click();
    };
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.d !== undefined) {
        const next = typed === '0' ? b.dataset.d : typed + b.dataset.d;
        if (+next > 180) { message('The most a visit can score is 180.'); return; }
        typed = next; message(''); render();
      } else if (b.dataset.k === 'del') { typed = typed.slice(0, -1); message(''); render(); }
      else if (b.dataset.k === 'undo') { typed = ''; message(''); render(); onUndo(); }
      else if (b.dataset.k === 'enter') {
        if (!typed) { message("Type the visit's score first (0 for no score)."); return; }
        onEnter(+typed);
      }
    });
    render();
    return { clear() { typed = ''; message(''); render(); }, message, key: press };
  }

  return { keypad, tap, visitPad };
})();
