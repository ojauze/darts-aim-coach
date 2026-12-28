// Stats maths (spec 005, tasks T001–T006). AS-n = acceptance scenario n in specs/005-stats-history/spec.md.
// Expected values are worked out by hand in the comments.
const test = require('node:test');
const assert = require('node:assert/strict');
const X01 = require('../js/x01.js');
const Stats = require('../js/stats.js');

const d = s => s === 'SB' ? { ring: 'SB', n: 25 } : s === 'DB' ? { ring: 'DB', n: 50 } : s === 'M' ? { ring: 'M', n: 0 } : { ring: s[0], n: +s.slice(1) };
let clock = 1000;
function match(settings = {}, players = ['A']) { return X01.newMatch({ playerIds: players, settings, now: clock++, id: 'm' + clock }); }
function darts(m, ...list) { for (const s of list) { const r = X01.add(m, X01.dartEvent(d(s))); assert.ok(!r.error, `${s}: ${r.error && r.error.message}`); } return m; }
function visit(m, total, answers = {}) { const r = X01.add(m, X01.visitEvent(total, answers)); assert.ok(!r.error, `${total}: ${r.error && r.error.message}`); return m; }
const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg || ''} ${a} ≈ ${b}`);
const me = (m, id = 'A') => Stats.playerSummary(Stats.summarize(m), id);

// A 501 leg in 18 darts: 100 ×4, 60 (starts on 101, no dart at a double), then 41 out in 3 darts
function leg18(m = match()) {
  visit(m, 100); visit(m, 100); visit(m, 100); visit(m, 100);
  visit(m, 60, { dartsAtDouble: 0 }); visit(m, 41, { dartsUsed: 3, dartsAtDouble: 1 });
  return m;
}

// ---------- T001: averages ----------
test('AS-1: a 501 leg won in 18 darts averages 83.5', () => {
  const s = me(leg18());
  assert.equal(s.darts, 18); assert.equal(s.points, 501);
  close(s.avg3, 83.5);
  assert.equal(s.bestLegDarts, 18); assert.equal(s.highestFinish, 41); assert.equal(s.won, true);
});

test('AS-2: a busted 3-dart visit adds 3 darts and 0 points', () => {
  // 101: T20 S1 S20 = 81 (20 left); S10 S5 S10 busts on the third dart; D10 finishes
  const m = darts(match({ startScore: 101 }), 'T20', 'S1', 'S20', 'S10', 'S5', 'S10');
  let s = me(m);
  assert.equal(s.darts, 6); assert.equal(s.points, 81);
  darts(m, 'D10'); s = me(m);
  assert.equal(s.darts, 7); assert.equal(s.points, 101);
  close(s.avg3, 3 * 101 / 7);
  // A typed bust counts 3 darts too: 101, 61 (40 left), then 45 is a bust
  const t = visit(visit(match({ startScore: 101 }), 61, { dartsAtDouble: 0 }), 45, { dartsAtDouble: 0 });
  assert.equal(me(t).darts, 6); assert.equal(me(t).points, 61);
});

test('first 9 over two legs uses each leg\'s first three visits', () => {
  // Leg 1: 60 100 45 | 140 100, 56 out in 2 darts (17 darts). Leg 2: 100 100 100 | 100 61, 40 out in 1 (16 darts)
  const m = match({ format: { type: 'legs', legs: 2 } });
  visit(m, 60); visit(m, 100); visit(m, 45); visit(m, 140); visit(m, 100, { dartsAtDouble: 0 }); visit(m, 56, { dartsUsed: 2, dartsAtDouble: 1 });
  visit(m, 100); visit(m, 100); visit(m, 100); visit(m, 100, { dartsAtDouble: 0 }); visit(m, 61, { dartsAtDouble: 0 }); visit(m, 40, { dartsUsed: 1, dartsAtDouble: 1 });
  const s = me(m);
  assert.equal(s.first9.darts, 18); assert.equal(s.first9.points, 60 + 100 + 45 + 300);
  close(s.first9.avg, 3 * 505 / 18); // 84.17
  assert.equal(s.darts, 33); close(s.avg3, 3 * 1002 / 33); // 91.1
  assert.equal(s.legsWon, 2); assert.equal(s.bestLegDarts, 16); assert.equal(s.highestFinish, 56);
  const sum = Stats.summarize(m);
  assert.equal(sum.legs, 2); assert.equal(sum.winnerId, 'A'); assert.equal(sum.v, Stats.VERSION);
});

test('averages with no darts are null, shown as "–"', () => {
  const s = me(match());
  assert.equal(s.avg3, null); assert.equal(s.first9.avg, null); assert.equal(s.checkoutPct, null); assert.equal(s.highestFinish, null);
});

// ---------- T002: checkout % ----------
test('AS-3: four darts at a double, won with the fourth, is 25%', () => {
  // 101: T20 S1 M (the miss is at 40: attempt 1), then M M D20 (attempts 2–4)
  const s = me(darts(match({ startScore: 101 }), 'T20', 'S1', 'M', 'M', 'M', 'D20'));
  assert.equal(s.dartsAtDouble, 4); assert.equal(s.finishes, 1); close(s.checkoutPct, 0.25);
});

test('checkout % is null with no darts at a double, and 0 with misses only', () => {
  assert.equal(me(visit(match(), 100)).checkoutPct, null);
  assert.equal(me(darts(match({ startScore: 101 }), 'T20', 'S1', 'M')).checkoutPct, 0);
});

// ---------- T003: bands and records ----------
test('visit bands: 180, 140–179, 100–139, 60–99', () => {
  // 1001 single leg: 180 177 140 139 100 99, then 60 and 59 (both start under 170)
  const m = match({ startScore: 1001 });
  [180, 177, 140, 139, 100, 99].forEach(t => visit(m, t));
  visit(m, 60, { dartsAtDouble: 0 }); visit(m, 59, { dartsAtDouble: 0 });
  const s = me(m);
  assert.deepEqual(s.bands, { '180': 1, '140+': 2, '100+': 2, '60+': 2 });
  assert.equal(s.highestVisit, 180);
  assert.equal(Stats.bandOf(59), null); assert.equal(Stats.bandOf(179), '140+');
  const agg = Stats.aggregate([s, s]);
  assert.equal(agg.bands['180'], 2); assert.equal(agg.matches, 2);
});

test('records: highest finish, best match average, most 180s, best leg per start score', () => {
  const e = (date, start, s) => ({ matchId: 'x' + date, date, startScore: start, s });
  const base = { avg3: 50, highestFinish: 40, bestLegDarts: 21, bands: { '180': 0, '140+': 0, '100+': 0, '60+': 0 } };
  const r = Stats.computeRecords([
    e(1, 501, base),
    e(2, 501, Object.assign({}, base, { avg3: 62.5, highestFinish: 100, bestLegDarts: 18, bands: { '180': 2, '140+': 0, '100+': 0, '60+': 0 } })),
    e(3, 101, Object.assign({}, base, { avg3: 90, bestLegDarts: 3 })),
    e(4, 501, Object.assign({}, base, { highestFinish: 100 })), // a tie keeps the earlier record
  ]);
  assert.equal(r.highestFinish.value, 100); assert.equal(r.highestFinish.matchId, 'x2');
  assert.equal(r.bestAvg.value, 90); assert.equal(r.most180s.value, 2);
  assert.equal(r.bestLeg[501].value, 18); assert.equal(r.bestLeg[101].value, 3);
  // isNewRecord only flags beating an existing record
  const next = Object.assign({}, base, { avg3: 95, highestFinish: 121, bestLegDarts: 17, bands: { '180': 1, '140+': 0, '100+': 0, '60+': 0 } });
  assert.deepEqual(Stats.isNewRecord(r, next, 501).map(x => x.key), ['highestFinish', 'bestAvg', 'bestLeg']);
  assert.deepEqual(Stats.isNewRecord(r, next, 301).map(x => x.key), ['highestFinish', 'bestAvg']);
  assert.deepEqual(Stats.isNewRecord(Stats.computeRecords([]), next, 501), []);
});

// ---------- T004: rolling ----------
test('rolling mean with windows 5, 10 and 20, including series shorter than the window', () => {
  const s = [1, 2, 3, 4, 5, 6];
  assert.deepEqual(Stats.rolling(s, 5), [1, 1.5, 2, 2.5, 3, 4]);
  assert.deepEqual(Stats.rolling(s, 10), [1, 1.5, 2, 2.5, 3, 3.5]);
  assert.deepEqual(Stats.rolling(s, 20), Stats.rolling(s, 10));
  assert.deepEqual(Stats.rolling([], 5), []);
  const long = Array.from({ length: 25 }, (_, i) => i);
  close(Stats.rolling(long, 20)[24], (5 + 24) / 2);
  close(Stats.rolling(long, 10)[24], (15 + 24) / 2);
});

// ---------- T005: doubles breakdown ----------
// Solo 101: type a visit down to `rem`, then throw `misses` misses and finish with the double (or not)
function atDouble(rem, misses, hit = true) {
  const m = visit(match({ startScore: 101 }), 101 - rem, { dartsAtDouble: 0 });
  for (let k = 0; k < misses; k++) darts(m, 'M');
  if (hit) darts(m, rem === 50 ? 'DB' : 'D' + rem / 2);
  return m;
}
test('doubles: attempts come from the remaining score; Bull at 50; weakest three with 10+ attempts', () => {
  const ms = [
    atDouble(40, 12),           // D20: 13 attempts, 1 hit
    atDouble(32, 12, false),    // D16: 12 attempts, 0 hits (only finished visits count)
    atDouble(16, 4), atDouble(16, 4), // D8: 10 attempts, 2 hits
    atDouble(50, 3),            // Bull: 4 attempts, 1 hit (too few to be among the weakest)
    atDouble(36, 9),            // D18: 10 attempts, 1 hit
  ];
  const b = Stats.doublesBreakdown(ms, 'A'), row = t => b.rows.find(r => r.target === t);
  assert.equal(row('D20').attempts, 13); assert.equal(row('D20').hits, 1);
  assert.equal(row('D16').attempts, 12); assert.equal(row('D16').pct, 0);
  assert.equal(row('D8').hits, 2); close(row('D8').pct, 0.2);
  assert.equal(row('Bull').attempts, 4); assert.equal(row('Bull').hits, 1);
  assert.equal(row('D1').attempts, 0); assert.equal(row('D1').pct, null);
  assert.deepEqual(b.weakest, ['D16', 'D20', 'D18']); // 0%, 7.7%, 10%
  assert.equal(b.rows.length, 21);
});
test('doubles: a miss that leaves a new double moves the target', () => {
  // 40 left: S20 is an attempt at D20 and leaves 20; D10 is a hit at D10
  const m = darts(visit(match({ startScore: 101 }), 61, { dartsAtDouble: 0 }), 'S20', 'D10');
  const b = Stats.doublesBreakdown([m], 'A'), row = t => b.rows.find(r => r.target === t);
  assert.equal(row('D20').attempts, 1); assert.equal(row('D20').hits, 0);
  assert.equal(row('D10').attempts, 1); assert.equal(row('D10').hits, 1);
});
test('AS-5: visit totals only give no doubles data, and straight-out is left out', () => {
  const b = Stats.doublesBreakdown([leg18()], 'A');
  assert.equal(b.perDartVisits, 0); assert.ok(b.rows.every(r => r.attempts === 0));
  const so = darts(visit(match({ startScore: 101, checkOut: 'straight' }), 61, { dartsAtDouble: 0 }), 'M', 'M', 'M');
  assert.equal(Stats.doublesBreakdown([so], 'A').perDartVisits, 0);
});
test('doubles under double-in: darts before checking in are not attempts', () => {
  // Double-in 101, visit 1: S20 scores nothing, D20 checks in, S20 → 41 left. Visit 2: S1 → 40, then M M at 40
  const m = darts(match({ startScore: 101, checkIn: 'double' }), 'S20', 'D20', 'S20', 'S1', 'M', 'M');
  const b = Stats.doublesBreakdown([m], 'A');
  assert.equal(b.rows.find(r => r.target === 'D20').attempts, 2);
  assert.equal(b.rows.reduce((n, r) => n + r.attempts, 0), 2);
});

// ---------- T006: CSV ----------
test('CSV: one row per visit, dart text, RFC 4180 quoting', () => {
  const m = darts(match({ startScore: 101 }, ['A', 'B']), 'T20', 'S1', 'M', 'S20', 'S20', 'S20', 'D20');
  const csv = Stats.toCSV([m], { A: 'Smith, "Jo"', B: 'Bo' });
  const lines = csv.trimEnd().split('\r\n');
  assert.equal(lines[0], 'date,match_id,game,leg,player,start_score,darts,darts_used,total,bust,finished');
  assert.equal(lines.length, 4); // header + A, B, A
  assert.match(lines[1], /^\d{4}-\d\d-\d\dT[^,]+,m\d+,x01,1,"Smith, ""Jo""",101,T20 S1 M,3,61,false,false$/);
  assert.match(lines[2], /,Bo,101,S20 S20 S20,3,60,false,false$/);
  assert.match(lines[3], /,40,D20,1,40,false,true$/);
  assert.ok(csv.endsWith('\r\n'));
  // Typed visits have no darts text; a bust is marked
  const t = visit(visit(match({ startScore: 101 }), 61, { dartsAtDouble: 0 }), 45, { dartsAtDouble: 0 });
  assert.match(Stats.toCSV([t], {}).trimEnd().split('\r\n')[2], /,A,40,,3,0,true,false$/);
});

// ---------- T008–T009: cached summaries ----------
test('stored summaries are used while current and recomputed when stale or missing', () => {
  const m = leg18();
  assert.equal(Stats.isStale(m), true);
  m.summary = Stats.summarize(m);
  assert.equal(Stats.isStale(m), false);
  assert.equal(Stats.summaryOf(m), m.summary);
  m.summary = Object.assign({}, m.summary, { v: 0 });
  assert.equal(Stats.isStale(m), true);
  assert.equal(Stats.summaryOf(m).v, Stats.VERSION);
  const open = visit(match(), 100);
  assert.equal(Stats.isStale(open), false); // only finished matches carry a summary
  // entriesFor: finished X01 matches of that player only, oldest first; a damaged match is skipped
  const bad = leg18(); bad.events.push({ t: 'dart', dart: { ring: 'T', n: 25 } });
  const other = leg18(match({}, ['B']));
  const es = Stats.entriesFor([leg18(), open, bad, other, m], 'A');
  assert.equal(es.length, 2);
  assert.ok(es[0].date <= es[1].date);
  assert.equal(es[0].s.avg3, 83.5);
});

// ---------- Backup reminder (FR-043, AS-7) ----------
test('AS-7: the backup reminder: 5 finished, never or over 30 days with something new, snooze for 7 days', () => {
  const DAY = 864e5, now = 100 * DAY;
  const due = o => Stats.backupDue(Object.assign({ finished: 5, newest: now - DAY, lastBackup: null, snoozeUntil: null, now }, o));
  assert.equal(due({}), true);                                   // 5 finished, never backed up
  assert.equal(due({ finished: 4 }), false);                     // too little to lose
  assert.equal(due({ lastBackup: now - 10 * DAY }), false);      // recent backup
  assert.equal(due({ lastBackup: now - 31 * DAY }), true);       // old backup, newer matches
  assert.equal(due({ lastBackup: now - 31 * DAY, newest: now - 40 * DAY }), false); // nothing new since
  assert.equal(due({ snoozeUntil: now + DAY }), false);          // "Not now"
  assert.equal(due({ snoozeUntil: now - 1 }), true);
});
