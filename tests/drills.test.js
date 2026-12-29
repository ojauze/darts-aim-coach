// Training drill rules (spec 004, T002–T005). Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const Dr = require('../js/drills.js');
const D = require('../engine.js');

const S = n => ({ ring: 'S', n }), Dd = n => ({ ring: 'D', n }), T = n => ({ ring: 'T', n });
const SB = { ring: 'SB', n: 25 }, DB = { ring: 'DB', n: 50 }, M = { ring: 'M', n: 0 };
function play(drillId, opts, darts) {
  const a = Dr.newAttempt({ drillId, opts, playerId: 'p' });
  for (const d of darts) { const r = Dr.add(a, d); assert.ok(!r.error, r.error && r.error.message); }
  return { a, st: Dr.replay(a) };
}

// ---------- Around the clock ----------
test('AS-3: around the clock on 7, S8 keeps the target on 7 and counts the dart', () => {
  const darts = [1, 2, 3, 4, 5, 6].map(S);
  let { a, st } = play('atc', {}, darts);
  assert.equal(Dr.target(a, st).label, '7');
  Dr.add(a, S(8)); st = Dr.replay(a);
  assert.equal(Dr.target(a, st).label, '7');
  assert.equal(st.darts, 7);
});

test('around the clock: any segment, doubles only, trebles only; the bull ends it; score is darts', () => {
  const nums = Array.from({ length: 20 }, (_, i) => i + 1);
  let r = play('atc', {}, [...nums.map(n => (n % 3 ? S(n) : T(n))), SB]);
  assert.ok(Dr.done(r.a, r.st)); assert.deepEqual(Dr.score(r.a, r.st).value, 21);
  assert.equal(Dr.score(r.a, r.st).better, 'lower');
  r = play('atc', { variant: 'D' }, [S(1), T(1), Dd(1)]);
  assert.equal(Dr.target(r.a, r.st).label, 'D2');
  r = play('atc', { variant: 'D' }, [...nums.map(Dd), SB]);
  assert.ok(!Dr.done(r.a, r.st), 'doubles only needs the bull itself');
  Dr.add(r.a, DB); assert.ok(Dr.done(r.a, Dr.replay(r.a)));
  r = play('atc', { variant: 'T' }, [Dd(1), T(1)]);
  assert.equal(Dr.target(r.a, r.st).label, 'T2');
  r = play('atc', { variant: 'T' }, [...nums.map(T), SB]);
  assert.ok(Dr.done(r.a, r.st), 'trebles only: either bull counts, there is no treble bull');
});

test('around the clock skip-ahead: double moves 2 on, treble 3, capped at the bull', () => {
  let r = play('atc', { skip: true }, [Dd(1)]);
  assert.equal(Dr.target(r.a, r.st).label, '3');
  r = play('atc', { skip: true }, [Dd(1), T(3)]);
  assert.equal(Dr.target(r.a, r.st).label, '6');
  r = play('atc', { skip: true }, [...Array.from({ length: 17 }, (_, i) => S(i + 1)), T(18)]);
  assert.equal(Dr.target(r.a, r.st).label, 'Bull');
  r = play('atc', {}, [Dd(1)]);
  assert.equal(Dr.target(r.a, r.st).label, '2', 'off by default');
});

test('around the clock: skip-ahead never needs more darts for the same darts', () => {
  const rand = D.rng(7), pick = () => {
    const u = rand();
    if (u < 0.05) return SB; if (u < 0.08) return DB; if (u < 0.12) return M;
    const n = 1 + Math.floor(rand() * 20), k = rand();
    return k < 0.15 ? Dd(n) : k < 0.3 ? T(n) : S(n);
  };
  // bias the darts toward the current target so runs finish
  for (let trial = 0; trial < 300; trial++) {
    const darts = [];
    let probe = Dr.newAttempt({ drillId: 'atc', opts: {}, playerId: 'p' });
    while (!Dr.done(probe, Dr.replay(probe)) && darts.length < 400) {
      const t = Dr.replay(probe).idx, d = rand() < 0.4 ? (t === 20 ? SB : [S, Dd, T][Math.floor(rand() * 3)](t + 1)) : pick();
      darts.push(d); Dr.add(probe, d);
    }
    const n = opts => { const a = Dr.newAttempt({ drillId: 'atc', opts, playerId: 'p' }); for (const d of darts) { if (Dr.done(a, Dr.replay(a))) break; Dr.add(a, d); } const st = Dr.replay(a); return Dr.done(a, st) ? st.darts : Infinity; };
    assert.ok(n({ skip: true }) <= n({}), `trial ${trial}`);
  }
});

