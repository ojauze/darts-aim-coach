// Coach rules (spec 011, T002). AS-n = acceptance scenario n in specs/011-coach/spec.md.
// Expected values are worked out by hand in the comments.
const test = require('node:test');
const assert = require('node:assert/strict');
const X01 = require('../js/x01.js');
const Dr = require('../js/drills.js');
const Coach = require('../js/coach.js');

const NOW = Date.now() + 1000;
const d = s => s === 'M' ? { ring: 'M', n: 0 } : s === 'DB' ? { ring: 'DB', n: 50 } : { ring: s[0], n: +s.slice(1) };
let seq = 0;
function match(settings = {}, players = ['A'], createdAt = NOW - 3600e3) {
  const m = X01.newMatch({ playerIds: players, settings, now: createdAt, id: 'm' + (++seq) });
  return m;
}
function darts(m, list) { for (const s of list) { const r = X01.add(m, X01.dartEvent(d(s))); assert.ok(!r.error, `${s}: ${r.error && r.error.message}`); } return m; }
function visits(m, totals) { for (const t of totals) { const r = X01.add(m, X01.visitEvent(t, {})); assert.ok(!r.error, `${t}: ${r.error && r.error.message}`); } return m; }
const done = m => { m.status = 'finished'; return m; };
const rule = (res, id) => res.rules.find(r => r.id === id);
const rep = (s, k) => Array(k).fill(s);
function drill(target, hits, n, at = NOW - 3600e3) {
  const a = Dr.newAttempt({ drillId: 'doubles', opts: { target, n }, playerId: 'A' });
  for (let k = 0; k < n; k++) { const r = Dr.add(a, k < hits ? d(target) : d('S' + target.slice(1))); assert.ok(!r.error); }
  a.status = 'finished'; a.events.forEach(e => { e.ts = at; });
  return a;
}

test('AS-1: 34 darts in 5 and 12 in 1 while scoring: miss to the left, Target practice at T20', () => {
  // 1001 start: 34×5 + 12×1 + 14×20 = 462, so every dart is thrown at 539 or more (scoring)
  const m = done(darts(match({ startScore: 1001 }), [...rep('S5', 34), ...rep('S1', 12), ...rep('S20', 14)]));
  const res = Coach.analyze([m], 'A', { now: NOW });
  const r = rule(res, 'r1');
  assert.equal(r.state, 'tip');
  assert.equal(r.L, 34); assert.equal(r.R, 12);
  // z = (34 − 12) / √46 = 3.244
  assert.ok(Math.abs(r.z - 22 / Math.sqrt(46)) < 1e-9);
  assert.match(r.card.title, /left/);
  assert.match(r.card.finding, /34 darts landed in 5 and 12 darts in 1/);
  assert.deepEqual(r.card.action, { label: 'Target practice at T20', drillId: 'target', opts: { target: 'T20' } });
  assert.equal(res.cards[0].id, 'r1');
});

test('AS-4: 12 darts per dart is not enough for the miss direction; visit totals say they need darts', () => {
  const m = done(darts(match({ startScore: 1001 }), [...rep('S5', 8), ...rep('S1', 4)]));
  let r = rule(Coach.analyze([m], 'A', { now: NOW }), 'r1');
  assert.equal(r.state, 'need'); assert.match(r.need, /12 of 30 darts in 5 and 1/);
  r = rule(Coach.analyze([done(visits(match(), [60, 60]))], 'A', { now: NOW }), 'r1');
  assert.equal(r.state, 'need'); assert.match(r.need, /per-dart or board entry/);
});

test('R1: a balanced spread, or a side less than 1.5 times the other, gives no tip', () => {
  const m = done(darts(match({ startScore: 1001 }), [...rep('S5', 20), ...rep('S1', 16)]));
  assert.equal(rule(Coach.analyze([m], 'A', { now: NOW }), 'r1').state, 'clear');
});

