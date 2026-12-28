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