// ---------- Bob's 27 ----------
test("AS-1: Bob's 27, three misses at D1 take 27 to 25", () => {
  const { a, st } = play('bobs27', {}, [M, S(1), M]);
  assert.equal(Dr.score(a, st).value, 25);
  assert.equal(Dr.target(a, st).label, 'D2');
});

test("AS-2: Bob's 27 on 2 points at round 3, three misses end it at −4, a failure", () => {
  // 2 points at round 3 can't be reached from 27, so start there (opts.from)
  const { a, st } = play('bobs27', { from: { round: 3, pts: 2 } }, [M, M, M]);
  assert.ok(Dr.done(a, st));
  const sc = Dr.score(a, st);
  assert.equal(sc.value, -4); assert.equal(sc.failed, true);
  assert.equal(Dr.add(a, Dd(4)).error.code, 'finished');
});

test("Bob's 27 maximum is 1,437 and the bull round adds 50 per hit", () => {
  const darts = [];
  for (let k = 1; k <= 20; k++) darts.push(Dd(k), Dd(k), Dd(k));
  darts.push(DB, DB, DB);
  const { a, st } = play('bobs27', {}, darts);
  assert.ok(Dr.done(a, st));
  assert.equal(Dr.score(a, st).value, 1437);
  assert.equal(Dr.score(a, st).better, 'higher');
  const r = play('bobs27', {}, [...Array(60).fill(0).map((_, i) => Dd(Math.floor(i / 3) + 1)), M, M, M]);
  assert.equal(r.st.pts, 1437 - 150 - 50);
});

// ---------- 121 checkout ----------
test('AS-4: 121 checkout in 6 darts raises the target to 122', () => {
  // three misses, then T20 T11 D14 = 60 + 33 + 28 = 121
  const r = play('c121', {}, [M, M, M, T(20), T(11), Dd(14)]);
  assert.equal(r.st.target, 122);
  assert.equal(r.st.attempt, 2);
  assert.equal(Dr.target(r.a, r.st).label, '122');
});

test('121 checkout: nine darts without a finish lower the target, never below 121; a bust ends the visit', () => {
  let r = play('c121', {}, Array(9).fill(M));
  assert.equal(r.st.target, 121, 'floor');
  // bust: from 121, T20 T20 leaves 1 → bust, the visit's third dart is gone, and the score goes back to 121
  r = play('c121', {}, [T(20), T(20)]);
  assert.equal(r.st.rem, 121); assert.equal(r.st.dartsInAttempt, 3); assert.equal(r.st.dartsInVisit, 0);
  // finish without a double is a bust too
  r = play('c121', {}, [T(20), T(17), S(10)]);
  assert.equal(r.st.rem, 121);
  // up then down: success at 121 → 122, then a failure → 121
  r = play('c121', {}, [T(20), T(11), Dd(14), ...Array(9).fill(M)]);
  assert.equal(r.st.target, 121);
  assert.equal(r.st.best, 122);
});

test('121 checkout: the target stays within 121–170 over 1,000 random attempts, and the session ends', () => {
  const rand = D.rng(11);
  const a = Dr.newAttempt({ drillId: 'c121', opts: { attempts: 1000 }, playerId: 'p' });
  let st = Dr.replay(a), guard = 0;
  // A strong player: aim the standard route most of the time
  const C = require('../js/checkout.js');
  while (!Dr.done(a, st) && guard++ < 30000) {
    const route = C.route('double', st.rem, 3 - st.dartsInVisit);
    let d = route && rand() < 0.8 ? route[0] : rand() < 0.5 ? T(20) : M;
    const r = Dr.add(a, d); assert.ok(!r.error);
    st = r.state;
    assert.ok(st.target >= 121 && st.target <= 170, `target ${st.target}`);
  }
  assert.ok(Dr.done(a, st));
  const sc = Dr.score(a, st);
  assert.ok(sc.detail.successes > 0 && sc.detail.successes < 1000);
  assert.equal(sc.value, st.best);
});

