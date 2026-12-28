# 003: Checkout advisor, plan

**Spec:** [spec.md](spec.md), Accepted 2026-12-27
**Status:** Phase 1 implemented and checked on iPhone 2026-12-28; phase 2 maths built 2026-12-28, under 4 s on iPhone; phase 3 (cache and screens) built 2026-12-28; deviations in [tasks.md](tasks.md) and under "Deviations" below
**Shipping order:** 3 of 7, after 001 and 005
**Builds on:**
- `x01.js`: `dartScore`, `isFinishingDart`, `minDartsToFinish`;
- `engine.js`: board geometry, the worker;
- the 001 checkout line placeholder (T024).

## Constitution check

| Principle | How this plan meets it |
|---|---|
| §1 Glanceable | One line above the keypad: route, plus a percentage in skill-aware mode |
| §4 Correct maths | Standard routes tested against a published chart; skill-aware maths written as a dynamic programme with tests on cases worked by hand; the σ < 3 mm sanity test |
| §5 Feature sets apart | Skill-aware mode needs a σ and an explicit switch; standard routes work with no aim-coach data |
| Performance | Heavy maths runs in the existing worker and is cached in IndexedDB; the game screen never waits on it |

## Part A: standard routes (`js/checkout.js`, pure)

### Generation by rules (FR-001, FR-002)

**Dart alphabet:** S1–S20, D1–D20, T1–T20, 25 and Bull, which is 62 darts. Finishing darts depend on the rule (`isFinishingDart`).

**Search:** for each `rule`, each remaining score `s` from 2 to 170 and each darts-left `d` from 1 to 3, enumerate every sequence of up to d darts that ends exactly on 0 with a finishing last dart and never busts on the way. There are at most 62³ ≈ 238k sequences, enumerated once at load in about 30 ms. They are stored as `ROUTES[rule][d][s]`.

**Ranking:** the best sequence wins on a lexicographic key, in this order:
1. fewest darts;
2. the last dart's rank in the preferred doubles, D20, D16, D8, D18, D12, D10, then the other doubles from high to low, then Bull;
3. **setup quality:** the previous dart is T20, then T19, then T18, then any other treble, then a single;
4. **avoid Bull** unless it is the only finish or saves a dart (folded into 1 and 2);
5. **leave after a miss:** prefer the route whose first dart, if it lands in the single of the same number, still leaves a 2-dart finish. This is a small tie-break, and it is how charts pick S9 D16 over other 41 routes. If the chart test shows it hurts, it is dropped.
6. a stable final tie-break: higher first dart.

The ranking is data (an ordered list of comparators), so a disagreement with the chart is fixed by changing a comparator, not by special-casing a score.

**Bogey check:** a route is `null` when nothing exists. The reference table marks those scores, and a test checks the double-out list is exactly the 7 bogeys.

### Chart regression test (FR-003)

- **Fixture:** `tests/fixtures/checkout-chart.json` holds a widely used published double-out chart for 2–170: three darts from 170, plus two-dart routes up to 110.
- T001 picks the chart and records its source URL and access date in the fixture header. The routes are facts, typed in by hand and checked twice.
- **Test:** `tests/checkout.test.js` compares every score. An accepted difference must appear in `ACCEPTED_DIFFS` with a one-line reason (for example: "chart prefers D16 for parity; our rule D20-first"). Any other difference fails the test.
- **Target:** at most 10 accepted differences. More means the rules, not the list, need work.

## Part B: skill-aware advice (`engine.js` worker, new messages)

### Hit-probability matrix

For a covariance Σ and each of the 62 aim points (the region centres, as in FR-011), compute P(region | aim) over the 83 outcomes: 82 scoring regions plus a miss.

- **Method:** the existing 1 mm region-label grid (±200 mm), weighted by the Gaussian density of each cell around the aim, cut off at 4.5 standard deviations.
- **Cost:** about 62 × (9σ)² cell visits; at σ = 30 mm that is 4.5 M, about 20 ms.
- **Storage:** sparse rows, keeping outcomes with p ≥ 1e-5 and renormalising.
- **Message:** `{ type: 'hitmatrix', S }` returns the matrix. It is the input to everything below.

### P(finish this visit) (FR-011, FR-012)

A dynamic programme over (remaining score s from 2 to 170, darts left d from 1 to 3):

```
V(s, 0) = 0
V(s, d) = max over aims a of  Σ_o P(o|a) · { 1               if o finishes from s
                                           { 0               if o busts
                                           { V(s − score(o), d − 1)   otherwise }
```

