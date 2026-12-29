// Spec 014: My Dart Training converter. Uses a small in-memory MDT file (the tables of MDT schema 58),
// never a real backup.
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const X01 = require('../js/x01.js');
const Dr = require('../js/drills.js');
const C = require('../tools/mdt-convert.js');

const SCHEMA = `
  CREATE TABLE Profile(id INTEGER PRIMARY KEY,name TEXT, beschreibung TEXT, created_at DATETIME) ;
  CREATE TABLE Spieler(id INTEGER PRIMARY KEY,name TEXT, checkoutModus INTEGER DEFAULT 1, created_at DATETIME) ;
  CREATE TABLE playTime(id INTEGER PRIMARY KEY,elapsedTime INTEGER, entityCid INTEGER, entityId INTEGER, profileId INTEGER, created_at DATETIME) ;
  CREATE TABLE rtw(id INTEGER PRIMARY KEY,segment TEXT, modus TEXT, random INTEGER, hits INTEGER, dartsOnAllTargets INTEGER, profileId INTEGER, spielerId INTEGER, created_at DATETIME) ;
  CREATE TABLE dartTarget(id INTEGER PRIMARY KEY,target TEXT, shotsOnTarget INTEGER, hits INTEGER, open INTEGER, entityId INTEGER, entityName TEXT, profileId INTEGER, created_at DATETIME) ;
  CREATE TABLE scoring(id INTEGER PRIMARY KEY,target INTEGER,throws INTEGER,punkte INTEGER,singles INTEGER,doubles INTEGER,triples INTEGER,misses INTEGER,rp0 INTEGER,rp1 INTEGER,rp2 INTEGER,rp3 INTEGER,rp4 INTEGER,rp5 INTEGER,rp6 INTEGER,rp7 INTEGER,rp8 INTEGER,rp9 INTEGER,misses_in_a_row INTEGER,singles_in_a_row INTEGER,doubles_in_a_row INTEGER,triples_in_a_row INTEGER,hits_in_a_row INTEGER,first50 INTEGER, second50 INTEGER, profileId INTEGER,spielerId INTEGER,created_at DATETIME) ;
  CREATE TABLE Bob27(id INTEGER PRIMARY KEY,hits INTEGER,punkte INTEGER,shotsOnTarget INTEGER,runden INTEGER,easyMode INTEGER,profileId INTEGER,lastTarget TEXT, created_at DATETIME) ;
  CREATE TABLE xGame(id INTEGER PRIMARY KEY,startScore INTEGER,gesamtScore INTEGER,gesamtDarts INTEGER,profileId INTEGER, checkoutModus INTEGER, dartsOnDouble INTEGER, doubleIn INTEGER, created_at DATETIME) ;
  CREATE TABLE aufnahme(id INTEGER PRIMARY KEY,round INTEGER, beginnScore INTEGER, score INTEGER, darts INTEGER, dartsOnDouble INTEGER, checkout INTEGER, entityId INTEGER, entityName TEXT, profileId INTEGER, created_at DATETIME) ;
  CREATE TABLE challenge(id INTEGER PRIMARY KEY,startScore INTEGER, bestOfLegs INTEGER, bestOfSets INTEGER, legsWon INTEGER, setsWon INTEGER, legsLost INTEGER, setsLost INTEGER, checkoutModus INTEGER, challengeModus INTEGER, cpuLevel INTEGER, dartsOnDouble INTEGER, profileId INTEGER, created_at DATETIME, cpuOpponentId INTEGER DEFAULT 0) ;
  CREATE TABLE challengeGame(id INTEGER PRIMARY KEY,xGameId INTEGER, challengeGameId INTEGER, setNummer INTEGER, legNummer INTEGER, win INTEGER, start INTEGER, entityId INTEGER, entityName TEXT, created_at DATETIME, generatedCpuGameInMdt INTEGER DEFAULT 0) ;
  CREATE TABLE challenge_cpu_aufnahme( id INTEGER PRIMARY KEY,xgameId INTEGER,round INTEGER,beginnScore INTEGER, score INTEGER,darts INTEGER,dartsOnDouble INTEGER,checkout INTEGER, created_at DATETIME) ;
  CREATE TABLE xGameMp(id INTEGER PRIMARY KEY,startScore INTEGER,winningSets INTEGER,winningLegs INTEGER,bestOfSets INTEGER,bestOfLegs INTEGER,siegerId INTEGER,checkoutModus INTEGER, created_at DATETIME) ;
  CREATE TABLE xGameMpSet(id INTEGER PRIMARY KEY,setNummer INTEGER,siegerId INTEGER,xGameMpId INTEGER,created_at DATETIME) ;
  CREATE TABLE xGameMpLeg(id INTEGER PRIMARY KEY,legNummer INTEGER,setId INTEGER,siegerId INTEGER,created_at DATETIME) ;
  CREATE TABLE xGameSpieler(id INTEGER PRIMARY KEY,startScore INTEGER,gesamtScore INTEGER,gesamtDarts INTEGER,legId INTEGER,spielerId INTEGER,startNrLastLeg INTEGER,dartsOnDouble INTEGER, doubleIn INTEGER, checkoutModus INTEGER DEFAULT 1, created_at DATETIME) ;
  CREATE TABLE aufnahmeMp(id INTEGER PRIMARY KEY,round INTEGER, beginnScore INTEGER, score INTEGER, darts INTEGER, dartsOnDouble INTEGER, checkout INTEGER, entityId INTEGER, entityName TEXT, profileId INTEGER, created_at DATETIME) ;
  CREATE TABLE dart(id INTEGER PRIMARY KEY,nummer INTEGER, startScore INTEGER, target TEXT, targetValue INTEGER, checkout INTEGER, entityId INTEGER, entityCid INTEGER, profileId INTEGER, created_at DATETIME) ;
  CREATE TABLE cricketMp(id INTEGER PRIMARY KEY,bestOfSets INTEGER,bestOfLegs INTEGER,siegerId INTEGER,cricketModus INTEGER, created_at DATETIME) ;
`;
function mdt(fill) {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA); db.exec('pragma user_version = 58');
  db.exec("insert into Profile values (1, 'Default', '', '2026-01-01 10:00:00'); insert into Spieler values (1, 'Ann', 1, '2026-01-01 10:00:00'), (2, 'Bea', 1, '2026-01-01 10:00:00')");
  if (fill) fill(db);
  const out = C.convert(db); db.close(); return out;
}
const run = (db, sql, rows) => { const s = db.prepare(sql); rows.forEach(r => s.run(...r)); };
const byId = (out, id) => out.backup.matches.find(m => m.id === id);

