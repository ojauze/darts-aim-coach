// Dartbot (spec 006, T002–T003, T009). Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const Dn = require('../engine.js');
const X = require('../js/x01.js');
const B = require('../js/bot.js');

function sampleCov(S, n, seed) {
  const L = B.cholesky(S), rand = Dn.rng(seed), z = { x: 0, y: 0 };
  let sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) { const d = B.throwDart(z, L, rand); sx += d.x; sy += d.y; sxx += d.x * d.x; sxy += d.x * d.y; syy += d.y * d.y; }
  const mx = sx / n, my = sy / n;
  return [sxx / n - mx * mx, sxy / n - mx * my, syy / n - my * my];
}

test('T002: Cholesky and sampling give the asked spread: round, oval and tilted', () => {
  for (const S of [B.skill('round', 20), B.skill('oval', 12), [400, 120, 900]]) {
    const L = B.cholesky(S);
    assert.ok(Math.abs(L[0] * L[0] - S[0]) < 1e-9 && Math.abs(L[0] * L[1] - S[1]) < 1e-9 && Math.abs(L[1] * L[1] + L[2] * L[2] - S[2]) < 1e-9);
    const c = sampleCov(S, 50000, 3);
    assert.ok(Math.abs(c[0] / S[0] - 1) < 0.02 && Math.abs(c[2] / S[2] - 1) < 0.02, JSON.stringify(c));
    assert.ok(Math.abs(c[1] - S[1]) < 0.02 * Math.sqrt(S[0] * S[2]), 'covariance');
  }
  const ov = B.skill('oval', 10);
  assert.equal(Math.sqrt(ov[2]) / Math.sqrt(ov[0]), 1.5);
});

test('T003: aiming policy: double-in at D20, T20 above 170, standard routes, set-ups on bogeys', () => {
  const code = d => d.ring + (d.ring === 'SB' || d.ring === 'DB' ? '' : d.n);
  assert.equal(code(B.aimFor(501, 3, 'double', false)), 'D20');
  assert.equal(code(B.aimFor(301, 3, 'double', true)), 'T20');
  assert.equal(code(B.aimFor(40, 3, 'double', true)), 'D20');   // AS-2
  assert.equal(code(B.aimFor(100, 3, 'double', true)), 'T20');
  assert.equal(code(B.aimFor(170, 1, 'double', true)), 'T20');  // no finish with one dart: set up
  assert.equal(code(B.aimFor(50, 1, 'double', true)), 'DB');
  assert.equal(code(B.aimFor(169, 3, 'double', true)), 'T20');  // bogey: set-up advice
  assert.equal(code(B.aimFor(3, 1, 'master', true)), 'T1');
});

test('AS-2: aiming at D20 with σ 20 mm, at least 20% land in S20 or off the board', () => {
  const L = B.cholesky(B.skill('round', 20)), aim = B.centre({ ring: 'D', n: 20 }), rand = Dn.rng(9);
  let out = 0; const n = 10000;
  for (let i = 0; i < n; i++) { const d = B.throwDart(aim, L, rand); if ((d.ring === 'S' && d.n === 20) || d.ring === 'M') out++; }
  assert.ok(out / n >= 0.2, String(out / n));
});

// A two-player match where seat 0 is on `left`
function matchOn(left) {
  const m = X.newMatch({ playerIds: ['bot', 'me'] });
  let rem = 501;
  while (rem - left > 180) { X.add(m, X.visitEvent(180)); X.add(m, X.visitEvent(0)); rem -= 180; }
  const last = rem - left;
  X.add(m, X.visitEvent(last, last && rem <= 170 ? { dartsAtDouble: 0 } : undefined)); X.add(m, X.visitEvent(0, rem <= 170 ? { dartsAtDouble: 0 } : undefined));
  return m;
}
test('AS-3: a bot on 2 that hits S1 busts, and its visit stops there', () => {
  const m = matchOn(2), st = X.replay(m);
  assert.equal(X.current(st).remaining[0], 2);
  let seed = 1, darts;
  for (; seed < 5000; seed++) { darts = B.dartsFor(st, 0, B.skill('round', 25), seed, 0); if (darts[0].ring === 'S' && darts[0].n === 1) break; }
  assert.equal(darts.length, 1, 'the visit ends on the bust');
  const r = X.add(m, X.dartEvent(darts[0]));
  assert.ok(!r.error); assert.equal(X.current(r.state).turn, 1); assert.equal(X.current(r.state).remaining[0], 2);
});

