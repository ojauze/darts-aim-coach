// Cricket rules engine (spec 002). Pure: no DOM, no storage. Runs in the page and under Node (tests).
//
// Like X01, a match is its settings plus the darts entered (FR-007: per dart only); scores, marks, turns,
// legs and winners come from replaying them, and Undo drops the last dart.
//   Event: { t: 'dart', dart: { ring, n }, ts }
// Targets, in board order top to bottom: 20, 19 … 15 and the bull; inside the engine they are indexed
// 15→0 … 20→5, bull→6.
var Cricket = (function () {
  'use strict';
  var F = typeof Formats !== 'undefined' ? Formats : require('./formats.js');
  var TARGETS = [15, 16, 17, 18, 19, 20, 25], VARIANTS = ['points', 'nopoints'], LIMITS = [0, 15, 20, 25];

  function zeros(n) { return new Array(n).fill(0); }
  function err(code, message) { return { code: code, message: message }; }
  function validDart(d) {
    if (!d || typeof d !== 'object') return false;
    if (d.ring === 'M') return d.n === 0;
    if (d.ring === 'SB') return d.n === 25;
    if (d.ring === 'DB') return d.n === 50;
    return (d.ring === 'S' || d.ring === 'D' || d.ring === 'T') && Number.isInteger(d.n) && d.n >= 1 && d.n <= 20;
  }
  // FR-001, FR-002
  function targetOf(d) { return d.ring === 'SB' || d.ring === 'DB' ? 6 : (d.ring === 'S' || d.ring === 'D' || d.ring === 'T') && d.n >= 15 ? d.n - 15 : -1; }
  function marksOf(d) {
    if (targetOf(d) < 0) return 0;
    return d.ring === 'T' ? 3 : d.ring === 'D' || d.ring === 'DB' ? 2 : 1;
  }
  function face(t) { return TARGETS[t]; }

  function normalizeSettings(s) {
    s = s || {};
    return {
      variant: VARIANTS.indexOf(s.variant) >= 0 ? s.variant : 'points',
      roundLimit: LIMITS.indexOf(+s.roundLimit) >= 0 ? +s.roundLimit : 0,
      format: F.normalize(s.format),
    };
  }
  function newMatch(o) {
    var ids = (o.playerIds || []).slice(0, 4);
    if (!ids.length) throw new Error('A match needs at least one player');
    var now = o.now || Date.now();
    return {
      id: o.id || now.toString(36) + Math.random().toString(36).slice(2, 7),
      game: 'cricket', createdAt: now, settings: normalizeSettings(o.settings), playerIds: ids,
      events: [], status: 'in-progress', winnerId: null,
    };
  }
  function dartEvent(dart) { return { t: 'dart', dart: { ring: dart.ring, n: dart.n }, ts: Date.now() }; }

  // ---------- Replay ----------
  function init(match) {
    var n = match.playerIds.length;
    var st = F.init({
      settings: match.settings,
      players: match.playerIds.map(function () { return { marks: 0, visits: 0, darts: 0, points: 0, mpr: null }; }),
    }, n);
    startLeg(st);
    return st;
  }
  function startLeg(st) {
    var n = st.n, starter = F.starter(st);
    st.legs.push({
      index: st.legs.length, set: st.setIdx, legInSet: st.legInSet, starter: starter, turn: starter, round: 1,
      marks: st.players.map(function () { return zeros(7); }), points: zeros(n), closedByAll: new Array(7).fill(false),
      visits: [], visit: null, winner: null, draw: false, dartsBy: zeros(n), marksBy: zeros(n), visitsBy: zeros(n),
    });
  }
  function current(st) { return st.legs[st.legs.length - 1]; }
  function isClosed(leg, p, t) { return leg.marks[p][t] >= 3; }
  function allClosed(leg, p) { for (var t = 0; t < 7; t++) if (leg.marks[p][t] < 3) return false; return true; }

  // FR-005, FR-006
  function wins(st, leg, p) {
    if (!allClosed(leg, p)) return false;
    if (st.settings.variant === 'nopoints') return true;
    for (var o = 0; o < st.n; o++) if (o !== p && leg.points[o] > leg.points[p]) return false;
    return true;
  }
  // FR-009: most points, then most marks, else a draw
  function limitResult(st, leg) {
    var best = -1, cand = [];
    for (var p = 0; p < st.n; p++) { if (leg.points[p] > best) { best = leg.points[p]; cand = [p]; } else if (leg.points[p] === best) cand.push(p); }
    if (cand.length > 1) {
      var bm = -1, c2 = [];
      cand.forEach(function (q) { if (leg.marksBy[q] > bm) { bm = leg.marksBy[q]; c2 = [q]; } else if (leg.marksBy[q] === bm) c2.push(q); });
      cand = c2;
    }
    return cand.length === 1 ? { winner: cand[0] } : { draw: true };
  }
  function endLeg(st, leg, result, byLimit) {
    if (result.draw) leg.draw = true; else leg.winner = result.winner;
    var more = F.endLeg(st, leg, result);
    if (byLimit) st.last.limit = true;
    if (more) startLeg(st);
  }
  function endVisit(st, leg, v, won) {
    var p = v.playerIdx, ps = st.players[p];
    leg.visits.push(v); leg.visit = null;
    leg.dartsBy[p] += v.darts.length; leg.marksBy[p] += v.marks; leg.visitsBy[p]++;
    ps.darts += v.darts.length; ps.marks += v.marks; ps.visits++; ps.points += v.points;
    ps.mpr = ps.marks / ps.visits; // FR-011
    if (won) { endLeg(st, leg, { winner: p }); return; }
    leg.turn = (p + 1) % st.n;
    leg.round = Math.floor(leg.visits.length / st.n) + 1;
    var limit = st.settings.roundLimit;
    if (limit && leg.visits.length >= limit * st.n) endLeg(st, leg, limitResult(st, leg), true);
  }
  function stepDart(st, leg, d) {
    if (!validDart(d)) return err('badDart', 'That is not a dart on the board.');
    var p = leg.turn;
    var v = leg.visit || (leg.visit = { playerIdx: p, round: leg.round, darts: [], marks: 0, points: 0 });
    var t = targetOf(d), m = marksOf(d);
    if (t >= 0) {
      var before = leg.marks[p][t], after = before + m; // uncapped: MPR counts every mark (FR-011)
      leg.marks[p][t] = after;
      var extra = Math.max(0, after - 3) - Math.max(0, before - 3);
      var open = false;
      for (var o = 0; o < st.n; o++) if (o !== p && leg.marks[o][t] < 3) open = true;
      if (extra && open && st.settings.variant === 'points') { leg.points[p] += extra * face(t); v.points += extra * face(t); } // FR-004
      v.marks += m;
      var all = true;
      for (var q = 0; q < st.n; q++) if (leg.marks[q][t] < 3) all = false;
      leg.closedByAll[t] = all;
    }
    v.darts.push(d);
    var won = wins(st, leg, p);
    if (won || v.darts.length === 3) endVisit(st, leg, v, won);
    return null;
  }
  function step(st, e) {
    st.last = null;
    if (st.finished) return err('finished', 'The match is over.');
    if (e && e.t === 'dart') return stepDart(st, current(st), e.dart);
    return err('badEvent', 'Cricket is entered dart by dart.');
  }
  function replay(match) {
    var st = init(match);
    for (var k = 0; k < match.events.length; k++) {
      var e = step(st, match.events[k]);
      if (e) throw new Error('Corrupt match event ' + k + ': ' + e.code + ' (' + e.message + ')');
    }
    return st;
  }
  function setStatus(match, st) {
    match.status = st.finished ? 'finished' : 'in-progress';
    match.winnerId = st.finished ? match.playerIds[st.winner] : null;
  }
  function add(match, event) {
    var st = replay(match), e = step(st, event);
    if (e) return { error: e };
    match.events.push(event); setStatus(match, st);
    return { state: st };
  }
  function undo(match) { match.events.pop(); var st = replay(match); setStatus(match, st); return st; }

  // FR-008: / X Ⓧ, with words for screen readers
  function glyph(n) { return n <= 0 ? '' : n === 1 ? '/' : n === 2 ? 'X' : 'Ⓧ'; }
  function marksText(n) { return n <= 0 ? 'no marks' : n >= 3 ? 'closed' : n === 1 ? '1 mark' : '2 marks'; }
  function label(t) { return t === 6 ? 'Bull' : String(TARGETS[t]); }

  return {
    TARGETS: TARGETS, VARIANTS: VARIANTS, LIMITS: LIMITS,
    targetOf: targetOf, marksOf: marksOf, face: face, normalizeSettings: normalizeSettings, newMatch: newMatch, dartEvent: dartEvent,
    replay: replay, add: add, undo: undo, current: current, isClosed: isClosed, allClosed: allClosed,
    glyph: glyph, marksText: marksText, label: label,
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Cricket;
