#!/usr/bin/env node
// Convert a My Dart Training backup (.mdt, a SQLite file) into this app's backup file (spec 014, FR-002).
// Run on the Mac: node tools/mdt-convert.js path/to/backup.mdt
// Reads the file read-only and writes mdt-import-<date>.json next to it, then prints what was converted.
// Neither file goes into the repository (.gitignore). Never shipped to the phone.
'use strict';
var path = require('path');
var Drills = require('../js/drills.js');
var X01 = require('../js/x01.js');
var Bot = require('../js/bot.js');

var SCHEMA = 58; // the owner's file of 2026-12-29
var DART_SECONDS = 15; // FR-006: a dart's time where MDT kept no play time

// ---------- Small helpers ----------
// MDT keeps local time without a zone ('YYYY-MM-DD HH:MM:SS'): read it as this Mac's local time
function localTime(s) { var t = new Date(String(s).replace(' ', 'T')).getTime(); if (isNaN(t)) throw new Error('Bad MDT date: ' + s); return t; }
// MDT saves a game when it ends: created_at is the end, play time gives the start
function times(endS, seconds, darts) {
  var end = localTime(endS), span = 1000 * (seconds > 0 ? seconds : darts * DART_SECONDS);
  return { createdAt: end - span, finishedAt: end };
}
function rep(x, k) { var a = []; for (var i = 0; i < k; i++) a.push(x); return a; }
var MISS = { ring: 'M', n: 0 };
function parseTarget(t) { // 'S20', 'D5', 'T19', 'SB', 'DB', 'MISS'
  if (t === 'MISS') return MISS;
  if (t === 'SB') return { ring: 'SB', n: 25 };
  if (t === 'DB') return { ring: 'DB', n: 50 };
  var m = /^([SDT])(\d+)$/.exec(t); if (!m) throw new Error('Unknown MDT dart: ' + t);
  return { ring: m[1], n: +m[2] };
}
function drillAttempt(id, drillId, opts, darts, t) {
  var a = { id: id, game: 'drill', drillId: drillId, opts: Object.assign({}, Drills.get(drillId).defaults, opts), playerIds: [], events: darts,
    status: 'finished', createdAt: t.createdAt, finishedAt: t.finishedAt, imported: 'mdt' };
  var st = Drills.replay(a);
  if (!Drills.get(drillId).done(st, a.opts)) throw new Error(id + ' does not finish under this app\'s rules');
  a.summary = Drills.summarize(a, st);
  return a;
}

// ---------- Round the world → Around the clock, 3 darts per number (any segment) ----------
// targets: [{target:'S1', hits}, …, {target:'SB', hits}]; per number, the hits then the misses
function fromRtw(row, targets, t) {
  if (targets.length !== 21) throw new Error('Round the world ' + row.id + ' has ' + targets.length + ' numbers');
  var darts = [];
  targets.forEach(function (x, i) {
    var hit = i < 20 ? { ring: 'S', n: i + 1 } : { ring: 'SB', n: 25 };
    darts = darts.concat(rep(hit, x.hits), rep(MISS, 3 - x.hits));
  });
  return drillAttempt('mdt-rtw-' + row.id, 'atc', { variant: 'any', skip: false, style: 'three' }, darts, t);
}

