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

  var DRILLS = [atc, bobs27, c121, doubles, target, s99], BY = {};
  DRILLS.forEach(function (d) { BY[d.id] = d; });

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
      if (d.id === 'c121') t = st.rem === 50 ? 'Bull' : st.rem >= 2 && st.rem <= 40 && st.rem % 2 === 0 ? 'D' + st.rem / 2 : null;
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
    DRILLS: DRILLS, get: function (id) { return BY[id]; }, DOUBLES: DOUBLES, aimPoint: aimPoint, code: code, parse: parse,
    newAttempt: newAttempt, replay: replay, add: add, undo: undo, options: optsOf,
    done: call('done'), target: call('target'), progress: call('progress'), score: scoreOf,
    summarize: summarize, doubleDarts: doubleDarts, variantKey: variantKey, variantLabel: variantLabel, isBetter: isBetter, attemptsOf: attemptsOf, best: best,
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Drills;
