// Skill-aware checkout advice (spec 003, part B). Pure maths, no screen code: runs in the engine worker
// (importScripts) and under Node for tests.
//
// Each dart aimed at a point lands according to the player's Gaussian spread from the aim coach (spec 000).
// From that, for one spread and one checkout rule:
//   - hitMatrix: P(outcome | aim) for 82 aim points;
//   - V(s, d): the best chance of finishing this visit from s with d darts in hand (FR-011);
//   - W(s): the fewest expected visits to finish from s, 2 to 501 (FR-013). The visit-level dynamic
//     programme for darts follows Kohler, "Optimal strategies for the game of darts", J. Oper. Res. Soc. (1982);
//     the implementation is our own.

var SkillCheckout = (function () {
  var D = typeof Darts !== 'undefined' ? Darts : require('../engine.js');

  // ---------- Outcomes: what a dart can score ----------
  // 0 miss, 1–20 singles, 21–40 doubles, 41–60 trebles, 61 outer bull, 62 bull
  var NO = 63, OUT_SCORE = new Int16Array(NO), OUT_RING = [];
  OUT_RING[0] = 'M';
  for (var n = 1; n <= 20; n++) { OUT_SCORE[n] = n; OUT_SCORE[20 + n] = 2 * n; OUT_SCORE[40 + n] = 3 * n; OUT_RING[n] = 'S'; OUT_RING[20 + n] = 'D'; OUT_RING[40 + n] = 'T'; }
  OUT_SCORE[61] = 25; OUT_SCORE[62] = 50; OUT_RING[61] = 'SB'; OUT_RING[62] = 'DB';
  function outIndex(g) {
    switch (g.ring) { case 'S': return g.n; case 'D': return 20 + g.n; case 'T': return 40 + g.n; case 'SB': return 61; case 'DB': return 62; default: return 0; }
  }
  function isFinishing(o, rule) {
    var r = OUT_RING[o];
    if (rule === 'straight') return o !== 0;
    if (rule === 'master') return r === 'D' || r === 'T' || r === 'DB';
    return r === 'D' || r === 'DB';
  }

  // ---------- Aim points (FR-011): the centre of every region ----------
  var AIMS = [];
  (function () {
    var mid = function (a, b) { return (a + b) / 2; };
    function at(n, r) { var t = D.sectorAngle(n); return [r * Math.cos(t), r * Math.sin(t)]; }
    for (var n = 20; n >= 1; n--) {
      [['T', mid(D.R3, D.R4), 'T' + n], ['D', mid(D.R5, D.R), 'D' + n], ['SO', mid(D.R4, D.R5), 'S' + n], ['SI', mid(D.R2, D.R3), 'S' + n]].forEach(function (k) {
        var p = at(n, k[1]), ring = k[0] === 'SO' || k[0] === 'SI' ? 'S' : k[0];
        AIMS.push({ key: k[0] + n, code: k[2], label: k[2], ring: ring, n: n, x: p[0], y: p[1], out: outIndex({ ring: ring, n: n }) });
      });
    }
    var sb = at(20, mid(D.R1, D.R2));
    AIMS.push({ key: 'SB', code: 'SB', label: '25', ring: 'SB', n: 25, x: sb[0], y: sb[1], out: 61 });
    AIMS.push({ key: 'DB', code: 'DB', label: 'Bull', ring: 'DB', n: 50, x: 0, y: 0, out: 62 });
  })();
  var NA = AIMS.length;

  // ---------- Hit matrix (T007) ----------
  var LIM = Math.ceil(D.R) + 1, LW = 2 * LIM + 1, LABELS = null;
  function labels() {
    if (LABELS) return LABELS;
    LABELS = new Uint8Array(LW * LW);
    for (var yi = -LIM; yi <= LIM; yi++) for (var xi = -LIM; xi <= LIM; xi++) LABELS[(yi + LIM) * LW + xi + LIM] = outIndex(D.region(xi, yi));
    return LABELS;
  }
  // S = [sxx, sxy, syy] in mm². Cut off at 4.5 standard deviations; outcomes under 1e-5 dropped, rows renormalised.
  function hitMatrix(S) {
    var sxx = S[0], sxy = S[1], syy = S[2], det = sxx * syy - sxy * sxy;
    var ixx = syy / det, ixy = -sxy / det, iyy = sxx / det;
    var lamMin = (sxx + syy) / 2 - Math.sqrt((sxx - syy) * (sxx - syy) / 4 + sxy * sxy);
    var h = Math.min(1, Math.sqrt(Math.max(lamMin, 1e-6)) / 3); // 1 mm grid, finer for tight spreads
    var ex = 4.5 * Math.sqrt(sxx), ey = 4.5 * Math.sqrt(syy), L = labels(), acc = new Float64Array(NO);
    var rows = AIMS.map(function (aim) {
      acc.fill(0);
      var tot = 0, x0 = Math.ceil((aim.x - ex) / h), x1 = Math.floor((aim.x + ex) / h), y0 = Math.ceil((aim.y - ey) / h), y1 = Math.floor((aim.y + ey) / h);
      for (var yi = y0; yi <= y1; yi++) {
        var y = yi * h, dy = y - aim.y;
        for (var xi = x0; xi <= x1; xi++) {
          var x = xi * h, dx = x - aim.x, q = ixx * dx * dx + 2 * ixy * dx * dy + iyy * dy * dy;
          if (q > 20.25) continue;
          var w = Math.exp(-0.5 * q), o;
          if (h === 1) o = (xi < -LIM || xi > LIM || yi < -LIM || yi > LIM) ? 0 : L[(yi + LIM) * LW + xi + LIM];
          else o = outIndex(D.region(x, y));
          acc[o] += w; tot += w;
        }
      }
      var os = [], ps = [], keep = 0;
      for (var k = 0; k < NO; k++) { var p = acc[k] / tot; if (p >= 1e-5) { os.push(k); ps.push(p); keep += p; } }
      return { o: Uint8Array.from(os), p: Float64Array.from(ps.map(function (p) { return p / keep; })) };
    });
    return { S: S.slice(), h: h, rows: rows };
  }

  // ---------- Fewest expected visits to finish (T010, FR-013) ----------
  // W(s0) = 1 + E[visits after this one], where a bust returns to s0. W(s0) is on both sides of its own
  // equation (busts, and three misses), so for each s0 it is solved by Newton/Dinkelbach iteration:
  // with x a guess of W(s0), the best in-visit policy gives a + b·x, and x ← (1 + a) / (1 − b).
  // Values are kept as (a, b) pairs: value = a + b·x.
  function visitsDP(H, rule) {
    var lowest = rule === 'straight' ? 0 : 1, rows = H.rows;
    var FIN = new Uint8Array(NO); for (var o = 0; o < NO; o++) FIN[o] = isFinishing(o, rule) ? 1 : 0;
    var W = new Float64Array(502), SA = new Int16Array(502).fill(-1);
    W[0] = 0; if (lowest === 1) W[1] = Infinity;
    // States that can't bust and can't return to s0 don't depend on x or on s0: G1, G2 (memoised for good)
    var G = [null, new Float64Array(502).fill(NaN), new Float64Array(502).fill(NaN)];
    // One-dart lines for cur < s0: value of each aim is la + lb·x, the same for every s0 (memoised for good)
    var LA = [], LB = [];
    // Per-evaluation memo for d = 1, 2
    var stamp = 0, MS = [null, new Int32Array(502), new Int32Array(502)], MA = [null, new Float64Array(502), new Float64Array(502)], MB = [null, new Float64Array(502), new Float64Array(502)];
    var s0 = 0, x = 0, RA = 0, RB = 0, bestAim = -1;

    function lines(cur) {
      if (LA[cur]) return;
      var la = new Float64Array(NA), lb = new Float64Array(NA);
      for (var a = 0; a < NA; a++) {
        var ro = rows[a].o, rp = rows[a].p, A = 0, B = 0;
        for (var k = 0; k < ro.length; k++) {
          var r = cur - OUT_SCORE[ro[k]];
          if (r === 0 ? !FIN[ro[k]] : r <= lowest) B += rp[k];       // bust: back to s0
          else if (r > 0) A += rp[k] * W[r];
        }
        la[a] = A; lb[a] = B;
      }
      LA[cur] = la; LB[cur] = lb;
    }
    function F(cur, d) {
      if (d === 0) { if (cur === s0) { RA = 0; RB = 1; } else { RA = W[cur]; RB = 0; } return; }
      var free = cur < s0 && cur > 60 * d + 1;
      if (free && d < 3 && G[d][cur] === G[d][cur]) { RA = G[d][cur]; RB = 0; return; }
      if (!free && d < 3 && cur < s0 + 1 && MS[d][cur] === stamp) { RA = MA[d][cur]; RB = MB[d][cur]; return; }
      var bv = Infinity, ba = 0, bb = 0, bi = -1, a;
      if (d === 1 && cur < s0) {
        lines(cur);
        var la = LA[cur], lb = LB[cur];
        for (a = 0; a < NA; a++) { var v1 = la[a] + lb[a] * x; if (v1 < bv) { bv = v1; ba = la[a]; bb = lb[a]; bi = a; } }
      } else {
        for (a = 0; a < NA; a++) {
          var ro = rows[a].o, rp = rows[a].p, A = 0, B = 0;
          for (var k = 0; k < ro.length; k++) {
            var o = ro[k], r = cur - OUT_SCORE[o];
            if (r === 0) { if (!FIN[o]) B += rp[k]; }
            else if (r <= lowest) B += rp[k];
            else { F(r, d - 1); A += rp[k] * RA; B += rp[k] * RB; }
          }
          var v = A + B * x;
          if (v < bv) { bv = v; ba = A; bb = B; bi = a; }
        }
      }
      if (d === 3) bestAim = bi;
      else if (free) G[d][cur] = ba;
      else { MS[d][cur] = stamp; MA[d][cur] = ba; MB[d][cur] = bb; }
      RA = ba; RB = bb;
    }
    // run(upTo): solve s0 = next … upTo, in increasing order (each needs W below it); returns true when done
    var next = lowest + 1;
    function run(upTo) {
      for (; next <= Math.min(upTo, 501); next++) {
        s0 = next;
        x = W[s0 - 1] > 0 && isFinite(W[s0 - 1]) ? W[s0 - 1] : 1;
        for (var it = 0; it < 60; it++) {
          stamp++;
          F(s0, 3);
          var nx = (1 + RA) / (1 - RB);
          var done = Math.abs(nx - x) <= 1e-10 * Math.max(1, nx);
          x = nx;
          if (done) break;
        }
        W[s0] = x; SA[s0] = bestAim;
      }
      return next > 501;
    }
    return { W: W, SA: SA, run: run, progress: function () { return (next - lowest - 1) / (501 - lowest); } };
  }

  // ---------- Best chance of finishing this visit (T008, T011) ----------
  // V(s, d) = max over aims of Σ P(o | aim) · [1 if o finishes, 0 if it busts, else V(s − score(o), d − 1)].
  // Aims within 0.5 percentage points of the best are separated by where they leave the player:
  // the lowest expected visits W after the dart (AS-6).
  var TIE = 0.005;
  function aimValues(H, rule, V, stride, W, s, d, a, FIN) {
    var lowest = rule === 'straight' ? 0 : 1, ro = H.rows[a].o, rp = H.rows[a].p, v = 0, after = 0;
    for (var k = 0; k < ro.length; k++) {
      var o = ro[k], r = s - OUT_SCORE[o];
      if (r === 0) { if (FIN[o]) v += rp[k]; else after += rp[k] * W[s]; }
      else if (r <= lowest) after += rp[k] * W[s];
      else { if (d > 1 && r < stride) v += rp[k] * V[(d - 1) * stride + r]; after += rp[k] * W[r]; }
    }
    return [v, after];
  }
  // prefer(s, d): the standard route's first dart (Checkout.code), shown when it is as good as the best:
  // within 0.5 points of the best chance and within 0.01 of the fewest visits after. Players know the
  // standard routes; a skill route is shown only when it is worth it.
  var SAME_AFTER = 0.01;
  function finishDP(H, rule, W, prefer) {
    var lowest = rule === 'straight' ? 0 : 1, smax = rule === 'double' ? 170 : 180, stride = smax + 1;
    var FIN = new Uint8Array(NO); for (var o = 0; o < NO; o++) FIN[o] = isFinishing(o, rule) ? 1 : 0;
    var V = new Float64Array(4 * stride), A = new Int16Array(4 * stride).fill(-1);
    for (var d = 1; d <= 3; d++) {
      for (var s = lowest + 1; s <= smax; s++) {
        var vs = new Float64Array(NA), af = new Float64Array(NA), best = 0;
        for (var a = 0; a < NA; a++) { var r = aimValues(H, rule, V, stride, W, s, d, a, FIN); vs[a] = r[0]; af[a] = r[1]; if (r[0] > best) best = r[0]; }
        if (best <= 0) continue;
        var bi = -1;
        for (a = 0; a < NA; a++) if (vs[a] >= best - TIE && (bi < 0 || af[a] < af[bi] - 1e-12 || (Math.abs(af[a] - af[bi]) <= 1e-12 && vs[a] > vs[bi]))) bi = a;
        var std = prefer && prefer(s, d), si = -1;
        if (std) for (a = 0; a < NA; a++) if (AIMS[a].code === std && vs[a] >= best - TIE && af[a] <= af[bi] + SAME_AFTER && (si < 0 || vs[a] > vs[si])) si = a;
        if (si >= 0) bi = si;
        V[d * stride + s] = vs[bi]; A[d * stride + s] = bi;
      }
    }
    return { V: V, A: A, smax: smax, stride: stride, FIN: FIN };
  }

  // ---------- Model and advice ----------
  // build: everything for one spread and rule. onProgress(f) is optional (0..1).
  // opts.prefer(s, d): the standard first dart's code, or null (see finishDP).
  // builder: the same work in slices, for the worker (T012): step(ms) works for about ms milliseconds and
  // returns the fraction done; model() is ready once step returns 1.
  function builder(S, rule, opts) {
    opts = opts || {};
    var H = hitMatrix(S), vis = visitsDP(H, rule), m = null, upTo = 0;
    function step(ms) {
      if (m) return 1;
      var t0 = Date.now();
      while (Date.now() - t0 < ms) { upTo += 8; if (vis.run(upTo)) break; }
      if (vis.progress() < 1) return 0.97 * vis.progress();
      var fin = finishDP(H, rule, vis.W, opts.prefer);
      m = { S: S.slice(), rule: rule, H: H, W: vis.W, SA: vis.SA, V: fin.V, A: fin.A, smax: fin.smax, stride: fin.stride, FIN: fin.FIN };
      return 1;
    }
    return { step: step, model: function () { return m; } };
  }
  function build(S, rule, opts) { var b = builder(S, rule, opts); while (b.step(1e9) < 1); return b.model(); }
  // ---------- Cache key and storage form (FR-014) ----------
  // Σ is rounded to 1 mm (σx, σy) and ρ to 0.05; the model is built from the rounded Σ, so it matches its key.
  function round(S) {
    var sx = Math.max(1, Math.round(Math.sqrt(S[0]))), sy = Math.max(1, Math.round(Math.sqrt(S[2])));
    var rho = Math.round(S[1] / Math.sqrt(S[0] * S[2]) / 0.05) * 0.05;
    rho = Math.max(-0.9, Math.min(0.9, Math.round(rho * 100) / 100)) || 0;
    return { sx: sx, sy: sy, rho: rho, S: [sx * sx, rho * sx * sy, sy * sy] };
  }
  function key(S, rule) { var r = round(S); return rule + ':' + r.sx + ':' + r.sy + ':' + r.rho.toFixed(2); }
  // pack: compact typed arrays (Float32 probabilities), for postMessage and IndexedDB. unpack: back to a model.
  function pack(m) {
    var rows = m.H.rows, n = 0, a;
    for (a = 0; a < NA; a++) n += rows[a].o.length;
    var off = new Uint16Array(NA + 1), o = new Uint8Array(n), p = new Float32Array(n), k = 0;
    for (a = 0; a < NA; a++) { off[a] = k; o.set(rows[a].o, k); p.set(rows[a].p, k); k += rows[a].o.length; }
    off[NA] = k;
    return { key: key(m.S, m.rule), rule: m.rule, S: m.S.slice(), off: off, o: o, p: p,
      W: new Float32Array(m.W), SA: m.SA, V: new Float32Array(m.V), A: m.A };
  }
  function unpack(d) {
    var smax = d.rule === 'double' ? 170 : 180, FIN = new Uint8Array(NO), rows = [];
    for (var j = 0; j < NO; j++) FIN[j] = isFinishing(j, d.rule) ? 1 : 0;
    for (var a = 0; a < NA; a++) rows.push({ o: d.o.subarray(d.off[a], d.off[a + 1]), p: d.p.subarray(d.off[a], d.off[a + 1]) });
    var W = new Float64Array(d.W); if (d.rule !== 'straight') W[1] = Infinity;
    return { key: d.key, S: d.S, rule: d.rule, H: { S: d.S, rows: rows }, W: W, SA: d.SA, V: d.V, A: d.A, smax: smax, stride: smax + 1, FIN: FIN };
  }
  function visitP(m, s, d) { return s > m.smax || s < 0 ? 0 : m.V[d * m.stride + s]; }
  function visits(m, s) { return m.W[s]; }
  function candidates(m, s, d) {
    if (s > m.smax || visitP(m, s, d) <= 0) return [];
    return AIMS.map(function (aim, a) { var r = aimValues(m.H, m.rule, m.V, m.stride, m.W, s, d, a, m.FIN); return { aim: aim, v: r[0], after: r[1] }; });
  }
  // Set-up aim mid-visit (fewer than 3 darts, no finish possible): fewest expected visits after the visit,
  // a bust counting as W(s) since the visit's start isn't known here.
  function setupAim(m, s, d) {
    if (s > 501) return AIMS[0];
    if (d === 3) return AIMS[m.SA[s]];
    var lowest = m.rule === 'straight' ? 0 : 1, rows = m.H.rows, memo = {};
    function E(cur, k) {
      if (k === 0) return m.W[cur];
      var key = cur * 4 + k; if (memo[key] !== undefined) return memo[key];
      var bv = Infinity;
      for (var a = 0; a < NA; a++) {
        var ro = rows[a].o, rp = rows[a].p, v = 0;
        for (var j = 0; j < ro.length; j++) {
          var r = cur - OUT_SCORE[ro[j]];
          if (r === 0) v += m.FIN[ro[j]] ? 0 : rp[j] * m.W[s];
          else if (r <= lowest) v += rp[j] * m.W[s];
          else v += rp[j] * E(r, k - 1);
        }
        if (v < bv) bv = v;
      }
      return (memo[key] = bv);
    }
    var best = null, bv = Infinity;
    AIMS.forEach(function (aim, a) {
      var ro = rows[a].o, rp = rows[a].p, v = 0;
      for (var j = 0; j < ro.length; j++) {
        var r = s - OUT_SCORE[ro[j]];
        if (r === 0) v += m.FIN[ro[j]] ? 0 : rp[j] * m.W[s];
        else if (r <= lowest) v += rp[j] * m.W[s];
        else v += rp[j] * E(r, d - 1);
      }
      if (v < bv) { bv = v; best = aim; }
    });
    return best;
  }
  // FR-012 / FR-013: the first aim, the chance of finishing this visit, and the follow-up if it hits;
  // or, with no finish this visit, the set-up aim.
  function advise(m, s, d) {
    var lowest = m.rule === 'straight' ? 0 : 1;
    if (!(s > lowest) || d < 1) return null;
    var a = s <= m.smax ? m.A[d * m.stride + s] : -1;
    if (a >= 0) {
      var aim = AIMS[a], p = m.V[d * m.stride + s], r = s - OUT_SCORE[aim.out], next = null;
      if (d > 1 && r > lowest && r <= m.smax && m.A[(d - 1) * m.stride + r] >= 0) next = AIMS[m.A[(d - 1) * m.stride + r]];
      return { aim: aim, p: p, pct: Math.round(p * 100), next: next, setup: null, visits: m.W[s] };
    }
    return { aim: null, p: 0, pct: 0, next: null, setup: setupAim(m, s, d), visits: s <= 501 ? m.W[s] : null };
  }

  return {
    AIMS: AIMS, OUT_SCORE: OUT_SCORE, outIndex: outIndex, isFinishing: isFinishing, TIE: TIE, SAME_AFTER: SAME_AFTER,
    hitMatrix: hitMatrix, build: build, builder: builder, round: round, key: key, pack: pack, unpack: unpack, visitP: visitP, visits: visits, candidates: candidates, advise: advise,
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = SkillCheckout;
