// Darts aim engine: board geometry, expected-score heatmaps (FFT) and skill fitting (EM).
// Method: Tibshirani, Price & Taylor, "A Statistician Plays Darts", JRSS-A 174 (2011).
// Runs as a Web Worker, as a plain <script> (fallback and shared geometry), or under Node for tests.

var Darts = (function () {
  // Board radii in mm (BDO rules, as used in the paper)
  var R1 = 6.35, R2 = 15.9, R3 = 99, R4 = 107, R5 = 162, R = 170;
  var ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  var TAU = 2 * Math.PI, SECTOR = Math.PI / 10;

  function sectorIndex(x, y) {
    var phi = (Math.PI / 2 + Math.PI / 20 - Math.atan2(y, x)) % TAU;
    if (phi < 0) phi += TAU;
    return Math.floor(phi / SECTOR) % 20;
  }
  function sectorAngle(n) { return Math.PI / 2 - ORDER.indexOf(n) * SECTOR; }

  // Region of a point: {ring: 'DB'|'SB'|'S'|'D'|'T'|'M', n}
  function region(x, y) {
    var r = Math.hypot(x, y);
    if (r > R) return { ring: 'M', n: 0 };
    if (r <= R1) return { ring: 'DB', n: 50 };
    if (r <= R2) return { ring: 'SB', n: 25 };
    var n = ORDER[sectorIndex(x, y)];
    if (r <= R3) return { ring: 'S', n: n };
    if (r <= R4) return { ring: 'T', n: n };
    if (r <= R5) return { ring: 'S', n: n };
    return { ring: 'D', n: n };
  }
  function regionScore(g) {
    return g.ring === 'M' ? 0 : g.ring === 'DB' ? 50 : g.ring === 'SB' ? 25 :
      g.ring === 'D' ? 2 * g.n : g.ring === 'T' ? 3 * g.n : g.n;
  }
  function score(x, y) {
    var r = x * x + y * y;
    if (r > R * R) return 0;
    if (r <= R1 * R1) return 50;
    if (r <= R2 * R2) return 25;
    var n = ORDER[sectorIndex(x, y)];
    if (r <= R3 * R3) return n;
    if (r <= R4 * R4) return 3 * n;
    if (r <= R5 * R5) return n;
    return 2 * n;
  }

  // ---------- FFT ----------
  function fft(re, im, inverse) {
    var n = re.length, i, j, k, len;
    for (i = 1, j = 0; i < n; i++) {
      var bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { var t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (len = 2; len <= n; len <<= 1) {
      var ang = (inverse ? 2 : -2) * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), half = len >> 1;
      for (i = 0; i < n; i += len) {
        var cr = 1, ci = 0;
        for (k = 0; k < half; k++) {
          var a = i + k, b = a + half;
          var xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
          var ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
        }
      }
    }
    if (inverse) for (i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
  function fft2(re, im, N, inverse) {
    var rr = new Float64Array(N), ri = new Float64Array(N), i, j;
    for (i = 0; i < N; i++) {
      var o = i * N;
      for (j = 0; j < N; j++) { rr[j] = re[o + j]; ri[j] = im[o + j]; }
      fft(rr, ri, inverse);
      for (j = 0; j < N; j++) { re[o + j] = rr[j]; im[o + j] = ri[j]; }
    }
    for (j = 0; j < N; j++) {
      for (i = 0; i < N; i++) { rr[i] = re[i * N + j]; ri[i] = im[i * N + j]; }
      fft(rr, ri, inverse);
      for (i = 0; i < N; i++) { re[i * N + j] = rr[i]; im[i * N + j] = ri[i]; }
    }
  }

  // ---------- Expected-score heatmaps ----------
  // Two grids: 1 mm for tight spreads, 2 mm (wider period, less wrap-around) for wide ones.
  var N = 512, VIEW = 200; // heatmap covers aim points in [-VIEW, VIEW) mm
  var grids = {};
  function grid(h) {
    if (grids[h]) return grids[h];
    var re = new Float64Array(N * N), im = new Float64Array(N * N), sub = 4, lim = R + 2 * h;
    for (var row = 0; row < N; row++) {
      var y0 = ((row + N / 2) % N - N / 2) * h; // row 0 is y = 0 (wrapped layout)
      if (Math.abs(y0) > lim) continue;
      for (var col = 0; col < N; col++) {
        var x0 = ((col + N / 2) % N - N / 2) * h;
        if (Math.abs(x0) > lim) continue;
        var s = 0; // cell-averaged score (sub x sub samples)
        for (var a = 0; a < sub; a++) for (var b = 0; b < sub; b++)
          s += score(x0 + ((b + 0.5) / sub - 0.5) * h, y0 + ((a + 0.5) / sub - 0.5) * h);
        re[row * N + col] = s / (sub * sub);
      }
    }
    fft2(re, im, N, false);
    return (grids[h] = { h: h, re: re, im: im });
  }

  // Expected score for every aim point, spread covariance S = [sxx, sxy, syy] (mm^2).
  function heat(S) {
    var sxx = S[0], sxy = S[1], syy = S[2];
    var h = Math.max(sxx, syy) <= 625 ? 1 : 2; // sd <= 25 mm -> 1 mm grid
    var g = grid(h), re = new Float64Array(g.re), im = new Float64Array(g.im);
    var df = 1 / (N * h), c = -2 * Math.PI * Math.PI;
    for (var row = 0; row < N; row++) {
      var fy = (row < N / 2 ? row : row - N) * df;
      for (var col = 0; col < N; col++) {
        var fx = (col < N / 2 ? col : col - N) * df;
        var H = Math.exp(c * (sxx * fx * fx + 2 * sxy * fx * fy + syy * fy * fy));
        re[row * N + col] *= H; im[row * N + col] *= H;
      }
    }
    fft2(re, im, N, true);
    var W = Math.round(2 * VIEW / h), out = new Float32Array(W * W), best = -1, bi = 0, min = Infinity;
    // out sample (r, c) sits at x = -VIEW + c*h, y = VIEW - r*h
    for (var r = 0; r < W; r++) {
      var y = VIEW - r * h, gr = ((Math.round(y / h) % N) + N) % N;
      for (var cc = 0; cc < W; cc++) {
        var x = -VIEW + cc * h, gc = ((Math.round(x / h) % N) + N) % N;
        var v = re[gr * N + gc];
        out[r * W + cc] = v;
        if (v > best) { best = v; bi = r * W + cc; }
        if (v < min) min = v;
      }
    }
    var br = Math.floor(bi / W), bc = bi % W;
    var dx = refine(out, W, br, bc, 0), dy = refine(out, W, br, bc, 1);
    var hm = { W: W, h: h, data: out, min: min, max: best };
    hm.best = { x: -VIEW + (bc + dx) * h, y: VIEW - (br + dy) * h, v: best };
    return hm;
  }
  function refine(d, W, r, c, axis) { // parabolic sub-cell peak
    var a, b, m = d[r * W + c];
    if (axis === 0) { if (c < 1 || c > W - 2) return 0; a = d[r * W + c - 1]; b = d[r * W + c + 1]; }
    else { if (r < 1 || r > W - 2) return 0; a = d[(r - 1) * W + c]; b = d[(r + 1) * W + c]; }
    var den = a - 2 * m + b;
    return den < 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - b) / den)) : 0;
  }
  // Bilinear lookup of a heatmap at (x, y) mm
  function lookup(hm, x, y) {
    var fc = (x + VIEW) / hm.h, fr = (VIEW - y) / hm.h, W = hm.W;
    var c0 = Math.max(0, Math.min(W - 2, Math.floor(fc))), r0 = Math.max(0, Math.min(W - 2, Math.floor(fr)));
    var tx = Math.max(0, Math.min(1, fc - c0)), ty = Math.max(0, Math.min(1, fr - r0)), d = hm.data;
    return (d[r0 * W + c0] * (1 - tx) + d[r0 * W + c0 + 1] * tx) * (1 - ty) +
      (d[(r0 + 1) * W + c0] * (1 - tx) + d[(r0 + 1) * W + c0 + 1] * tx) * ty;
  }
  var SPOTS = {
    T20: [0, 103], T19: [103 * Math.cos(sectorAngle(19)), 103 * Math.sin(sectorAngle(19))], Bull: [0, 0]
  };

  // ---------- Skill fitting ----------
  // A throw is {ring, n} (keypad) or {x, y} (tapped landing spot). All throws aimed at the bullseye.
  var RINGS = { DB: [[0, R1]], SB: [[R1, R2]], S: [[R2, R3], [R4, R5]], T: [[R3, R4]], D: [[R5, R]], M: [[R, Infinity]] };

  // E[r^2 | r in union of annuli] for the isotropic model with variance s (stable in log space)
  function condR2(ann, s) {
    var m = Infinity, i;
    for (i = 0; i < ann.length; i++) m = Math.min(m, ann[i][0] * ann[i][0] / (2 * s));
    var num = 0, den = 0;
    for (i = 0; i < ann.length; i++) {
      var a = ann[i][0], b = ann[i][1];
      var ea = Math.exp(-a * a / (2 * s) + m), eb = b === Infinity ? 0 : Math.exp(-b * b / (2 * s) + m);
      num += (a * a + 2 * s) * ea - (b === Infinity ? 0 : (b * b + 2 * s) * eb);
      den += ea - eb;
    }
    if (!(den > 0)) { var lo = ann[0][0], hi = ann[0][1] === Infinity ? lo : ann[0][1]; return (lo * lo + hi * hi) / 2 || 2 * s; }
    return num / den;
  }

  function fitSimple(throws) {
    var n = throws.length, s = 400, it;
    if (!n) return null;
    for (it = 0; it < 500; it++) {
      var C = 0;
      for (var i = 0; i < n; i++) {
        var t = throws[i];
        C += t.x !== undefined ? t.x * t.x + t.y * t.y : condR2(RINGS[t.ring], s);
      }
      var ns = Math.max(0.25, C / (2 * n));
      if (Math.abs(ns - s) < 1e-9 * s) { s = ns; break; }
      s = ns;
    }
    return { sigma: Math.sqrt(s), s: s, iterations: it + 1 };
  }

  function rng(seed) { // mulberry32
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  // Uniform samples over a keypad region (importance-sampling proposal)
  function regionSamples(t, m, rand) {
    var ann = t.ring === 'M' ? [[R, 4 * R]] : RINGS[t.ring], full = t.ring === 'DB' || t.ring === 'SB' || t.ring === 'M';
    var areas = ann.map(function (a) { return a[1] * a[1] - a[0] * a[0]; }), tot = areas.reduce(function (p, q) { return p + q; }, 0);
    var th0 = full ? 0 : sectorAngle(t.n), xs = new Float64Array(m), ys = new Float64Array(m);
    for (var k = 0; k < m; k++) {
      var u = rand() * tot, j = 0;
      while (j < ann.length - 1 && u > areas[j]) { u -= areas[j]; j++; }
      var a = ann[j][0], b = ann[j][1], r = Math.sqrt(a * a + (b * b - a * a) * rand());
      var th = full ? rand() * TAU : th0 + (rand() - 0.5) * SECTOR;
      xs[k] = r * Math.cos(th); ys[k] = r * Math.sin(th);
    }
    return { xs: xs, ys: ys };
  }

  function fitGeneral(throws, opts) {
    var n = throws.length;
    if (!n) return null;
    var m = (opts && opts.samples) || 2000, iters = (opts && opts.iterations) || 120, rand = rng(7), cache = {};
    var simple = fitSimple(throws), sxx = simple.s, syy = simple.s, sxy = 0;
    var obs = throws.map(function (t) {
      if (t.x !== undefined) return { x: t.x, y: t.y };
      var key = t.ring + t.n;
      return cache[key] || (cache[key] = regionSamples(t, t.ring === 'M' ? 2 * m : m, rand));
    });
    var lw = new Float64Array(4 * m);
    for (var it = 0; it < iters; it++) {
      var det = sxx * syy - sxy * sxy, ia = syy / det, ib = -sxy / det, ic = sxx / det;
      var Axx = 0, Axy = 0, Ayy = 0, memo = new Map();
      for (var i = 0; i < n; i++) {
        var o = obs[i];
        if (o.x !== undefined) { Axx += o.x * o.x; Axy += o.x * o.y; Ayy += o.y * o.y; continue; }
        var e = memo.get(o);
        if (!e) {
          var xs = o.xs, ys = o.ys, L = xs.length, mx = -Infinity, k;
          for (k = 0; k < L; k++) {
            lw[k] = -0.5 * (ia * xs[k] * xs[k] + 2 * ib * xs[k] * ys[k] + ic * ys[k] * ys[k]);
            if (lw[k] > mx) mx = lw[k];
          }
          var W = 0, exx = 0, exy = 0, eyy = 0;
          for (k = 0; k < L; k++) {
            var w = Math.exp(lw[k] - mx);
            W += w; exx += w * xs[k] * xs[k]; exy += w * xs[k] * ys[k]; eyy += w * ys[k] * ys[k];
          }
          e = [exx / W, exy / W, eyy / W]; memo.set(o, e);
        }
        Axx += e[0]; Axy += e[1]; Ayy += e[2];
      }
      sxx = Math.max(0.25, Axx / n); syy = Math.max(0.25, Ayy / n); sxy = Axy / n;
      var lim = 0.98 * Math.sqrt(sxx * syy); if (Math.abs(sxy) > lim) sxy = Math.sign(sxy) * lim;
    }
    return { S: [sxx, sxy, syy], sx: Math.sqrt(sxx), sy: Math.sqrt(syy), rho: sxy / Math.sqrt(sxx * syy) };
  }

  // Simulate throws aimed at the bull (sample data and tests)
  function simulate(n, sx, sy, rho, seed) {
    var rand = rng(seed || 1), out = [];
    for (var i = 0; i < n; i++) {
      var u = Math.max(1e-12, rand()), v = rand(), r = Math.sqrt(-2 * Math.log(u));
      var z1 = r * Math.cos(TAU * v), z2 = r * Math.sin(TAU * v);
      var x = sx * z1, y = sy * (rho * z1 + Math.sqrt(1 - rho * rho) * z2);
      out.push({ x: x, y: y });
    }
    return out;
  }

  // Optimal-aim path over sigma (isotropic model)
  function pathPoint(sigma) {
    var hm = heat([sigma * sigma, 0, sigma * sigma]);
    return {
      sigma: sigma, x: hm.best.x, y: hm.best.y, v: hm.best.v,
      t20: lookup(hm, SPOTS.T20[0], SPOTS.T20[1]), bull: lookup(hm, 0, 0)
    };
  }

  return {
    R1: R1, R2: R2, R3: R3, R4: R4, R5: R5, R: R, ORDER: ORDER, VIEW: VIEW, SPOTS: SPOTS,
    score: score, region: region, regionScore: regionScore, sectorAngle: sectorAngle, sectorIndex: sectorIndex,
    heat: heat, lookup: lookup, fitSimple: fitSimple, fitGeneral: fitGeneral, simulate: simulate,
    pathPoint: pathPoint, condR2: condR2, rng: rng, regionSamples: regionSamples
  };
})();

// ---------- Worker protocol ----------
(function () {
  var inWorker = typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope;
  if (typeof module !== 'undefined' && module.exports) module.exports = Darts;
  if (!inWorker) return;
  var pathJob = 0, adviceJob = 0;
  self.onmessage = function (ev) {
    var m = ev.data;
    try {
      if (m.type === 'heat') {
        var hm = Darts.heat(m.S);
        self.postMessage({ id: m.id, result: hm }, [hm.data.buffer]);
      } else if (m.type === 'fit') {
        var res = m.model === 'general' ? Darts.fitGeneral(m.throws) : Darts.fitSimple(m.throws);
        self.postMessage({ id: m.id, result: res });
      } else if (m.type === 'advice') {
        // Spec 003 (T012): skill-aware checkout model for one spread and rule, in slices with progress.
        // A newer advice request cancels this one.
        if (typeof SkillCheckout === 'undefined') importScripts('js/formats.js', 'js/x01.js', 'js/checkout.js', 'js/skill-checkout.js');
        var ajob = ++adviceJob, t0 = Date.now();
        var prefer = function (s, d) { var r = Checkout.route(m.rule, s, d); return r ? Checkout.code(r[0]) : null; };
        var b = SkillCheckout.builder(SkillCheckout.round(m.S).S, m.rule, { prefer: prefer });
        var slice = function () {
          if (ajob !== adviceJob) { self.postMessage({ id: m.id, cancelled: true }); return; }
          var f = b.step(40);
          if (f < 1) { self.postMessage({ id: m.id, progress: f }); setTimeout(slice, 0); return; }
          self.postMessage({ id: m.id, result: SkillCheckout.pack(b.model()), ms: Date.now() - t0 });
        };
        slice();
      } else if (m.type === 'path') {
        var job = ++pathJob, sig = m.from || 0, step = m.step || 0.5, to = m.to || 100;
        var tick = function () {
          if (job !== pathJob) return;
          var pts = [];
          for (var k = 0; k < 4 && sig <= to + 1e-9; k++, sig += step) pts.push(Darts.pathPoint(Math.round(sig * 10) / 10));
          var done = sig > to + 1e-9;
          self.postMessage({ id: m.id, progress: pts, done: done });
          if (!done) setTimeout(tick, 0);
        };
        tick();
      }
    } catch (err) {
      self.postMessage({ id: m.id, error: String(err && err.message || err) });
    }
  };
})();
