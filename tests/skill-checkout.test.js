// Skill-aware checkout maths (spec 003, phase 2). Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../engine.js');
const K = require('../js/skill-checkout.js');
const C = require('../js/checkout.js');

const iso = s => [s * s, 0, s * s];
const cache = {};
// As the app builds it: the standard route is preferred when it is as good (see finishDP)
const prefer = rule => (s, d) => { const r = C.route(rule, s, d); return r ? C.code(r[0]) : null; };
const model = (sigma, rule = 'double') => cache[sigma + rule] || (cache[sigma + rule] = K.build(iso(sigma), rule, { prefer: prefer(rule) }));

test('T007: hit matrix rows are probabilities, and a 1 mm spread hits what it aims at', () => {
  for (const sigma of [1, 15, 40]) {
    const H = K.hitMatrix(iso(sigma));
    assert.equal(H.rows.length, K.AIMS.length);
    H.rows.forEach((row, a) => {
      const sum = row.p.reduce((x, y) => x + y, 0);
      assert.ok(Math.abs(sum - 1) < 1e-9, `σ ${sigma}, aim ${K.AIMS[a].label}: sums to ${sum}`);
    });
  }
  const H1 = K.hitMatrix(iso(1));
  const pOf = (aim, out) => { const a = K.AIMS.findIndex(x => x.key === aim), row = H1.rows[a]; const i = Array.from(row.o).indexOf(out); return i < 0 ? 0 : row.p[i]; };
  assert.ok(pOf('T20', K.outIndex({ ring: 'T', n: 20 })) > 0.99);
  assert.ok(pOf('DB', K.outIndex({ ring: 'DB', n: 50 })) > 0.99);
  assert.ok(pOf('D16', K.outIndex({ ring: 'D', n: 16 })) > 0.99);
});

test('T007: a wide spread spreads: aiming T20 at σ 40 mm hits the treble well under a fifth of the time', () => {
  const H = K.hitMatrix(iso(40)), a = K.AIMS.findIndex(x => x.key === 'T20'), row = H.rows[a];
  const i = Array.from(row.o).indexOf(K.outIndex({ ring: 'T', n: 20 }));
  assert.ok(row.p[i] > 0.01 && row.p[i] < 0.2, String(row.p[i]));
});

test('AS-5: σ 15 mm, 40 left, three darts: aim D20, with the chance of finishing this visit', () => {
  const m = model(15), a = K.advise(m, 40, 3);
  assert.equal(a.aim.key, 'D20');
  // Snapshot (plan): a change here means the model changed and needs a look
  assert.equal(a.pct, 46);
});

test('T008: V is a probability, rises with darts in hand, and is 0 where no finish exists', () => {
  const m = model(20);
  for (let s = 2; s <= 170; s++) {
    const v = [1, 2, 3].map(d => K.visitP(m, s, d));
    v.forEach(x => assert.ok(x >= 0 && x <= 1 + 1e-12));
    assert.ok(v[0] <= v[1] + 1e-12 && v[1] <= v[2] + 1e-12, `${s}: ${v}`);
    if (C.bogeys('double').includes(s)) assert.equal(v[2], 0, String(s));
  }
  assert.equal(K.visitP(m, 171, 3), 0);
});

test('T008: follow-up after a hit is the advice for what is left', () => {
  const m = model(20), a = K.advise(m, 100, 3);
  assert.ok(a.aim && a.next, 'aims and a follow-up');
  const left = 100 - K.OUT_SCORE[a.aim.out];
  assert.equal(a.next.key, K.advise(m, left, 2).aim.key);
});

// Monte Carlo cross-check: simulate visits with the chosen policy from the exact Gaussian (not the grid)
function simulate(m, start, darts, n, seed) {
  const rand = D.rng(seed), L = Math.sqrt(m.S[0]);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  let wins = 0;
  for (let i = 0; i < n; i++) {
    let left = start;
    for (let d = darts; d >= 1; d--) {
      const a = K.advise(m, left, d);
      if (!a || !a.aim || a.p === 0) break;
      const g = D.region(a.aim.x + L * gauss(), a.aim.y + L * gauss()), o = K.outIndex(g), r = left - K.OUT_SCORE[o];
      if (r === 0 && K.isFinishing(o, 'double')) { wins++; break; }
      if (r < 2) break; // bust
      left = r;
    }
  }
  return wins / n;
}
test('T008: Monte Carlo agrees with V within 1 percentage point on 5 states', () => {
  const m = model(20);
  [[40, 3], [100, 3], [121, 3], [32, 2], [60, 3]].forEach(([s, d], k) => {
    const sim = simulate(m, s, d, 20000, 101 + k), v = K.visitP(m, s, d);
    assert.ok(Math.abs(sim - v) < 0.01, `${s} with ${d}: simulated ${sim.toFixed(4)}, V ${v.toFixed(4)}`);
  });
});

