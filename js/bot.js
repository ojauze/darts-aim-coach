// Dartbot (spec 006). Pure: no screen code; runs in the page, under Node for tests and in tools/calibrate-bot.js.
//
// The bot aims at real targets and each dart lands at aim + ε, ε ~ N(0, Σ), scored with the board geometry
// of the aim coach (000), so wires, misses, busts and missed doubles come out of the same model.
//   skill(shape, sx)        -> Σ = [sxx, sxy, syy]; oval (default): σy = 1.5 σx; round: σy = σx
//   cholesky(S)             -> [l11, l21, l22] with L·Lᵀ = Σ
//   throwDart(aim, L, rand) -> { x, y, ring, n }
//   aimFor(leg state, rule) -> the region the bot aims at (FR-003, standard policy)
//   dartsFor(...)           -> a whole visit, for the game screen
//   simulateLeg(...)        -> a solo leg, for calibration and tests

var Bot = (function () {
  var Dn = typeof Darts !== 'undefined' ? Darts : require('../engine.js');
  var X = typeof X01 !== 'undefined' ? X01 : require('./x01.js');
  var C = typeof Checkout !== 'undefined' ? Checkout : require('./checkout.js');
  var LV = typeof BOT_LEVELS !== 'undefined' ? BOT_LEVELS : (function () { try { return require('./bot-levels.js'); } catch (e) { return null; } })();

  var OVAL = 1.5, LEVELS = []; for (var l = 20; l <= 110; l += 5) LEVELS.push(l);
  function skill(shape, sx) { var sy = shape === 'round' ? sx : OVAL * sx; return [sx * sx, 0, sy * sy]; }
  function cholesky(S) { var l11 = Math.sqrt(S[0]), l21 = S[1] / l11, l22 = Math.sqrt(Math.max(0, S[2] - l21 * l21)); return [l11, l21, l22]; }
  // Two standard normals from Box–Muller
  function normals(rand) {
    var u = 1 - rand(), v = rand(), r = Math.sqrt(-2 * Math.log(u));
    return [r * Math.cos(2 * Math.PI * v), r * Math.sin(2 * Math.PI * v)];
  }
  function throwDart(aim, L, rand) {
    var z = normals(rand), x = aim.x + L[0] * z[0], y = aim.y + L[1] * z[0] + L[2] * z[1];
    var g = Dn.region(x, y);
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, ring: g.ring, n: g.n };
  }

  // Centre of a region (mm): the radial middle of its ring at the sector's angle; singles aim at the
  // larger inner single
  function centre(d) {
    if (d.ring === 'DB') return { x: 0, y: 0 };
    if (d.ring === 'SB') return { x: 0, y: (Dn.R1 + Dn.R2) / 2 };
    var r = d.ring === 'T' ? (Dn.R3 + Dn.R4) / 2 : d.ring === 'D' ? (Dn.R5 + Dn.R) / 2 : (Dn.R2 + Dn.R3) / 2;
    var a = Dn.sectorAngle(d.n);
    return { x: r * Math.cos(a), y: r * Math.sin(a) };
  }
  var T20 = { ring: 'T', n: 20 }, D20 = { ring: 'D', n: 20 };

  // FR-003, standard policy. rem: score left, left: darts left in the visit, inn: checked in yet.
  function aimFor(rem, left, rule, inn) {
    if (!inn) return D20; // double-in: aim at D20 until checked in
    if (rem <= 170) {
      var r = C.route(rule, rem, left);
      if (r) return r[0];
      var a = C.advice(rule, rem, left);
      if (a && a.setup) return a.setup;
    }
    return T20;
  }

  // Seeded randomness (FR-006): each dart has its own generator from (match seed, seat, dart number), so a
  // visit thrown again after Undo lands the same way.
  function mix(a, b) { var h = Math.imul(a ^ (b + 0x9e3779b9), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; }
  function randFor(seed, seat, k) { return Dn.rng(mix(mix(seed >>> 0, seat + 1), k + 1)); }

  // The rest of the current visit for seat p in an X01 state (001), one dart at a time, as X01 would score it.
  // k0: how many darts this seat has thrown in the match before this visit's next dart.
  function dartsFor(st, p, S, seed, k0) {
    var leg = X.current(st), v = leg.visit && leg.visit.playerIdx === p ? leg.visit : null;
    var rem = leg.remaining[p] - (v ? v.scored : 0), left = 3 - (v ? v.darts.length : 0), inn = leg.checkedIn[p];
    var L = cholesky(S), out = [], rule = st.rule;
    for (var i = 0; i < left; i++) {
      var aim = aimFor(rem, left - i, rule, inn), d = throwDart(centre(aim), L, randFor(seed, p, k0 + i));
      d.aim = aim; // shown on screen; X01.dartEvent leaves it out of the saved dart
      out.push(d);
      var val = X.dartScore(d);
      if (!inn) { if (d.ring === 'D' || d.ring === 'DB') inn = true; else val = 0; }
      var after = rem - val;
      if (after < 0 || (after === 1 && rule !== 'straight') || (after === 0 && !X.isFinishingDart(d, rule))) break; // bust
      rem = after;
      if (rem === 0) break;
    }
    return out;
  }

  // A solo leg from `start` with the standard policy: { darts, points, finished, visits, checkoutDarts, atDouble }.
  // Same rules as X01: busts score 0 and end the visit; the leg is abandoned at `cap` visits.
  function simulateLeg(S, rand, o) {
    o = o || {};
    var rule = o.rule || 'double', rem = o.start || 501, cap = o.cap || 60, L = cholesky(S);
    var darts = 0, points = 0, visits = 0, atDouble = 0, fin1 = X.oneDartFinishes(rule);
    while (visits < cap) {
      visits++;
      var vs = rem, scored = 0;
      for (var i = 0; i < 3; i++) {
        var cur = vs - scored;
        if (fin1.has(cur)) atDouble++;
        var d = throwDart(centre(aimFor(cur, 3 - i, rule, true)), L, rand), val = X.dartScore(d), after = cur - val;
        darts++;
        if (after < 0 || (after === 1 && rule !== 'straight') || (after === 0 && !X.isFinishingDart(d, rule))) { scored = 0; break; }
        scored += val;
        if (after === 0) { points += scored; return { darts: darts, points: points, finished: true, visits: visits, atDouble: atDouble }; }
      }
      rem = vs - scored; points += scored;
    }
    return { darts: darts, points: points, finished: false, visits: visits, atDouble: atDouble };
  }
  // Average and checkout rate over n legs
  function simulate(S, n, seed, o) {
    var rand = Dn.rng(seed), d = 0, p = 0, fin = 0, atD = 0, aband = 0;
    for (var i = 0; i < n; i++) { var r = simulateLeg(S, rand, o); d += r.darts; p += r.points; atD += r.atDouble; if (r.finished) fin++; else aband++; }
    return { avg: 3 * p / d, checkoutPct: atD ? fin / atD : 0, abandoned: aband / n, dartsPerLeg: d / n };
  }

  // FR-002: the sideways spread σx for a level, from the calibrated table, interpolated between entries
  function sigmaForLevel(shape, level) {
    var t = LV && LV[shape === 'round' ? 'round' : 'oval'];
    if (!t) throw new Error('Bot levels are missing: run tools/calibrate-bot.js');
    if (level <= t[0][0]) return t[0][1];
    for (var i = 1; i < t.length; i++) if (level <= t[i][0]) { var a = t[i - 1], b = t[i], f = (level - a[0]) / (b[0] - a[0]); return a[1] + f * (b[1] - a[1]); }
    return t[t.length - 1][1];
  }
  // FR-007, reverse: the level whose spread matches an average (nearest step of 5, 20–110)
  function levelForAverage(avg) { return Math.max(20, Math.min(110, Math.round(avg / 5) * 5)); }
  // FR-007 "Match my level": a general fit's Σ as it is; a simple fit's σ as a round spread (AS-5);
  // otherwise the recent 3-dart average through the level table (oval). null without any data.
  function skillForPlayer(o) {
    if (o.gfit && o.gfit.S) return { S: o.gfit.S.slice(), source: 'general fit' };
    if (o.fit && o.fit.sigma) return { S: [o.fit.sigma * o.fit.sigma, 0, o.fit.sigma * o.fit.sigma], source: 'simple fit' };
    if (o.recentAvg) { var lv = levelForAverage(o.recentAvg); return { S: skill('oval', sigmaForLevel('oval', lv)), source: 'average', level: lv }; }
    return null;
  }

  return {
    OVAL: OVAL, LEVELS: LEVELS, skill: skill, cholesky: cholesky, throwDart: throwDart, centre: centre, aimFor: aimFor,
    randFor: randFor, dartsFor: dartsFor, simulateLeg: simulateLeg, simulate: simulate,
    sigmaForLevel: sigmaForLevel, levelForAverage: levelForAverage, skillForPlayer: skillForPlayer, levels: function () { return LV; },
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Bot;