// ---------- Doubles, target practice, Scoring 99 ----------
test('doubles practice: fixed double, hit rate overall and per double', () => {
  const { a, st } = play('doubles', { n: 4, target: 'D16' }, [Dd(16), S(16), Dd(8), Dd(16)]);
  assert.ok(Dr.done(a, st));
  const sc = Dr.score(a, st);
  assert.equal(sc.value, 50); assert.deepEqual(sc.detail.per.D16, { darts: 4, hits: 2 });
  assert.equal(Dr.add(a, Dd(16)).error.code, 'finished');
});

test('doubles practice: random doubles change after each hit and replay exactly', () => {
  const a = Dr.newAttempt({ drillId: 'doubles', opts: { n: 30, target: 'random' }, playerId: 'p' });
  const seen = [];
  for (let i = 0; i < 30; i++) {
    const st = Dr.replay(a), t = Dr.target(a, st);
    seen.push(t.label);
    const r = t.regions[0], hit = i % 2 === 0;
    Dr.add(a, hit ? r : M);
  }
  for (let i = 0; i < 28; i += 2) assert.notEqual(seen[i + 1], seen[i], 'changes after a hit');
  for (let i = 1; i < 28; i += 2) assert.equal(seen[i + 1], seen[i], 'stays after a miss');
  const again = Dr.replay(JSON.parse(JSON.stringify(a)));
  assert.equal(Dr.score(a, again).value, 50);
  assert.ok(Object.keys(Dr.score(a, again).detail.per).length > 1);
});

test('target practice: exact region; with taps, the mean miss and the spread', () => {
  const T20 = Dr.aimPoint('T20');
  const off = (dx, dy) => { const x = T20.x + dx, y = T20.y + dy; return Object.assign({ x, y }, D.region(x, y)); };
  const { a, st } = play('target', { n: 4, target: 'T20' }, [off(0, 0), off(0, 20), off(0, -20), off(10, 0)]);
  const sc = Dr.score(a, st);
  assert.equal(sc.value, 50); // centre and 10 mm sideways stay in the treble? 10 mm right is still T20's sector
  assert.ok(Math.abs(sc.detail.mean.x - 2.5) < 1e-9 && Math.abs(sc.detail.mean.y) < 1e-9);
  assert.equal(sc.detail.clock, 3);
  assert.ok(Math.abs(sc.detail.rms - Math.sqrt((0 + 400 + 400 + 100) / 4)) < 1e-9);
  const k = play('target', { n: 2, target: 'Bull' }, [DB, SB]);
  assert.equal(Dr.score(k.a, k.st).value, 50);
  assert.equal(Dr.score(k.a, k.st).detail.mean, null, 'no taps, no miss direction');
});

test('Scoring 99: 99 darts, 3-dart average', () => {
  const darts = Array(99).fill(0).map((_, i) => (i % 3 === 0 ? T(20) : S(20)));
  const { a, st } = play('s99', {}, darts);
  assert.ok(Dr.done(a, st));
  assert.equal(Dr.score(a, st).value, 100);
  assert.equal(Dr.add(a, T(20)).error.code, 'finished');
});

test('undo pops the last dart; every drill names its target and progress', () => {
  for (const d of Dr.DRILLS) {
    const a = Dr.newAttempt({ drillId: d.id, opts: {}, playerId: 'p' });
    const t = Dr.target(a, Dr.replay(a));
    assert.ok(t.label && Array.isArray(t.regions), d.id);
    assert.ok(Dr.progress(a, Dr.replay(a)), d.id);
    Dr.add(a, S(1)); Dr.add(a, M);
    Dr.undo(a);
    assert.equal(a.events.length, 1, d.id);
  }
  assert.equal(Dr.add(Dr.newAttempt({ drillId: 'atc', opts: {}, playerId: 'p' }), { ring: 'X' }).error.code, 'bad-dart');
});

