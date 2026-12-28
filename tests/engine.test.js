// Regression tests for the aim engine (spec 000), against "A Statistician Plays Darts"
// (Tibshirani, Price & Taylor, 2011). Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../engine.js');

const name = (x, y) => { const g = D.region(x, y); return g.ring === 'M' || g.ring === 'DB' || g.ring === 'SB' ? g.ring : g.ring + g.n; };
const near = (actual, expected, tol, what) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${what}: ${actual.toFixed(3)} not within ${tol} of ${expected}`);
const round = s => D.heat([s * s, 0, s * s]);
const keypad = pts => pts.map(p => { const g = D.region(p.x, p.y); return { ring: g.ring, n: g.n }; });

test('board geometry: regions and scores', () => {
  assert.deepEqual(D.region(0, 0), { ring: 'DB', n: 50 });
  assert.deepEqual(D.region(0, 10), { ring: 'SB', n: 25 });
  assert.deepEqual(D.region(0, 103), { ring: 'T', n: 20 });
  assert.deepEqual(D.region(0, 166), { ring: 'D', n: 20 });
  assert.deepEqual(D.region(0, -103), { ring: 'T', n: 3 });
  assert.deepEqual(D.region(0, 171), { ring: 'M', n: 0 });
  assert.equal(D.score(0, 103), 60);
  assert.equal(D.regionScore({ ring: 'D', n: 16 }), 32);
});

test('uniform throws over the board average 12.82 (paper)', () => {
  const { R1, R2, R3, R4, R5, R } = D, A = (a, b) => Math.PI * (b * b - a * a);
  const tot = 50 * A(0, R1) + 25 * A(R1, R2) + 210 / 20 * (A(R2, R3) + A(R4, R5) + 2 * A(R5, R) + 3 * A(R3, R4));
  near(tot / (Math.PI * R * R), 12.82, 0.01, 'uniform mean');
});

test('simple model: best aim and expected score at the paper\'s spreads', () => {
  const cases = [
    { s: 5, spot: 'T20', v: 42.97 },
    { s: 26.9, spot: 'T19', v: 15.30, t20: 14.36 },
    { s: 64.6, spot: 'S8', v: 12.20 },
  ];
  for (const c of cases) {
    const hm = round(c.s);
    assert.equal(name(hm.best.x, hm.best.y), c.spot, `best spot at sigma ${c.s}`);
    near(hm.best.v, c.v, 0.05, `best value at sigma ${c.s}`);
    if (c.t20) near(D.lookup(hm, ...D.SPOTS.T20), c.t20, 0.05, `T20 value at sigma ${c.s}`);
  }
  near(round(100).best.v, 9.65, 0.05, 'best value at sigma 100');
});

test('best aim switches from T20 to T19 near sigma 16.9 mm (paper: 16.4 on a coarser grid)', () => {
  let prev = null, at = null;
  for (let s = 16; s <= 18.0001 && at === null; s += 0.1) {
    const p = D.pathPoint(Math.round(s * 10) / 10), n = name(p.x, p.y);
    if (prev === 'T20' && n !== 'T20') at = p.sigma;
    prev = n;
  }
  assert.ok(at !== null, 'no switch found between 16 and 18 mm');
  near(at, 16.9, 0.15, 'switch point');
});

test('general model: the paper\'s two fitted covariances', () => {
  const a2 = D.heat([320.5, -154.2, 1530.9]);
  near(a2.best.v, 16.05, 0.05, 'author 2 best value');
  const a1 = D.heat([1820.6, -471.1, 4702.2]);
  near(a1.best.v, 12.79, 0.05, 'author 1 best value');
});

test('simple EM fit from keypad regions is close to unbiased', () => {
  for (const s of [8, 20, 27, 45, 65, 90]) {
    let em = 0; const K = 40;
    for (let k = 0; k < K; k++) em += D.fitSimple(keypad(D.simulate(50, s, s, 0, 1000 + k * 7 + s))).sigma;
    near(em / K, s, 0.05 * s + 0.5, `mean EM estimate for true sigma ${s}`);
  }
});

test('general EM fit recovers an oval, tilted spread', () => {
  const g = D.fitGeneral(keypad(D.simulate(200, 18, 39, -0.2, 3)));
  near(g.sx, 18, 2, 'sigma x');
  near(g.sy, 39, 3, 'sigma y');
  near(g.rho, -0.2, 0.2, 'rho');
});

test('tapped points give the exact maximum-likelihood sigma', () => {
  const pts = D.simulate(100, 20, 20, 0, 5);
  const mle = Math.sqrt(pts.reduce((a, p) => a + p.x * p.x + p.y * p.y, 0) / (2 * pts.length));
  near(D.fitSimple(pts).sigma, mle, 1e-6, 'sigma from tapped points');
});