- The argmax gives the first aim. The follow-up "if it hits" is the argmax at `s − score(hit)`.
- **Cost:** 169 × 3 × 62 × about 20 sparse outcomes ≈ 630k operations, so it is instant.
- **Ties (AS-6):** when two aims are within 0.5 percentage points, prefer the one with the higher expected value of the next visit's start, which uses Part C when available.

### Fewest expected visits to finish (FR-013)

W(s) is the expected number of visits to check out from s at the start of a visit. It is computed for s from 2 to 501, under the active rule.

- **Scores of 182 and up:** a bust is impossible in one visit, so the in-visit policy depends only on the current score. That is a per-dart DP over (s_cur, d) using W of lower scores, computed in increasing s.
- **Scores of 181 and below:** a bust returns the player to the visit's start score s₀, so W(s₀) appears on both sides:

  ```
  W(s₀) = 1 + min over policies of E[ W(end) ],  where end = s₀ on a bust, 0 on a finish
  ```

  - For a fixed guess x of W(s₀), the in-visit DP over (s_cur ≤ s₀, d) is linear in x.
  - x is solved by Dinkelbach/Newton iteration: re-solve the policy at x, update x, and stop when it moves by less than 1e-6. Expect 3–6 iterations.
  - Cost: about 181 × (181 × 3 × 62 × 20) × 5 iterations ≈ 600 M operations in the worst case.
  - Two reductions: (a) skip aims whose expected outcome lies entirely beyond s₀, and (b) solve s₀ in increasing order and start each x at W(s₀ − 1).
- **Budget:** at most 4 s per σ on an iPhone in the worker. If a device measurement is over budget, the fallback is to limit setup aims to the 20 trebles, the 20 big singles and the bull (41 aims), recorded as a plan deviation.
- **Reference:** the visit-level dynamic programme for darts follows Kohler, "Optimal strategies for the game of darts", *J. Oper. Res. Soc.* (1982). The plan cites it in code comments; the implementation is our own.

### Caching (FR-014)

- **Key:** Σ rounded to 1 mm (σx, σy) and ρ to 0.05, plus the checkout rule.
- **Stored** in IndexedDB store `advice` (added to `store.js`, DB version 2): `{ key, hitMatrix, V, W, policyFirstAim, createdAt }`, compressed as Float32Array buffers.
- **Precompute:** when a player's fit changes (000), or when skill-aware mode is switched on, the worker computes in the background, with low priority, chunked with `setTimeout` as `path` already does.
- **Fallback:** while computing, the line shows the standard route with a small "working…" mark.
- **Eviction:** keep the 20 most recent keys.

## Part C: UI

- **Checkout line in the game screen (001 T024):**
  - standard mode: `T20 · T20 · Bull`;
  - skill-aware mode: `Aim D20 — 38% this visit`, with the follow-up in a smaller line.
  - It updates after each dart, and after each visit in visit-total mode, where it assumes 3 darts.
- **Setup advice above 170 or on a bogey:** `Setup: aim T19 (leaves you best placed)`.
- **Settings:** "Skill-aware checkouts" toggle per player, shown only when the player has a fit or a σ set by hand (FR-010). A manual σ slider reuses the Explore slider component.
- **Reference table (FR-020):** under Train → "Checkouts". A list from 170 down to 2, with bogeys marked "no 3-dart finish" in text, and a rule picker.

## Validation

| Test | Expectation |
|---|---|
| AS-1 to AS-4 | Standard routes as written in the spec |
| AS-5 | σ = 15 mm, 40 left, 3 darts → first aim D20; P printed and stored as a snapshot |
| σ < 3 mm sanity | Skill-aware first aim equals the standard route's first dart for at least 95% of scores from 2 to 170 |
| Monte Carlo cross-check | For 5 sample states, simulate 20k visits with the chosen policy; the empirical P is within 1 percentage point of V |
| W(s) sanity | W is non-decreasing in s overall; W(2) ≥ 1; W(501) at σ = 5 mm is close to 501 ÷ (3 × expected T20 score) |

## Risks

| Risk | Mitigation |
|---|---|
| FR-013 is too slow on the phone | Measured early (T013); aim-set reduction kept as a fallback |
| The chart fixture is mistyped | Typed twice and diffed; the test reports differences per score, so errors are visible |
| Players distrust non-standard skill routes | Always show P; one tap reveals the standard route alongside |

## Deviations (phase 1, 2026-12-28)

