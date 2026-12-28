// X01 rules engine (spec 001). Pure: no DOM, no storage. Runs in the page and under Node (tests).
//
// A match is its settings plus an ordered list of events; everything else (scores, turns, legs,
// winners, stats) is derived by replaying the events. Undo is "drop the last event and replay".
//   Event: { t: 'dart', dart: { ring, n, x?, y? }, ts }                    per-dart entry
//          { t: 'visit', total, dartsUsed?, dartsAtDouble?, ts }            visit-total entry
var X01 = (function () {
  'use strict';
  var RULES = ['double', 'master', 'straight'];
  var START_SCORES = [101, 201, 301, 501, 701, 1001];

  // ---------- Darts ----------
  function dartScore(d) {
    switch (d.ring) {
      case 'S': return d.n; case 'D': return 2 * d.n; case 'T': return 3 * d.n;
      case 'SB': return 25; case 'DB': return 50; default: return 0;
    }
  }
  function isDouble(d) { return d.ring === 'D' || d.ring === 'DB'; }
  // FR-021
  function isFinishingDart(d, rule) {
    if (rule === 'straight') return d.ring !== 'M';
    if (rule === 'master') return d.ring === 'D' || d.ring === 'DB' || d.ring === 'T';
    return isDouble(d);
  }
  function validDart(d) {
    if (!d || typeof d !== 'object') return false;
    if (d.ring === 'M') return d.n === 0;
    if (d.ring === 'SB') return d.n === 25;
    if (d.ring === 'DB') return d.n === 50;
    return (d.ring === 'S' || d.ring === 'D' || d.ring === 'T') && Number.isInteger(d.n) && d.n >= 1 && d.n <= 20;
  }
  var ALL_DARTS = [{ ring: 'M', n: 0 }, { ring: 'SB', n: 25 }, { ring: 'DB', n: 50 }];
  for (var i = 1; i <= 20; i++) ALL_DARTS.push({ ring: 'S', n: i }, { ring: 'D', n: i }, { ring: 'T', n: i });
  var VALUES = Array.from(new Set(ALL_DARTS.map(dartScore))).sort(function (a, b) { return a - b; });

  // ---------- Rules tables (built once, by enumeration rather than typed in) ----------
  // Scores a single finishing dart can check out, per rule
  var FIN1 = {};
  RULES.forEach(function (r) { FIN1[r] = new Set(ALL_DARTS.filter(function (d) { return isFinishingDart(d, r); }).map(dartScore)); });
  // Fewest darts to check out each score 0–501 (Infinity if impossible)
  var MIN_DARTS = {};
  RULES.forEach(function (r) {
    var m = new Array(502).fill(Infinity), lowest = r === 'straight' ? 1 : 2; m[0] = 0;
    for (var s = 1; s <= 501; s++) {
      var best = FIN1[r].has(s) ? 1 : Infinity;
      for (var k = 0; k < VALUES.length; k++) { var left = s - VALUES[k]; if (VALUES[k] > 0 && left >= lowest && m[left] + 1 < best) best = m[left] + 1; }
      m[s] = best;
    }
    MIN_DARTS[r] = m;
  });
  function minDartsToFinish(rule, score) { return score >= 0 && score <= 501 ? MIN_DARTS[rule][score] : Infinity; }
  // Visit totals no three darts can make (FR-011)
  var IMPOSSIBLE_TOTALS = (function () {
    var ok = new Set();
    VALUES.forEach(function (a) { VALUES.forEach(function (b) { VALUES.forEach(function (c) { ok.add(a + b + c); }); }); });
    var out = []; for (var t = 0; t <= 180; t++) if (!ok.has(t)) out.push(t);
    return out;
  })();
  var IMPOSSIBLE_SET = new Set(IMPOSSIBLE_TOTALS);
  function isImpossibleTotal(t) { return !Number.isInteger(t) || t < 0 || t > 180 || IMPOSSIBLE_SET.has(t); }

  // ---------- Settings and match ----------
  function normalizeSettings(s) {
    s = s || {};
    var f = s.format || {};
    var type = f.type === 'legs' || f.type === 'sets' ? f.type : 'leg';
    var clamp = function (v, lo, hi, dflt) { v = Math.round(+v); return v >= lo && v <= hi ? v : dflt; };
    return {
      startScore: START_SCORES.indexOf(+s.startScore) >= 0 ? +s.startScore : 501,
      checkIn: s.checkIn === 'double' ? 'double' : 'straight',
      checkOut: RULES.indexOf(s.checkOut) >= 0 ? s.checkOut : 'double',
      format: { type: type, legs: type === 'leg' ? 1 : clamp(f.legs, 1, 11, 3), sets: type === 'sets' ? clamp(f.sets, 1, 11, 3) : 1 },
    };
  }
  function newMatch(o) {
    var ids = (o.playerIds || []).slice(0, 4);
    if (!ids.length) throw new Error('A match needs at least one player');
    var now = o.now || Date.now();
    return {
      id: o.id || now.toString(36) + Math.random().toString(36).slice(2, 7),
      game: 'x01', createdAt: now, settings: normalizeSettings(o.settings), playerIds: ids,
      events: [], status: 'in-progress', winnerId: null,
    };
  }
  function dartEvent(dart) {
    var e = { t: 'dart', dart: { ring: dart.ring, n: dart.n }, ts: Date.now() };
    if (dart.x !== undefined) { e.dart.x = dart.x; e.dart.y = dart.y; }
    return e;
  }
  function visitEvent(total, answers) {
    var e = { t: 'visit', total: total, ts: Date.now() };
    if (answers && answers.dartsUsed !== undefined) e.dartsUsed = answers.dartsUsed;
    if (answers && answers.dartsAtDouble !== undefined) e.dartsAtDouble = answers.dartsAtDouble;
    return e;
  }

  // ---------- Replay ----------
  function zeros(n) { return new Array(n).fill(0); }
  function err(code, message) { return { code: code, message: message }; }

  function init(match) {
    var s = match.settings, n = match.playerIds.length;
    var st = {
      settings: s, n: n, rule: s.checkOut, legs: [], setIdx: 0, legInSet: 0,
      legsWon: zeros(n), setsWon: zeros(n), legsWonTotal: zeros(n),
      finished: false, winner: null, last: null,
      players: match.playerIds.map(function () {
        return { points: 0, darts: 0, visits: 0, avg: 0, first9Points: 0, first9Darts: 0, first9: 0, highest: 0, checkouts: 0, dartsAtDouble: 0, checkoutPct: null, highestFinish: 0, bestLeg: null };
      }),
    };
    startLeg(st);
    return st;
  }
  // FR-006: the first thrower rotates every leg, and in sets format every set too
  function startLeg(st) {
    var n = st.n, starter = st.settings.format.type === 'sets' ? (st.setIdx + st.legInSet) % n : st.legs.length % n;
    st.legs.push({
      index: st.legs.length, set: st.setIdx, legInSet: st.legInSet, starter: starter, turn: starter,
      remaining: new Array(n).fill(st.settings.startScore), checkedIn: new Array(n).fill(st.settings.checkIn !== 'double'),
      visits: [], visit: null, winner: null, dartsBy: zeros(n), pointsBy: zeros(n),
    });
  }
  function current(st) { return st.legs[st.legs.length - 1]; }

  // Record a finished visit, update stats, pass the turn or end the leg
  function endVisit(st, leg, v) {
    var p = v.playerIdx, ps = st.players[p];
    var earlier = leg.visits.filter(function (x) { return x.playerIdx === p; }).length;
    leg.visits.push(v); leg.visit = null;
    leg.dartsBy[p] += v.dartsUsed; leg.pointsBy[p] += v.total;
    ps.darts += v.dartsUsed; ps.points += v.total; ps.visits++;
    if (earlier < 3) { ps.first9Darts += v.dartsUsed; ps.first9Points += v.total; }
    ps.highest = Math.max(ps.highest, v.total);
    ps.dartsAtDouble += v.dartsAtDouble;
    if (v.checkout) {
      ps.checkouts++; ps.highestFinish = Math.max(ps.highestFinish, v.startScore);
      ps.bestLeg = ps.bestLeg === null ? leg.dartsBy[p] : Math.min(ps.bestLeg, leg.dartsBy[p]);
    }
    ps.avg = ps.darts ? 3 * ps.points / ps.darts : 0;
    ps.first9 = ps.first9Darts ? 3 * ps.first9Points / ps.first9Darts : 0;
    ps.checkoutPct = ps.dartsAtDouble ? ps.checkouts / ps.dartsAtDouble : null;
    if (v.checkout) legWon(st, leg, p);
    else if (leg.visits.length >= VISIT_CAP) abandonLeg(st, leg);
    else leg.turn = (p + 1) % st.n;
  }
  // Spec 006 FR-009: a leg that reaches 60 visits (all players) ends with no winner and is left out of the
  // averages; a new leg starts and the first thrower rotates as usual. The leg's visits are kept for history.
  var VISIT_CAP = 60;
  function abandonLeg(st, leg) {
    leg.abandoned = true; leg.winner = null;
    leg.visits.forEach(function (v) {
      var ps = st.players[v.playerIdx];
      ps.darts -= v.dartsUsed; ps.points -= v.total; ps.visits--; ps.dartsAtDouble -= v.dartsAtDouble;
      ps.avg = ps.darts ? 3 * ps.points / ps.darts : 0;
      ps.checkoutPct = ps.dartsAtDouble ? ps.checkouts / ps.dartsAtDouble : null;
    });
    st.last = { leg: leg.index, abandoned: true };
    startLeg(st);
  }
  function legWon(st, leg, p) {
    var f = st.settings.format;
    leg.winner = p; st.legsWon[p]++; st.legsWonTotal[p]++;
    st.last = { leg: leg.index, legWinner: p };
    var matchOver = false;
    if (st.legsWon[p] >= f.legs) {
      if (f.type === 'sets') {
        st.setsWon[p]++; st.last.setWinner = p;
        if (st.setsWon[p] >= f.sets) matchOver = true;
        else { st.setIdx++; st.legInSet = 0; st.legsWon = zeros(st.n); }
      } else matchOver = true;
    } else st.legInSet++;
    if (matchOver) { st.finished = true; st.winner = p; st.last.matchWinner = p; }
    else startLeg(st);
  }

  function stepDart(st, leg, d) {
    if (!validDart(d)) return err('badDart', 'That is not a dart on the board.');
    var p = leg.turn, rule = st.rule;
    var v = leg.visit || (leg.visit = { playerIdx: p, startScore: leg.remaining[p], darts: [], scored: 0, dartsAtDouble: 0, checkedInBefore: leg.checkedIn[p] });
    var rem = v.startScore - v.scored;
    if (leg.checkedIn[p] && FIN1[rule].has(rem)) v.dartsAtDouble++; // a dart at a double (definitions)
    var val = dartScore(d);
    if (!leg.checkedIn[p]) { if (isDouble(d)) leg.checkedIn[p] = true; else val = 0; } // FR-022
    var left = rem - val;
    v.darts.push(d);
    // FR-020. A bust also undoes a check-in made in the same visit: everything returns to the visit's start.
    var bust = left < 0 || (left === 1 && rule !== 'straight') || (left === 0 && !isFinishingDart(d, rule));
    if (bust) leg.checkedIn[p] = v.checkedInBefore; else v.scored += val;
    if (bust || left === 0 || v.darts.length === 3) {
      if (!bust) leg.remaining[p] = v.startScore - v.scored;
      endVisit(st, leg, { playerIdx: p, startScore: v.startScore, darts: v.darts, total: bust ? 0 : v.scored, bust: bust, dartsUsed: v.darts.length, dartsAtDouble: v.dartsAtDouble, checkout: !bust && left === 0, mode: 'darts', checkedInBefore: v.checkedInBefore });
    }
    return null;
  }

  // What a typed total means here, before any questions are answered (used by the UI and by stepVisit)
  function checkTotal(st, total) {
    if (st.finished) return { error: err('finished', 'The match is over.') };
    var leg = current(st);
    if (leg.visit) return { error: err('visitInProgress', 'Finish this visit dart by dart, or undo its darts first.') };
    var p = leg.turn, rem = leg.remaining[p], rule = st.rule;
    var finishing = total === rem;
    if (finishing && minDartsToFinish(rule, rem) > 3) return { error: err('unfinishable', rem + " can't be finished in three darts.") };
    if (isImpossibleTotal(total)) return { error: err('impossible', Number.isInteger(total) && total >= 0 ? total + " can't be scored with three darts." : 'Type a score from 0 to 180.') };
    var bust = !finishing && (total > rem || (rem - total === 1 && rule !== 'straight'));
    return { finishing: finishing, bust: bust, askDartsAtDouble: rem <= 170, minDarts: finishing ? minDartsToFinish(rule, rem) : 3, needsDouble: finishing && rule !== 'straight', remaining: rem };
  }
  function stepVisit(st, leg, e) {
    var c = checkTotal(st, e.total);
    if (c.error) return c.error;
    var p = leg.turn, dad = 0, used = 3, isInt = function (v, lo, hi) { return Number.isInteger(v) && v >= lo && v <= hi; };
    if (c.finishing) {
      if (!isInt(e.dartsUsed, 1, 3)) return err('needDartsUsed', 'How many darts did the visit take?');
      if (e.dartsUsed < c.minDarts) return err('tooFewDarts', c.remaining + ' needs at least ' + c.minDarts + ' darts.');
      used = e.dartsUsed;
    }
    if (c.askDartsAtDouble) {
      if (!isInt(e.dartsAtDouble, 0, 3)) return err('needDartsAtDouble', 'How many darts were thrown at a double?');
      dad = e.dartsAtDouble;
      if (dad > used) return err('tooManyAtDouble', 'More darts at a double than darts thrown.');
      if (c.needsDouble && dad < 1) return err('finishNeedsDouble', 'A finish needs at least one dart at a double.');
    }
    // Double-in with typed totals: a scoring visit is taken to include the checking-in double
    if (!c.bust && e.total > 0) leg.checkedIn[p] = true;
    if (!c.bust) leg.remaining[p] = c.remaining - e.total;
    endVisit(st, leg, { playerIdx: p, startScore: c.remaining, darts: null, total: c.bust ? 0 : e.total, bust: c.bust, dartsUsed: used, dartsAtDouble: dad, checkout: c.finishing, mode: 'total' });
    return null;
  }

  function step(st, e) {
    st.last = null;
    if (st.finished) return err('finished', 'The match is over.');
    var leg = current(st);
    if (e && e.t === 'dart') return stepDart(st, leg, e.dart);
    if (e && e.t === 'visit') return stepVisit(st, leg, e);
    return err('badEvent', 'Unknown entry.');
  }

  function replay(match) {
    var st = init(match);
    for (var k = 0; k < match.events.length; k++) {
      var e = step(st, match.events[k]);
      if (e) throw new Error('Corrupt match event ' + k + ': ' + e.code + ' (' + e.message + ')');
    }
    return st;
  }
  // Validate and append one entry. Returns { state } or { error: { code, message } }; nothing is recorded on error.
  function add(match, event) {
    var st = replay(match), e = step(st, event);
    if (e) return { error: e };
    match.events.push(event);
    match.status = st.finished ? 'finished' : 'in-progress';
    match.winnerId = st.finished ? match.playerIds[st.winner] : null;
    return { state: st };
  }
  function undo(match) {
    match.events.pop();
    var st = replay(match);
    match.status = st.finished ? 'finished' : 'in-progress';
    match.winnerId = st.finished ? match.playerIds[st.winner] : null;
    return st;
  }

  return {
    START_SCORES: START_SCORES, RULES: RULES, IMPOSSIBLE_TOTALS: IMPOSSIBLE_TOTALS, VISIT_CAP: 60,
    dartScore: dartScore, isFinishingDart: isFinishingDart, isImpossibleTotal: isImpossibleTotal, minDartsToFinish: minDartsToFinish,
    oneDartFinishes: function (rule) { return FIN1[rule]; },
    normalizeSettings: normalizeSettings, newMatch: newMatch, dartEvent: dartEvent, visitEvent: visitEvent,
    replay: replay, add: add, undo: undo, checkTotal: checkTotal, current: current,
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = X01;
