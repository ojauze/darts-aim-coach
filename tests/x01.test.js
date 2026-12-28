// X01 rules engine (spec 001, tasks T010–T017). AS-n = acceptance scenario n in specs/001-x01-match/spec.md.
const test = require('node:test');
const assert = require('node:assert/strict');
const X01 = require('../js/x01.js');

// 'T20' -> { ring: 'T', n: 20 }; 'SB', 'DB', 'M' for 25, Bull and a miss
const d = s => s === 'SB' ? { ring: 'SB', n: 25 } : s === 'DB' ? { ring: 'DB', n: 50 } : s === 'M' ? { ring: 'M', n: 0 } : { ring: s[0], n: +s.slice(1) };
function match(settings = {}, players = ['A', 'B']) { return X01.newMatch({ playerIds: players, settings, now: 1 }); }
function darts(m, ...list) { let st; for (const s of list) { const r = X01.add(m, X01.dartEvent(d(s))); assert.ok(!r.error, `${s}: ${r.error && r.error.message}`); st = r.state; } return st; }
function visit(m, total, answers = {}) { const r = X01.add(m, X01.visitEvent(total, answers)); assert.ok(!r.error, `${total}: ${r.error && r.error.message}`); return r.state; }
const leg = st => st.legs[st.legs.length - 1];
// The player to throw checks out 101 in two darts (T17, Bull)
const winLeg = m => visit(m, 101, { dartsUsed: 2, dartsAtDouble: 1 });

// ---------- T010: rules tables ----------
test('impossible visit totals are exactly the nine listed, plus anything above 180 (FR-011)', () => {
  assert.deepEqual(X01.IMPOSSIBLE_TOTALS, [163, 166, 169, 172, 173, 175, 176, 178, 179]);
  for (const t of [163, 179, 181, 200, -1, 2.5]) assert.equal(X01.isImpossibleTotal(t), true, String(t));
  for (const t of [0, 1, 26, 162, 164, 170, 171, 174, 177, 180]) assert.equal(X01.isImpossibleTotal(t), false, String(t));
});

test('scores up to 170 with no three-dart double-out finish are the seven bogeys (FR-023)', () => {
  const bogeys = [];
  for (let s = 2; s <= 170; s++) if (X01.minDartsToFinish('double', s) > 3) bogeys.push(s);
  assert.deepEqual(bogeys, [159, 162, 163, 165, 166, 168, 169]);
  assert.equal(X01.minDartsToFinish('double', 170), 3);
  assert.equal(X01.minDartsToFinish('double', 50), 1);
  assert.equal(X01.minDartsToFinish('double', 41), 2);
  assert.equal(X01.minDartsToFinish('double', 1), Infinity);
  assert.equal(X01.minDartsToFinish('master', 60), 1);
  assert.equal(X01.minDartsToFinish('straight', 1), 1);
  assert.equal(X01.minDartsToFinish('double', 171) > 3, true);
});

test('dart scores and finishing darts (FR-021)', () => {
  assert.equal(X01.dartScore(d('T20')), 60); assert.equal(X01.dartScore(d('D16')), 32);
  assert.equal(X01.dartScore(d('SB')), 25); assert.equal(X01.dartScore(d('DB')), 50); assert.equal(X01.dartScore(d('M')), 0);
  assert.equal(X01.isFinishingDart(d('DB'), 'double'), true);
  assert.equal(X01.isFinishingDart(d('T20'), 'double'), false);
  assert.equal(X01.isFinishingDart(d('T20'), 'master'), true);
  assert.equal(X01.isFinishingDart(d('S5'), 'master'), false);
  assert.equal(X01.isFinishingDart(d('S5'), 'straight'), true);
});

// ---------- T011: scoring and busts ----------
test('AS-1: D16 on 32 wins the leg', () => {
  const m = match({}, ['A']);
  visit(m, 180); visit(m, 180); visit(m, 109, { dartsAtDouble: 0 });
  assert.equal(leg(X01.replay(m)).remaining[0], 32);
  const st = darts(m, 'D16');
  assert.equal(st.finished, true);
  assert.equal(st.winner, 0);
  assert.deepEqual(st.last, { leg: 0, legWinner: 0, matchWinner: 0 });
});

