// Storage and the one-time migration from the v1 localStorage blob (spec 001 plan, T006–T007).
// Node has no IndexedDB, so these run the fallback backend; the IndexedDB path is checked in the browser.
const test = require('node:test');
const assert = require('node:assert/strict');
const Store = require('../js/store.js');

function fakeLocalStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: k => { m.delete(k); },
    dump: () => Object.fromEntries(m),
  };
}
const legacyBlob = () => JSON.stringify({
  v: 1, cur: 'a1', mode: 'tap', model: 'general', sigma: 18.5,
  sessions: [
    { id: 'a1', created: 2000, throws: [{ ring: 'T', n: 20, j: 1 }, { x: 1.5, y: -3 }], fit: { sigma: 20, s: 400 } },
    { id: 'sample', created: 1500, sample: true, throws: [{ ring: 'S', n: 1, j: 1000 }] },
    { id: 'a0', created: 1000, throws: [{ ring: 'M', n: 0, j: 2 }] },
  ],
});

test('fresh install: one player "Me", no sessions, nothing to migrate', async () => {
  const ls = fakeLocalStorage();
  await Store.open({ indexedDB: null, localStorage: ls });
  assert.equal(Store.mode, 'localstorage');
  assert.equal(Store.persistent, true);
  const players = await Store.players.list();
  assert.deepEqual(players.map(p => p.name), ['Me']);
  assert.equal(Store.migration.from, null);
  const aim = await Store.loadAim();
  assert.equal(aim.playerId, players[0].id);
  assert.deepEqual(aim.sessions, []);
  assert.equal(aim.mode, 'keys');
});

test('migration moves v1 sessions to the default player and keeps the old key', async () => {
  const blob = legacyBlob();
  const ls = fakeLocalStorage({ 'dart-aim-v1': blob });
  await Store.open({ indexedDB: null, localStorage: ls });
  const [me] = await Store.players.list();
  assert.equal(me.name, 'Me');
  assert.equal(Store.migration.sessions, 2, 'two real sessions; the sample is not stored');
  const aim = await Store.loadAim();
  assert.deepEqual(aim.sessions.map(s => s.id), ['a1', 'a0'], 'newest first');
  assert.ok(aim.sessions.every(s => s.playerId === me.id));
  assert.deepEqual(aim.sessions[0].throws, [{ ring: 'T', n: 20, j: 1 }, { x: 1.5, y: -3 }]);
  assert.deepEqual(aim.sessions[0].fit, { sigma: 20, s: 400 });
  assert.deepEqual([aim.cur, aim.mode, aim.model, aim.sigma], ['a1', 'tap', 'general', 18.5]);
  assert.equal(ls.getItem('dart-aim-v1'), blob, 'old data kept as a backup');
});

test('migration runs once: reopening does not duplicate players or sessions', async () => {
  const ls = fakeLocalStorage({ 'dart-aim-v1': legacyBlob() });
  await Store.open({ indexedDB: null, localStorage: ls });
  const first = Store.migration;
  await Store.open({ indexedDB: null, localStorage: ls });
  assert.deepEqual(Store.migration, first);
  assert.equal((await Store.players.list()).length, 1);
  assert.equal((await Store.all('sessions')).length, 2);
});

test('a legacy cur pointing at the sample session is not carried over', async () => {
  const st = JSON.parse(legacyBlob()); st.cur = 'sample';
  await Store.open({ indexedDB: null, localStorage: fakeLocalStorage({ 'dart-aim-v1': JSON.stringify(st) }) });
  assert.equal((await Store.loadAim()).cur, null);
});

test('saveAim writes changes, deletes removed sessions and leaves other players alone', async () => {
  const ls = fakeLocalStorage({ 'dart-aim-v1': legacyBlob() });
  await Store.open({ indexedDB: null, localStorage: ls });
  const anna = await Store.players.add('Anna');
  await Store.put('sessions', { id: 'x9', created: 5, playerId: anna.id, throws: [] });

  const aim = await Store.loadAim();
  aim.sessions = aim.sessions.filter(s => s.id !== 'a0');           // delete one
  aim.sessions[0].throws.push({ ring: 'D', n: 16, j: 3 });          // add a dart
  aim.sessions.unshift({ id: 'new1', created: 3000, throws: [] });  // new session, no playerId yet
  aim.sessions.push({ id: 'sample', sample: true, created: 1, throws: [] });
  aim.cur = 'new1'; aim.sigma = 30;
  await Store.saveAim(aim);

  const again = await Store.loadAim();
  assert.deepEqual(again.sessions.map(s => s.id), ['new1', 'a1']);
  assert.equal(again.sessions[1].throws.length, 3);
  assert.equal(again.cur, 'new1'); assert.equal(again.sigma, 30);
  const all = await Store.all('sessions');
  assert.ok(all.some(s => s.id === 'x9' && s.playerId === anna.id), "Anna's session untouched");
  assert.ok(!all.some(s => s.sample), 'sample never stored');
});

test('rapid saves are serialised and the newest state wins', async () => {
  await Store.open({ indexedDB: null, localStorage: fakeLocalStorage() });
  const aim = await Store.loadAim();
  const s = { id: 's1', created: 1, throws: [] }; aim.sessions = [s];
  const writes = [];
  for (let i = 0; i < 5; i++) { s.throws.push({ ring: 'S', n: i + 1, j: i }); writes.push(Store.saveAim(aim)); }
  await Promise.all(writes);
  const [saved] = (await Store.loadAim()).sessions;
  assert.equal(saved.throws.length, 5);
});