test('T008: attempts and bests per player, drill and variant', () => {
  const fin = (drillId, opts, darts, pid, at) => {
    const a = Dr.newAttempt({ drillId, opts, playerId: pid });
    darts.forEach(d => Dr.add(a, d)); a.finishedAt = at; a.summary = Dr.summarize(a); return a;
  };
  const nums = Array.from({ length: 20 }, (_, i) => S(i + 1));
  const ms = [
    fin('atc', {}, [...nums, M, SB], 'p', 3),              // 22 darts
    fin('atc', {}, [...nums, SB], 'p', 1),                 // 21 darts: best (lower)
    fin('atc', { variant: 'D' }, [...nums.map(x => Dd(x.n)), DB], 'p', 2),
    fin('atc', {}, [...nums, SB], 'q', 4),
    { id: 'x', game: 'x01', status: 'finished', playerIds: ['p'] },
  ];
  const list = Dr.attemptsOf(ms, 'p', 'atc', 'any');
  assert.deepEqual(list.map(m => m.summary.value), [21, 22]);
  assert.equal(Dr.best(list).summary.value, 21);
  assert.equal(Dr.attemptsOf(ms, 'p', 'atc').length, 3);
  assert.equal(Dr.best([]), null);
  assert.equal(ms[2].summary.variant, 'D');
  assert.equal(Dr.variantLabel('atc', 'any+skip'), 'Fewest darts, any segment, skip-ahead');
});

// ---------- Around the clock, 3 darts per number (004 addition, T018) ----------
test('AS-6: 3 darts per number, three darts at 4 with one hit move on to 5; score is hits', () => {
  const miss9 = Array(9).fill(M);
  const { a, st } = play('atc', { style: 'three' }, [...miss9, M, S(4), M]);
  assert.equal(Dr.target(a, st).label, '5');
  assert.equal(Dr.score(a, st).value, 1);
  assert.equal(Dr.score(a, st).better, 'higher');
});

test('AS-7: 3 darts per number, a first-dart hit keeps the target until the third dart', () => {
  const pre = Array(12).fill(M);
  let { a, st } = play('atc', { style: 'three' }, [...pre, S(5)]);
  assert.equal(Dr.target(a, st).label, '5');
  Dr.add(a, T(5)); st = Dr.replay(a);
  assert.equal(Dr.target(a, st).label, '5');
  Dr.add(a, M); st = Dr.replay(a);
  assert.equal(Dr.target(a, st).label, '6');
  assert.equal(st.per[4], 2);
});

test('3 darts per number: 63 darts end it, the bull round counts either bull, skip-ahead is ignored', () => {
  const darts = [];
  for (let n = 1; n <= 20; n++) darts.push(n % 2 ? Dd(n) : S(n), M, M);
  darts.push(SB, DB, M);
  const { a, st } = play('atc', { style: 'three', skip: true }, darts);
  assert.ok(Dr.done(a, st));
  const s = Dr.score(a, st);
  assert.equal(s.value, 22); assert.equal(s.text, '22 of 63 · 34.9%');
  assert.equal(st.per.length, 21); assert.equal(st.per[20], 2);
  assert.equal(Dr.add(a, S(1)).error.code, 'finished');
  // doubles only: the bull round is the bull itself
  const d = play('atc', { style: 'three', variant: 'D' }, [...Array(60).fill(M), SB, DB, DB]);
  assert.equal(Dr.score(d.a, d.st).value, 2);
});

test('3 darts per number: variant keys and labels; older attempts keep theirs', () => {
  const key = o => Dr.variantKey({ drillId: 'atc', opts: o });
  assert.equal(key({}), 'any'); assert.equal(key({ skip: true }), 'any+skip'); assert.equal(key({ variant: 'D' }), 'D');
  assert.equal(key({ style: 'three' }), 'three:any'); assert.equal(key({ style: 'three', skip: true }), 'three:any');
  assert.equal(key({ style: 'three', variant: 'T' }), 'three:T');
  assert.equal(Dr.variantLabel('atc', 'three:any'), '3 darts per number, any segment');
  assert.equal(Dr.variantLabel('atc', 'three:D'), '3 darts per number, doubles only');
  assert.equal(Dr.variantLabel('atc', 'any'), 'Fewest darts, any segment');
  const p = play('atc', { style: 'three' }, [S(1)]);
  assert.match(Dr.progress(p.a, p.st), /^Number 1 of 20, then the bull · dart 2 of 3 · 1 hit$/);
});