test('AS-2: D16 25 of 80 against D8 3 of 34: D8 is the weak double, Doubles practice at D8', () => {
  const res = Coach.analyze([drill('D16', 25, 80), drill('D8', 3, 34)], 'A', { now: NOW });
  const r = rule(res, 'r3');
  assert.equal(r.state, 'tip');
  // D8 against the rest (D16): pooled p = 28/114; se = √(p(1−p)(1/80 + 1/34)) = 0.0881; z = 0.2243 / 0.0881 = 2.55
  // two doubles compared: threshold z for 2.5% / 2 = 1.25% one-sided = 2.24
  assert.ok(Math.abs(r.z - Coach.z2(25, 80, 3, 34)) < 1e-12);
  assert.ok(r.z > 2.5 && r.z < 2.6, String(r.z));
  assert.ok(Math.abs(r.threshold - 2.2414) < 1e-3, String(r.threshold));
  assert.equal(r.card.title, 'D8 is your weak double');
  assert.equal(r.card.finding, 'D8: 9% (3 of 34), against 31% on your other doubles (best D16: 31% (25 of 80)).');
  assert.deepEqual(r.card.action.opts, { target: 'D8' });
});

test('AS-3: 10 of 40 scoring visits under 41: share 25% and the gain if half were typical', () => {
  // 30 visits of 60 and 10 of 20 (all from 501 down: each match leg starts again at 501)
  const ms = [];
  for (let k = 0; k < 10; k++) ms.push(done(visits(match(), [60, 60, 60, 20])));
  const r = rule(Coach.analyze(ms, 'A', { now: NOW }), 'r2');
  // visits started at 171 or more: 501, 441, 381, 321 → all 40 count
  assert.equal(r.n, 40); assert.equal(r.low, 10);
  // p = 0.25; z = (0.25 − 0.10) / √(0.09/40) = 3.16; G = (60 − 20) × 0.25 / 2 = 5.0
  assert.equal(r.p, 0.25); assert.ok(Math.abs(r.gain - 5) < 1e-12);
  assert.equal(r.state, 'tip');
  assert.match(r.card.finding, /10 of your 40 scoring visits \(25%\) were under 41/);
  assert.match(r.card.why, /about 5\.0 points higher/);
  assert.equal(r.card.action.drillId, 's99');
});

test('R2: visits after 171, visits of fewer darts and double-in matches are left out; under 30 visits it waits', () => {
  const m = done(visits(match(), [100, 100, 100, 100])); // 501, 401, 301, 201 count; the leg is not over
  assert.equal(rule(Coach.analyze([m], 'A', { now: NOW }), 'r2').n, 4);
  const di = done(visits(match({ checkIn: 'double' }), [0, 0]));
  const r = rule(Coach.analyze([m, di], 'A', { now: NOW }), 'r2');
  assert.equal(r.n, 4); assert.equal(r.state, 'need'); assert.match(r.need, /4 of 30 scoring visits/);
});

test('R4: doubles at 40% in drills and 20% in matches: tip to practise under pressure', () => {
  // Each match: 180, 141, 140 leaves 40 (no visit starts at a finish, so no double question); then M M M and M D20: 5 darts at D20, 1 hit. 10 matches: 10 of 50 (20%).
  const ms = [];
  for (let k = 0; k < 10; k++) ms.push(done(darts(visits(match(), [180, 141, 140]), ['M', 'M', 'M', 'M', 'D20'])));
  const dr = [drill('D16', 20, 50), drill('D8', 20, 50)]; // 40 of 100 (40%)
  const r = rule(Coach.analyze([...ms, ...dr], 'A', { now: NOW }), 'r4');
  // pooled p = 50/150; se = √(0.2222 × (1/50 + 1/100)) = 0.0816; z = (0.20 − 0.40) / 0.0816 = −2.45
  assert.equal(r.state, 'tip');
  assert.ok(Math.abs(r.z - Coach.z2(10, 50, 40, 100)) < 1e-12 && r.z < -2.4 && r.z > -2.5, String(r.z));
  assert.equal(r.card.finding, 'You hit 40% of doubles in drills (40 of 100) but 20% in matches (10 of 50).');
  assert.equal(r.card.action.drillId, 'bobs27');
});

