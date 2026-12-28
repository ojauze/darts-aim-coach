// Cricket rules (spec 002, T002–T004). Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/cricket.js');
const Dn = require('../engine.js');

const S = n => ({ ring: 'S', n }), D = n => ({ ring: 'D', n }), T = n => ({ ring: 'T', n });
const SB = { ring: 'SB', n: 25 }, DB = { ring: 'DB', n: 50 }, M = { ring: 'M', n: 0 };
const newGame = (players = ['a', 'b'], settings = {}) => C.newMatch({ playerIds: players, settings });
function play(m, darts) {
  let st;
  for (const d of darts) { const r = C.add(m, C.dartEvent(d)); assert.ok(!r.error, r.error && r.error.message); st = r.state; }
  return st || C.replay(m);
}
const IDX = { 15: 0, 16: 1, 17: 2, 18: 3, 19: 4, 20: 5, 25: 6 };
const marks = (st, p, t) => C.current(st).marks[p][IDX[t]];
const points = (st, p) => C.current(st).points[p];

test('FR-002: marks per dart, on 15–20 and the bull; other numbers and misses mark nothing', () => {
  assert.equal(C.marksOf(S(20)), 1); assert.equal(C.marksOf(D(15)), 2); assert.equal(C.marksOf(T(19)), 3);
  assert.equal(C.marksOf(SB), 1); assert.equal(C.marksOf(DB), 2);
  assert.equal(C.marksOf(T(14)), 0); assert.equal(C.marksOf(S(7)), 0); assert.equal(C.marksOf(M), 0);
  assert.equal(C.targetOf(T(14)), -1); assert.equal(C.targetOf(DB), 6);
});

test('AS-1: T20 on no marks closes 20 and scores nothing', () => {
  const st = play(newGame(), [T(20)]);
  assert.equal(marks(st, 0, 20), 3); assert.equal(points(st, 0), 0);
  assert.equal(C.isClosed(C.current(st), 0, IDX[20]), true);
});

test('AS-2: with 20 closed and the opponent open, D20 scores 40; a T20 on two marks scores 20', () => {
  let st = play(newGame(), [T(20), D(20)]);
  assert.equal(points(st, 0), 40);
  st = play(newGame(), [D(20), T(20)]);
  assert.equal(marks(st, 0, 20), 5); assert.equal(points(st, 0), 40);
});

test('AS-3: once both players have closed 20, hits on 20 score nothing but still count as marks', () => {
  const m = newGame();
  play(m, [T(20), M, M, T(20), M, M]);
  const st = play(m, [T(20)]);
  assert.equal(points(st, 0), 0); assert.equal(marks(st, 0, 20), 6);
  assert.equal(C.current(st).closedByAll[IDX[20]], true);
});

test('AS-4: closing the last target with at least as many points wins at once, mid-visit', () => {
  const m = newGame();
  // a closes 20, 19, 18 / 17, 16, 15 / bull (two visits of trebles, then the bull)
  play(m, [T(20), T(19), T(18), M, M, M, T(17), T(16), T(15), M, M, M, DB]);
  let st = C.replay(m);
  assert.equal(st.finished, false, 'the bull has 2 marks');
  st = play(m, [SB]);
  assert.equal(st.finished, true); assert.equal(st.winner, 0); assert.equal(m.status, 'finished'); assert.equal(m.winnerId, 'a');
  assert.equal(C.current(st).visits[C.current(st).visits.length - 1].darts.length, 2, 'the winning visit ends after its second dart');
  assert.equal(C.add(m, C.dartEvent(M)).error.code, 'finished');
});

test('AS-5: closing everything while behind on points does not win; play goes on until the player leads or ties', () => {
  const m = newGame();
  // b closes 20 first and scores 60 on it before a closes it
  play(m, [M, M, M, T(20), T(20), M]);
  play(m, [T(20), T(19), T(18), M, M, M, T(17), T(16), T(15), M, M, M, DB, SB]);
  let st = C.replay(m);
  assert.equal(st.finished, false, 'a is on 0, b on 60');
  assert.equal(points(st, 1), 60);
  play(m, [M, M]); // rest of a's visit
  play(m, [M, M, M]);
  st = play(m, [T(19)]); // 57
  assert.equal(st.finished, false); assert.equal(points(st, 0), 57);
  st = play(m, [S(19)]); // 76 > 60
  assert.equal(st.finished, true); assert.equal(st.winner, 0);
});

test('AS-6: S7 counts as a dart thrown with no mark', () => {
  const st = play(newGame(), [S(7), S(7), S(7)]);
  const l = C.current(st);
  assert.equal(l.turn, 1); assert.equal(l.visits[0].darts.length, 3); assert.equal(l.visits[0].marks, 0);
  assert.equal(st.players[0].darts, 3); assert.equal(st.players[0].visits, 1);
});

test('FR-004 with three players: points go on while any opponent is open', () => {
  const m = newGame(['a', 'b', 'c']);
  play(m, [T(20), M, M, T(20), M, M]);
  let st = play(m, [M, M, M, S(20)]);
  assert.equal(points(st, 0), 20, 'c is still open');
  play(m, [M, M, M, M, M, T(20), M, M]); // finish a's visit, b misses, c closes 20
  st = play(m, [T(20)]);
  assert.equal(points(st, 0), 20, 'everyone has closed 20');
});