test('players can be added and renamed', async () => {
  await Store.open({ indexedDB: null, localStorage: fakeLocalStorage() });
  const p = await Store.players.add('  Ben ');
  assert.equal(p.name, 'Ben');
  await Store.players.rename(p.id, 'Benoît');
  assert.deepEqual((await Store.players.list()).map(x => x.name), ['Me', 'Benoît']);
});

test('fallback data survives a reload through localStorage', async () => {
  const ls = fakeLocalStorage();
  await Store.open({ indexedDB: null, localStorage: ls });
  await Store.players.add('Cleo');
  await Store.open({ indexedDB: null, localStorage: ls });
  assert.deepEqual((await Store.players.list()).map(x => x.name), ['Me', 'Cleo']);
});

test('without IndexedDB or a writable localStorage, the store says it is not persistent', async () => {
  const broken = { getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); } };
  await Store.open({ indexedDB: null, localStorage: broken });
  assert.equal(Store.persistent, false);
  assert.equal(Store.mode, 'memory');
  assert.equal((await Store.players.list()).length, 1, 'the app still works in memory');
});

test('a failing IndexedDB falls back instead of breaking the app', async () => {
  const badIdb = { open() { throw new Error('SecurityError'); } };
  const orig = console.warn; console.warn = () => {};
  try { await Store.open({ indexedDB: badIdb, localStorage: fakeLocalStorage() }); }
  finally { console.warn = orig; }
  assert.equal(Store.mode, 'localstorage');
});

test('switching player shows only that player\'s sessions and remembers each one\'s open session', async () => {
  await Store.open({ indexedDB: null, localStorage: fakeLocalStorage({ 'dart-aim-v1': legacyBlob() }) });
  const me = (await Store.loadAim()).playerId;
  const anna = await Store.players.add('Anna');

  await Store.setCurrentPlayer(anna.id);
  let aim = await Store.loadAim();
  assert.equal(aim.playerId, anna.id);
  assert.deepEqual(aim.sessions, [], 'Anna starts with no sessions');
  assert.equal(aim.cur, null, "Me's open session is not carried over to Anna");
  aim.sessions = [{ id: 'an1', created: 9000, throws: [{ ring: 'S', n: 5, j: 1 }] }]; aim.cur = 'an1';
  await Store.saveAim(aim);

  await Store.setCurrentPlayer(me);
  aim = await Store.loadAim();
  assert.deepEqual(aim.sessions.map(s => s.id), ['a1', 'a0']);
  aim.cur = 'a0'; await Store.saveAim(aim);

  await Store.setCurrentPlayer(anna.id);
  assert.equal((await Store.loadAim()).cur, 'an1');
  await Store.setCurrentPlayer(me);
  assert.equal((await Store.loadAim()).cur, 'a0');
  assert.equal(await Store.currentPlayer(), me);
});

test('setCurrentPlayer refuses an unknown player', async () => {
  await Store.open({ indexedDB: null, localStorage: fakeLocalStorage() });
  await assert.rejects(Store.setCurrentPlayer('nobody'), /No such player/);
});

// Spec 003 (T014): skill-aware checkout models
test('advice models: stored by key, the 20 most recently used kept, never mirrored to localStorage', async () => {
  const ls = fakeLocalStorage();
  await Store.open({ indexedDB: null, localStorage: ls });
  const rec = k => ({ key: k, W: new Float32Array([1, 2, 3]) });
  for (let i = 0; i < 22; i++) await Store.advice.put(rec('double:' + i));
  assert.equal(await Store.advice.get('double:0'), undefined, 'oldest evicted');
  assert.equal(await Store.advice.get('double:1'), undefined);
  const got = await Store.advice.get('double:2');
  assert.deepEqual(Array.from(got.W), [1, 2, 3]);
  // reading double:2 made it the most recent, so the next put evicts double:3 instead
  await Store.advice.put(rec('double:22'));
  assert.ok(await Store.advice.get('double:2'));
  assert.equal(await Store.advice.get('double:3'), undefined);
  assert.equal((await Store.meta.get('adviceIndex')).length, 20);
  assert.ok(!('advice' in JSON.parse(ls.dump()['aim-coach-fallback-v1'])), 'not in the localStorage copy');
});

test('players.setCheckout keeps the skill-aware switch and a σ set by hand', async () => {
  await Store.open({ indexedDB: null, localStorage: fakeLocalStorage() });
  const [me] = await Store.players.list();
  await Store.players.setCheckout(me.id, { on: true, sigma: '22.5' });
  assert.deepEqual((await Store.players.list())[0].checkout, { on: true, sigma: 22.5 });
  await Store.players.setCheckout(me.id, { on: false, sigma: null });
  assert.deepEqual((await Store.players.list())[0].checkout, { on: false, sigma: null });
  await assert.rejects(Store.players.setCheckout('nobody', { on: true }), /No such player/);
});

test('players.saveBot saves a Dartbot and updates it when saved again', async () => {
  const b = await Store.players.saveBot({ name: 'Dartbot 60', botLevel: 60, botShape: 'oval' });
  assert.equal(b.isBot, true); assert.equal(b.botLevel, 60);
  await Store.players.saveBot(Object.assign({}, b, { name: 'Dartbot 65', botLevel: 65 }));
  const bots = (await Store.players.list()).filter(p => p.isBot && p.id === b.id);
  assert.equal(bots.length, 1); assert.equal(bots[0].botLevel, 65); assert.equal(bots[0].name, 'Dartbot 65');
});