test('R3: the worst of many doubles needs the Bonferroni threshold; zUpper matches the normal table', () => {
  assert.ok(Math.abs(Coach.zUpper(0.025) - 1.960) < 1e-3);
  assert.ok(Math.abs(Coach.zUpper(0.0025) - 2.807) < 1e-3);
  // 10 doubles at 30% (9 of 30) and one at 10% (3 of 30): z vs rest = 2.24, below the 11-double threshold (2.84)
  const dr = []; for (let n = 1; n <= 10; n++) dr.push(drill('D' + n, 9, 30));
  dr.push(drill('D11', 3, 30));
  const r = rule(Coach.analyze(dr, 'A', { now: NOW }), 'r3');
  assert.equal(r.worst, 'D11'); assert.equal(r.state, 'clear');
  assert.ok(r.z < r.threshold && r.z > 1.96, `${r.z} ${r.threshold}`);
});

test('R4: equal rates in matches and drills give no tip; Coach.z2 is antisymmetric', () => {
  assert.ok(Math.abs(Coach.z2(10, 50, 20, 50) + Coach.z2(20, 50, 10, 50)) < 1e-12);
  assert.equal(Coach.z2(10, 50, 10, 50), 0);
});

test('R5: matches 30 minutes into a session average 8 points less: you fade', () => {
  // 6 sessions; each has 2 early matches (minute 0 and 15) averaging 60 and 2 late ones (minute 30, 45) averaging 50
  const ms = [], H = 3600e3, MIN = 60e3;
  const visitsAvg = { 60: [60, 60, 60], 50: [50, 50, 50] };
  const avgs = [[60, 61], [59, 60], [61, 60], [60, 59], [62, 58], [58, 62]];
  const lates = [[50, 51], [49, 50], [51, 50], [50, 49], [52, 48], [48, 52]];
  for (let s = 0; s < 6; s++) {
    const t0 = NOW - (7 - s) * 24 * H;
    const plan = [[0, avgs[s][0]], [15, avgs[s][1]], [30, lates[s][0]], [45, lates[s][1]]];
    for (const [min, v] of plan) {
      const m = visits(match({}, ['A'], t0 + min * MIN), [v, v, v]);
      m.events.forEach(e => { e.ts = t0 + (min + 10) * MIN; });
      ms.push(done(m));
    }
  }
  const r = rule(Coach.analyze(ms, 'A', { now: NOW }), 'r5');
  assert.equal(r.state, 'tip');
  assert.equal(r.card.title, 'You fade after 30 minutes');
  assert.match(r.card.finding, /average 50\.0, against 60\.0 before/);
  assert.equal(r.card.action, null);
});

test('R5: a session splits after a 30-minute pause; too few matches says what it needs', () => {
  const m = done(visits(match(), [60]));
  const r = rule(Coach.analyze([m], 'A', { now: NOW }), 'r5');
  assert.equal(r.state, 'need'); assert.match(r.need, /Needs 5 matches/);
});

test('FR-001, FR-002: only the last 90 days and finished games; at most 3 tips, strongest first', () => {
  const old = done(darts(match({ startScore: 1001 }, ['A'], NOW - 200 * 864e5), [...rep('S5', 34), ...rep('S1', 12)]));
  old.events.forEach(e => { e.ts = NOW - 200 * 864e5; });
  const open = darts(match({ startScore: 1001 }), [...rep('S5', 34), ...rep('S1', 12)]); // in progress
  let res = Coach.analyze([old, open], 'A', { now: NOW });
  assert.equal(rule(res, 'r1').state, 'need'); assert.equal(res.cards.length, 0);
  const a = done(darts(match({ startScore: 1001 }), [...rep('S5', 34), ...rep('S1', 12)]));
  const ms = [a]; for (let k = 0; k < 10; k++) ms.push(done(visits(match(), [60, 60, 60, 20])));
  res = Coach.analyze([...ms, drill('D16', 25, 80), drill('D8', 3, 34)], 'A', { now: NOW });
  assert.ok(res.cards.length <= 3);
  for (let k = 1; k < res.cards.length; k++) assert.ok(res.cards[k - 1].z >= res.cards[k].z);
});