// ---------- Scoring → Number scoring ----------
// MDT keeps counts: singles, doubles, trebles, misses, the first 50 darts' points and the 3-dart visits by
// marks (rp0–rp9). Darts are rebuilt so that all of these match; only the order inside them is made up.
// The ways k darts (each 0–3 marks) can make m marks, as non-increasing tuples
function waysOf(m, k) {
  var out = [];
  (function go(left, m, from, acc) {
    if (!left) { if (!m) out.push(acc.slice()); return; }
    for (var v = Math.min(3, m, from); v >= 0; v--) { if (m - v > 3 * (left - 1)) break; acc.push(v); go(left - 1, m - v, v, acc); acc.pop(); }
  })(k, m, 3, []);
  return out;
}
// Split every group (marks m over k darts) using exactly the counts in have[0..3]; null if impossible
function splitGroups(groups, have) {
  var order = groups.map(function (g, i) { return i; }).sort(function (a, b) { return groups[b].m - groups[a].m; });
  var out = new Array(groups.length), dead = new Set(), left = have.slice();
  function go(x) {
    if (x === order.length) return !left[0] && !left[1] && !left[2] && !left[3];
    var key = x + ':' + left.join(','); if (dead.has(key)) return false;
    var g = groups[order[x]], ways = waysOf(g.m, g.k);
    for (var w = 0; w < ways.length; w++) {
      var t = ways[w], ok = true, need = [0, 0, 0, 0];
      t.forEach(function (v) { need[v]++; });
      for (var v = 0; v < 4; v++) if (need[v] > left[v]) ok = false;
      if (!ok) continue;
      for (v = 0; v < 4; v++) left[v] -= need[v];
      out[order[x]] = t;
      if (go(x + 1)) return true;
      for (v = 0; v < 4; v++) left[v] += need[v];
    }
    dead.add(key); return false;
  }
  return go(0) ? out : null;
}
function fromScoring(row, t) {
  var n = row.throws, target = row.target === 25 ? 'Bull' : String(row.target);
  var have = [row.misses, row.singles, row.doubles, row.triples];
  if (have[0] + have[1] + have[2] + have[3] !== n) throw new Error('Scoring ' + row.id + ': counts do not add up to ' + n);
  var total = have[1] + 2 * have[2] + 3 * have[3], exact = true;
  // visits by marks, highest first so trebles go where they are needed
  var visits = [], rp = 0; for (var m = 9; m >= 0; m--) for (var c = 0; c < (row['rp' + m] || 0); c++) { visits.push(m); rp += m; }
  var groups = null;
  if (visits.length * 3 <= n && rp <= total) {
    var spec = visits.map(function (m) { return { m: m, k: 3 }; }), restN = n - 3 * visits.length;
    if (restN) spec.push({ m: total - rp, k: restN });
    groups = splitGroups(spec, have);
  }
  if (!groups) { // fall back to the counts alone, three at a time
    exact = false; var all = [].concat(rep(3, have[3]), rep(2, have[2]), rep(1, have[1]), rep(0, have[0])); groups = [];
    for (var i = 0; i < all.length; i += 3) groups.push(all.slice(i, i + 3));
  }
  // order the 3-dart visits so that the first 50 darts score first50 (only for 100 darts)
  if (n >= 100 && row.first50 != null) exact = orderForFirst50(groups, row.first50) && exact;
  var marks = [].concat.apply([], groups);
  var darts = marks.map(function (v) {
    if (target === 'Bull') return v === 1 ? { ring: 'SB', n: 25 } : v === 2 ? { ring: 'DB', n: 50 } : MISS;
    return v ? { ring: ['', 'S', 'D', 'T'][v], n: +target } : MISS;
  });
  var a = drillAttempt('mdt-scoring-' + row.id, 'numscore', { target: target, n: n }, darts, t);
  if (a.summary.value !== row.punkte) throw new Error('Scoring ' + row.id + ': ' + a.summary.value + ' points, MDT says ' + row.punkte);
  return { attempt: a, exact: exact };
}
// Swap groups in and out of the first 50 darts until their points match; inside a group, order is free
function orderForFirst50(groups, want) {
  var full = 0, darts = 0; while (darts + groups[full].length <= 50) { darts += groups[full].length; full++; }
  var part = 50 - darts; // darts of the next group that fall in the first 50
  function sum(g) { return g.reduce(function (s, v) { return s + v; }, 0); }
  function score() {
    var s = 0; for (var i = 0; i < full; i++) s += sum(groups[i]);
    if (part) { var g = groups[full].slice().sort(function (a, b) { return want - s > 0 ? b - a : a - b; }); groups[full] = g; s += sum(g.slice(0, part)); }
    return s;
  }
  for (var tries = 0; tries < 5000; tries++) {
    var s = score(); if (s === want) return true;
    var i = Math.floor(Math.random() * (full + (part ? 1 : 0))), j = full + (part ? 1 : 0) + Math.floor(Math.random() * (groups.length - full - (part ? 1 : 0)));
    if (j >= groups.length) return false;
    var a = groups[i], b = groups[j], gain = sum(b) - sum(a);
    if ((want > s && gain > 0) || (want < s && gain < 0) || Math.random() < 0.1) { groups[i] = b; groups[j] = a; }
  }
  return score() === want;
}

