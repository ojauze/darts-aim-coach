// Stats and history maths (spec 005). Pure: no DOM, no storage. Runs in the page and under Node (tests).
// Every figure comes from replaying a match with js/x01.js, so the 001 definitions apply unchanged:
// a bust adds its darts and 0 points, first 9 is each leg's first three visits, checkout % is
// finishes ÷ darts at a double.
var Stats = (function () {
  'use strict';
  var X = typeof X01 !== 'undefined' ? X01 : require('./x01.js');
  var CR = typeof Cricket !== 'undefined' ? Cricket : require('./cricket.js');
  var VERSION = 1; // bump to make stored summaries recompute (T009)

  function bandOf(total) {
    return total === 180 ? '180' : total >= 140 ? '140+' : total >= 100 ? '100+' : total >= 60 ? '60+' : null;
  }
  // Abandoned legs (006 FR-009) are left out of stats
  function eachVisit(st, fn) { st.legs.forEach(function (leg) { if (!leg.abandoned) leg.visits.forEach(function (v) { fn(v, leg); }); }); }
  function lastTs(match) { var e = match.events[match.events.length - 1]; return e && e.ts || match.createdAt; }

  // ---------- Per-match summary (FR-001) ----------
  function summarize(match, st) {
    if (match.game === 'cricket') return summarizeCricket(match, st);
    st = st || X.replay(match);
    var players = match.playerIds.map(function (id, i) {
      var ps = st.players[i], bands = { '180': 0, '140+': 0, '100+': 0, '60+': 0 };
      eachVisit(st, function (v) { if (v.playerIdx === i) { var b = bandOf(v.total); if (b) bands[b]++; } });
      return {
        playerId: id, darts: ps.darts, points: ps.points,
        avg3: ps.darts ? 3 * ps.points / ps.darts : null,
        first9: { darts: ps.first9Darts, points: ps.first9Points, avg: ps.first9Darts ? 3 * ps.first9Points / ps.first9Darts : null },
        dartsAtDouble: ps.dartsAtDouble, finishes: ps.checkouts,
        checkoutPct: ps.dartsAtDouble ? ps.checkouts / ps.dartsAtDouble : null,
        highestVisit: ps.highest, highestFinish: ps.highestFinish || null, bestLegDarts: ps.bestLeg,
        legsWon: st.legsWonTotal[i], setsWon: st.setsWon[i], bands: bands,
        won: st.finished && st.winner === i,
      };
    });
    return {
      v: VERSION, game: 'x01', finishedAt: lastTs(match), startScore: match.settings.startScore,
      legs: st.legs.filter(function (l) { return l.winner !== null; }).length, winnerId: st.finished ? match.playerIds[st.winner] : null,
      players: players,
    };
  }
  // Spec 002 FR-011, T010: a Cricket match's summary. MPR counts every mark, dead targets included.
  function summarizeCricket(match, st) {
    st = st || CR.replay(match);
    var players = match.playerIds.map(function (id, i) {
      var ps = st.players[i], best = 0;
      st.legs.forEach(function (l) { l.visits.forEach(function (v) { if (v.playerIdx === i && v.marks > best) best = v.marks; }); });
      return {
        playerId: id, darts: ps.darts, visits: ps.visits, marks: ps.marks, points: ps.points,
        mpr: ps.visits ? ps.marks / ps.visits : null, mostMarks: best,
        legsWon: st.legsWonTotal[i], setsWon: st.setsWon[i], won: st.finished && st.winner === i,
      };
    });
    return {
      v: VERSION, game: 'cricket', finishedAt: lastTs(match), variant: match.settings.variant, roundLimit: match.settings.roundLimit,
      legs: st.legs.filter(function (l) { return l.winner !== null; }).length, winnerId: st.finished ? match.playerIds[st.winner] : null,
      players: players,
    };
  }
  // One player's finished Cricket matches, oldest first, with their best MPR and most marks in a visit
  function cricketEntriesFor(matches, playerId) {
    var out = [];
    matches.forEach(function (m) {
      if (m.status !== 'finished' || m.game !== 'cricket' || m.playerIds.indexOf(playerId) < 0) return;
      var sum = summaryOf(m), s = sum && playerSummary(sum, playerId);
      if (s) out.push({ matchId: m.id, date: sum.finishedAt, s: s, match: m, summary: sum, game: 'cricket' });
    });
    return out.sort(function (a, b) { return a.date - b.date; });
  }
  function cricketRecords(entries) {
    var r = { bestMpr: null, mostMarks: null };
    entries.forEach(function (e) {
      if (e.s.mpr !== null && (!r.bestMpr || e.s.mpr > r.bestMpr.value)) r.bestMpr = { value: e.s.mpr, date: e.date, matchId: e.matchId };
      if (e.s.mostMarks && (!r.mostMarks || e.s.mostMarks > r.mostMarks.value)) r.mostMarks = { value: e.s.mostMarks, date: e.date, matchId: e.matchId };
    });
    return r;
  }
  function playerSummary(summary, playerId) {
    return summary && summary.players.filter(function (p) { return p.playerId === playerId; })[0] || null;
  }
  // The stored summary if it is current (T008), else a fresh one; null for a match that cannot be replayed
  function summaryOf(match) {
    if (match.summary && match.summary.v === VERSION) return match.summary;
    try { return summarize(match); } catch (e) { return null; }
  }
  // Only X01 matches have X01 summaries; drill attempts (spec 004) share the store but keep their own
  var isX01 = function (m) { return (m.game || 'x01') === 'x01'; };
  function isStale(match) { return (isX01(match) || match.game === 'cricket') && match.status === 'finished' && !(match.summary && match.summary.v === VERSION); }
  // One player's finished X01 matches as record entries, oldest first
  function entriesFor(matches, playerId) {
    var out = [];
    matches.forEach(function (m) {
      if (m.status !== 'finished' || (m.game || 'x01') !== 'x01' || m.playerIds.indexOf(playerId) < 0) return;
      var sum = summaryOf(m), s = sum && playerSummary(sum, playerId);
      if (s) out.push({ matchId: m.id, date: sum.finishedAt, startScore: sum.startScore, s: s, match: m, summary: sum });
    });
    return out.sort(function (a, b) { return a.date - b.date; });
  }

  // Totals over several of one player's match summaries, darts-weighted (overview figures)
  function aggregate(list) {
    var a = { matches: list.length, darts: 0, points: 0, f9d: 0, f9p: 0, dad: 0, fin: 0, bands: { '180': 0, '140+': 0, '100+': 0, '60+': 0 } };
    list.forEach(function (s) {
      a.darts += s.darts; a.points += s.points; a.f9d += s.first9.darts; a.f9p += s.first9.points;
      a.dad += s.dartsAtDouble; a.fin += s.finishes;
      Object.keys(a.bands).forEach(function (k) { a.bands[k] += s.bands[k]; });
    });
    return {
      matches: a.matches, avg3: a.darts ? 3 * a.points / a.darts : null, first9: a.f9d ? 3 * a.f9p / a.f9d : null,
      checkoutPct: a.dad ? a.fin / a.dad : null, dartsAtDouble: a.dad, finishes: a.fin, bands: a.bands,
    };
  }

  // ---------- Records (FR-022) ----------
  // entries: [{ matchId, date, startScore, s }] where s is one player's summary.
  // Best leg is kept per start score: a 101 leg in 3 darts says nothing about a 501 leg.
  function computeRecords(entries) {
    var r = { highestFinish: null, bestAvg: null, most180s: null, bestLeg: {} };
    var better = function (cur, value, higher) { return cur === null || (higher ? value > cur.value : value < cur.value); };
    entries.slice().sort(function (a, b) { return a.date - b.date; }).forEach(function (e) {
      var s = e.s, at = { matchId: e.matchId, date: e.date };
      if (s.highestFinish && better(r.highestFinish, s.highestFinish, true)) r.highestFinish = Object.assign({ value: s.highestFinish }, at);
      if (s.avg3 !== null && better(r.bestAvg, s.avg3, true)) r.bestAvg = Object.assign({ value: s.avg3 }, at);
      if (s.bands['180'] && better(r.most180s, s.bands['180'], true)) r.most180s = Object.assign({ value: s.bands['180'] }, at);
      if (s.bestLegDarts !== null && better(r.bestLeg[e.startScore] || null, s.bestLegDarts, false)) r.bestLeg[e.startScore] = Object.assign({ value: s.bestLegDarts }, at);
    });
    return r;
  }
  // Records a finished match beats. Only an existing record can be beaten: a first match sets none.
  function isNewRecord(prev, s, startScore) {
    var out = [];
    if (prev.highestFinish && s.highestFinish > prev.highestFinish.value) out.push({ key: 'highestFinish', value: s.highestFinish, was: prev.highestFinish.value });
    if (prev.bestAvg && s.avg3 !== null && s.avg3 > prev.bestAvg.value) out.push({ key: 'bestAvg', value: s.avg3, was: prev.bestAvg.value });
    if (prev.most180s && s.bands['180'] > prev.most180s.value) out.push({ key: 'most180s', value: s.bands['180'], was: prev.most180s.value });
    var bl = prev.bestLeg[startScore];
    if (bl && s.bestLegDarts !== null && s.bestLegDarts < bl.value) out.push({ key: 'bestLeg', value: s.bestLegDarts, was: bl.value, startScore: startScore });
    return out;
  }

  // ---------- Trends (FR-020) ----------
  // Trailing mean; the first points average whatever is available, so short series still get a line
  function rolling(series, w) {
    var out = [], sum = 0;
    for (var i = 0; i < series.length; i++) {
      sum += series[i];
      if (i >= w) sum -= series[i - w];
      out.push(sum / Math.min(i + 1, w));
    }
    return out;
  }

  // ---------- Doubles breakdown (FR-030) ----------
  // Only darts entered one by one say where a dart was aimed. A dart counts as an attempt at a double
  // when the player was checked in and that double alone would finish: remaining ÷ 2 for 2–40, Bull at 50.
  // Straight-out matches are left out, since nobody needs a double there.
  var TARGETS = [];
  for (var d = 1; d <= 20; d++) TARGETS.push('D' + d);
  TARGETS.push('Bull');
  function targetFor(rem) { return rem === 50 ? 'Bull' : rem >= 2 && rem <= 40 && rem % 2 === 0 ? 'D' + rem / 2 : null; }
  function hitsTarget(dart, target) { return target === 'Bull' ? dart.ring === 'DB' : dart.ring === 'D' && 'D' + dart.n === target; }
  // Spec 008 FR-005: opts.source 'all' (default) | 'matches' | 'training'. Training darts come from finished
  // drill attempts, through Drills.doubleDarts (loaded after this file in the page).
  function drillsLib() {
    if (typeof Drills !== 'undefined') return Drills;
    try { return require('./drills.js'); } catch (e) { return null; }
  }
  function doublesBreakdown(matches, playerId, opts) {
    var tally = {}, perDartVisits = 0, trainingDarts = 0, source = (opts && opts.source) || 'all';
    TARGETS.forEach(function (t) { tally[t] = { target: t, attempts: 0, hits: 0, pct: null }; });
    var DR = source !== 'matches' ? drillsLib() : null;
    matches.forEach(function (m) {
      var i = m.playerIds.indexOf(playerId);
      if (i < 0) return;
      if (m.game === 'drill') {
        if (!DR || m.status !== 'finished') return;
        var list; try { list = DR.doubleDarts(m); } catch (e) { return; }
        list.forEach(function (x) { if (!tally[x.target]) return; tally[x.target].attempts++; trainingDarts++; if (x.hit) tally[x.target].hits++; });
        return;
      }
      if (source === 'training' || !isX01(m) || m.settings.checkOut === 'straight') return;
      var st; try { st = X.replay(m); } catch (e) { return; }
      eachVisit(st, function (v) {
        if (v.playerIdx !== i || !v.darts) return;
        perDartVisits++;
        var rem = v.startScore, inn = v.checkedInBefore !== false;
        v.darts.forEach(function (dart) {
          var val = X.dartScore(dart), t = inn ? targetFor(rem) : null;
          if (t) { tally[t].attempts++; if (hitsTarget(dart, t)) tally[t].hits++; }
          if (!inn) { if (dart.ring === 'D' || dart.ring === 'DB') inn = true; else val = 0; }
          rem -= val;
        });
      });
    });
    var rows = TARGETS.map(function (t) { var r = tally[t]; r.pct = r.attempts ? r.hits / r.attempts : null; return r; });
    var weakest = rows.filter(function (r) { return r.attempts >= 10; })
      .sort(function (a, b) { return a.pct - b.pct || b.attempts - a.attempts; }).slice(0, 3)
      .map(function (r) { return r.target; });
    return { rows: rows, weakest: weakest, perDartVisits: perDartVisits, trainingDarts: trainingDarts };
  }

  // ---------- Backup reminder (FR-043) ----------
  // o: { finished: count of finished matches and drills, newest: latest finish time, lastBackup, snoozeUntil, now }
  var DAY = 864e5;
  function backupDue(o) {
    if (o.finished < 5) return false;
    if (o.snoozeUntil && o.now < o.snoozeUntil) return false;
    if (!o.lastBackup) return true;
    return o.now - o.lastBackup > 30 * DAY && o.newest > o.lastBackup;
  }

  // ---------- CSV export (FR-040) ----------
  function dartText(d) { return d.ring === 'M' ? 'M' : d.ring === 'SB' || d.ring === 'DB' ? d.ring : d.ring + d.n; }
  function csvCell(v) { v = v === null || v === undefined ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  var CSV_HEAD = ['date', 'match_id', 'game', 'leg', 'player', 'start_score', 'darts', 'darts_used', 'total', 'bust', 'finished'];
  // names: { playerId: name }. One row per visit, in throw order.
  function toCSV(matches, names) {
    var rows = [CSV_HEAD];
    matches.forEach(function (m) {
      if (!isX01(m)) return;
      var st; try { st = X.replay(m); } catch (e) { return; }
      var date = new Date(m.createdAt).toISOString();
      st.legs.forEach(function (leg) {
        leg.visits.forEach(function (v) {
          var id = m.playerIds[v.playerIdx];
          rows.push([date, m.id, m.game || 'x01', leg.index + 1, names && names[id] || id, v.startScore,
            v.darts ? v.darts.map(dartText).join(' ') : '', v.dartsUsed, v.total, v.bust, !!v.checkout]);
        });
      });
    });
    return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n';
  }

  return {
    VERSION: VERSION, TARGETS: TARGETS, bandOf: bandOf,
    summarize: summarize, cricketEntriesFor: cricketEntriesFor, cricketRecords: cricketRecords, playerSummary: playerSummary, summaryOf: summaryOf, isStale: isStale, entriesFor: entriesFor, aggregate: aggregate,
    computeRecords: computeRecords, isNewRecord: isNewRecord, rolling: rolling,
    doublesBreakdown: doublesBreakdown, backupDue: backupDue, toCSV: toCSV, dartText: dartText,
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Stats;