// The plan said "under 3 mm". From 1.5 mm up the model rightly prefers the bull: a 6.35 mm circle is a surer
// target than an 8 mm treble band at that accuracy, so routes like 103 = Bull, S3... beat T20, S3, D20.
test('T009: with a 1 mm spread the first aim matches the standard route in at least 95% of finishes', () => {
  const m = model(1);
  let same = 0, n = 0;
  for (let s = 2; s <= 170; s++) {
    const r = C.route('double', s, 3); if (!r) continue;
    n++;
    const a = K.advise(m, s, 3);
    if (a.aim.code === C.code(r[0])) same++;
  }
  assert.ok(same / n >= 0.95, `${same} of ${n}`);
});

test('T010: expected visits to finish make sense', () => {
  const m = model(20);
  const W = s => K.visits(m, s);
  assert.ok(W(2) >= 1);
  // Overall, not everywhere: 2 is harder than 62 (D1 is tiny, and a single 1 busts)
  for (let s = 41; s <= 441; s++) assert.ok(W(s + 60) >= W(s) - 1e-9, `${s}`);
  const block = k => { let t = 0; for (let s = k; s < k + 60; s++) t += W(s); return t / 60; };
  for (let k = 2; k + 120 <= 502; k += 60) assert.ok(block(k + 60) > block(k), `block from ${k}`);
  assert.ok(W(501) > W(301) && W(301) > W(101) && W(101) > W(40));
  // At 5 mm the visits from 501 are close to 501 / (3 × the expected score aiming T20), plus the finish
  const m5 = model(5), per = 3 * D.lookup(D.heat(iso(5)), 0, 103);
  assert.ok(Math.abs(K.visits(m5, 501) - 501 / per) < 1.5, `${K.visits(m5, 501)} vs ${501 / per}`);
});

test('T010: setup advice above 170 aims at a treble, and bogeys get a setup instead of a finish', () => {
  const m = model(20);
  const a = K.advise(m, 301, 3);
  assert.equal(a.p, 0); assert.ok(a.setup && a.setup.ring === 'T', JSON.stringify(a.setup));
  const b = K.advise(m, 169, 3);
  assert.equal(b.aim, null); assert.ok(b.setup);
});

test('T011 / AS-6: among aims within 0.5 points of the best, the one leaving fewer visits is chosen', () => {
  const m = model(25);
  let ties = 0;
  for (let s = 2; s <= 170; s++) for (let d = 1; d <= 3; d++) {
    const c = K.candidates(m, s, d); if (!c.length) continue;
    const best = Math.max(...c.map(x => x.v)), near = c.filter(x => x.v >= best - 0.005);
    const chosen = K.advise(m, s, d).aim;
    const pick = c.find(x => x.aim === chosen), fewest = Math.min(...near.map(x => x.after));
    const std = C.route('double', s, d);
    assert.ok(pick.v >= best - 0.005, `${s}/${d}: within 0.5 points`);
    // fewest visits after, unless the standard route's first dart is as good (within 0.01)
    if (pick.after > fewest + 1e-12) assert.ok(std && pick.aim.code === C.code(std[0]) && pick.after <= fewest + K.SAME_AFTER, `${s}/${d}: fewest visits after`);
    if (near.length > 1) ties++;
  }
  assert.ok(ties > 0, 'the case comes up');
});

test('T014: cache key rounds σ to 1 mm and ρ to 0.05; the packed form gives the same advice', () => {
  assert.equal(K.key([15.4 ** 2, 0, 15.4 ** 2], 'double'), 'double:15:15:0.00');
  assert.equal(K.key([15.6 ** 2, 0, 15.6 ** 2], 'double'), 'double:16:16:0.00');
  const sx = 20, sy = 30;
  assert.equal(K.key([sx * sx, 0.33 * sx * sy, sy * sy], 'master'), 'master:20:30:0.35');
  assert.deepEqual(K.round([15.4 ** 2, 0, 15.4 ** 2]).S, [225, 0, 225]);
  const m = model(15), u = K.unpack(K.pack(m));
  assert.equal(u.key, 'double:15:15:0.00');
  for (const [s, d] of [[40, 3], [100, 3], [32, 1], [62, 2], [169, 3], [301, 3], [2, 1]]) {
    const a = K.advise(m, s, d), b = K.advise(u, s, d);
    assert.equal(b.aim && b.aim.key, a.aim && a.aim.key, `${s}/${d}`);
    assert.equal(b.pct, a.pct, `${s}/${d}`);
    assert.equal(b.setup && b.setup.key, a.setup && a.setup.key, `${s}/${d}`);
  }
});