// ---------- Bob's 27 ----------
function fromBob27(row, targets, t) {
  var darts = [];
  targets.forEach(function (x) { var n = +x.target.slice(1); darts = darts.concat(rep({ ring: 'D', n: n }, x.hits), rep(MISS, 3 - x.hits)); });
  var a = drillAttempt('mdt-bob27-' + row.id, 'bobs27', {}, darts, t);
  return a;
}

// ---------- X01 ----------
function visitOf(v, ts) {
  var e = { t: 'visit', total: v.score, ts: ts };
  if (v.checkout) e.dartsUsed = v.darts;
  if (v.beginnScore <= 170) e.dartsAtDouble = Math.min(v.dartsOnDouble || 0, v.checkout ? v.darts : 3);
  if (v.checkout && !e.dartsAtDouble) e.dartsAtDouble = 1;
  return e;
}
function stampEvents(events, t) { var step = (t.finishedAt - t.createdAt) / Math.max(1, events.length); events.forEach(function (e, i) { e.ts = Math.round(t.createdAt + step * (i + 1)); }); }
function settings(row) { return { startScore: row.startScore, checkIn: row.doubleIn ? 'double' : 'straight', checkOut: row.checkoutModus === 0 ? 'straight' : 'double', format: { legs: 1, sets: 1 } }; }
function finish(m) {
  var st = X01.replay(m);
  if (st.finished) { m.status = 'finished'; m.winnerId = m.playerIds[st.winner]; }
  else { m.status = 'abandoned'; m.abandonedAt = m.finishedAt; delete m.finishedAt; m.winnerId = null; }
  return m;
}
// One game against the computer: mine = my visits; cpu = the computer's visits, when MDT kept them
function fromChallenge(game, mine, cpu, t, ids) {
  var m = { id: 'mdt-xgame-' + game.id, game: 'x01', createdAt: t.createdAt, finishedAt: t.finishedAt, settings: X01.normalizeSettings(settings(game)),
    playerIds: [ids.me], events: [], status: 'in-progress', winnerId: null, imported: 'mdt' };
  if (cpu && cpu.length) {
    m.playerIds.push(ids.cpu);
    for (var r = 0; r < Math.max(mine.length, cpu.length); r++) { if (mine[r]) m.events.push(visitOf(mine[r])); if (cpu[r]) m.events.push(visitOf(cpu[r])); }
  } else mine.forEach(function (v) { m.events.push(visitOf(v)); });
  stampEvents(m.events, t);
  return finish(m);
}
// A two-player match with every dart: players = [{ id, visits: [[dart…], …] }] in throwing order
function fromMultiplayer(mp, players, t) {
  var m = { id: 'mdt-xgamemp-' + mp.id, game: 'x01', createdAt: t.createdAt, finishedAt: t.finishedAt, settings: X01.normalizeSettings(settings(mp)),
    playerIds: players.map(function (p) { return p.id; }), events: [], status: 'in-progress', winnerId: null, imported: 'mdt' };
  var rounds = Math.max.apply(null, players.map(function (p) { return p.visits.length; }));
  for (var r = 0; r < rounds; r++) players.forEach(function (p) { (p.visits[r] || []).forEach(function (d) { m.events.push({ t: 'dart', dart: d }); }); });
  stampEvents(m.events, t);
  return finish(m);
}

