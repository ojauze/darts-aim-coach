// On-device storage (spec 001 plan, Phase 0). Data never leaves the device (constitution §3).
//
// Preferred backend: IndexedDB database "aim-coach" with stores players, sessions, matches, meta.
// Fallback when IndexedDB is missing or fails (some sandboxed hosts): the same API in memory,
// mirrored to localStorage when that works. If neither persists, `Store.persistent` is false
// and the app says that history is not being saved.
//
// Classic script: defines `Store` in the page, and module.exports under Node (tests).
var Store = (function () {
  'use strict';
  var DB_NAME = 'aim-coach', DB_VERSION = 2;
  var LEGACY_KEY = 'dart-aim-v1', FALLBACK_KEY = 'aim-coach-fallback-v1';
  // Version 2 (spec 003) adds `advice`: skill-aware checkout models, one per rounded spread and rule.
  var STORES = { players: 'id', sessions: 'id', matches: 'id', meta: 'key', advice: 'key' };
  var NOT_MIRRORED = { advice: true }; // large and rebuildable: kept out of the localStorage fallback
  var ADVICE_KEEP = 20;
  var OPEN_TIMEOUT_MS = 2500;

  var backend = null, openedResolve;
  var api = { mode: null, persistent: false, migration: null, kept: null, keeping: Promise.resolve(null) };
  // Resolves once the first open() has finished, for screens that load before the app has started
  api.opened = new Promise(function (res) { openedResolve = res; });

  function uid() { return Math.random().toString(36).slice(2, 10); }
  var clone = typeof structuredClone === 'function' ? structuredClone : function (v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); };

  // ---------- IndexedDB backend ----------
  function idbBackend(idb) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { reject(new Error('IndexedDB open timed out')); }, OPEN_TIMEOUT_MS);
      var req;
      try { req = idb.open(DB_NAME, DB_VERSION); } catch (e) { clearTimeout(timer); reject(e); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        Object.keys(STORES).forEach(function (name) {
          if (db.objectStoreNames.contains(name)) return;
          var os = db.createObjectStore(name, { keyPath: STORES[name] });
          if (name === 'sessions') os.createIndex('playerId', 'playerId');
          if (name === 'matches') { os.createIndex('createdAt', 'createdAt'); os.createIndex('status', 'status'); }
        });
      };
      req.onerror = function () { clearTimeout(timer); reject(req.error); };
      req.onblocked = function () { clearTimeout(timer); reject(new Error('IndexedDB open blocked')); };
      req.onsuccess = function () {
        clearTimeout(timer);
        var db = req.result;
        var wrap = function (r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); };
        resolve({
          mode: 'indexeddb', persistent: true,
          get: function (store, key) { return wrap(db.transaction(store).objectStore(store).get(key)); },
          all: function (store) { return wrap(db.transaction(store).objectStore(store).getAll()); },
          // ops: [{ store, put: value } | { store, del: key }], applied in one transaction (all or nothing)
          write: function (ops) {
            var names = Array.from(new Set(ops.map(function (o) { return o.store; })));
            if (!names.length) return Promise.resolve();
            return new Promise(function (res, rej) {
              var tx = db.transaction(names, 'readwrite');
              ops.forEach(function (o) { var os = tx.objectStore(o.store); if ('put' in o) os.put(o.put); else os.delete(o.del); });
              tx.oncomplete = function () { res(); };
              tx.onerror = tx.onabort = function () { rej(tx.error || new Error('Transaction aborted')); };
            });
          },
        });
      };
    });
  }

  // ---------- Memory backend, mirrored to localStorage when possible ----------
  function memoryBackend(ls) {
    var data = {};
    Object.keys(STORES).forEach(function (n) { data[n] = {}; });
    var persistent = false;
    function mirror() { var out = {}; Object.keys(data).forEach(function (n) { if (!NOT_MIRRORED[n]) out[n] = data[n]; }); return JSON.stringify(out); }
    if (ls) {
      try {
        var saved = JSON.parse(ls.getItem(FALLBACK_KEY) || 'null');
        if (saved) Object.keys(STORES).forEach(function (n) { if (saved[n] && !NOT_MIRRORED[n]) data[n] = saved[n]; });
        ls.setItem(FALLBACK_KEY, mirror()); // probe: can we write?
        persistent = true;
      } catch (e) { persistent = false; }
    }
    var b = {
      mode: persistent ? 'localstorage' : 'memory', persistent: persistent,
      get: function (store, key) { return Promise.resolve(clone(data[store][key])); },
      all: function (store) { var s = data[store]; return Promise.resolve(Object.keys(s).map(function (k) { return clone(s[k]); })); },
      write: function (ops) {
        ops.forEach(function (o) {
          if ('put' in o) data[o.store][o.put[STORES[o.store]]] = clone(o.put);
          else delete data[o.store][o.del];
        });
        if (b.persistent) {
          try { ls.setItem(FALLBACK_KEY, mirror()); }
          catch (e) { b.persistent = api.persistent = false; b.mode = api.mode = 'memory'; }
        }
        return Promise.resolve();
      },
    };
    return b;
  }

  function need() { if (!backend) throw new Error('Store.open() has not finished'); return backend; }

  // ---------- Generic API ----------
  api.get = function (store, key) { return need().get(store, key); };
  api.all = function (store) { return need().all(store); };
  api.put = function (store, value) { return need().write([{ store: store, put: value }]); };
  api.delete = function (store, key) { return need().write([{ store: store, del: key }]); };
  api.write = function (ops) { return need().write(ops); };

  api.meta = {
    get: function (key) { return need().get('meta', key).then(function (r) { return r ? r.value : undefined; }); },
    set: function (key, value) { return need().write([{ store: 'meta', put: { key: key, value: value } }]); },
  };

  function newPlayer(name) { return { id: uid(), name: String(name).trim() || 'Player', createdAt: Date.now(), isBot: false, botLevel: null }; }
  api.players = {
    list: function () { return need().all('players').then(function (ps) { return ps.sort(function (a, b) { return a.createdAt - b.createdAt; }); }); },
    add: function (name) { var p = newPlayer(name); return need().write([{ store: 'players', put: p }]).then(function () { return p; }); },
    rename: function (id, name) {
      return need().get('players', id).then(function (p) {
        if (!p) throw new Error('No such player');
        p.name = String(name).trim() || p.name;
        return need().write([{ store: 'players', put: p }]).then(function () { return p; });
      });
    },
  };

  // Per-player checkout advice settings (spec 003, FR-010): { on, sigma } where sigma is a σ set by hand (mm) or null.
  // Spec 006: a Dartbot is a player with isBot and either a level and shape, or a spread copied from a
  // player ("match my level", botFor). Saving one with an id updates it.
  api.players.saveBot = function (spec) {
    var p = Object.assign(spec.id ? {} : newPlayer(spec.name), spec, { isBot: true });
    return need().write([{ store: 'players', put: p }]).then(function () { return p; });
  };
  api.players.setCheckout = function (id, cfg) {
    return need().get('players', id).then(function (p) {
      if (!p) throw new Error('No such player');
      p.checkout = { on: !!cfg.on, sigma: cfg.sigma != null ? +cfg.sigma : null };
      return need().write([{ store: 'players', put: p }]).then(function () { return p; });
    });
  };

  // ---------- Skill-aware checkout models (spec 003, FR-014) ----------
  // A record is SkillCheckout.pack(model): { key, ... typed arrays }. The 20 most recently used are kept;
  // meta 'adviceIndex' holds [{ key, at }].
  api.advice = {
    get: function (key) {
      return need().get('advice', key).then(function (rec) {
        if (!rec) return rec;
        return touch(key, []).then(function () { return rec; });
      });
    },
    put: function (rec) { return touch(rec.key, [{ store: 'advice', put: rec }]); },
  };
  function touch(key, ops) {
    return api.meta.get('adviceIndex').then(function (idx) {
      idx = (idx || []).filter(function (e) { return e.key !== key; });
      idx.unshift({ key: key, at: Date.now() });
      idx.slice(ADVICE_KEEP).forEach(function (e) { ops.push({ store: 'advice', del: e.key }); });
      ops.push({ store: 'meta', put: { key: 'adviceIndex', value: idx.slice(0, ADVICE_KEEP) } });
      return need().write(ops);
    });
  }

  // ---------- One-time migration from the single localStorage blob (v1 app) ----------
  // Creates the default player "Me", gives every saved session that player, and copies the
  // aim-coach settings. Atomic and idempotent; the old key is kept as a backup.
  function migrate(ls) {
    var b = need();
    return api.meta.get('migration').then(function (done) {
      if (done) return done;
      return api.players.list().then(function (players) {
        var ops = [], me = players.filter(function (p) { return !p.isBot; })[0];
        if (!me) { me = newPlayer('Me'); ops.push({ store: 'players', put: me }); }
        var legacy = null;
        try { legacy = ls ? JSON.parse(ls.getItem(LEGACY_KEY) || 'null') : null; } catch (e) { legacy = null; }
        var moved = 0;
        if (legacy && legacy.v === 1 && Array.isArray(legacy.sessions)) {
          legacy.sessions.forEach(function (s) {
            if (!s || s.sample || !Array.isArray(s.throws)) return; // the sample session is regenerated, never stored
            ops.push({ store: 'sessions', put: Object.assign({}, s, { id: String(s.id || uid()), playerId: me.id }) });
            moved++;
          });
          var legacyCur = legacy.cur && legacy.cur !== 'sample' ? legacy.cur : null, byPlayer = {};
          byPlayer[me.id] = legacyCur;
          ops.push({ store: 'meta', put: { key: 'aim', value: { cur: legacyCur, curByPlayer: byPlayer, mode: legacy.mode || 'keys', model: legacy.model || 'simple', sigma: legacy.sigma != null ? legacy.sigma : 26.9 } } });
        }
        ops.push({ store: 'meta', put: { key: 'currentPlayer', value: me.id } });
        var record = { at: Date.now(), from: legacy ? LEGACY_KEY : null, sessions: moved, playerId: me.id };
        ops.push({ store: 'meta', put: { key: 'migration', value: record } });
        return b.write(ops).then(function () { return record; });
      });
    });
  }

  // ---------- Aim coach state ----------
  // The aim screens keep one in-memory object: { v: 1, playerId, sessions, cur, mode, model, sigma }.
  api.loadAim = function () {
    return api.meta.get('currentPlayer').then(function (playerId) {
      return Promise.all([need().all('sessions'), api.meta.get('aim')]).then(function (r) {
        var sessions = r[0].filter(function (s) { return s.playerId === playerId; })
          .sort(function (a, b) { return b.created - a.created; });
        var st = r[1] || {};
        // The open session is remembered per player; data from before players existed has one global `cur`
        var cur = (st.curByPlayer ? st.curByPlayer[playerId] : st.cur) || null;
        return { v: 1, playerId: playerId, sessions: sessions, cur: cur, mode: st.mode || 'keys', model: st.model || 'simple', sigma: st.sigma != null ? st.sigma : 26.9 };
      });
    });
  };

  // Writes the player's sessions (deleting removed ones) and settings in one transaction.
  // Calls are serialised; if several arrive while one is writing, only the newest state is written.
  var saving = null, queued = null;
  function writeAim(state) {
    return Promise.all([need().all('sessions'), api.meta.get('aim')]).then(function (r) {
      var stored = r[0], prev = r[1] || {}, keep = {}, ops = [];
      state.sessions.forEach(function (s) {
        if (s.sample) return;
        s.playerId = s.playerId || state.playerId;
        keep[s.id] = true;
        ops.push({ store: 'sessions', put: s });
      });
      stored.forEach(function (s) { if (s.playerId === state.playerId && !keep[s.id]) ops.push({ store: 'sessions', del: s.id }); });
      var cur = state.cur === 'sample' ? null : state.cur, byPlayer = Object.assign({}, prev.curByPlayer);
      byPlayer[state.playerId] = cur;
      ops.push({ store: 'meta', put: { key: 'aim', value: { cur: cur, curByPlayer: byPlayer, mode: state.mode, model: state.model, sigma: state.sigma } } });
      return need().write(ops);
    });
  }
  api.saveAim = function (state) {
    queued = state;
    if (!saving) {
      saving = (function loop() {
        if (!queued) { saving = null; return Promise.resolve(); }
        var s = queued; queued = null;
        return writeAim(s).catch(function (e) { console.warn('Saving failed', e); }).then(loop);
      })();
    }
    return saving;
  };

  // The player whose sessions the aim coach shows (and, later, the default player in setups).
  api.currentPlayer = function () { return api.meta.get('currentPlayer'); };
  api.setCurrentPlayer = function (id) {
    return need().get('players', id).then(function (p) {
      if (!p) throw new Error('No such player');
      return api.meta.set('currentPlayer', id);
    });
  };

  // ---------- Persistent storage (spec 005 FR-042) ----------
  // Ask the browser not to clear this site's storage on its own. Resolves true or false, or null where the
  // browser cannot say (no StorageManager). Safari decides without a prompt.
  function keepStorage(g) {
    var sm = g.navigator && g.navigator.storage;
    if (!sm || typeof sm.persist !== 'function') return Promise.resolve(null);
    return (typeof sm.persisted === 'function' ? sm.persisted() : Promise.resolve(false))
      .then(function (p) { return p || sm.persist(); })
      .then(function (r) { api.kept = !!r; return api.kept; }, function () { return null; });
  }

  // ---------- Open ----------
  // opts (for tests): { indexedDB, localStorage }; pass null to disable either.
  api.open = function (opts) {
    opts = opts || {};
    var g = typeof globalThis !== 'undefined' ? globalThis : self;
    var idb = 'indexedDB' in opts ? opts.indexedDB : (function () { try { return g.indexedDB; } catch (e) { return null; } })();
    var ls = 'localStorage' in opts ? opts.localStorage : (function () { try { return g.localStorage; } catch (e) { return null; } })();
    backend = null; saving = null; queued = null;
    var start = idb ? idbBackend(idb).catch(function (e) { console.warn('IndexedDB unavailable, using fallback storage:', e && e.message || e); return memoryBackend(ls); })
      : Promise.resolve(memoryBackend(ls));
    return start.then(function (b) {
      backend = b; api.mode = b.mode; api.persistent = b.persistent;
      if (b.persistent && !('indexedDB' in opts)) api.keeping = keepStorage(g);
      return migrate(ls);
    }).then(function (rec) { api.migration = rec; openedResolve(api); return api; });
  };

  api.LEGACY_KEY = LEGACY_KEY; api.FALLBACK_KEY = FALLBACK_KEY;
  return api;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Store;