test('014 AS-1: Round the world becomes Around the clock, 3 darts per number, ending at created_at', () => {
  const out = mdt(db => {
    db.exec("insert into rtw values (1, 'Single', 'THREE_DART', 0, 15, 63, 1, 0, '2026-03-17 21:06:02')");
    db.exec("insert into playTime values (1, 300, 36, 1, 1, '2026-03-17 21:06:02')");
    const hits = [0, 0, 0, 1, 0, 2, 0, 0, 1, 0, 1, 0, 0, 2, 0, 2, 1, 1, 2, 1, 1];
    run(db, "insert into dartTarget (target, shotsOnTarget, hits, open, entityId, entityName, profileId, created_at) values (?, 3, ?, 0, 1, 'rtw', 1, '2026-03-17 21:06:02')",
      hits.map((h, i) => [i < 20 ? 'S' + (i + 1) : 'SB', h]));
  });
  const a = byId(out, 'mdt-rtw-1');
  assert.equal(a.drillId, 'atc'); assert.equal(a.opts.style, 'three'); assert.equal(a.summary.value, 15); assert.equal(a.events.length, 63);
  assert.equal(a.playerIds[0], 'mdt-profile-1'); assert.equal(a.imported, 'mdt');
  assert.equal(a.finishedAt, new Date('2026-03-17T21:06:02').getTime()); assert.equal(a.finishedAt - a.createdAt, 300000);
});