// ---------- Reading the file ----------
function convert(db) {
  var q = function (sql) { var a = [].slice.call(arguments, 1); return db.prepare(sql).all.apply(db.prepare(sql), a); };
  var version = q('pragma user_version')[0].user_version;
  var report = { schema: version, warnings: [], counts: {}, skipped: [], approximate: [] };
  if (version !== SCHEMA) report.warnings.push('This file uses MDT schema ' + version + '; the converter was written for ' + SCHEMA + '. Check the result.');
  var need = { rtw: ['id', 'modus', 'segment', 'created_at'], dartTarget: ['target', 'hits', 'entityId', 'entityName'], scoring: ['throws', 'target', 'singles', 'doubles', 'triples', 'misses', 'punkte', 'first50'],
    Bob27: ['id', 'created_at'], xGame: ['startScore', 'checkoutModus'], aufnahme: ['round', 'beginnScore', 'score', 'darts', 'dartsOnDouble', 'checkout'], Spieler: ['id', 'name'] };
  Object.keys(need).forEach(function (tb) {
    var cols = q('pragma table_info(' + tb + ')').map(function (c) { return c.name; });
    need[tb].forEach(function (c) { if (cols.indexOf(c) < 0) throw new Error('MDT table ' + tb + ' has no column ' + c + ': this MDT version is not supported.'); });
  });
  var play = {}; q('select entityCid, entityId, elapsedTime from playTime').forEach(function (p) { play[p.entityCid + ':' + p.entityId] = p.elapsedTime; });
  var targetsOf = function (name, id) { return q("select target, hits from dartTarget where entityName = ? and entityId = ? order by id", name, id); };
  var players = [], matches = [];
  var add = function (kind, fn) { try { var m = fn(); if (m) { matches.push(m); report.counts[kind] = (report.counts[kind] || 0) + 1; } } catch (e) { report.skipped.push(kind + ': ' + e.message); } };

  // Players: the profile (solo games) and the multiplayer players. The app asks whose they are (FR-004).
  q('select id, name from Profile').forEach(function (p) { players.push({ id: 'mdt-profile-' + p.id, name: p.name, isBot: false, botLevel: null, createdAt: Date.now(), mdt: { kind: 'profile', name: p.name } }); });
  q('select id, name from Spieler').forEach(function (p) { players.push({ id: 'mdt-player-' + p.id, name: p.name, isBot: false, botLevel: null, createdAt: Date.now(), mdt: { kind: 'player', name: p.name } }); });
  var profile = function (id) { return 'mdt-profile-' + id; };

  // PLAY_TIME entity codes seen in the owner's file: 36 Round the world, 39 Scoring, 2 Bob's 27, 4 X01 v computer, 52 X01 multiplayer
  q('select * from rtw order by id').forEach(function (r) {
    if (r.modus !== 'THREE_DART' || r.random) { report.skipped.push('Round the world ' + r.id + ': mode ' + r.modus + (r.random ? ', random order' : '') + ' has no match here'); return; }
    add('Around the clock', function () { var a = fromRtw(r, targetsOf('rtw', r.id), times(r.created_at, play['36:' + r.id], 63)); a.playerIds = [profile(r.profileId)]; return a; });
  });
  q('select * from scoring order by id').forEach(function (r) {
    add('Number scoring', function () { var x = fromScoring(r, times(r.created_at, play['39:' + r.id], r.throws)); x.attempt.playerIds = [profile(r.profileId)]; if (!x.exact) report.approximate.push('Scoring ' + r.id); return x.attempt; });
  });
  q('select * from Bob27 order by id').forEach(function (r) {
    if (r.easyMode) { report.skipped.push("Bob's 27 " + r.id + ': easy mode has no match here'); return; }
    add("Bob's 27", function () { var targets = targetsOf('Bob27', r.id), a = fromBob27(r, targets, times(r.created_at, play['2:' + r.id], 3 * targets.length)); a.playerIds = [profile(r.profileId)]; return a; });
  });
  // X01 against the computer: challenge ↔ challengeGame ↔ xGame (my visits) ↔ challenge_cpu_xgame (its visits, sometimes)
  q('select c.*, g.xGameId, g.win, g.generatedCpuGameInMdt, g.challengeGameId from challenge c join challengeGame g on g.entityId = c.id order by c.id').forEach(function (c) {
    add('X01 v computer', function () {
      var game = q('select * from xGame where id = ?', c.xGameId)[0]; if (!game) throw new Error('game ' + c.xGameId + ' is missing');
      var mine = q("select * from aufnahme where entityName = 'XGame' and entityId = ? order by round", game.id);
      var cpu = c.generatedCpuGameInMdt ? q('select * from challenge_cpu_aufnahme where xgameId = ? order by round', c.challengeGameId) : [];
      var ids = { me: profile(game.profileId), cpu: null };
      if (cpu.length) {
        var darts = cpu.reduce(function (s, v) { return s + v.darts; }, 0), lv = Bot.levelForAverage(3 * game.startScore / darts);
        ids.cpu = 'mdt-cpu-' + c.cpuLevel;
        if (!players.some(function (p) { return p.id === ids.cpu; })) players.push({ id: ids.cpu, name: 'MDT computer, level ' + c.cpuLevel, isBot: true, botLevel: lv, botShape: 'oval', botSkill: null, createdAt: Date.now(), mdt: { kind: 'cpu', name: 'Level ' + c.cpuLevel } });
      }
      var m = fromChallenge(game, mine, cpu, times(game.created_at, play['4:' + game.id], game.gesamtDarts), ids);
      var won = m.status === 'finished' && m.winnerId === ids.me;
      if (!!c.win !== won && m.status === 'finished') throw new Error('X01 ' + game.id + ': the winner differs from MDT');
      return m;
    });
  });
  // X01 multiplayer, one set and one leg each in the owner's file
  q('select * from xGameMp order by id').forEach(function (mp) {
    add('X01 two players', function () {
      var legs = q('select l.* from xGameMpLeg l join xGameMpSet s on s.id = l.setId where s.xGameMpId = ? order by l.id', mp.id);
      if (legs.length !== 1) throw new Error('match ' + mp.id + ' has ' + legs.length + ' legs; only one-leg matches are converted');
      var seats = q('select * from xGameSpieler where legId = ? order by startNrLastLeg', legs[0].id);
      var ps = seats.map(function (s) {
        var visits = q("select * from aufnahmeMp where entityName = 'XGame' and entityId = ? order by round", s.id).map(function (v) {
          return q('select target from dart where entityId = ? and entityCid = 101 order by nummer', v.id).map(function (d) { return parseTarget(d.target); });
        });
        return { id: 'mdt-player-' + s.spielerId, visits: visits };
      });
      var gesamt = seats.reduce(function (s, x) { return s + x.gesamtDarts; }, 0);
      var m = fromMultiplayer(mp, ps, times(mp.created_at, play['52:' + mp.id], gesamt));
      if (m.status !== 'finished' || m.winnerId !== 'mdt-player-' + mp.siegerId) throw new Error('X01 match ' + mp.id + ': the winner differs from MDT');
      return m;
    });
  });
  var cricket = q('select count(*) n from cricketMp')[0].n;
  if (cricket) report.skipped.push(cricket + ' Cricket games: MDT kept only totals per player, so they cannot be replayed here');
  return { backup: { app: 'aim-coach', kind: 'backup', v: 2, source: 'mdt', exportedAt: Date.now(), players: players, sessions: [], matches: matches }, report: report };
}