test('bot visits are legal X01 visits, and the same seed and dart number give the same darts', () => {
  const S = B.skill('oval', 10);
  for (let seed = 1; seed <= 30; seed++) {
    const m = X.newMatch({ playerIds: ['bot', 'me'] });
    let k = 0;
    for (let v = 0; v < 12; v++) {
      const st = X.replay(m); if (st.finished) break;
      if (X.current(st).turn === 0) {
        const darts = B.dartsFor(st, 0, S, seed, k);
        assert.deepEqual(B.dartsFor(st, 0, S, seed, k), darts, 'deterministic');
        darts.forEach(d => { const r = X.add(m, X.dartEvent(d)); assert.ok(!r.error, r.error && r.error.message); });
        k += darts.length;
        const after = X.replay(m);
        assert.ok(after.finished || X.current(after).turn === 1 || after.legs.length > st.legs.length, 'the visit is complete');
      } else X.add(m, X.visitEvent(0, X.current(st).remaining[1] <= 170 ? { dartsAtDouble: 0 } : undefined));
    }
  }
});

test('AS-4: at level 40 the visit scores vary visibly (sd above 15 over 200 visits)', () => {
  const S = B.skill('oval', B.sigmaForLevel('oval', 40)), st = X.replay(X.newMatch({ playerIds: ['bot'] }));
  const scores = [];
  for (let k = 0; k < 200; k++) scores.push(B.dartsFor(st, 0, S, 77, 3 * k).reduce((a, d) => a + X.dartScore(d), 0));
  const m = scores.reduce((a, b) => a + b) / 200, sd = Math.sqrt(scores.reduce((a, b) => a + (b - m) ** 2, 0) / 199);
  assert.ok(sd > 15, String(sd));
});

test('AS-5: match my level uses a simple fit as a round spread, a general fit as it is, else the average', () => {
  assert.deepEqual(B.skillForPlayer({ fit: { sigma: 22, s: 484 } }).S, [484, 0, 484]);
  assert.deepEqual(B.skillForPlayer({ fit: { sigma: 22 }, gfit: { S: [300, 50, 700] } }).S, [300, 50, 700]);
  const a = B.skillForPlayer({ recentAvg: 47.4 });
  assert.equal(a.level, 45); assert.deepEqual(a.S, B.skill('oval', B.sigmaForLevel('oval', 45)));
  assert.equal(B.skillForPlayer({}), null);
});

test('levels table covers 20–110 in steps of 5, with spreads that shrink as the level rises', () => {
  for (const shape of ['round', 'oval']) {
    const t = B.levels()[shape];
    assert.deepEqual(t.map(e => e[0]), B.LEVELS);
    for (let i = 1; i < t.length; i++) assert.ok(t[i][1] < t[i - 1][1], `${shape} ${t[i][0]}`);
  }
  assert.equal(B.sigmaForLevel('round', 60), B.levels().round[8][1]);
  const mid = B.sigmaForLevel('round', 62.5);
  assert.ok(mid < B.sigmaForLevel('round', 60) && mid > B.sigmaForLevel('round', 65));
});

// T009: AS-1 and AS-6 for every level and shape, on a seed the calibration never used
test('AS-1: every level plays to its label within ±2 over 1,000 legs (legs abandoned at 60 visits left out)', () => {
  const bad = [];
  for (const shape of ['round', 'oval']) for (const L of B.LEVELS) {
    const rand = Dn.rng(424242 + L), S = B.skill(shape, B.sigmaForLevel(shape, L));
    let d = 0, p = 0;
    for (let i = 0; i < 1000; i++) { const r = B.simulateLeg(S, rand); if (r.finished) { d += r.darts; p += r.points; } }
    const avg = 3 * p / d;
    if (Math.abs(avg - L) > 2) bad.push(`${shape} ${L}: ${avg.toFixed(2)}`);
  }
  assert.deepEqual(bad, []);
});

test('AS-6: oval level 60 throws 1.5 times taller than wide', () => {
  const S = B.skill('oval', B.sigmaForLevel('oval', 60)), c = sampleCov(S, 10000, 61);
  const ratio = Math.sqrt(c[2] / c[0]);
  assert.ok(Math.abs(ratio - 1.5) <= 0.05, String(ratio));
});
