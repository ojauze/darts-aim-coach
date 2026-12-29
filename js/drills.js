// Training drill rules (spec 004). Pure: no screen code; runs in the page and under Node for tests.
//
// An attempt is event-sourced like an X01 match (001): { id, game: 'drill', drillId, opts, playerIds, events }.
// Each event is one dart, { ring, n } from the keypad, plus { x, y } in mm when it was tapped on the board.
// replay(attempt) rebuilds the state; add() validates and appends a dart; undo() pops the last one.
//
// Every drill has the same shape:
//   init(opts) -> state, step(state, dart, opts) mutates the state, done(state),
//   target(state, opts) -> { label, regions: [{ ring, n }] } (what to highlight, FR-002),
//   progress(state, opts) -> one line of text, score(state, opts) -> { value, better, text, detail, failed? }.

var Drills = (function () {
  var X = typeof X01 !== 'undefined' ? X01 : require('./x01.js');
  var Dn = typeof Darts !== 'undefined' ? Darts : require('../engine.js');

  var RINGS = { S: 1, D: 1, T: 1, SB: 1, DB: 1, M: 1 };
  function validDart(d) {
    if (!d || !RINGS[d.ring]) return false;
    if (d.ring === 'S' || d.ring === 'D' || d.ring === 'T') return Number.isInteger(d.n) && d.n >= 1 && d.n <= 20;
    return true;
  }
  var score = X.dartScore;
  var same = function (d, r) { return d.ring === r.ring && (r.ring === 'SB' || r.ring === 'DB' || r.ring === 'M' || d.n === r.n); };
  var hitsAny = function (d, regions) { return regions.some(function (r) { return same(d, r); }); };
  function code(r) { return r.ring === 'DB' ? 'Bull' : r.ring === 'SB' ? '25' : r.ring === 'S' ? 'S' + r.n : r.ring + r.n; }
  function parse(c) {
    if (c === 'Bull') return { ring: 'DB', n: 50 };
    if (c === '25') return { ring: 'SB', n: 25 };
    return { ring: c[0], n: +c.slice(1) };
  }
  var pct = function (h, n) { return n ? Math.round(1000 * h / n) / 10 : 0; };
  var plural = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };

  // Centre of a target region in mm, for target practice's miss direction
  function aimPoint(c) {
    var r = parse(c);
    if (r.ring === 'DB') return { x: 0, y: 0 };
    if (r.ring === 'SB') return { x: 0, y: (Dn.R1 + Dn.R2) / 2 };
    var rad = r.ring === 'T' ? (Dn.R3 + Dn.R4) / 2 : r.ring === 'D' ? (Dn.R5 + Dn.R) / 2 : (Dn.R4 + Dn.R5) / 2;
    var a = Dn.sectorAngle(r.n);
    return { x: rad * Math.cos(a), y: rad * Math.sin(a) };
  }

  // ---------- Around the clock ----------
  // 1, 2 … 20, then the bull. Variants: any segment, doubles only, trebles only. Skip-ahead (any segment only):
  // a double of the target moves 2 on, a treble 3, never past the bull.
  // Style 'three' (004 addition): exactly three darts at each number and the bull, 63 darts; the score is hits.
  var atc = {
    id: 'atc', name: 'Around the clock',
    summary: 'Hit 1 to 20 in order, then the bull. Score: fewest darts, or hits with 3 darts per number.',
    defaults: { variant: 'any', skip: false, style: 'fewest' },
    init: function (o) { return o.style === 'three' ? { idx: 0, darts: 0, inRound: 0, hits: 0, per: [] } : { idx: 0, darts: 0 }; },
    regions: function (idx, o) {
      if (idx >= 20) return o.variant === 'D' ? [{ ring: 'DB', n: 50 }] : [{ ring: 'SB', n: 25 }, { ring: 'DB', n: 50 }];
      var n = idx + 1;
      if (o.variant === 'D') return [{ ring: 'D', n: n }];
      if (o.variant === 'T') return [{ ring: 'T', n: n }];
      return [{ ring: 'S', n: n }, { ring: 'D', n: n }, { ring: 'T', n: n }];
    },
    step: function (st, d, o) {
      st.darts++;
      if (o.style === 'three') {
        if (hitsAny(d, atc.regions(st.idx, o))) { st.hits++; st.per[st.idx] = (st.per[st.idx] || 0) + 1; }
        if (++st.inRound === 3) { st.inRound = 0; if (st.per[st.idx] === undefined) st.per[st.idx] = 0; st.idx++; }
        return;
      }
      if (!hitsAny(d, atc.regions(st.idx, o))) return;
      if (st.idx >= 20) { st.idx = 21; return; }
      var jump = o.skip && o.variant === 'any' ? (d.ring === 'D' ? 2 : d.ring === 'T' ? 3 : 1) : 1;
      st.idx = Math.min(20, st.idx + jump);
    },
    done: function (st) { return st.idx > 20; },
    target: function (st, o) {
      var idx = Math.min(st.idx, 20), regions = atc.regions(idx, o);
      var label = idx >= 20 ? 'Bull' : (o.variant === 'any' ? '' : o.variant) + (idx + 1);
      return { label: label, regions: regions };
    },
    progress: function (st, o) {
      var where = st.idx >= 20 ? 'Last: the bull' : 'Number ' + (st.idx + 1) + ' of 20, then the bull';
      if (o.style === 'three') return where + ' · dart ' + Math.min(st.inRound + 1, 3) + ' of 3 · ' + plural(st.hits, 'hit');
      return where + ' · ' + plural(st.darts, 'dart');
    },
    score: function (st, o) {
      if (o.style === 'three') {
        return { value: st.hits, better: 'higher', text: st.hits + ' of ' + st.darts + ' · ' + pct(st.hits, st.darts) + '%', detail: { hits: st.hits, darts: st.darts, per: st.per.slice() } };
      }
      return { value: st.darts, better: 'lower', text: plural(st.darts, 'dart'), detail: {} };
    },
  };

  // ---------- Bob's 27 ----------
  // Start on 27. Round k (1–20): three darts at Dk, each hit +2k; no hit −2k. Round 21: the bull, ±50.
  // Ends early at 0 or below (a failure). opts.from = { round, pts } starts part-way (tests, practice).
  var bobs27 = {
    id: 'bobs27', name: "Bob's 27",
    summary: 'Three darts at each double from D1 to D20, then the bull. Hits add, a blank round takes away. Score: points, more is better.',
    defaults: {},
    init: function (o) { var f = o.from || {}; return { round: f.round || 1, pts: f.pts != null ? f.pts : 27, inRound: 0, hits: 0, failed: false, over: false }; },
    worth: function (round) { return round === 21 ? 50 : 2 * round; },
    step: function (st, d) {
      var t = st.round === 21 ? { ring: 'DB' } : { ring: 'D', n: st.round };
      st.inRound++;
      if (same(d, t)) { st.hits++; st.pts += bobs27.worth(st.round); }
      if (st.inRound < 3) return;
      if (!st.hits) st.pts -= bobs27.worth(st.round);
      if (st.pts <= 0) { st.failed = true; st.over = true; return; }
      st.round++; st.inRound = 0; st.hits = 0;
      if (st.round > 21) st.over = true;
    },
    done: function (st) { return st.over; },
    target: function (st) { var r = Math.min(st.round, 21); return r === 21 ? { label: 'Bull', regions: [{ ring: 'DB', n: 50 }] } : { label: 'D' + r, regions: [{ ring: 'D', n: r }] }; },
    progress: function (st) { return 'Round ' + Math.min(st.round, 21) + ' of 21 · ' + st.pts + ' pts · dart ' + Math.min(st.inRound + 1, 3) + ' of 3'; },
    score: function (st) {
      return { value: st.pts, better: 'higher', failed: st.failed, text: (st.pts < 0 ? '\u2212' + -st.pts : st.pts) + ' pts' + (st.failed ? ', bust in round ' + st.round : ''), detail: { round: st.round } };
    },
  };

  // ---------- 121 checkout ----------
  // Up to three visits (9 darts) to check out the target under double-out, busts as in 001. A finish moves the
  // target up 1 (at most 170), a failure down 1 (at least 121). opts.attempts per session (default 10).
  var c121 = {
    id: 'c121', name: '121 checkout',
    summary: 'Nine darts to check out 121. Finish and the target goes up one, fail and it comes down. Score: highest target reached.',
    defaults: { attempts: 10 },
    init: function () { return { target: 121, attempt: 1, rem: 121, visitStart: 121, dartsInAttempt: 0, dartsInVisit: 0, best: 121, successes: 0, results: [] }; },
    next: function (st, ok, o) {
      st.results.push({ target: st.target, ok: ok, darts: st.dartsInAttempt });
      if (ok) st.successes++;
      st.target = ok ? Math.min(170, st.target + 1) : Math.max(121, st.target - 1);
      st.attempt++;
      st.rem = st.visitStart = st.target; st.dartsInAttempt = 0; st.dartsInVisit = 0;
      if (st.attempt <= o.attempts) st.best = Math.max(st.best, st.target);
    },
    step: function (st, d, o) {
      var r = st.rem - score(d);
      st.dartsInAttempt++; st.dartsInVisit++;
      if (r === 0 && X.isFinishingDart(d, 'double')) { c121.next(st, true, o); return; }
      if (r < 2) { // bust: the visit ends and the score goes back to where it started
        st.dartsInAttempt += 3 - st.dartsInVisit;
        st.rem = st.visitStart; st.dartsInVisit = 0;
      } else {
        st.rem = r;
        if (st.dartsInVisit === 3) { st.visitStart = r; st.dartsInVisit = 0; }
      }
      if (st.dartsInAttempt >= 9) c121.next(st, false, o);
    },
    done: function (st, o) { return st.attempt > o.attempts; },
    target: function (st) { return { label: String(st.rem), regions: [] }; },
    progress: function (st, o) {
      return 'Attempt ' + Math.min(st.attempt, o.attempts) + ' of ' + o.attempts + ' · target ' + st.target + ' · ' + plural(9 - st.dartsInAttempt, 'dart') + ' left';
    },
    score: function (st, o) {
      var n = st.results.length;
      return { value: st.best, better: 'higher', text: 'Reached ' + st.best + ' · ' + st.successes + ' of ' + n + ' finished',
        detail: { successes: st.successes, attempts: n, rate: pct(st.successes, n), attemptsPlanned: o.attempts } };
    },
  };

  // ---------- Doubles practice ----------
  // N darts at one double, or at a random double that changes after each hit (seeded, so replays match).
  var DOUBLES = []; for (var k = 1; k <= 20; k++) DOUBLES.push('D' + k); DOUBLES.push('Bull');
  var doubles = {
    id: 'doubles', name: 'Doubles practice',
    summary: 'Throw at one double, or at a random double that changes after each hit. Score: hit rate.',
    defaults: { n: 30, target: 'D16' },
    init: function (o) {
      var st = { darts: 0, hits: 0, per: {}, current: o.target };
      if (o.target === 'random') { st.rand = Dn.rng(o.seed || 1); st.current = doubles.draw(st, null); }
      return st;
    },
    draw: function (st, not) { var c; do { c = DOUBLES[Math.floor(st.rand() * DOUBLES.length)]; } while (c === not); return c; },
    step: function (st, d, o) {
      var c = st.current, p = st.per[c] || (st.per[c] = { darts: 0, hits: 0 });
      st.darts++; p.darts++;
      if (same(d, parse(c))) { st.hits++; p.hits++; if (o.target === 'random') st.current = doubles.draw(st, c); }
    },
    done: function (st, o) { return st.darts >= o.n; },
    target: function (st) { return { label: st.current, regions: [parse(st.current)] }; },
    progress: function (st, o) { return 'Dart ' + Math.min(st.darts + 1, o.n) + ' of ' + o.n + ' · ' + st.hits + ' hit' + (st.hits === 1 ? '' : 's'); },
    score: function (st) {
      var per = {}; Object.keys(st.per).forEach(function (c) { per[c] = { darts: st.per[c].darts, hits: st.per[c].hits }; });
      return { value: pct(st.hits, st.darts), better: 'higher', text: pct(st.hits, st.darts) + '% · ' + st.hits + ' of ' + st.darts, detail: { hits: st.hits, darts: st.darts, per: per } };
    },
  };

  // ---------- Target practice ----------
  // N darts at one target; a hit is the exact region. Tapped darts also give the mean miss and the spread.
  var target = {
    id: 'target', name: 'Target practice',
    summary: 'Throw at one target, such as treble 20 or the bull. Tap where darts land to see which way you miss.',
    defaults: { n: 30, target: 'T20' },
    init: function () { return { darts: 0, hits: 0, pts: [] }; },
    step: function (st, d, o) {
      st.darts++;
      if (same(d, parse(o.target))) st.hits++;
      if (d.x !== undefined) st.pts.push([d.x, d.y]);
    },
    done: function (st, o) { return st.darts >= o.n; },
    target: function (st, o) { return { label: o.target, regions: [parse(o.target)] }; },
    progress: function (st, o) { return 'Dart ' + Math.min(st.darts + 1, o.n) + ' of ' + o.n + ' · ' + st.hits + ' hit' + (st.hits === 1 ? '' : 's'); },
    score: function (st, o) {
      var detail = { hits: st.hits, darts: st.darts, mean: null, clock: null, rms: null, taps: st.pts.length };
      if (st.pts.length) {
        var c = aimPoint(o.target), mx = 0, my = 0, ss = 0;
        st.pts.forEach(function (p) { var dx = p[0] - c.x, dy = p[1] - c.y; mx += dx; my += dy; ss += dx * dx + dy * dy; });
        var n = st.pts.length; mx /= n; my /= n;
        detail.mean = { x: mx, y: my }; detail.rms = Math.sqrt(ss / n);
        var ang = Math.atan2(mx, my); // clockwise from up
        detail.clock = ((Math.round(ang / (Math.PI / 6)) + 11) % 12) + 1;
      }
      return { value: pct(st.hits, st.darts), better: 'higher', text: pct(st.hits, st.darts) + '% · ' + st.hits + ' of ' + st.darts, detail: detail };
    },
  };

  // ---------- Scoring 99 ----------
  var s99 = {
    id: 's99', name: 'Scoring 99',
    summary: '33 visits at treble 20. Score: 3-dart average.',
    defaults: {},
    init: function () { return { darts: 0, pts: 0 }; },
    step: function (st, d) { st.darts++; st.pts += score(d); },
    done: function (st) { return st.darts >= 99; },
    target: function () { return { label: 'T20', regions: [{ ring: 'T', n: 20 }] }; },
    progress: function (st) { return 'Visit ' + Math.min(Math.floor(st.darts / 3) + 1, 33) + ' of 33 · average ' + (st.darts ? (3 * st.pts / st.darts).toFixed(1) : '–'); },
    score: function (st) { var v = st.darts ? Math.round(300 * st.pts / st.darts) / 100 : 0; return { value: v, better: 'higher', text: 'Average ' + v.toFixed(2), detail: { pts: st.pts, darts: st.darts } }; },
  };

  // ---------- Spec 013: more drills ----------
  var SDT = function (d, n) { return (d.ring === 'S' || d.ring === 'D' || d.ring === 'T') && d.n === n; };
  var numRegions = function (n) { return [{ ring: 'S', n: n }, { ring: 'D', n: n }, { ring: 'T', n: n }]; };
  var BULLS = [{ ring: 'SB', n: 25 }, { ring: 'DB', n: 50 }];
  var signed = function (v) { return v < 0 ? '\u2212' + -v : String(v); };
  var dartOf3 = function (st) { return 'dart ' + Math.min(st.inVisit + 1, 3) + ' of 3'; };

  // Catch 40: check out 61 … 100, up to 6 darts each, double-out with busts as in 001 (and as 121 checkout).
  // Finished in 2 darts = 3 pts, in 3 = 2 (99 in 3 = 3, as 99 has no 2-dart finish), in 4–6 = 1, else 0.
  var catch40 = {
    id: 'catch40', name: 'Catch 40',
    summary: 'Check out 61 to 100, six darts for each. Two darts score 3, three darts 2, four to six 1. Score: points, more is better.',
    defaults: {},
    init: function () { return { target: 61, rem: 61, visitStart: 61, dartsInAttempt: 0, dartsInVisit: 0, pts: 0, finished: 0, results: [] }; },
    worth: function (target, darts) { return !darts ? 0 : darts <= 2 ? 3 : darts === 3 ? (target === 99 ? 3 : 2) : 1; },
    next: function (st, darts) {
      var p = catch40.worth(st.target, darts);
      st.results.push({ target: st.target, darts: darts, pts: p });
      st.pts += p; if (darts) st.finished++;
      st.target++; st.rem = st.visitStart = st.target; st.dartsInAttempt = 0; st.dartsInVisit = 0;
    },
    step: function (st, d) {
      var r = st.rem - score(d);
      st.dartsInAttempt++; st.dartsInVisit++;
      if (r === 0 && X.isFinishingDart(d, 'double')) { catch40.next(st, st.dartsInAttempt); return; }
      if (r < 2) { st.dartsInAttempt += 3 - st.dartsInVisit; st.rem = st.visitStart; st.dartsInVisit = 0; }
      else { st.rem = r; if (st.dartsInVisit === 3) { st.visitStart = r; st.dartsInVisit = 0; } }
      if (st.dartsInAttempt >= 6) catch40.next(st, 0);
    },
    done: function (st) { return st.target > 100; },
    target: function (st) { return { label: String(st.rem), regions: [] }; },
    progress: function (st) { return 'Checkout ' + Math.min(st.target - 60, 40) + ' of 40 · ' + st.pts + ' pts · ' + plural(6 - st.dartsInAttempt, 'dart') + ' left'; },
    score: function (st) {
      var n = st.results.length;
      return { value: st.pts, better: 'higher', text: st.pts + ' pts', detail: { finished: st.finished, checkouts: n } };
    },
  };

  // JDC Challenge: part 1 a visit at each of 10–15 (dart value, +100 for S, D and T of the number in one visit);
  // part 2 one dart at each of D1–D20 (50 a hit) and the inner bull (100); part 3 as part 1 on 15–20. 57 darts.
  var JDC_GRADES = [[850, 'Black'], [700, 'Red'], [600, 'Blue'], [450, 'Green'], [300, 'Yellow'], [150, 'Purple'], [0, 'White']];
  var jdc = {
    id: 'jdc', name: 'JDC Challenge',
    summary: 'Shanghai on 10 to 15, one dart at every double and the bull, then Shanghai on 15 to 20. Score: points and a JDC grade.',
    defaults: {},
    DARTS: 57,
    at: function (i) {
      if (i < 18) return { part: 0, n: 10 + Math.floor(i / 3), first: i % 3 === 0, last: i % 3 === 2 };
      if (i < 39) { var k = i - 18; return { part: 1, region: k === 20 ? { ring: 'DB', n: 50 } : { ring: 'D', n: k + 1 } }; }
      return { part: 2, n: 15 + Math.floor((i - 39) / 3), first: (i - 39) % 3 === 0, last: (i - 39) % 3 === 2 };
    },
    grade: function (pts) { for (var g = 0; g < JDC_GRADES.length; g++) if (pts >= JDC_GRADES[g][0]) return JDC_GRADES[g][1]; return 'White'; },
    init: function () { return { i: 0, parts: [0, 0, 0], rings: {}, bonuses: 0, doubles: 0 }; },
    step: function (st, d) {
      var L = jdc.at(st.i);
      if (L.part === 1) {
        if (same(d, L.region)) { st.doubles++; st.parts[1] += L.region.ring === 'DB' ? 100 : 50; }
      } else {
        if (L.first) st.rings = {};
        if (SDT(d, L.n)) { st.parts[L.part] += score(d); st.rings[d.ring] = 1; }
        if (L.last && st.rings.S && st.rings.D && st.rings.T) { st.parts[L.part] += 100; st.bonuses++; }
      }
      st.i++;
    },
    total: function (st) { return st.parts[0] + st.parts[1] + st.parts[2]; },
    done: function (st) { return st.i >= jdc.DARTS; },
    target: function (st) {
      var L = jdc.at(Math.min(st.i, jdc.DARTS - 1));
      if (L.part === 1) return { label: code(L.region), regions: [L.region] };
      return { label: String(L.n), regions: numRegions(L.n) };
    },
    progress: function (st) {
      var L = jdc.at(Math.min(st.i, jdc.DARTS - 1));
      var where = L.part === 1 ? 'Part 2 of 3: doubles, dart ' + (st.i - 17) + ' of 21' : 'Part ' + (L.part + 1) + ' of 3: Shanghai ' + (L.part ? '15 to 20' : '10 to 15') + ', dart ' + ((st.i - (L.part ? 39 : 0)) % 3 + 1) + ' of 3';
      return where + ' · ' + jdc.total(st) + ' pts';
    },
    score: function (st) {
      var t = jdc.total(st), g = jdc.grade(t);
      return { value: t, better: 'higher', text: t + ' pts · ' + g, detail: { grade: g, parts: st.parts.slice(), bonuses: st.bonuses, doubles: st.doubles } };
    },
  };

  // Shanghai (solo): round k is a visit at number k (1–7, 1–10 or 1–20); dart value on k only.
  // A single, a double and a treble of k in one visit is a Shanghai: counted, no bonus (013 decision 3).
  var shanghai = {
    id: 'shanghai', name: 'Shanghai',
    summary: 'A visit at each number in turn; only that number scores. Single, double and treble in one visit is a Shanghai. Score: points.',
    defaults: { to: 20 },
    init: function () { return { round: 1, inVisit: 0, rings: {}, pts: 0, shanghais: 0, darts: 0 }; },
    step: function (st, d) {
      if (SDT(d, st.round)) { st.pts += score(d); st.rings[d.ring] = 1; }
      st.darts++;
      if (++st.inVisit < 3) return;
      if (st.rings.S && st.rings.D && st.rings.T) st.shanghais++;
      st.round++; st.inVisit = 0; st.rings = {};
    },
    done: function (st, o) { return st.round > o.to; },
    target: function (st, o) { var r = Math.min(st.round, o.to); return { label: String(r), regions: numRegions(r) }; },
    progress: function (st, o) { return 'Number ' + Math.min(st.round, o.to) + ' of ' + o.to + ' · ' + dartOf3(st) + ' · ' + st.pts + ' pts'; },
    score: function (st) {
      return { value: st.pts, better: 'higher', text: st.pts + ' pts', detail: { shanghais: st.shanghais } };
    },
  };

  // Halve-It: start on 40; visits at 15, 16, any double, 17, 18, any treble, 19, 20, bull. Darts on the target
  // add their value (the inner bull counts as a double); a visit with none halves the score, rounded down.
  var HALVE = [15, 16, 'D', 17, 18, 'T', 19, 20, 'B'];
  var halveit = {
    id: 'halveit', name: 'Halve-It',
    summary: 'Start on 40. A visit each at 15, 16, any double, 17, 18, any treble, 19, 20 and the bull. A visit with no hit halves your score.',
    defaults: {},
    ROUNDS: HALVE,
    on: function (d, t) {
      if (t === 'D') return d.ring === 'D' || d.ring === 'DB';
      if (t === 'T') return d.ring === 'T';
      if (t === 'B') return d.ring === 'SB' || d.ring === 'DB';
      return SDT(d, t);
    },
    init: function () { return { round: 0, inVisit: 0, hit: false, pts: 40, halvings: 0 }; },
    step: function (st, d) {
      if (halveit.on(d, HALVE[st.round])) { st.pts += score(d); st.hit = true; }
      if (++st.inVisit < 3) return;
      if (!st.hit) { st.pts = Math.floor(st.pts / 2); st.halvings++; }
      st.round++; st.inVisit = 0; st.hit = false;
    },
    done: function (st) { return st.round >= HALVE.length; },
    target: function (st) {
      var t = HALVE[Math.min(st.round, HALVE.length - 1)], rg = [];
      if (t === 'D') { for (var n = 1; n <= 20; n++) rg.push({ ring: 'D', n: n }); rg.push({ ring: 'DB', n: 50 }); return { label: 'Any double', regions: rg }; }
      if (t === 'T') { for (var m = 1; m <= 20; m++) rg.push({ ring: 'T', n: m }); return { label: 'Any treble', regions: rg }; }
      if (t === 'B') return { label: 'Bull', regions: BULLS };
      return { label: String(t), regions: numRegions(t) };
    },
    progress: function (st) { return 'Visit ' + Math.min(st.round + 1, 9) + ' of 9 · ' + dartOf3(st) + ' · ' + st.pts + ' pts'; },
    score: function (st) {
      return { value: st.pts, better: 'higher', text: st.pts + ' pts', detail: { halvings: st.halvings } };
    },
  };

  // 420: start on 420; visits at D1 … D20, then the inner bull. Each hit takes its value off; lower is better.
  var d420 = {
    id: 'd420', name: '420',
    summary: 'Start on 420. A visit at each double from D1 to D20, then the bull; every hit takes its value off. Score: what is left, lower is better.',
    defaults: {},
    region: function (round) { return round >= 21 ? { ring: 'DB', n: 50 } : { ring: 'D', n: round }; },
    init: function () { return { round: 1, inVisit: 0, pts: 420, hits: 0, darts: 0 }; },
    step: function (st, d) {
      if (same(d, d420.region(st.round))) { st.pts -= score(d); st.hits++; }
      st.darts++;
      if (++st.inVisit === 3) { st.round++; st.inVisit = 0; }
    },
    done: function (st) { return st.round > 21; },
    target: function (st) { var r = d420.region(Math.min(st.round, 21)); return { label: code(r), regions: [r] }; },
    progress: function (st) { return 'Visit ' + Math.min(st.round, 21) + ' of 21 · ' + dartOf3(st) + ' · ' + signed(st.pts) + ' left'; },
    score: function (st) { return { value: st.pts, better: 'lower', text: signed(st.pts) + ' left', detail: { hits: st.hits, darts: st.darts } }; },
  };

  // Highscore: a set number of visits aimed anywhere; total points.
  var highscore = {
    id: 'highscore', name: 'Highscore',
    summary: 'Score as much as you can in a set number of visits. Score: total points.',
    defaults: { visits: 10 },
    init: function () { return { darts: 0, pts: 0 }; },
    step: function (st, d) { st.darts++; st.pts += score(d); },
    done: function (st, o) { return st.darts >= 3 * o.visits; },
    target: function () { return { label: 'Score', regions: [] }; },
    progress: function (st, o) { return 'Visit ' + Math.min(Math.floor(st.darts / 3) + 1, o.visits) + ' of ' + o.visits + ' · ' + st.pts + ' pts'; },
    score: function (st) {
      var avg = st.darts ? Math.round(300 * st.pts / st.darts) / 100 : 0;
      return { value: st.pts, better: 'higher', text: st.pts + ' pts', detail: { avg3: avg, darts: st.darts } };
    },
  };

  // A1 drill (George Silberzahn): targets 20 … 13 (and the bull, as an option). A visit at each open target in
  // turn; two singles of the number (any single, 013 decision 5; any bull) is a mark; five marks close a target.
  // Score: passes through the list, lower is better (best 5).
  var a1 = {
    id: 'a1', name: 'A1 drill',
    summary: 'Visits at 20 down to 13 in turn. Two singles in a visit is a mark; five marks close a number. Score: rounds needed, fewer is better.',
    defaults: { bull: false },
    list: function (o) { var l = [20, 19, 18, 17, 16, 15, 14, 13]; if (o.bull) l.push('B'); return l; },
    init: function (o) { var l = a1.list(o), marks = {}; l.forEach(function (t) { marks[t] = 0; }); return { open: l, marks: marks, pos: 0, inVisit: 0, singles: 0, rounds: 1, darts: 0 }; },
    counts: function (d, t) { return t === 'B' ? d.ring === 'SB' || d.ring === 'DB' : d.ring === 'S' && d.n === t; },
    step: function (st, d) {
      var t = st.open[st.pos];
      if (a1.counts(d, t)) st.singles++;
      st.darts++;
      if (++st.inVisit < 3) return;
      if (st.singles >= 2 && ++st.marks[t] === 5) st.open.splice(st.pos, 1); else st.pos++;
      if (st.pos >= st.open.length && st.open.length) { st.pos = 0; st.rounds++; }
      st.inVisit = 0; st.singles = 0;
    },
    done: function (st) { return !st.open.length; },
    target: function (st) {
      var t = st.open[st.pos];
      if (t === undefined) return { label: '', regions: [] };
      return t === 'B' ? { label: 'Bull', regions: BULLS } : { label: 'S' + t, regions: [{ ring: 'S', n: t }] };
    },
    progress: function (st, o) {
      var t = st.open[st.pos], all = a1.list(o).length;
      if (t === undefined) return 'All ' + all + ' closed in ' + plural(st.rounds, 'round');
      return 'Round ' + st.rounds + ' · ' + (t === 'B' ? 'Bull' : t) + ': ' + st.marks[t] + ' of 5 marks · ' + dartOf3(st) + ' · ' + (all - st.open.length) + ' of ' + all + ' closed';
    },
    score: function (st) { return { value: st.rounds, better: 'lower', text: plural(st.rounds, 'round') + ' · ' + plural(st.darts, 'dart'), detail: { rounds: st.rounds, darts: st.darts } }; },
  };

  // Round the World Scoring (Points Around the World): a visit at each of 1–20; single 1, double 2, treble 3.
  var RTW_PTS = { S: 1, D: 2, T: 3 };
  var rtw = {
    id: 'rtw', name: 'Round the World Scoring',
    summary: 'A visit at each number from 1 to 20. A single scores 1, a double 2, a treble 3. Score: points, out of 180.',
    defaults: {},
    init: function () { return { round: 1, inVisit: 0, pts: 0, hits: 0, darts: 0 }; },
    step: function (st, d) {
      if (SDT(d, st.round)) { st.pts += RTW_PTS[d.ring]; st.hits++; }
      st.darts++;
      if (++st.inVisit === 3) { st.round++; st.inVisit = 0; }
    },
    done: function (st) { return st.round > 20; },
    target: function (st) { var r = Math.min(st.round, 20); return { label: String(r), regions: numRegions(r) }; },
    progress: function (st) { return 'Number ' + Math.min(st.round, 20) + ' of 20 · ' + dartOf3(st) + ' · ' + st.pts + ' pts'; },
    score: function (st) { return { value: st.pts, better: 'higher', text: st.pts + ' pts', detail: { hits: st.hits, darts: st.darts, rate: pct(st.hits, st.darts) } }; },
  };

  // Number scoring (spec 014, MDT "Scoring"): N darts at one number (15–20) or the bull.
  // Single 1, double 2, treble 3; at the bull, outer 1 and inner 2. Score: points (max 3N); first and second 50.
  var numscore = {
    id: 'numscore', name: 'Number scoring',
    summary: 'Darts at one number: a single scores 1, a double 2, a treble 3. Score: points, more is better.',
    defaults: { target: '20', n: 100 },
    marks: function (d, t) {
      if (t === 'Bull') return d.ring === 'SB' ? 1 : d.ring === 'DB' ? 2 : 0;
      return SDT(d, +t) ? RTW_PTS[d.ring] : 0;
    },
    init: function () { return { darts: 0, pts: 0, hits: 0, first: 0 }; },
    step: function (st, d, o) {
      var m = numscore.marks(d, String(o.target));
      st.darts++; st.pts += m; if (m) st.hits++;
      if (st.darts <= 50) st.first = st.pts;
    },
    done: function (st, o) { return st.darts >= o.n; },
    target: function (st, o) { var t = String(o.target); return t === 'Bull' ? { label: 'Bull', regions: BULLS } : { label: t, regions: numRegions(+t) }; },
    progress: function (st, o) { return 'Dart ' + Math.min(st.darts + 1, o.n) + ' of ' + o.n + ' · ' + st.pts + ' pts'; },
    score: function (st, o) {
      var detail = { hits: st.hits, darts: st.darts, rate: pct(st.hits, st.darts), first: null, second: null };
      if (o.n >= 100) { detail.first = st.first; detail.second = st.pts - st.first; }
      return { value: st.pts, better: 'higher', text: st.pts + ' pts', detail: detail };
    },
  };

  // FR-003 (013): picker groups; DRILLS follows the same order
  var GROUPS = [
    { name: 'Scoring', ids: ['s99', 'highscore', 'target', 'numscore', 'a1'] },
    { name: 'Doubles', ids: ['doubles', 'bobs27', 'd420'] },
    { name: 'Checkouts', ids: ['c121', 'catch40'] },
    { name: 'All round', ids: ['atc', 'rtw', 'shanghai', 'halveit', 'jdc'] },
  ];
  var ALL = [atc, bobs27, c121, doubles, target, s99, catch40, jdc, shanghai, halveit, d420, highscore, a1, rtw, numscore], BY = {};
  ALL.forEach(function (d) { BY[d.id] = d; });
  var DRILLS = [];
  GROUPS.forEach(function (g) { g.ids.forEach(function (id) { DRILLS.push(BY[id]); }); });

  // ---------- Attempts ----------
  function uid() { return Math.random().toString(36).slice(2, 10); }
  function optsOf(a) { var d = BY[a.drillId]; return Object.assign({}, d.defaults, a.opts); }
  function newAttempt(o) {
    var d = BY[o.drillId]; if (!d) throw new Error('No such drill: ' + o.drillId);
    var opts = Object.assign({}, d.defaults, o.opts);
    if (d.id === 'doubles' && opts.target === 'random' && !opts.seed) opts.seed = 1 + Math.floor(Math.random() * 2147483646);
    return { id: uid(), game: 'drill', drillId: d.id, opts: opts, playerIds: [o.playerId], events: [], status: 'in-progress', createdAt: Date.now() };
  }
  function replay(a) {
    var d = BY[a.drillId], o = optsOf(a), st = d.init(o);
    for (var i = 0; i < a.events.length; i++) d.step(st, a.events[i], o);
    return st;
  }
  function add(a, dart) {
    var d = BY[a.drillId], o = optsOf(a);
    if (!validDart(dart)) return { error: { code: 'bad-dart', message: 'That is not a dart on the board.' } };
    var st = replay(a);
    if (d.done(st, o)) return { error: { code: 'finished', message: 'This drill is finished.' } };
    var ev = { ring: dart.ring, n: dart.n }; if (dart.x !== undefined) { ev.x = dart.x; ev.y = dart.y; }
    d.step(st, ev, o);
    a.events.push(ev);
    a.status = d.done(st, o) ? 'finished' : 'in-progress';
    return { state: st };
  }
  function undo(a) { a.events.pop(); a.status = 'in-progress'; return replay(a); }
  function call(name) { return function (a, st) { return BY[a.drillId][name](st || replay(a), optsOf(a)); }; }
  var scoreOf = call('score');
  // Summary kept on a finished attempt, for history and bests (FR-004)
  function summarize(a, st) {
    var s = scoreOf(a, st);
    return { v: 1, game: 'drill', drillId: a.drillId, variant: variantKey(a), value: s.value, better: s.better, text: s.text, failed: !!s.failed, darts: a.events.length };
  }
  // Attempts are compared within a drill and the options that change the score
  function variantKey(a) {
    var o = optsOf(a);
    switch (a.drillId) {
      case 'atc': return o.style === 'three' ? 'three:' + o.variant : o.variant + (o.skip && o.variant === 'any' ? '+skip' : '');
      case 'c121': return String(o.attempts);
      case 'doubles': return o.target + ':' + o.n;
      case 'target': return o.target + ':' + o.n;
      case 'shanghai': return String(o.to);
      case 'highscore': return String(o.visits);
      case 'a1': return o.bull ? 'bull' : 'nobull';
      case 'numscore': return o.target + ':' + o.n;
      default: return '';
    }
  }
  function variantLabel(drillId, key) {
    if (drillId === 'atc') {
      var three = key.indexOf('three:') === 0, hit = { any: 'any segment', D: 'doubles only', T: 'trebles only', 'any+skip': 'any segment, skip-ahead' }[three ? key.slice(6) : key];
      return hit ? (three ? '3 darts per number, ' : 'Fewest darts, ') + hit : key;
    }
    if (drillId === 'c121') return key + ' attempts';
    if (drillId === 'doubles' || drillId === 'target') { var p = key.split(':'); return (p[0] === 'random' ? 'Random doubles' : p[0]) + ', ' + p[1] + ' darts'; }
    if (drillId === 'shanghai') return '1 to ' + key;
    if (drillId === 'highscore') return key + ' visits';
    if (drillId === 'a1') return key === 'bull' ? '20 to 13 and the bull' : '20 to 13';
    if (drillId === 'numscore') { var q = key.split(':'); return q[0] + ', ' + q[1] + ' darts'; }
    return '';
  }
  function isBetter(a, b, better) { return better === 'lower' ? a < b : a > b; }
  // One player's finished attempts at a drill (and variant, if given), oldest first
  function attemptsOf(matches, playerId, drillId, variant) {
    return matches.filter(function (m) {
      return m.game === 'drill' && m.status === 'finished' && m.drillId === drillId && m.playerIds.indexOf(playerId) >= 0 &&
        m.summary && (variant === undefined || m.summary.variant === variant);
    }).sort(function (a, b) { return (a.finishedAt || a.createdAt) - (b.finishedAt || b.createdAt); });
  }
  // The best finished attempt (a failed Bob's 27 still counts with its score), or null
  function best(list) {
    var b = null;
    list.forEach(function (m) { if (!b || isBetter(m.summary.value, b.summary.value, m.summary.better)) b = m; });
    return b;
  }

  // Spec 008 FR-005: the darts of an attempt aimed at one double or the bull, [{ target: 'D16' | 'Bull', hit }].
  // A dart counts when the drill's target is exactly one double or the bull; in 121 checkout, when the
  // remaining score could be finished with one double (2–40 even, or 50), as in matches (005).
  function doubleDarts(a) {
    var d = BY[a.drillId]; if (!d) return [];
    var o = optsOf(a), st = d.init(o), out = [];
    a.events.forEach(function (ev) {
      var t = null;
      if (d.id === 'c121' || d.id === 'catch40') t = st.rem === 50 ? 'Bull' : st.rem >= 2 && st.rem <= 40 && st.rem % 2 === 0 ? 'D' + st.rem / 2 : null;
      else if (!d.done(st, o)) {
        var rg = d.target(st, o).regions;
        if (rg.length === 1 && (rg[0].ring === 'D' || rg[0].ring === 'DB')) t = rg[0].ring === 'DB' ? 'Bull' : 'D' + rg[0].n;
      }
      if (t) out.push({ target: t, hit: same(ev, parse(t)) });
      d.step(st, ev, o);
    });
    return out;
  }

  return {
    DRILLS: DRILLS, GROUPS: GROUPS, get: function (id) { return BY[id]; }, DOUBLES: DOUBLES, aimPoint: aimPoint, code: code, parse: parse,
    newAttempt: newAttempt, replay: replay, add: add, undo: undo, options: optsOf,
    done: call('done'), target: call('target'), progress: call('progress'), score: scoreOf,
    summarize: summarize, doubleDarts: doubleDarts, variantKey: variantKey, variantLabel: variantLabel, isBetter: isBetter, attemptsOf: attemptsOf, best: best,
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Drills;