function main(file) {
  var fs = require('fs'), DatabaseSync = require('node:sqlite').DatabaseSync;
  if (!file || !fs.existsSync(file)) { console.error('Usage: node tools/mdt-convert.js path/to/backup.mdt'); process.exit(1); }
  var db = new DatabaseSync(file, { readOnly: true }), out;
  try { out = convert(db); } finally { db.close(); }
  var dest = path.join(path.dirname(file), 'mdt-import-' + new Date().toISOString().slice(0, 10) + '.json');
  fs.writeFileSync(dest, JSON.stringify(out.backup));
  var r = out.report;
  console.log('MDT schema ' + r.schema + '. Converted:');
  Object.keys(r.counts).forEach(function (k) { console.log('  ' + r.counts[k] + ' ' + k); });
  if (r.approximate.length) console.log('Order partly made up (counts exact): ' + r.approximate.join(', '));
  r.warnings.forEach(function (w) { console.log('Warning: ' + w); });
  r.skipped.forEach(function (s) { console.log('Not imported: ' + s); });
  console.log('Players to assign in the app: ' + out.backup.players.map(function (p) { return p.name + (p.isBot ? ' (computer)' : ''); }).join(', '));
  console.log('Wrote ' + dest);
}

if (require.main === module) main(process.argv[2]);
module.exports = { convert: convert, fromRtw: fromRtw, fromScoring: fromScoring, fromBob27: fromBob27, fromChallenge: fromChallenge, fromMultiplayer: fromMultiplayer, times: times, parseTarget: parseTarget, splitGroups: splitGroups };
