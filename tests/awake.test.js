// Spec 012: screen stays on while a game is live
const test = require('node:test');
const assert = require('node:assert');
const Awake = require('../js/awake.js');

// A fake page: views with an 'on' class, panels with a hidden flag
function page({ view = 'play', pGame = false, cGame = false, tDrill = false } = {}) {
  const el = (id, cls, hidden) => ({ id, hidden, classList: { contains: c => cls.includes(c) } });
  const doc = {
    visibilityState: 'visible', els: {},
    set(o) {
      const v = o.view || view;
      this.els = {
        'v-play': el('v-play', v === 'play' ? ['view', 'on'] : ['view'], false),
        'v-train': el('v-train', v === 'train' ? ['view', 'on'] : ['view'], false),
        'v-stats': el('v-stats', v === 'stats' ? ['view', 'on'] : ['view'], false),
        pGame: el('pGame', [], !o.pGame), cGame: el('cGame', [], !o.cGame), tDrill: el('tDrill', [], !o.tDrill),
      };
    },
    getElementById(id) { return this.els[id] || null; },
  };
  doc.set({ view, pGame, cGame, tDrill });
  return doc;
}
// A fake Wake Lock API that counts requests and releases
function wakeLock({ refuse = false } = {}) {
  const w = { requests: 0, released: 0, sentinels: [] };
  w.request = () => {
    w.requests++;
    if (refuse) return Promise.reject(new Error('NotAllowedError'));
    const s = { listeners: [], addEventListener(t, f) { this.listeners.push(f); }, release() { w.released++; return Promise.resolve(); }, drop() { this.listeners.forEach(f => f()); } };
    w.sentinels.push(s);
    return Promise.resolve(s);
  };
  return w;
}
function setup(o, wl = wakeLock()) {
  const doc = page(o), clock = { t: 0 }, timers = [];
  const c = Awake.controller({ doc, nav: { wakeLock: wl }, now: () => clock.t, setTimer: (f, ms) => { timers.push({ f, at: clock.t + ms }); return timers.length - 1; }, clearTimer: i => { timers[i] = null; } });
  const advance = ms => { clock.t += ms; timers.forEach((x, i) => { if (x && x.at <= clock.t) { timers[i] = null; x.f(); } }); };
  return { doc, c, wl, clock, advance };
}
const tick = () => new Promise(r => setImmediate(r));

test('FR-001: live on the X01 or Cricket board on Play, or a drill on Train; not on setup or other tabs', () => {
  assert.equal(Awake.liveIn(page({ view: 'play', pGame: true })), true);
  assert.equal(Awake.liveIn(page({ view: 'play', cGame: true })), true);
  assert.equal(Awake.liveIn(page({ view: 'train', tDrill: true })), true);
  assert.equal(Awake.liveIn(page({ view: 'play' })), false, 'Play setup');
  assert.equal(Awake.liveIn(page({ view: 'train' })), false, 'drill picker or setup');
  assert.equal(Awake.liveIn(page({ view: 'stats', pGame: true })), false, 'match kept in progress while on Stats');
});

test('wanted: live, visible and touched in the last 10 minutes', () => {
  assert.equal(Awake.IDLE, 600000);
  assert.equal(Awake.wanted({ live: true, visible: true, idleMs: 599999 }), true);
  assert.equal(Awake.wanted({ live: true, visible: true, idleMs: 600000 }), false);
  assert.equal(Awake.wanted({ live: true, visible: false, idleMs: 0 }), false);
  assert.equal(Awake.wanted({ live: false, visible: true, idleMs: 0 }), false);
});

test('AS-1 and AS-3: the lock is taken during a match and released on Stats', async () => {
  const { doc, c, wl } = setup({ view: 'play', pGame: true });
  c.sync(); c.sync(); await tick();
  assert.equal(wl.requests, 1, 'one request even when sync runs twice');
  assert.equal(c.held(), true);
  doc.set({ view: 'stats', pGame: true }); c.sync();
  assert.equal(c.held(), false); assert.equal(wl.released, 1);
  doc.set({ view: 'play', pGame: true }); c.sync(); await tick();
  assert.equal(c.held(), true); assert.equal(wl.requests, 2);
});

test('AS-2: a drill keeps the screen on; finishing it releases the lock', async () => {
  const { doc, c } = setup({ view: 'train', tDrill: true });
  c.sync(); await tick(); assert.equal(c.held(), true);
  doc.set({ view: 'train' }); c.sync(); assert.equal(c.held(), false);
});

test('AS-4: released after 10 idle minutes, taken again at the next tap', async () => {
  const { c, wl, advance } = setup({ view: 'play', pGame: true });
  c.input(); await tick(); assert.equal(c.held(), true);
  advance(5 * 60000); c.input(); advance(9 * 60000); await tick();
  assert.equal(c.held(), true, 'a tap at 5 minutes restarts the 10 minutes');
  advance(60000 + 100); assert.equal(c.held(), false); assert.equal(wl.released, 1);
  c.input(); await tick(); assert.equal(c.held(), true); assert.equal(wl.requests, 2);
});

test('FR-004: back from the background, the lock is taken again', async () => {
  const { doc, c, wl } = setup({ view: 'play', cGame: true });
  c.sync(); await tick();
  doc.visibilityState = 'hidden'; wl.sentinels[0].drop(); c.sync();
  assert.equal(c.held(), false); assert.equal(wl.requests, 1);
  doc.visibilityState = 'visible'; c.sync(); await tick();
  assert.equal(c.held(), true); assert.equal(wl.requests, 2);
});

test('a request that resolves after the game ended is released at once', async () => {
  const { doc, c, wl } = setup({ view: 'play', pGame: true });
  c.sync(); doc.set({ view: 'play' }); await tick();
  assert.equal(c.held(), false); assert.equal(wl.released, 1);
});

test('AS-5 and FR-005: no API, or a refusal, changes nothing and is not retried until the next tap', async () => {
  const doc = page({ view: 'play', pGame: true });
  const none = Awake.controller({ doc, nav: {}, now: () => 0, setTimer: () => 0, clearTimer: () => {} });
  none.sync(); assert.equal(none.held(), false);
  const { c, wl } = setup({ view: 'play', pGame: true }, wakeLock({ refuse: true }));
  c.sync(); await tick(); c.sync(); c.sync(); await tick();
  assert.equal(wl.requests, 1); assert.equal(c.held(), false);
});