test('AS-2: S16, S16 on 32 busts; the score returns to 32 and play passes on', () => {
  const m = match({ startScore: 101 });
  visit(m, 69, { dartsAtDouble: 0 });          // A on 32
  visit(m, 0, { dartsAtDouble: 0 });           // B
  const st = darts(m, 'S16', 'S16');
  const l = leg(st);
  assert.equal(l.remaining[0], 32);
  assert.equal(l.turn, 1, "B's turn");
  const v = l.visits[l.visits.length - 1];
  assert.deepEqual([v.bust, v.total, v.dartsUsed], [true, 0, 2]);
});

test('AS-3: S1 on 2 busts under double-out', () => {
  const m = match({ startScore: 101 }, ['A']);
  visit(m, 99, { dartsAtDouble: 0 });
  const st = darts(m, 'S1');
  assert.equal(leg(st).remaining[0], 2);
  assert.equal(leg(st).visits.at(-1).bust, true);
});

test('3 remaining: S1 then D1 finishes; a treble finish busts under double-out but wins under master-out', () => {
  let m = match({ startScore: 101 }, ['A']); visit(m, 98, { dartsAtDouble: 0 });
  assert.equal(darts(m, 'S1', 'D1').finished, true);

  m = match({ startScore: 101 }, ['A']); visit(m, 41, { dartsAtDouble: 0 });   // 60 left
  let st = darts(m, 'T20');
  assert.equal(st.finished, false); assert.equal(leg(st).remaining[0], 60);

  m = match({ startScore: 101, checkOut: 'master' }, ['A']); visit(m, 41, { dartsAtDouble: 0 });
  assert.equal(darts(m, 'T20').finished, true);
});

test('straight-out: 1 left is allowed and any dart finishes', () => {
  const m = match({ startScore: 101, checkOut: 'straight' }, ['A']);
  visit(m, 80, { dartsAtDouble: 0 });   // 21
  let st = darts(m, 'S20');
  assert.equal(st.finished, false);
  st = darts(m, 'S1');
  assert.equal(st.finished, true);
});

test('per-dart entry counts darts at a double automatically (FR-013)', () => {
  const m = match({ startScore: 101 }, ['A']);
  visit(m, 61, { dartsAtDouble: 0 });  // 40 left
  const st = darts(m, 'S20', 'S10', 'D5');
  const v = leg(st).visits.at(-1);
  assert.deepEqual([v.checkout, v.dartsUsed, v.dartsAtDouble], [true, 3, 3]);
  const m2 = match({ startScore: 101 }, ['A']); visit(m2, 60, { dartsAtDouble: 0 }); // 41 left: first dart not at a double
  const v2 = leg(darts(m2, 'S1', 'M', 'M')).visits.at(-1);
  assert.equal(v2.dartsAtDouble, 2);
});

test('a visit ends after three darts and the turn passes', () => {
  const m = match();
  const st = darts(m, 'T20', 'T20', 'T20');
  assert.equal(leg(st).remaining[0], 321);
  assert.equal(leg(st).turn, 1);
  assert.equal(leg(st).visit, null);
});

// ---------- T012: visit-total entry ----------
test('AS-4: 179 is rejected as impossible', () => {
  const m = match();
  const r = X01.add(m, X01.visitEvent(179));
  assert.equal(r.error.code, 'impossible');
  assert.equal(m.events.length, 0, 'nothing recorded');
});

test('AS-5: typing the exact 40 asks darts used and darts at a double before the win', () => {
  const m = match({ startScore: 101 }, ['A']); visit(m, 61, { dartsAtDouble: 0 });
  const st = X01.replay(m);
  const need = X01.checkTotal(st, 40);
  assert.deepEqual([need.finishing, need.askDartsAtDouble, need.minDarts], [true, true, 1]);
  assert.equal(X01.add(m, X01.visitEvent(40)).error.code, 'needDartsUsed');
  assert.equal(X01.add(m, X01.visitEvent(40, { dartsUsed: 2 })).error.code, 'needDartsAtDouble');
  assert.equal(X01.add(m, X01.visitEvent(40, { dartsUsed: 2, dartsAtDouble: 0 })).error.code, 'finishNeedsDouble');
  assert.equal(X01.add(m, X01.visitEvent(40, { dartsUsed: 1, dartsAtDouble: 2 })).error.code, 'tooManyAtDouble');
  const won = visit(m, 40, { dartsUsed: 2, dartsAtDouble: 2 });
  assert.equal(won.finished, true);
  assert.deepEqual(won.players[0].darts, 5);
});

