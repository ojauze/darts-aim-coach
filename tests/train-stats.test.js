// Training stats (spec 008, T001–T003). AS-n = acceptance scenario n in specs/008-training-stats/spec.md.
const test = require('node:test');
const assert = require('node:assert/strict');
const X01 = require('../js/x01.js');
const Stats = require('../js/stats.js');
const Dr = require('../js/drills.js');
const TS = require('../js/train-stats.js');

const S = n => ({ ring: 'S', n }), Dd = n => ({ ring: 'D', n }), T = n => ({ ring: 'T', n });
const SB = { ring: 'SB', n: 25 }, DB = { ring: 'DB', n: 50 }, M = { ring: 'M', n: 0 };
let clock = 1000;
function attempt(drillId, opts, darts, playerId = 'A') {
  const a = Dr.newAttempt({ drillId, opts, playerId });
  for (const d of darts) { const r = Dr.add(a, d); assert.ok(!r.error, r.error && r.error.message); }
  assert.equal(a.status, 'finished', drillId + ' should be finished');
  a.createdAt = a.finishedAt = clock++;
  a.summary = Dr.summarize(a);
  return a;
}

test("AS-1: three Bob's 27 attempts: count, best, average, last, completion", () => {
  const ms = [
    attempt('bobs27', { from: { round: 21, pts: 70 } }, [DB, M, M]),  // 120
    attempt('bobs27', { from: { round: 21, pts: 35 } }, [M, DB, M]),  // 85
    attempt('bobs27', { from: { round: 3, pts: 2 } }, [M, M, M]),     // −4, bust in round 3
  ];
  const list = TS.entries(ms, 'A');
  assert.equal(list.length, 3);
  const s = TS.summary(list);
  assert.equal(s.count, 3); assert.equal(s.best.value, 120); assert.equal(s.recent, 67); assert.equal(s.last.value, -4);
  assert.equal(s.better, 'higher');
  const x = TS.extras(list);
  assert.equal(x.completed, 2); assert.equal(x.of, 3); assert.equal(x.bustRound, 3);
});

test('AS-2: Around the clock modes and hit options are separate variants; groups open on the latest', () => {
  const nums = Array.from({ length: 20 }, (_, i) => S(i + 1));
  const three = []; for (let n = 1; n <= 20; n++) three.push(S(n), M, M); three.push(SB, M, M);
  const ms = [
    attempt('atc', {}, [...nums, SB]),
    attempt('atc', { style: 'three' }, three),
    attempt('atc', { variant: 'D' }, [...Array.from({ length: 20 }, (_, i) => Dd(i + 1)), DB]),
    attempt('s99', {}, Array(99).fill(T(20))),
    attempt('atc', { style: 'three' }, three, 'B'),
  ];
  const g = TS.groups(TS.entries(ms, 'A'));
  assert.deepEqual(g.map(x => x.drillId), ['s99', 'atc'], 'Train tab order: Scoring group first (013 FR-003)');
  assert.deepEqual(g[1].variants.map(v => v.key).sort(), ['D', 'any', 'three:any']);
  assert.equal(TS.latest(TS.entries(ms, 'A')).drillId, 's99');
  const t = TS.entries(ms, 'A').filter(e => e.variant === 'three:any');
  const x = TS.extras(t);
  assert.equal(x.perNumber.length, 21);
  assert.deepEqual(x.perNumber[0], { label: '1', hits: 1, darts: 3, pct: 1 / 3 });
  assert.equal(x.hits, 21); assert.equal(x.darts, 63);
});

test('AS-4: when lower is better, the best is the lowest', () => {
  const nums = Array.from({ length: 20 }, (_, i) => S(i + 1));
  const ms = [attempt('atc', {}, [...nums, SB]), attempt('atc', {}, [M, M, ...nums, M, SB]), attempt('atc', {}, [M, ...nums, SB])];
  const s = TS.summary(TS.entries(ms, 'A'));
  assert.equal(s.better, 'lower'); assert.equal(s.best.value, 21); assert.equal(s.last.value, 22);
  assert.equal(TS.extras(TS.entries(ms, 'A')).dartsPerNumber.toFixed(2), (67 / 3 / 21).toFixed(2));
});

test('drill extras: 121 finishes, doubles per double, target miss, Scoring 99 average', () => {
  const c = attempt('c121', { attempts: 1 }, [T(20), T(20), DB, M, M, M, M, M]); // T20 T20 leaves 1: a bust counts 3 darts; 6 more fail it
  const x = TS.extras(TS.entries([c], 'A'));
  assert.equal(x.of, 1); assert.equal(x.finished, 0); assert.equal(x.highest, 121);
  const d = attempt('doubles', { target: 'random', seed: 7, n: 15 }, Array(15).fill(M));
  const xd = TS.extras(TS.entries([d], 'A'));
  assert.equal(xd.darts, 15); assert.equal(xd.hits, 0); assert.ok(xd.perDouble.length >= 1);
  const tp = attempt('target', { target: 'T20', n: 15 }, Array(15).fill({ ring: 'S', n: 20, x: 0, y: 140 }));
  const xt = TS.extras(TS.entries([tp], 'A'));
  assert.equal(xt.taps, 15); assert.equal(xt.clock, 12); assert.ok(xt.miss > 30);
  const s99 = attempt('s99', {}, Array(99).fill(S(20)));
  assert.equal(TS.extras(TS.entries([s99], 'A')).avg3, 60);
});