// ---------- Spec 013: more drills ----------
const rep = (darts, k) => Array.from({ length: k }, () => darts).flat();
const sc = r => Dr.score(r.a, r.st);

test('013 AS-1 to AS-3: Catch 40 points, busts and the 6-dart limit', () => {
  let r = play('catch40', {}, [T(15), Dd(8)]);
  assert.equal(r.st.pts, 3); assert.equal(r.st.target, 62); assert.equal(r.st.rem, 62);
  r = play('catch40', {}, [T(15), Dd(8), T(20), S(2)]);
  assert.equal(r.st.target, 62, 'a bust keeps the checkout'); assert.equal(r.st.rem, 62);
  assert.equal(r.st.dartsInAttempt, 3, 'the bust ends the visit: its third dart counts as thrown');
  assert.match(Dr.progress(r.a, r.st), /3 darts left/);
  r = play('catch40', {}, [T(15), Dd(8), S(10), S(20), Dd(16), ...rep([M], 6)]);
  assert.equal(r.st.target, 64, '6 darts without a finish moves on');
  assert.deepEqual(r.st.results.map(x => x.pts), [3, 2, 0]);
});

test('013 AS-4: Catch 40, 99 in three darts scores 3; a perfect game is 120', () => {
  const st = Dr.get('catch40');
  assert.equal(st.worth(99, 3), 3); assert.equal(st.worth(98, 3), 2); assert.equal(st.worth(70, 5), 1); assert.equal(st.worth(70, 0), 0);
  // perfect: every checkout in 2 darts (99 in 3) with a treble or single bull, then a double
  const darts = [];
  for (let t = 61; t <= 100; t++) {
    if (t === 99) { darts.push(T(19), S(10), Dd(16)); continue; }
    let done = false;
    for (const first of [...Array.from({ length: 20 }, (_, i) => T(20 - i)), ...Array.from({ length: 20 }, (_, i) => S(20 - i)), SB, DB]) {
      const left = t - (first.ring === 'T' ? 3 * first.n : first.ring === 'SB' ? 25 : first.ring === 'DB' ? 50 : first.n);
      if (left === 50) { darts.push(first, DB); done = true; break; }
      if (left >= 2 && left <= 40 && left % 2 === 0) { darts.push(first, Dd(left / 2)); done = true; break; }
    }
    assert.ok(done, 'no 2-dart finish for ' + t);
  }
  const r = play('catch40', {}, darts);
  assert.ok(Dr.done(r.a, r.st)); assert.equal(sc(r).value, 120); assert.equal(sc(r).detail.finished, 40);
});

test('013 AS-5 to AS-7: JDC bonus visit, doubles part, perfect 3380 and grade Black', () => {
  let r = play('jdc', {}, [S(10), T(10), Dd(10)]);
  assert.equal(r.st.parts[0], 160); assert.equal(r.st.bonuses, 1);
  r = play('jdc', {}, [T(11), T(11), S(11)]);
  assert.equal(r.st.parts[0], 0, 'darts at 10 when the target is 10: 11s score nothing');
  r = play('jdc', {}, [M, M, M, T(11), T(11), S(11)]);
  assert.equal(r.st.parts[0], 77); assert.equal(r.st.bonuses, 0, 'two trebles and a single: no bonus');
  const part1 = [10, 11, 12, 13, 14, 15].flatMap(n => [S(n), Dd(n), T(n)]);
  r = play('jdc', {}, [...part1, ...rep([M], 6), Dd(7)]);
  assert.equal(r.st.parts[1], 50, 'D7 at D7 scores 50'); assert.equal(Dr.target(r.a, r.st).label, 'D8');
  r = play('jdc', {}, [...part1, ...rep([M], 20), SB]);
  assert.equal(r.st.parts[1], 0, 'the outer bull scores nothing in part 2');
  const doubles = [...Array.from({ length: 20 }, (_, i) => Dd(i + 1)), DB];
  const part3 = [15, 16, 17, 18, 19, 20].flatMap(n => [T(n), S(n), Dd(n)]);
  r = play('jdc', {}, [...part1, ...doubles, ...part3]);
  assert.ok(Dr.done(r.a, r.st)); assert.equal(r.a.events.length, 57);
  assert.deepEqual(r.st.parts, [1050, 1100, 1230]); assert.equal(sc(r).value, 3380); assert.equal(sc(r).detail.grade, 'Black');
  assert.equal(Dr.get('jdc').grade(149), 'White'); assert.equal(Dr.get('jdc').grade(150), 'Purple'); assert.equal(Dr.get('jdc').grade(849), 'Red');
});