test('a finish needs at least the minimum darts (100 cannot be one dart)', () => {
  const m = match({ startScore: 101 }, ['A']); visit(m, 1, { dartsAtDouble: 0 });
  assert.equal(X01.add(m, X01.visitEvent(100, { dartsUsed: 1, dartsAtDouble: 1 })).error.code, 'tooFewDarts');
});

test('AS-11: 60 from 120 asks only for darts at a double, and 0 is accepted', () => {
  const m = match({ startScore: 201 }, ['A']); visit(m, 81);
  const need = X01.checkTotal(X01.replay(m), 60);
  assert.deepEqual([need.finishing, need.askDartsAtDouble], [false, true]);
  assert.equal(X01.add(m, X01.visitEvent(60)).error.code, 'needDartsAtDouble');
  assert.equal(leg(visit(m, 60, { dartsAtDouble: 0 })).remaining[0], 60);
});

test('no darts-at-a-double question above 170 (FR-012)', () => {
  const m = match();
  assert.equal(X01.checkTotal(X01.replay(m), 60).askDartsAtDouble, false);
  assert.equal(leg(visit(m, 60)).remaining[0], 441);
});

test('AS-6: 169 cannot be checked out with a typed total', () => {
  const m = match({ startScore: 201 }, ['A']); visit(m, 32);
  assert.equal(X01.add(m, X01.visitEvent(169, { dartsUsed: 3, dartsAtDouble: 1 })).error.code, 'unfinishable');
});

test('a typed total above the remaining score, or leaving 1, is a bust', () => {
  const m = match({ startScore: 101 }, ['A']); visit(m, 51, { dartsAtDouble: 0 }); // 50
  let st = visit(m, 60, { dartsAtDouble: 1 });
  assert.equal(leg(st).remaining[0], 50); assert.equal(leg(st).visits.at(-1).bust, true);
  st = visit(m, 49, { dartsAtDouble: 0 });
  assert.equal(leg(st).remaining[0], 50); assert.equal(leg(st).visits.at(-1).bust, true);
  assert.equal(X01.checkTotal(st, 60).bust, true);
});

test('a visit total cannot be typed while a visit is part-entered dart by dart', () => {
  const m = match(); darts(m, 'T20');
  assert.equal(X01.add(m, X01.visitEvent(60)).error.code, 'visitInProgress');
});

// ---------- T013: formats and throw order ----------
test('AS-8: in first to 3 legs, the first thrower rotates every leg', () => {
  const m = match({ startScore: 101, format: { type: 'legs', legs: 3 } });
  let st = X01.replay(m);
  assert.equal(leg(st).starter, 0);
  st = winLeg(m);                         // A wins leg 1
  assert.equal(leg(st).starter, 1, 'B starts leg 2');
  assert.deepEqual(st.last, { leg: 0, legWinner: 0 });
  st = winLeg(m);                         // B wins leg 2
  assert.equal(leg(st).starter, 0);
  st = winLeg(m); assert.equal(st.finished, false);   // A 2–1
  visit(m, 0, { dartsAtDouble: 0 });      // B starts leg 4, misses
  st = winLeg(m);                         // A wins 3–1
  assert.equal(st.finished, true); assert.equal(st.winner, 0);
  assert.deepEqual(st.legsWon, [3, 1]);
  assert.equal(X01.add(m, X01.visitEvent(60)).error.code, 'finished');
});

test('a single-leg match ends after one leg', () => {
  const m = match({ startScore: 101 });
  assert.equal(winLeg(m).finished, true);
});

