// Skill-aware checkout models for the page (spec 003, T015).
// Each model (one per rounded spread and rule) is built once in the engine worker, kept in memory and
// cached on the device (Store.advice). Builds run one at a time, in the background.
//
//   Advice.skillOf(player, sessions) -> { S, sigma, source: 'hand' | 'aim' } or null
//   Advice.get(S, rule)              -> the model if ready, else null (and starts loading or building it)
//   Advice.ensure(S, rule, tag)      -> Promise of the model. A newer request with the same tag (the σ slider)
//                                       replaces a waiting one and cancels a running one.
// bus 'advice' fires with the key when a model becomes ready.
var Advice = (function () {
  var K = SkillCheckout, models = new Map(), waits = new Map(), queue = [], running = null, worker = null, seq = 0;
  var MIN_DARTS = 10; // as the aim coach and the σ trend: fewer darts give too noisy a spread

  // The spread a player's advice uses: a σ set by hand wins, else the latest aim session with 10+ darts.
  function skillOf(player, sessions) {
    var cfg = player && player.checkout || {};
    if (cfg.sigma != null) return { S: [cfg.sigma * cfg.sigma, 0, cfg.sigma * cfg.sigma], sigma: cfg.sigma, source: 'hand' };
    var s = (sessions || []).filter(function (x) { return x.playerId === player.id && !x.sample && x.throws && x.throws.length >= MIN_DARTS; })
      .sort(function (a, b) { return b.created - a.created; })[0];
    if (!s) return null;
    var fit = s.fit;
    if (!fit) { try { fit = Darts.fitSimple(s.throws); s.fit = fit; } catch (e) { return null; } }
    return { S: [fit.s, 0, fit.s], sigma: fit.sigma, source: 'aim', darts: s.throws.length, at: s.created };
  }

  function startWorker() {
    if (worker !== null) return worker;
    try {
      worker = new Worker('engine.js');
      worker.onmessage = function (e) { onMessage(e.data); };
      worker.onerror = function () { worker = false; if (running) { var r = running; running = null; queue.unshift(r); pump(); } };
    } catch (e) { worker = false; }
    return worker;
  }
  function onMessage(m) {
    if (!running || m.id !== running.id) return;
    if (m.progress !== undefined) return;
    var job = running; running = null;
    if (m.result) done(job, m.result);
    pump();
  }
  function done(job, rec) {
    var model = K.unpack(rec);
    models.set(job.key, model);
    if (Store.mode) Store.advice.put(rec).catch(function () {});
    var w = waits.get(job.key); waits.delete(job.key);
    if (w) w.forEach(function (f) { f(model); });
    if (typeof bus !== 'undefined') bus.emit('advice', job.key);
  }
  function pump() {
    if (running || !queue.length) return;
    var job = queue.shift();
    running = job;
    // The device cache first: no build when this spread was worked out before
    var cached = Store.mode ? Store.advice.get(job.key).catch(function () { return null; }) : Promise.resolve(null);
    cached.then(function (rec) {
      if (running !== job) return;
      if (rec) { running = null; done(job, rec); pump(); return; }
      var w = startWorker();
      if (w) { job.id = ++seq; w.postMessage({ type: 'advice', id: job.id, S: job.S, rule: job.rule }); return; }
      // No worker (unusual hosts): build on the page, after the current frame
      setTimeout(function () {
        var prefer = function (s, d) { var r = Checkout.route(job.rule, s, d); return r ? Checkout.code(r[0]) : null; };
        var model = K.build(job.S, job.rule, { prefer: prefer });
        if (running === job) { running = null; done(job, K.pack(model)); }
        pump();
      }, 30);
    });
  }

  function ensure(S, rule, tag) {
    var r = K.round(S), key = K.key(S, rule);
    if (models.has(key)) return Promise.resolve(models.get(key));
    return new Promise(function (resolve) {
      if (!waits.has(key)) waits.set(key, []);
      waits.get(key).push(resolve);
      if ((running && running.key === key) || queue.some(function (j) { return j.key === key; })) return;
      var job = { key: key, S: r.S, rule: rule, tag: tag || null };
      if (tag) {
        queue = queue.filter(function (j) { return j.tag !== tag; });
        if (running && running.tag === tag && running.id && worker) {
          // Sending the new job cancels the running one in the worker; its result never arrives
          running = job; job.id = ++seq; worker.postMessage({ type: 'advice', id: job.id, S: job.S, rule: job.rule });
          return;
        }
        queue.unshift(job);
      } else queue.push(job);
      pump();
    });
  }
  function get(S, rule) {
    var key = K.key(S, rule);
    if (models.has(key)) return models.get(key);
    ensure(S, rule);
    return null;
  }
  return { skillOf: skillOf, get: get, ensure: ensure, has: function (S, rule) { return models.has(K.key(S, rule)); } };
})();