- **Chart:** the fixture is darts501.com's checkout table (https://www.darts501.com/Check.html, accessed 2026-12-28). It covers 60 to 170 only; routes below 60 are checked by the rules tests, not against a chart.
- **Accepted differences: 28, not at most 10.** The chart contradicts itself (79 is T19 D11 but 82 is T14 D20; 102 ends on D16 but 103 on D20; 126 is T19 T19 D6), so no rule set matches it closely. The best simple ordering found leaves 28 differences, all with the same number of darts except four where the bull saves a dart. A cost table fitted to the chart reached 22, but with arbitrary weights, so the clear rules were kept. The differences are grouped by reason in `tests/checkout.test.js`.
- **Ranking, as built** (`RANKING` in `js/checkout.js`): fewest darts; no bull and no double or bull before the last dart; fewest trebles before the last dart (a single sets up more safely); set-up trebles from 10 to 20; start on T20 or T19 when that still leaves a preferred double or D4; preferred finishing dart (D20, D16, D12, D8, D18, D10, then even doubles, then odd, high to low; under straight-out singles first); best first and second set-up dart; the miss-into-single leave; higher first dart. Two changes from the plan, both found by the chart test: D12 moved above D8 and D18, and the singles-before-trebles and 10-to-20 rules were added.
- **Search:** routes are enumerated once per rule, on first use: about 30 ms on a laptop, so no precomputed table ships.
- **Set-up advice in standard mode** is shown for bogey numbers and when the darts left can't finish, at 170 or below. It aims to leave the fewest darts next, then the best double (62 with one dart: T10, leaving 32). Above 170 nothing is shown: that advice needs the visits-to-finish model of FR-013 (phase 2).

## Deviations (phase 2, 2026-12-28)

- **Where the maths lives.** `js/skill-checkout.js` is a pure module like `checkout.js`, so the tests run it under Node. The worker loads it with `importScripts` on the first `advice` message, which builds the whole model (hit matrix, W, V) in 40 ms slices and posts the result.
- **82 aim points, not 62.** Each single has two centres, the inner and outer single, and the outer bull is aimed at its own ring. Outcomes are 63, not 83: a single scores the same in either part of its sector.
- **Fine grid for tight spreads.** Under 3 mm, the hit matrix samples every σ/3 mm, not 1 mm; otherwise a 1 mm spread hits its target with too coarse a probability.
- **One loop for W.** The Newton/Dinkelbach iteration runs for every s from 2 to 501. Above 181 it settles in one or two steps, so no separate per-dart DP is needed. With memoised one-dart lines the whole model takes 0.3 s at σ 10 mm and 1.4 s at 50 mm on a Mac.
- **W rises overall, not at every step.** Some low scores are harder than higher ones: from 2, only D1 finishes and a single 1 busts, so W(2) > W(62) at σ 20 mm. The test checks W(s + 60) ≥ W(s) from 41 up and that 60-point block averages rise.
- **Sanity test at 1 mm, not under 3 mm.** At 1 mm the first aim matches the standard route for all 162 finishes. From 1.5 mm the model rightly prefers the bull for many set-ups (a 6.35 mm circle is a surer target than an 8 mm treble band at that accuracy), so agreement drops to 82% at 1.5 mm.
- **Standard route preferred when it is as good.** Among aims within 0.5 points of the best chance, the standard route's first dart is chosen when its expected visits after the dart are within 0.01 of the fewest. Otherwise the fewest visits wins (AS-6). Players know the standard routes, so a different aim is shown only when it is worth it.

## Deviations (phase 3, 2026-12-28)

- **Where the settings are.** The per-player switch and the σ set by hand are in the Match menu of the game screen, one block per player in the match. That is where checkout advice matters, and it needs no new settings screen. The slider runs from 3 to 80 mm in whole millimetres, matching the cache key; it is its own control, not the Explore slider.
- **Which spread.** A σ set by hand wins. Otherwise the player's latest aim session with at least 10 darts, using the simple (round) fit, the same σ as the Stats trend. The general (tilted) fit is not used yet, though the cache key already allows for it.
- **Page module.** `js/advice.js` holds models in memory, reads and writes the device cache, and runs builds one at a time in its own engine worker. It builds on the page when no worker can start. The aim coach emits a `fit` event when a session's fit changes; the game screen then rechecks each player's spread.
- **Texts.** As in Part C, with a middle dot for the follow-up (`Aim T19 · 14% this visit · then D12`). Setup advice reads `Setup · aim T20 · leaves you best placed`.