test('014 AS-2: Scoring becomes Number scoring with the same counts, points, first 50 and visits by marks', () => {
  const out = mdt(db => db.exec("insert into scoring values (90, 20, 100, 49, 40, 3, 1, 56, 4, 13, 13, 3, 0, 0, 0, 0, 0, 0, 7, 3, 1, 1, 3, 27, 22, 1, 0, '2026-12-20 12:52:47')"));
  const a = byId(out, 'mdt-scoring-90'), st = Dr.replay(a);
  assert.deepEqual(a.opts, { target: '20', n: 100 });
  assert.equal(a.summary.value, 49); assert.equal(st.first, 27);
  const count = r => a.events.filter(d => d.ring === r).length;
  assert.deepEqual([count('S'), count('D'), count('T'), count('M')], [40, 3, 1, 56]);
  const rp = new Array(10).fill(0);
  for (let i = 0; i + 3 <= 99; i += 3) rp[a.events.slice(i, i + 3).reduce((s, d) => s + ({ S: 1, D: 2, T: 3 }[d.ring] || 0), 0)]++;
  assert.deepEqual(rp.slice(0, 4), [4, 13, 13, 3]);
  assert.equal(out.report.approximate.length, 0);
});

test('014: Scoring at the bull maps outer and inner bull', () => {
  const out = mdt(db => db.exec("insert into scoring values (5, 25, 30, 4, 2, 1, 0, 27, 8, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0, 1, 0, '2026-05-10 11:07:23')"));
  const a = byId(out, 'mdt-scoring-5');
  assert.equal(a.opts.target, 'Bull'); assert.equal(a.summary.value, 4);
  assert.equal(a.events.filter(d => d.ring === 'SB').length, 2); assert.equal(a.events.filter(d => d.ring === 'DB').length, 1);
});

test("014 AS-3: Bob's 27 ends where MDT ended", () => {
  const out = mdt(db => {
    db.exec("insert into Bob27 values (2, 9, 0, 45, 15, 0, 1, 'D15', '2026-12-27 15:02:58')");
    const hits = [1, 2, 1, 1, 0, 0, 0, 1, 0, 2, 0, 0, 1, 0, 0];
    run(db, "insert into dartTarget (target, shotsOnTarget, hits, open, entityId, entityName, profileId, created_at) values (?, 3, ?, 1, 2, 'Bob27', 1, '2026-12-27 15:02:58')", hits.map((h, i) => ['D' + (i + 1), h]));
  });
  const a = byId(out, 'mdt-bob27-2'), st = Dr.replay(a);
  assert.equal(st.round, 15); assert.equal(a.summary.failed, true);
});

const visit = (db, table, id, rows) => run(db, `insert into ${table} (round, beginnScore, score, darts, dartsOnDouble, checkout, entityId, entityName, profileId, created_at) values (?, ?, ?, ?, ?, ?, ${id}, 'XGame', 1, '2026-04-26 21:46:16')`, rows);
function challenge(db, id, win, cpu) {
  db.exec(`insert into xGame values (${id}, 101, 101, 9, 1, 1, 1, 0, '2026-04-26 21:46:16')`);
  db.exec(`insert into challenge (id, startScore, bestOfLegs, bestOfSets, legsWon, setsWon, legsLost, setsLost, checkoutModus, cpuLevel, dartsOnDouble, profileId, created_at) values (${id}, 101, 1, 1, ${win}, 0, ${1 - win}, 0, 1, 8, 1, 1, '2026-04-26 21:46:16')`);
  db.exec(`insert into challengeGame (id, xGameId, challengeGameId, setNummer, legNummer, win, start, entityId, created_at, generatedCpuGameInMdt) values (${id}, ${id}, ${id}, 1, 1, ${win}, 1, ${id}, '2026-04-26 21:46:16', ${cpu ? 1 : 0})`);
}

test('014 AS-4: a won X01 game against the computer is a one-player match by visit totals', () => {
  const out = mdt(db => { challenge(db, 1, 1, false); visit(db, 'aufnahme', 1, [[1, 101, 60, 3, 0, 0], [2, 41, 9, 3, 0, 0], [3, 32, 32, 1, 1, 1]]); });
  const m = byId(out, 'mdt-xgame-1'), st = X01.replay(m);
  assert.equal(m.status, 'finished'); assert.deepEqual(m.playerIds, ['mdt-profile-1']);
  assert.equal(st.players[0].darts, 7); assert.equal(st.players[0].checkouts, 1); assert.equal(st.players[0].dartsAtDouble, 1);
  assert.ok(m.events.every(e => e.t === 'visit' && e.ts >= m.createdAt && e.ts <= m.finishedAt));
});