test('FR-006: no-points variant: no points, and the first to close all seven wins', () => {
  const m = newGame(['a', 'b'], { variant: 'nopoints' });
  play(m, [M, M, M, T(20), T(20), M]);
  const st = play(m, [T(20), T(19), T(18), M, M, M, T(17), T(16), T(15), M, M, M, DB, SB]);
  assert.equal(points(st, 1), 0);
  assert.equal(st.finished, true); assert.equal(st.winner, 0);
});

test('FR-009: round limit: most points wins, then most marks, else a draw', () => {
  // 1 round can't be set; use 15 rounds and pad with misses
  const pad = (m, rounds) => { for (let i = 0; i < rounds; i++) play(m, [M, M, M, M, M, M]); };
  let m = newGame(['a', 'b'], { roundLimit: 15 });
  play(m, [T(20), S(20), M, M, M, M]); pad(m, 14);
  let st = C.replay(m);
  assert.equal(st.finished, true); assert.equal(st.winner, 0); assert.equal(st.last.limit, true);

  m = newGame(['a', 'b'], { roundLimit: 15 });
  play(m, [M, M, M, D(19), M, M]); pad(m, 14);
  st = C.replay(m);
  assert.equal(st.winner, 1, 'no points: b has more marks');

  m = newGame(['a', 'b'], { roundLimit: 15, format: { type: 'legs', legs: 3 } });
  pad(m, 15);
  st = C.replay(m);
  assert.equal(st.finished, false);
  assert.equal(st.last.draw, true); assert.deepEqual(st.legsWon, [0, 0]);
  assert.equal(st.legs.length, 2); assert.equal(C.current(st).starter, 1, 'the next leg rotates');
  assert.equal(C.current(st).round, 1);
});

test('rounds count when every player has thrown', () => {
  const m = newGame(['a', 'b', 'c']);
  let st = play(m, [M, M, M, M, M, M]);
  assert.equal(C.current(st).round, 1);
  st = play(m, [M, M, M]);
  assert.equal(C.current(st).round, 2);
});

test('FR-011: MPR counts every mark, dead targets included, over visits', () => {
  const m = newGame();
  play(m, [T(20), M, M, T(20), M, M]);
  const st = play(m, [T(20), T(20), S(5)]);
  assert.equal(points(st, 0), 0);
  assert.equal(st.players[0].marks, 9); assert.equal(st.players[0].visits, 2); assert.equal(st.players[0].mpr, 4.5);
  assert.equal(st.players[1].mpr, 3);
});

test('legs and sets work as in X01, and Undo replays', () => {
  const m = newGame(['a', 'b'], { variant: 'nopoints', format: { type: 'legs', legs: 2 } });
  // a wins leg 1: visits a,b,a,b,a (a needs 3 visits: 3+3+2 darts)
  play(m, [T(20), T(19), T(18), M, M, M, T(17), T(16), T(15), M, M, M, DB, SB]);
  let st = C.replay(m);
  assert.deepEqual(st.legsWon, [1, 0]); assert.equal(C.current(st).starter, 1); assert.equal(C.current(st).turn, 1);
  st = C.undo(m);
  assert.equal(st.legs.length, 1); assert.equal(C.current(st).marks[0][6], 2);
});

test('property: points never come from a target every opponent had closed, and never go down', () => {
  const rand = Dn.rng(2026), all = [M, SB, DB];
  for (let i = 1; i <= 20; i++) all.push(S(i), D(i), T(i));
  for (let g = 0; g < 300; g++) {
    const n = 2 + Math.floor(rand() * 3), m = newGame(['a', 'b', 'c', 'd'].slice(0, n), { roundLimit: [0, 15, 20][g % 3] });
    let st = C.replay(m);
    // bias towards cricket numbers so games finish
    while (!st.finished && m.events.length < 600) {
      const d = rand() < 0.7 ? [S, D, T][Math.floor(rand() * 3)](15 + Math.floor(rand() * 6)) : all[Math.floor(rand() * all.length)];
      const before = C.current(st), p = before.turn, t = C.targetOf(d), pts = before.points.slice();
      const deadForP = t >= 0 && before.marks.every((mk, o) => o === p || mk[t] >= 3);
      const legsBefore = st.legs.length;
      const r = C.add(m, C.dartEvent(d)); assert.ok(!r.error);
      st = r.state;
      if (st.legs.length === legsBefore) {
        const after = C.current(st);
        after.points.forEach((v, o) => assert.ok(v >= pts[o], 'points never go down'));
        if (deadForP) assert.equal(after.points[p], pts[p], 'no points on a dead target');
        after.points.forEach((v, o) => { if (o !== p) assert.equal(v, pts[o], 'only the thrower scores'); });
      }
    }
  }
});

test('T010: a Cricket match summary has MPR, marks, points and the most marks in a visit', () => {
  const Stats = require('../js/stats.js');
  const m = newGame();
  play(m, [T(20), T(19), T(18), M, M, M, T(17), T(16), T(15), D(20), M, M, DB, SB]);
  const sum = Stats.summarize(m);
  assert.equal(sum.game, 'cricket'); assert.equal(sum.winnerId, 'a');
  const a = sum.players[0];
  assert.equal(a.marks, 21); assert.equal(a.visits, 3); assert.equal(a.mpr, 7); assert.equal(a.mostMarks, 9); assert.equal(a.won, true);
  m.summary = sum;
  const es = Stats.cricketEntriesFor([m], 'a');
  assert.equal(es.length, 1); assert.equal(Stats.cricketRecords(es).bestMpr.value, 7);
  assert.equal(Stats.entriesFor([m], 'a').length, 0, 'X01 stats leave Cricket out');
  assert.equal(Stats.isStale(Object.assign({}, m, { summary: null })), true);
});