test('sets: legs reset each set, and the first thrower rotates by set and by leg', () => {
  const m = match({ startScore: 101, format: { type: 'sets', sets: 2, legs: 2 } });
  const starters = [];
  let st = X01.replay(m);
  starters.push(leg(st).starter);
  st = winLeg(m); starters.push(leg(st).starter);           // set 1: A 1–0
  st = winLeg(m); starters.push(leg(st).starter);           // set 1: 1–1 (B won)
  visit(m, 0, { dartsAtDouble: 0 });                        // leg 3 of set 1: A starts and misses
  st = winLeg(m);                                           // B wins set 1 2–1
  assert.deepEqual(st.setsWon, [0, 1]);
  assert.deepEqual(st.legsWon, [0, 0], 'legs reset for set 2');
  assert.equal(st.last.setWinner, 1);
  starters.push(leg(st).starter);
  assert.deepEqual(starters, [0, 1, 0, 1], 'set 2 starts with B');
  st = winLeg(m); st = winLeg(m);                           // set 2: B wins leg 1, A wins leg 2 (1–1)
  assert.equal(st.finished, false);
});

// ---------- T014: double-in ----------
test('AS-9: under double-in, darts score only from the first double', () => {
  const m = match({ checkIn: 'double' });
  let st = darts(m, 'S20', 'T20', 'D20');
  assert.equal(leg(st).remaining[0], 461);
  assert.equal(leg(st).visits[0].total, 40);
  st = darts(m, 'T20', 'T20', 'T20');                       // B, not checked in
  assert.equal(leg(st).remaining[1], 501);
  st = darts(m, 'T20');                                     // A, already in
  assert.equal(st.legs[0].visit.scored, 60);
});

test('a player who never checks in stays on the start score, darts still counted', () => {
  const m = match({ checkIn: 'double' }, ['A']);
  let st;
  for (let i = 0; i < 3; i++) st = darts(m, 'T20', 'S5', 'M');
  assert.equal(leg(st).remaining[0], 501);
  assert.deepEqual([st.players[0].darts, st.players[0].points], [9, 0]);
  st = visit(m, 0);
  assert.equal(st.legs[0].checkedIn[0], false);
  st = visit(m, 40);
  assert.equal(st.legs[0].checkedIn[0], true, 'a scoring typed total checks the player in');
});

test('a bust undoes a check-in made in the same visit', () => {
  const m = match({ checkIn: 'double', startScore: 101 }, ['A']);
  const st = darts(m, 'D20', 'T20');                        // 61, then 1 left: bust
  assert.equal(leg(st).remaining[0], 101);
  assert.equal(leg(st).checkedIn[0], false);
});

// ---------- T015: undo ----------
test('AS-7: undo reopens a won leg with the winning visit removed', () => {
  const m = match({ startScore: 101, format: { type: 'legs', legs: 2 } });
  visit(m, 61, { dartsAtDouble: 0 }); visit(m, 0, { dartsAtDouble: 0 });
  let st = visit(m, 40, { dartsUsed: 1, dartsAtDouble: 1 });
  assert.equal(st.legs.length, 2);
  st = X01.undo(m);
  assert.equal(st.legs.length, 1);
  assert.equal(leg(st).winner, null);
  assert.equal(leg(st).remaining[0], 40);
  assert.equal(leg(st).turn, 0);
  assert.deepEqual(st.legsWon, [0, 0]);
});

test('undo steps back one dart, also out of a won leg', () => {
  const m = match({ startScore: 101 }, ['A']); visit(m, 61, { dartsAtDouble: 0 });
  darts(m, 'S20', 'D10');
  let st = X01.undo(m);
  assert.equal(st.finished, false);
  assert.deepEqual(st.legs[0].visit.darts, [d('S20')]);
  st = X01.undo(m);
  assert.equal(st.legs[0].visit, null);
  assert.equal(leg(st).remaining[0], 40);
});