test('013 AS-8: Shanghai round scores and counts; maxima for 7, 10 and 20', () => {
  let r = play('shanghai', {}, [M, M, M, M, M, M, T(3), S(3), Dd(3)]);
  assert.equal(r.st.pts, 18); assert.equal(r.st.shanghais, 1); assert.equal(Dr.target(r.a, r.st).label, '4');
  for (const [to, max] of [[7, 252], [10, 495], [20, 1890]]) {
    r = play('shanghai', { to }, Array.from({ length: to }, (_, i) => [T(i + 1), T(i + 1), T(i + 1)]).flat());
    assert.ok(Dr.done(r.a, r.st)); assert.equal(sc(r).value, max);
  }
  assert.equal(Dr.variantKey(r.a), '20'); assert.equal(Dr.variantLabel('shanghai', '7'), '1 to 7');
});

test('013 AS-9 and AS-10: Halve-It halving rounds down; any double counts the bull; maximum 1465', () => {
  let r = play('halveit', {}, [M, M, S(14)]);
  assert.equal(r.st.pts, 20); assert.equal(r.st.halvings, 1);
  r = play('halveit', {}, [S(15), M, M, M, M, M]);
  assert.equal(r.st.pts, 27, '55 halved, rounded down');
  r = play('halveit', {}, [M, M, M, M, M, M, Dd(20), Dd(5), DB]);
  assert.equal(r.st.pts, 10 + 100, '40 → 20 → 10, then D20 + D5 + bull');
  assert.equal(Dr.target(r.a, r.st).label, '17');
  r = play('halveit', {}, [...rep([T(15)], 3), ...rep([T(16)], 3), ...rep([DB], 3), ...rep([T(17)], 3), ...rep([T(18)], 3), ...rep([T(20)], 3), ...rep([T(19)], 3), ...rep([T(20)], 3), ...rep([DB], 3)]);
  assert.ok(Dr.done(r.a, r.st)); assert.equal(sc(r).value, 1465, '40 + 135 + 144 + 150 + 153 + 162 + 180 + 171 + 180 + 150');
});

test('013 AS-11: 420 takes hits off; lower is better; best −990', () => {
  let r = play('d420', {}, [Dd(1), Dd(1), M]);
  assert.equal(r.st.pts, 416); assert.equal(Dr.target(r.a, r.st).label, 'D2');
  r = play('d420', {}, [...Array.from({ length: 20 }, (_, i) => rep([Dd(i + 1)], 3)).flat(), DB, DB, DB]);
  assert.ok(Dr.done(r.a, r.st)); assert.equal(sc(r).value, -990); assert.equal(sc(r).better, 'lower');
  assert.match(sc(r).text, /^\u2212990 left/);
  assert.deepEqual(Dr.doubleDarts(r.a).slice(0, 2), [{ target: 'D1', hit: true }, { target: 'D1', hit: true }]);
  assert.equal(Dr.doubleDarts(r.a).length, 63);
});

test('013: Highscore totals a set number of visits', () => {
  const r = play('highscore', { visits: 3 }, [T(20), T(20), T(20), DB, SB, S(1), M, M, M]);
  assert.ok(Dr.done(r.a, r.st)); assert.equal(sc(r).value, 256); assert.equal(sc(r).detail.avg3, 85.33);
  assert.equal(Dr.variantKey(r.a), '3');
});

