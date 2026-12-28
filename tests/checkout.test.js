// Checkout advisor, standard routes (spec 003, phase 1). Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const X01 = require('../js/x01.js');
const C = require('../js/checkout.js');
const chart = require('./fixtures/checkout-chart.json');

const codes = r => r && r.map(C.code).join(' ');
const route = (rule, s, d = 3) => codes(C.route(rule, s, d));

test('AS-1: 170 with three darts is T20 T20 Bull', () => {
  assert.equal(route('double', 170), 'T20 T20 DB');
  assert.equal(C.label(C.route('double', 170)), 'T20 · T20 · Bull');
});

test('AS-2: 50 with one dart left is the bull', () => {
  assert.equal(route('double', 50, 1), 'DB');
});

test('AS-3: 169 has no three-dart finish, and set-up advice is given', () => {
  assert.equal(C.route('double', 169, 3), null);
  const a = C.advice('double', 169, 3);
  assert.equal(a.route, null);
  assert.equal(a.setup && C.code(a.setup), 'T20');
});

test('AS-4: 41 with three darts is a single then a double, never three darts', () => {
  const r = C.route('double', 41, 3);
  assert.equal(r.length, 2);
  assert.equal(r[0].ring, 'S'); assert.equal(r[1].ring, 'D');
});

test('US-2: the route follows the darts left (100, then 80 with two darts)', () => {
  assert.equal(route('double', 100, 3), 'T20 D20');
  assert.equal(route('double', 80, 2), 'T20 D10');
  assert.equal(route('double', 80, 1), null);
  assert.equal(route('double', 40, 1), 'D20');
});

test('FR-002 and FR-020: under double-out the scores with no three-dart finish are exactly the seven bogeys', () => {
  assert.deepEqual(C.bogeys('double'), [159, 162, 163, 165, 166, 168, 169]);
  for (const s of [1, 171, 180, 501]) assert.equal(C.route('double', s, 3), null, String(s));
});

test('edge cases: master-out may end on a treble; straight-out on any dart', () => {
  assert.equal(route('master', 180), 'T20 T20 T20');
  assert.equal(route('master', 170), 'T20 T20 DB', 'never the bull before the last dart');
  assert.equal(route('master', 3, 1), 'T1');
  assert.equal(route('master', 60, 1), 'T20');
  assert.deepEqual(C.bogeys('master'), [163, 166, 169]);
  assert.deepEqual(C.bogeys('straight'), [163, 166, 169], 'no three darts make these at all');
  assert.equal(route('straight', 1, 1), 'S1');
  assert.equal(route('straight', 20, 1), 'S20', 'a single is the widest target');
  assert.equal(route('straight', 60, 1), 'T20');
  assert.equal(C.route('straight', 181, 3), null);
});

test('every route is legal and uses the fewest darts possible', () => {
  for (const rule of X01.RULES) {
    for (let s = 1; s <= 180; s++) {
      for (let d = 1; d <= 3; d++) {
        const r = C.route(rule, s, d), min = X01.minDartsToFinish(rule, s);
        if (min > d) { assert.equal(r, null, `${rule} ${s} ${d}`); continue; }
        assert.ok(r, `${rule} ${s} ${d} should have a route`);
        assert.equal(r.length, min, `${rule} ${s} ${d}`);
        let left = s;
        r.forEach((dart, i) => {
          left -= X01.dartScore(dart);
          if (i < r.length - 1) assert.ok(left > (rule === 'straight' ? 0 : 1), `${rule} ${s}: no bust before the last dart`);
        });
        assert.equal(left, 0, `${rule} ${s} adds up`);
        assert.ok(X01.isFinishingDart(r[r.length - 1], rule), `${rule} ${s} ends on a finishing dart`);
      }
    }
  }
});

test('set-up advice when the darts left cannot finish', () => {
  assert.equal(C.code(C.advice('double', 62, 1).setup), 'T10', '62 with one dart: leave 32');
  assert.equal(C.code(C.advice('double', 159, 3).setup), 'T20');
  assert.equal(C.advice('double', 1, 3), null, 'nothing to suggest on 1 under double-out');
  assert.equal(C.advice('double', 0, 3), null);
  assert.equal(codes(C.advice('double', 32, 2).route), 'D16');
});

// FR-003: generated double-out routes compared with a published chart (darts501.com, 60 to 170).
// The chart is not consistent with itself (79 is T19 D11 but 82 is T14 D20; 102 ends on D16 but 103 on D20),
// so no rule set matches it exactly. Each difference is listed with its reason; any other difference fails.
const BULL = 'Bull finish saves a dart (FR-001): the chart avoids the bull here';
const D20_FIRST = 'we finish on D20 before D16 after a T20 and a single; the chart often prefers a bigger single and D16';
const TREBLES = 'among two-treble routes we keep T20 first and the higher-ranked double; the chart picks other trebles';
const ACCEPTED_DIFFS = {
  66: 'D12 ranks above D18 in our preferred doubles; the chart takes T10 D18',
  79: 'D11 is not a preferred double, so T13 D20 wins; the chart takes T19 D11',
  90: 'D15 is not a preferred double, so T18 D18 wins; the chart takes T20 D15',
  99: D20_FIRST, 102: D20_FIRST, 105: D20_FIRST, 106: D20_FIRST, 108: D20_FIRST, 109: D20_FIRST, 111: D20_FIRST,
  101: BULL, 104: BULL, 107: BULL, 110: BULL,
  125: 'the chart sets up with the outer bull; we never aim at the bull to set up',
  119: TREBLES, 121: TREBLES, 122: TREBLES, 123: TREBLES, 126: TREBLES, 127: TREBLES, 128: TREBLES,
  129: TREBLES, 130: TREBLES, 133: TREBLES, 136: TREBLES, 137: TREBLES, 139: TREBLES,
};

test('FR-003: the chart fixture itself is legal', () => {
  const val = c => c === 'SB' ? 25 : c === 'DB' ? 50 : { S: 1, D: 2, T: 3 }[c[0]] * +c.slice(1);
  assert.equal(Object.keys(chart.routes).length, 104);
  for (const [s, r] of Object.entries(chart.routes)) {
    assert.equal(r.reduce((a, c) => a + val(c), 0), +s, s);
    assert.ok(r[r.length - 1][0] === 'D', `${s} ends on a double or the bull`);
  }
  for (let s = 60; s <= 170; s++) assert.equal(s in chart.routes, !C.bogeys('double').includes(s), String(s));
});

test('FR-003: generated double-out routes match the chart except the listed differences', () => {
  const diffs = [];
  for (const [s, r] of Object.entries(chart.routes)) {
    const ours = route('double', +s);
    if (ours !== r.join(' ')) diffs.push(+s);
    // Every difference keeps the same number of darts, except where the bull saves one
    if (ACCEPTED_DIFFS[s] !== BULL) assert.equal(ours.split(' ').length, r.length, `${s}: same number of darts`);
  }
  const unexpected = diffs.filter(s => !(s in ACCEPTED_DIFFS));
  const stale = Object.keys(ACCEPTED_DIFFS).map(Number).filter(s => !diffs.includes(s));
  assert.deepEqual(unexpected.map(s => `${s}: ours ${route('double', s)}, chart ${chart.routes[s].join(' ')}`), []);
  assert.deepEqual(stale, [], 'listed differences that now match the chart');
  assert.ok(Object.keys(ACCEPTED_DIFFS).length <= 28);
});