test('undo reopens a finished match, and across a set boundary restores the starter', () => {
  const m = match({ startScore: 101, format: { type: 'sets', sets: 2, legs: 1 } });
  let st = winLeg(m);                                       // A wins set 1; B starts set 2
  assert.equal(leg(st).starter, 1);
  st = winLeg(m);                                           // B wins set 2: 1–1
  st = winLeg(m);                                           // A starts set 3 and wins the match
  assert.equal(st.finished, true);
  st = X01.undo(m);
  assert.equal(st.finished, false); assert.equal(st.winner, null);
  assert.deepEqual(st.setsWon, [1, 1]);
  X01.undo(m); st = X01.undo(m);                            // back into set 1, leg 1
  assert.equal(st.legs.length, 1); assert.equal(leg(st).starter, 0);
  assert.deepEqual(st.setsWon, [0, 0]);
});

test('undo on an empty match does nothing', () => {
  const m = match();
  const st = X01.undo(m);
  assert.equal(m.events.length, 0);
  assert.equal(leg(st).remaining[0], 501);
});

// ---------- Stats used by the game screen ----------
test('3-dart average counts bust darts as thrown, with no points', () => {
  const m = match({ startScore: 101 }, ['A']);
  visit(m, 61, { dartsAtDouble: 0 });                       // 3 darts, 61
  darts(m, 'S20', 'S20');                                   // bust on 0 with a single: 2 darts, 0 points
  const p = X01.replay(m).players[0];
  assert.deepEqual([p.darts, p.points], [5, 61]);
  assert.equal(p.avg.toFixed(2), (3 * 61 / 5).toFixed(2));
});

test('a stored match replays to the same state (corrupt events are refused)', () => {
  const m = match(); visit(m, 100); darts(m, 'T20');
  const copy = JSON.parse(JSON.stringify(m));
  assert.deepEqual(X01.replay(copy).legs[0].remaining, X01.replay(m).legs[0].remaining);
  copy.events.push({ t: 'dart', dart: { ring: 'T', n: 25 } });
  assert.throws(() => X01.replay(copy), /Corrupt match event 2: badDart/);
});

// ---------- T017: performance ----------
test('replaying 4 players x 40 visits takes under 5 ms', () => {
  const m = match({ startScore: 1001 }, ['A', 'B', 'C', 'D']);
  for (let i = 0; i < 160; i++) X01.add(m, X01.dartEvent(d('S7'))) && X01.add(m, X01.dartEvent(d('S7'))) && X01.add(m, X01.dartEvent(d('S7')));
  assert.equal(m.events.length, 480);
  for (let i = 0; i < 20; i++) X01.replay(m); // warm up
  const runs = [];
  for (let i = 0; i < 50; i++) { const t = process.hrtime.bigint(); X01.replay(m); runs.push(Number(process.hrtime.bigint() - t) / 1e6); }
  runs.sort((a, b) => a - b);
  assert.ok(runs[25] < 5, `median ${runs[25].toFixed(2)} ms`);
});

// Spec 006 FR-009 (T004, T006)
test('a leg that reaches 60 visits is abandoned: no winner, the starter rotates, left out of averages', () => {
  const m = X01.newMatch({ playerIds: ['a', 'b'], settings: { format: { type: 'legs', legs: 2 } } });
  // a scores 60 then misses; b misses every visit
  assert.ok(!X01.add(m, X01.visitEvent(60)).error);
  for (let i = 1; i < 60; i++) {
    const r = X01.add(m, X01.visitEvent(0, { dartsAtDouble: 0 }));
    assert.ok(!r.error, r.error && r.error.message);
    if (i < 59) assert.ok(!r.state.last || !r.state.last.abandoned, 'not before the 60th visit');
    else {
      const st = r.state;
      assert.deepEqual(st.last, { leg: 0, abandoned: true });
      assert.equal(st.legs[0].abandoned, true); assert.equal(st.legs[0].winner, null);
      assert.equal(st.legs.length, 2); assert.equal(X01.current(st).starter, 1, 'b starts the next leg');
      assert.equal(st.players[0].darts, 0); assert.equal(st.players[0].avg, 0);
      assert.deepEqual(st.legsWon, [0, 0]);
      assert.equal(m.status, 'in-progress');
    }
  }
  const Stats = require('../js/stats.js');
  const sum = Stats.summarize(m);
  assert.equal(sum.players[0].darts, 0, 'stats skip the abandoned leg');
});