test('013 AS-12: A1 marks need two singles; five marks close; a perfect run is 5 rounds', () => {
  let r = play('a1', {}, [S(20), S(20), T(20)]);
  assert.equal(r.st.marks[20], 1); assert.equal(Dr.target(r.a, r.st).label, 'S19');
  r = play('a1', {}, [S(20), T(20), Dd(20)]);
  assert.equal(r.st.marks[20], 0);
  const pass = [20, 19, 18, 17, 16, 15, 14, 13].flatMap(n => [S(n), S(n), M]);
  r = play('a1', {}, rep(pass, 5));
  assert.ok(Dr.done(r.a, r.st)); assert.equal(sc(r).value, 5); assert.equal(sc(r).better, 'lower'); assert.equal(r.st.darts, 120);
  // a target closed early leaves the list: after 5 passes with 20 always marked and 19 never, 20 is closed
  const miss19 = [20, 19, 18, 17, 16, 15, 14, 13].flatMap(n => n === 19 ? [M, M, M] : [S(n), S(n), S(n)]);
  r = play('a1', {}, rep(miss19, 5));
  assert.deepEqual(r.st.open, [19]); assert.equal(r.st.rounds, 6);
  r = play('a1', { bull: true }, []);
  assert.equal(r.st.open.length, 9); assert.equal(Dr.variantLabel('a1', Dr.variantKey(r.a)), '20 to 13 and the bull');
});

test('013 AS-13: Round the World Scoring counts 1, 2, 3; maximum 180', () => {
  let r = play('rtw', {}, [S(1), Dd(1), T(1)]);
  assert.equal(r.st.pts, 6); assert.equal(Dr.target(r.a, r.st).label, '2');
  r = play('rtw', {}, Array.from({ length: 20 }, (_, i) => rep([T(i + 1)], 3)).flat());
  assert.ok(Dr.done(r.a, r.st)); assert.equal(sc(r).value, 180);
});

test('013 AS-14 and FR-005: four picker groups hold every drill once; Catch 40 doubles count as in 121', () => {
  assert.deepEqual(Dr.GROUPS.map(g => g.name), ['Scoring', 'Doubles', 'Checkouts', 'All round']);
  const ids = Dr.GROUPS.flatMap(g => g.ids);
  assert.equal(ids.length, 15); assert.equal(new Set(ids).size, 15);
  assert.deepEqual(Dr.DRILLS.map(d => d.id), ids);
  const r = play('catch40', {}, [T(15), Dd(8)]);
  assert.deepEqual(Dr.doubleDarts(r.a), [{ target: 'D8', hit: true }]);
  // every new drill summarizes and undoes like the others
  for (const id of ['catch40', 'jdc', 'shanghai', 'halveit', 'd420', 'highscore', 'a1', 'rtw']) {
    const x = play(id, {}, [S(20), S(19)]);
    Dr.undo(x.a); assert.equal(x.a.events.length, 1);
    assert.ok(Dr.summarize(x.a).text, id);
  }
});

// ---------- Spec 014: Number scoring ----------
test('014 AS-10: Number scoring marks S1, D2, T3; bull 1 and 2; first and second 50', () => {
  let r = play('numscore', { target: '20', n: 30 }, [S(20), Dd(20), T(20), ...rep([M], 27)]);
  assert.ok(Dr.done(r.a, r.st)); assert.equal(sc(r).value, 6); assert.equal(sc(r).detail.hits, 3); assert.equal(sc(r).detail.first, null);
  r = play('numscore', { target: 'Bull', n: 30 }, [SB, DB, S(20), ...rep([M], 27)]);
  assert.equal(sc(r).value, 3);
  r = play('numscore', { target: '19', n: 100 }, [...rep([T(19)], 50), ...rep([S(19)], 50)]);
  assert.equal(sc(r).value, 200); assert.equal(sc(r).detail.first, 150); assert.equal(sc(r).detail.second, 50);
  assert.equal(Dr.variantKey(r.a), '19:100'); assert.equal(Dr.variantLabel('numscore', '19:100'), '19, 100 darts');
  assert.ok(Dr.GROUPS[0].ids.includes('numscore'));
});
