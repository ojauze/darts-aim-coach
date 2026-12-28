#!/usr/bin/env node
// Calibrate Dartbot levels (spec 006, FR-002, T007). Run: node tools/calibrate-bot.js
// Writes js/bot-levels.js. Never shipped to the phone.
//
// For each shape (round, oval) and level L = 20, 25 … 110:
//   1. start from the T20 guess: the σx whose expected score at the T20 centre, times 3, is L (Monte Carlo);
//   2. simulate 2,000 solo 501 double-out legs with the standard policy and a fixed seed; the average
//      leaves out legs abandoned at 60 visits, as the app's stats do (FR-009);
//   3. adjust σx (Illinois false-position steps inside a bracket) until the average is within ±0.5 of L,
//      at most 30 steps.
const fs = require('fs');
const path = require('path');
const Dn = require('../engine.js');
const B = require('../js/bot.js');
const X = require('../js/x01.js');

const SEED = 20261228, LEGS = 2000, TOL = 0.5;

// Legs that reach the cap are left out of the average, as in the app
function legAvg(S) {
  const rand = Dn.rng(SEED);
  let d = 0, p = 0, fin = 0, atD = 0, ab = 0;
  for (let i = 0; i < LEGS; i++) {
    const r = B.simulateLeg(S, rand);
    if (r.finished) { d += r.darts; p += r.points; fin++; atD += r.atDouble; } else ab++;
  }
  return { avg: 3 * p / d, checkoutPct: fin / atD, abandoned: ab / LEGS };
}
// Expected T20 score by Monte Carlo (common random numbers, so the guess is smooth in σ)
function t20(S) {
  const rand = Dn.rng(7), L = B.cholesky(S), aim = B.centre({ ring: 'T', n: 20 });
  let s = 0; const n = 20000;
  for (let i = 0; i < n; i++) s += X.dartScore(B.throwDart(aim, L, rand));
  return 3 * s / n;
}
function solve(f, target, lo, hi, x0, steps) {
  // f decreases with σ. Illinois method: false position inside a bracket, halving the stale end's value
  // so it can't stick on one side; starts by splitting the bracket at the guess.
  let a = lo, fa = f(a) - target, b = hi, fb = f(b) - target, x = x0, fx = f(x) - target, n = 1, side = 0;
  while (Math.abs(fx) > TOL && n < steps) {
    if (fx > 0) { a = x; fa = fx; if (side === 1) fb /= 2; side = 1; } else { b = x; fb = fx; if (side === -1) fa /= 2; side = -1; }
    x = a - fa * (b - a) / (fb - fa);
    fx = f(x) - target; n++;
  }
  return { x, err: fx, steps: n };
}

const out = { round: [], oval: [] }, report = [];
for (const shape of ['round', 'oval']) {
  for (const L of B.LEVELS) {
    const guess = solve(sx => t20(B.skill(shape, sx)), L, 1, 150, 20, 40).x;
    const r = solve(sx => legAvg(B.skill(shape, sx)).avg, L, 1, 150, Math.min(guess, 140), 30);
    const m = legAvg(B.skill(shape, r.x));
    out[shape].push([L, Math.round(r.x * 100) / 100]);
    report.push(`${shape.padEnd(5)} ${String(L).padStart(3)}  T20 guess σx ${guess.toFixed(2).padStart(6)}  calibrated ${r.x.toFixed(2).padStart(6)}  avg ${m.avg.toFixed(2)}  checkout ${(100 * m.checkoutPct).toFixed(1)}%  abandoned ${(100 * m.abandoned).toFixed(1)}%  (${r.steps} steps)`);
    console.log(report[report.length - 1]);
  }
}
const head = `// Dartbot levels (spec 006, FR-002), written by tools/calibrate-bot.js on ${new Date().toISOString().slice(0, 10)}.
// Do not edit by hand: rerun the script when the engine, the routes or the bot's policy change.
// Seed ${SEED}, ${LEGS} solo 501 double-out legs per step, standard policy, legs abandoned at 60 visits left out.
// Each entry is [level, σx in mm]; the oval shape has σy = 1.5 σx.
//
${report.map(l => '// ' + l).join('\n')}
`;
const body = `var BOT_LEVELS = ${JSON.stringify(out).replace(/\],\[/g, '], [')};
if (typeof module !== 'undefined' && module.exports) module.exports = BOT_LEVELS;
`;
fs.writeFileSync(path.join(__dirname, '..', 'js', 'bot-levels.js'), head + body);
console.log('Wrote js/bot-levels.js');