test('014 AS-5: a lost game is a match against an MDT computer when MDT kept its visits, else abandoned', () => {
  const out = mdt(db => {
    challenge(db, 1, 0, true); visit(db, 'aufnahme', 1, [[1, 101, 20, 3, 0, 0], [2, 81, 20, 3, 0, 0]]);
    run(db, "insert into challenge_cpu_aufnahme (xgameId, round, beginnScore, score, darts, dartsOnDouble, checkout, created_at) values (1, ?, ?, ?, ?, ?, ?, '2026-04-26 21:46:16')", [[1, 101, 60, 3, 0, 0], [2, 41, 41, 3, 1, 1]]);
    challenge(db, 2, 0, false); visit(db, 'aufnahme', 2, [[1, 101, 20, 3, 0, 0]]);
  });
  const m = byId(out, 'mdt-xgame-1');
  assert.equal(m.status, 'finished'); assert.equal(m.winnerId, 'mdt-cpu-8');
  const bot = out.backup.players.find(p => p.id === 'mdt-cpu-8');
  assert.equal(bot.isBot, true); assert.ok(bot.botLevel >= 20 && bot.botLevel <= 110);
  const lost = byId(out, 'mdt-xgame-2');
  assert.equal(lost.status, 'abandoned'); assert.equal(lost.winnerId, null); assert.ok(lost.abandonedAt);
});

test('014 AS-6: a two-player match keeps every dart, in throwing order', () => {
  const out = mdt(db => {
    db.exec("insert into xGameMp values (1, 101, 1, 1, 1, 1, 1, 1, '2026-12-24 16:43:35'); insert into xGameMpSet values (1, 1, 1, 1, '2026-12-24 16:43:35'); insert into xGameMpLeg values (1, 1, 1, 1, '2026-12-24 16:43:35')");
    db.exec("insert into xGameSpieler (id, startScore, gesamtScore, gesamtDarts, legId, spielerId, startNrLastLeg, dartsOnDouble, doubleIn, created_at) values (1, 101, 101, 6, 1, 1, 1, 1, 0, '2026-12-24 16:43:35'), (2, 101, 45, 3, 1, 2, 2, 0, 0, '2026-12-24 16:43:35')");
    const v = [[1, 1, 101, 61, 'T20 S1 MISS'], [2, 2, 101, 45, 'S20 SB MISS'], [3, 1, 40, 40, 'S20 S10 D5']];
    v.forEach(([id, who, begin, score, darts], i) => {
      db.prepare("insert into aufnahmeMp values (?, ?, ?, ?, 3, 0, ?, ?, 'XGame', 1, '2026-12-24 16:43:35')").run(id, who === 1 && i === 2 ? 2 : 1, begin, score, i === 2 ? 1 : 0, who);
      darts.split(' ').forEach((t, k) => db.prepare("insert into dart (nummer, startScore, target, targetValue, checkout, entityId, entityCid, profileId, created_at) values (?, 0, ?, 0, 0, ?, 101, 0, '2026-12-24 16:43:35')").run(k + 1, t, id));
    });
  });
  const m = byId(out, 'mdt-xgamemp-1');
  assert.deepEqual(m.playerIds, ['mdt-player-1', 'mdt-player-2']); assert.equal(m.winnerId, 'mdt-player-1');
  assert.equal(m.events.length, 9); assert.deepEqual(m.events[3].dart, { ring: 'S', n: 20 });
});

test('014 AS-9: Cricket games are reported as not imported; a different schema only warns', () => {
  const out = mdt(db => { db.exec("insert into cricketMp values (1, 1, 1, 1, 0, '2026-03-16 20:58:24')"); db.exec('pragma user_version = 59'); });
  assert.ok(out.report.skipped.some(s => /1 Cricket games/.test(s)));
  assert.ok(out.report.warnings.some(s => /schema 59/.test(s)));
  assert.equal(out.backup.source, 'mdt'); assert.equal(out.backup.kind, 'backup');
});
