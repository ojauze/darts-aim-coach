// Coach (spec 011): tips from the player's recent games. Pure: no DOM, no storage.
// Every rule has a data threshold and a test (normal approximation, |z| >= 1.96); see the spec for the formulas
// and their sources (Agresti 2013 for proportions, Welch 1947 for unequal variances).
// Classic script: defines `Coach` in the page, and module.exports under Node (tests).
var Coach = (function () {
  'use strict';
  var X = typeof X01 !== 'undefined' ? X01 : require('./x01.js');
  var ST = typeof Stats !== 'undefined' ? Stats : require('./stats.js');

  var DAY = 864e5, WINDOW = 90 * DAY, Z = 1.96, MIN = 60e3;
  var SCORING = 171; // remaining score at or above which a dart or visit counts as scoring, not finishing

  function lastTs(m) { var e = m.events && m.events[m.events.length - 1]; return (e && e.ts) || m.finishedAt || m.createdAt || 0; }
  function pct(x) { return Math.round(100 * x) + '%'; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function median(a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; }
  function mean(a) { return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : 0; }
  function variance(a) { var m = mean(a); return a.length > 1 ? a.reduce(function (s, x) { return s + (x - m) * (x - m); }, 0) / (a.length - 1) : 0; }
  // Two proportions, pooled standard error (Agresti 2013, §3.1)
  function z2(h1, n1, h2, n2) {
    var p = (h1 + h2) / (n1 + n2), se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
    return se ? (h1 / n1 - h2 / n2) / se : 0;
  }
  // Standard normal quantile (Abramowitz & Stegun 26.2.23, error under 4.5e-4), for p in (0, 0.5]
  function zUpper(p) { var t = Math.sqrt(-2 * Math.log(p)); return t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t * t * t); }
  // Welch: difference of two means with unequal variances
  function zWelch(a, b) { var se = Math.sqrt(variance(a) / a.length + variance(b) / b.length); return se ? (mean(a) - mean(b)) / se : 0; }

  // ---------- Data: the player's recent matches, replayed once ----------
  function collect(matches, pid, now) {
    var from = now - WINDOW, x01 = [], drills = [];
    matches.forEach(function (m) {
      if (m.status !== 'finished' || m.playerIds.indexOf(pid) < 0 || lastTs(m) < from) return;
      if (m.game === 'drill') { drills.push(m); return; }
      if ((m.game || 'x01') !== 'x01') return;
      var st; try { st = X.replay(m); } catch (e) { return; }
      x01.push({ m: m, st: st, i: m.playerIds.indexOf(pid) });
    });
    return { x01: x01, drills: drills, recent: matches.filter(function (m) { return lastTs(m) >= from; }) };
  }
  function eachVisit(g, fn) { g.st.legs.forEach(function (leg) { if (!leg.abandoned) leg.visits.forEach(function (v) { if (v.playerIdx === g.i) fn(v); }); }); }

  // ---------- R1 Miss direction at 20 ----------
  function r1(d) {
    var L = 0, R = 0, C = 0, darts = 0;
    d.x01.forEach(function (g) {
      eachVisit(g, function (v) {
        if (!v.darts) return;
        var rem = v.startScore, inn = v.checkedInBefore !== false;
        v.darts.forEach(function (dart) {
          var val = X.dartScore(dart);
          if (rem >= SCORING) {
            darts++;
            if (dart.n === 5 && dart.ring !== 'M') L++; else if (dart.n === 1 && dart.ring !== 'M') R++; else if (dart.n === 20 && dart.ring !== 'M') C++;
          }
          if (!inn) { if (dart.ring === 'D' || dart.ring === 'DB') inn = true; else val = 0; }
          rem -= val;
        });
      });
    });
    var rule = { id: 'r1', name: 'Miss direction at 20', L: L, R: R, C: C };
    if (!darts) return Object.assign(rule, { state: 'need', need: 'Needs per-dart or board entry while scoring.' });
    if (L + R < 30) return Object.assign(rule, { state: 'need', need: (L + R) + ' of 30 darts in 5 and 1 so far.' });
    var z = (L - R) / Math.sqrt(L + R), big = Math.max(L, R), small = Math.min(L, R);
    rule.z = z;
    if (Math.abs(z) < Z || big < 1.5 * small) return Object.assign(rule, { state: 'clear', need: 'Misses to 5 (' + L + ') and 1 (' + R + ') are balanced.' });
    var left = L > R;
    return Object.assign(rule, { state: 'tip', card: {
      id: 'r1', z: Math.abs(z),
      title: 'You miss 20 to the ' + (left ? 'left' : 'right'),
      finding: 'While scoring, ' + plural(L, 'dart') + ' landed in 5 and ' + plural(R, 'dart') + ' in 1' + (C ? ', next to ' + C + ' in 20' : '') + '.',
      why: 'A steady drift to one side is a throwing habit, not bad luck: on the ' + (left ? '5 side every miss scores 5' : '1 side every miss scores 1') + '.',
      basis: 'From ' + plural(darts, 'scoring dart') + ' entered per dart.',
      action: { label: 'Target practice at T20', drillId: 'target', opts: { target: 'T20' } },
    } });
  }

  // ---------- R2 Low scoring visits ----------
  function r2(d) {
    var totals = [];
    d.x01.forEach(function (g) {
      if (g.m.settings.checkIn === 'double') return;
      eachVisit(g, function (v) { if (v.dartsUsed === 3 && v.startScore >= SCORING && !v.bust) totals.push(v.total); });
    });
    var n = totals.length, rule = { id: 'r2', name: 'Low scoring visits', n: n };
    if (n < 30) return Object.assign(rule, { state: 'need', need: n + ' of 30 scoring visits so far.' });
    var low = totals.filter(function (t) { return t < 41; }), rest = totals.filter(function (t) { return t >= 41; });
    var p = low.length / n, gain = (median(rest) - mean(low)) * p / 2, z = (p - 0.10) / Math.sqrt(0.10 * 0.90 / n);
    Object.assign(rule, { z: z, p: p, gain: gain, low: low.length });
    if (z < Z || gain < 2) return Object.assign(rule, { state: 'clear', need: pct(p) + ' of scoring visits are under 41.' });
    return Object.assign(rule, { state: 'tip', card: {
      id: 'r2', z: z,
      title: 'Low visits cost you the most',
      finding: low.length + ' of your ' + n + ' scoring visits (' + pct(p) + ') were under 41.',
      why: 'If half of them had been a typical visit for you (' + Math.round(median(rest)) + '), your 3-dart average would be about ' + gain.toFixed(1) + ' points higher.',
      basis: 'From ' + plural(n, 'scoring visit') + ' of 3 darts, started at 171 or more.',
      action: { label: 'Scoring 99', drillId: 's99', opts: {} },
    } });
  }

  // ---------- R3 Weak double, R4 Doubles under pressure ----------
  function r3(d, pid) {
    var b = ST.doublesBreakdown(d.recent, pid, { source: 'all' });
    var rows = b.rows.filter(function (r) { return r.attempts >= 15; }).sort(function (x, y) { return y.pct - x.pct; });
    var rule = { id: 'r3', name: 'Weak double' };
    if (rows.length < 2) return Object.assign(rule, { state: 'need', need: 'Needs 15 darts at two different doubles (' + rows.length + ' so far).' });
    // Each double against all the others pooled; picking the worst of k doubles needs a Bonferroni threshold (5% / k)
    var H = rows.reduce(function (s, r) { return s + r.hits; }, 0), N = rows.reduce(function (s, r) { return s + r.attempts; }, 0);
    var scored = rows.map(function (r) { return { r: r, z: z2(H - r.hits, N - r.attempts, r.hits, r.attempts), rest: (H - r.hits) / (N - r.attempts) }; })
      .sort(function (a, b) { return b.z - a.z; });
    var w = scored[0], best = rows[0], worst = w.r, z = w.z, need = zUpper(0.025 / rows.length);
    Object.assign(rule, { z: z, best: best.target, worst: worst.target, threshold: need });
    if (z < need || w.rest - worst.pct < 0.10) return Object.assign(rule, { state: 'clear', need: 'No double is clearly weaker than your others (' + rows.length + ' compared).' });
    var f = function (r) { return r.target + ': ' + pct(r.pct) + ' (' + r.hits + ' of ' + r.attempts + ')'; };
    var darts = N;
    return Object.assign(rule, { state: 'tip', card: {
      id: 'r3', z: z,
      title: worst.target + ' is your weak double',
      finding: f(worst) + ', against ' + pct(w.rest) + ' on your other doubles' + (best !== worst ? ' (best ' + f(best) + ')' : '') + '.',
      why: 'When you have the choice, set up ' + best.target + ' rather than ' + worst.target + ', and practise ' + worst.target + ' until it catches up.',
      basis: 'From ' + plural(darts, 'dart') + ' at doubles in matches and drills.',
      action: { label: 'Doubles practice at ' + worst.target, drillId: 'doubles', opts: { target: worst.target } },
    } });
  }
  function r4(d, pid) {
    var sum = function (src) { return ST.doublesBreakdown(d.recent, pid, { source: src }).rows.reduce(function (a, r) { a.n += r.attempts; a.h += r.hits; return a; }, { n: 0, h: 0 }); };
    var m = sum('matches'), t = sum('training'), rule = { id: 'r4', name: 'Doubles under pressure' };
    if (m.n < 30 || t.n < 30) return Object.assign(rule, { state: 'need', need: 'Needs 30 darts at doubles in matches (' + m.n + ') and in drills (' + t.n + ').' });
    var z = z2(m.h, m.n, t.h, t.n);
    rule.z = z;
    if (z > -Z) return Object.assign(rule, { state: 'clear', need: 'Doubles: ' + pct(m.h / m.n) + ' in matches, ' + pct(t.h / t.n) + ' in drills.' });
    return Object.assign(rule, { state: 'tip', card: {
      id: 'r4', z: -z,
      title: 'Your doubles drop in matches',
      finding: 'You hit ' + pct(t.h / t.n) + ' of doubles in drills (' + t.h + ' of ' + t.n + ') but ' + pct(m.h / m.n) + ' in matches (' + m.h + ' of ' + m.n + ').',
      why: 'The skill is there; the pressure of a leg is not. Practise doubles with something at stake: Bob\'s 27 punishes a blank round, or play legs against the Dartbot.',
      basis: 'From ' + plural(m.n + t.n, 'dart') + ' at doubles.',
      action: { label: "Bob's 27", drillId: 'bobs27', opts: {} },
    } });
  }

  // ---------- R5 Session timing ----------
  function r5(d) {
    var list = d.x01.map(function (g) {
      var ps = g.st.players[g.i];
      return { start: g.m.createdAt, end: lastTs(g.m), avg: ps.darts ? 3 * ps.points / ps.darts : null };
    }).filter(function (x) { return x.avg !== null; }).sort(function (a, b) { return a.start - b.start; });
    var early = [], late = [], first = [], later = [], sStart = null, prevEnd = -Infinity;
    list.forEach(function (x) {
      var isFirst = x.start - prevEnd > 30 * MIN;
      if (isFirst) sStart = x.start;
      (x.start - sStart >= 30 * MIN ? late : early).push(x.avg);
      (isFirst ? first : later).push(x.avg);
      prevEnd = Math.max(x.end, x.start);
    });
    var rule = { id: 'r5', name: 'Session timing' };
    var fade = late.length >= 5 && early.length >= 5 ? { z: zWelch(late, early), a: mean(late), b: mean(early) } : null;
    var warm = first.length >= 5 && later.length >= 5 ? { z: zWelch(first, later), a: mean(first), b: mean(later) } : null;
    if (!fade && !warm) return Object.assign(rule, { state: 'need', need: 'Needs 5 matches in each part of your sessions (' + late.length + ' after 30 minutes, ' + first.length + ' first matches, ' + later.length + ' later ones).' });
    var ok = function (x) { return x && x.z <= -Z && x.b - x.a >= 4; };
    var pick = ok(fade) && ok(warm) ? (fade.z <= warm.z ? 'fade' : 'warm') : ok(fade) ? 'fade' : ok(warm) ? 'warm' : null;
    rule.z = Math.min(fade ? fade.z : 0, warm ? warm.z : 0);
    if (!pick) return Object.assign(rule, { state: 'clear', need: 'Your average holds steady through a session.' });
    var x = pick === 'fade' ? fade : warm, n = list.length;
    return Object.assign(rule, { state: 'tip', card: pick === 'fade' ? {
      id: 'r5', z: -x.z,
      title: 'You fade after 30 minutes',
      finding: 'Matches started 30 minutes or more into a session average ' + x.a.toFixed(1) + ', against ' + x.b.toFixed(1) + ' before.',
      why: 'Tiredness or lost focus shows in the scores. Take a short break after half an hour, or keep sessions shorter.',
      basis: 'From ' + plural(n, 'match') + '; a session ends after a 30-minute pause.',
      action: null,
    } : {
      id: 'r5', z: -x.z,
      title: 'You start slowly',
      finding: 'Your first match of a session averages ' + x.a.toFixed(1) + ', against ' + x.b.toFixed(1) + ' for the later ones.',
      why: 'Warm up before the first match: a few minutes of Scoring 99 or a round of Around the clock.',
      basis: 'From ' + plural(n, 'match') + '; a session ends after a 30-minute pause.',
      action: { label: 'Scoring 99', drillId: 's99', opts: {} },
    } });
  }

  // ---------- All rules, strongest tips first (FR-002) ----------
  function analyze(matches, pid, opts) {
    var now = (opts && opts.now) || Date.now(), d = collect(matches || [], pid, now);
    var rules = [r1(d), r2(d), r3(d, pid), r4(d, pid), r5(d)];
    var cards = rules.filter(function (r) { return r.state === 'tip'; }).map(function (r) { return r.card; })
      .sort(function (a, b) { return b.z - a.z; }).slice(0, 3);
    return { cards: cards, rules: rules, matches: d.x01.length, drills: d.drills.length };
  }

  return { analyze: analyze, z2: z2, zWelch: zWelch, zUpper: zUpper, median: median, WINDOW: WINDOW };
})();
if (typeof module !== 'undefined') module.exports = Coach;
