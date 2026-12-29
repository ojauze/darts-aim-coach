// Spec 012: keep the screen on while a match or a drill is live (Screen Wake Lock API).
// The rule and the controller take the document, navigator and clock as arguments, so tests can run them in Node.
var Awake = (function () {
  const IDLE = 10 * 60 * 1000; // FR-003: release after 10 minutes without a tap or key press

  // FR-001: a game is live when its board is on screen: X01 or Cricket on Play, a drill on Train
  function liveIn(doc) {
    const on = id => { const el = doc.getElementById(id); return !!el && el.classList.contains('on'); };
    const shown = id => { const el = doc.getElementById(id); return !!el && !el.hidden; };
    return (on('v-play') && (shown('pGame') || shown('cGame'))) || (on('v-train') && shown('tDrill'));
  }

  // FR-001 to FR-004
  function wanted({ live, visible, idleMs }) { return !!live && !!visible && idleMs < IDLE; }

  function controller({ doc, nav, now, setTimer, clearTimer }) {
    let lock = null, pending = false, lastInput = now(), refusedAt = null, timer = null;
    const want = () => wanted({ live: liveIn(doc), visible: doc.visibilityState === 'visible', idleMs: now() - lastInput });

    function release() { const l = lock; lock = null; if (l) l.release().catch(() => {}); }
    function sync() {
      const w = want();
      if (!w) { release(); return; }
      // FR-005: no API, or refused (Low Power Mode) since the last tap: do nothing
      if (lock || pending || !nav.wakeLock || refusedAt === lastInput) return;
      pending = true;
      nav.wakeLock.request('screen').then(s => {
        pending = false; lock = s;
        // FR-004: the phone drops the lock when the app goes to the background
        s.addEventListener('release', () => { if (lock === s) lock = null; });
        if (!want()) release();
      }, () => { pending = false; refusedAt = lastInput; });
    }
    function input() {
      lastInput = now();
      if (timer !== null) clearTimer(timer);
      timer = setTimer(() => { timer = null; sync(); }, IDLE + 50);
      if (!lock) sync();
    }
    return { sync, input, held: () => !!lock, live: () => liveIn(doc) };
  }

  function start() {
    const c = controller({ doc: document, nav: navigator, now: () => Date.now(), setTimer: setTimeout, clearTimer: clearTimeout });
    const mo = new MutationObserver(() => c.sync());
    ['v-play', 'v-train', 'pGame', 'cGame', 'tDrill'].forEach(id => {
      const el = document.getElementById(id); if (el) mo.observe(el, { attributes: true, attributeFilter: ['hidden', 'class'] });
    });
    document.addEventListener('visibilitychange', () => c.sync());
    // Safari grants the lock only during a user activation: the end of a touch (pointerup) or a key, not pointerdown.
    // A request made without one (page load, back from the background) is refused and retried at the next tap.
    window.addEventListener('pointerup', () => c.input(), { capture: true, passive: true });
    window.addEventListener('keydown', () => c.input(), { capture: true });
    c.input();
    return c;
  }

  const api = { IDLE, liveIn, wanted, controller, start, ctl: null };
  if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') api.ctl = start();
  return api;
})();
if (typeof module !== 'undefined') module.exports = Awake;