test('T002 / AS-3: darts at a double from drills', () => {
  const bob = attempt('bobs27', { from: { round: 21, pts: 27 } }, [DB, M, DB]);
  assert.deepEqual(Dr.doubleDarts(bob), [{ target: 'Bull', hit: true }, { target: 'Bull', hit: false }, { target: 'Bull', hit: true }]);
  const a = Dr.newAttempt({ drillId: 'bobs27', opts: {}, playerId: 'A' });
  [Dd(1), M, Dd(1)].forEach(x => Dr.add(a, x));
  assert.deepEqual(Dr.doubleDarts(a), [{ target: 'D1', hit: true }, { target: 'D1', hit: false }, { target: 'D1', hit: true }]); // AS-3
  const atcD = Dr.newAttempt({ drillId: 'atc', opts: { variant: 'D' }, playerId: 'A' }); [S(1), Dd(1), M].forEach(x => Dr.add(atcD, x));
  assert.deepEqual(Dr.doubleDarts(atcD).map(x => x.target), ['D1', 'D1', 'D2']);
  const tp = Dr.newAttempt({ drillId: 'target', opts: { target: 'D16' }, playerId: 'A' }); [Dd(16), Dd(8)].forEach(x => Dr.add(tp, x));
  assert.deepEqual(Dr.doubleDarts(tp), [{ target: 'D16', hit: true }, { target: 'D16', hit: false }]);
  const c = Dr.newAttempt({ drillId: 'c121', opts: {}, playerId: 'A' }); [T(20), S(20), S(9), M, Dd(16)].forEach(x => Dr.add(c, x)); // 121→61→41→32: M at D16, then D16
  assert.deepEqual(Dr.doubleDarts(c), [{ target: 'D16', hit: false }, { target: 'D16', hit: true }]);
  const atc = Dr.newAttempt({ drillId: 'atc', opts: {}, playerId: 'A' }); [S(1), Dd(2)].forEach(x => Dr.add(atc, x));
  assert.deepEqual(Dr.doubleDarts(atc), []);
  const s = Dr.newAttempt({ drillId: 's99', opts: {}, playerId: 'A' }); Dr.add(s, T(20));
  assert.deepEqual(Dr.doubleDarts(s), []);
});

test('T003: the doubles breakdown by source: all, matches, training', () => {
  const m = X01.newMatch({ playerIds: ['A'], settings: { startScore: 101 }, now: clock++, id: 'x1' });
  X01.add(m, X01.visitEvent(61, { dartsAtDouble: 0 }));
  [S(20), Dd(10)].forEach(x => X01.add(m, X01.dartEvent(x))); // D20 attempt (miss), D10 hit
  const a = Dr.newAttempt({ drillId: 'target', opts: { target: 'D10', n: 15 }, playerId: 'A' });
  for (let i = 0; i < 15; i++) Dr.add(a, i < 5 ? Dd(10) : M);
  a.summary = Dr.summarize(a);
  const row = (b, t) => b.rows.find(r => r.target === t);
  const all = Stats.doublesBreakdown([m, a], 'A');
  assert.equal(row(all, 'D10').attempts, 16); assert.equal(row(all, 'D10').hits, 6); assert.equal(row(all, 'D20').attempts, 1);
  const mo = Stats.doublesBreakdown([m, a], 'A', { source: 'matches' });
  assert.equal(row(mo, 'D10').attempts, 1);
  const tr = Stats.doublesBreakdown([m, a], 'A', { source: 'training' });
  assert.equal(row(tr, 'D10').attempts, 15); assert.equal(row(tr, 'D20').attempts, 0); assert.equal(tr.trainingDarts, 15);
  // another player's attempt is not counted
  a.playerIds = ['B'];
  assert.equal(row(Stats.doublesBreakdown([m, a], 'A'), 'D10').attempts, 1);
});

test('013 FR-004: extras for the new drills', () => {
  const rep = (d, k) => Array.from({ length: k }, () => d);
  const part1 = [10, 11, 12, 13, 14, 15].flatMap(n => [S(n), Dd(n), T(n)]);
  const jdcAll = [...part1, ...Array.from({ length: 20 }, (_, i) => Dd(i + 1)), DB, ...[15, 16, 17, 18, 19, 20].flatMap(n => [T(n), S(n), Dd(n)])];
  const jdcNone = rep(M, 57);
  const ms = [
    attempt('jdc', {}, jdcAll), attempt('jdc', {}, jdcNone),
    attempt('shanghai', { to: 7 }, [S(1), Dd(1), T(1), ...rep(M, 18)]),
    attempt('halveit', {}, rep(M, 27)),
    attempt('d420', {}, [Dd(1), ...rep(M, 62)]),
    attempt('rtw', {}, [S(1), ...rep(M, 59)]),
    attempt('highscore', { visits: 3 }, rep(T(20), 9)),
    attempt('a1', {}, rep([20, 19, 18, 17, 16, 15, 14, 13].flatMap(n => [S(n), S(n), M]), 5).flat()),
  ];
  const ex = id => TS.extras(TS.entries(ms, 'A').filter(e => e.drillId === id));
  const j = ex('jdc');
  assert.deepEqual(j.parts, [525, 550, 615]); assert.equal(j.doubles, 21); assert.equal(j.of, 42); assert.equal(j.grade, 'Black');
  assert.deepEqual(ex('shanghai'), { shanghais: 1, of: 1 });
  assert.deepEqual(ex('halveit'), { halvings: 9, never: 0, of: 1 });
  assert.deepEqual(ex('d420'), { hits: 1, darts: 63 });
  assert.deepEqual(ex('rtw'), { hits: 1, darts: 60 });
  assert.equal(ex('highscore').avg3, 180);
  assert.equal(ex('a1').darts, 120);
});
