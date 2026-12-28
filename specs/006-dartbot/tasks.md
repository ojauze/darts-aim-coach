# 006: Dartbot, tasks

From [plan.md](plan.md). **[P]** marks tasks that can run in parallel within their phase.

## Phase 0: spec
- [x] **T001** Amend spec FR-002 to say levels are calibrated by simulated legs, with the T20 mapping as the starting guess. Add the change to the spec's decisions log.

## Phase 1: bot core, tests first
- [x] **T002 [P]** Tests for sampling: Cholesky for round, oval and tilted Σ; sample covariance over 50k darts within 2% (FR-001, FR-004).
- [x] **T003 [P]** Tests for the aiming policy: double-in aims at D20; above 170, T20 (or the best spot when smart); finishing follows the 003 route; AS-2 (FR-003).
- [x] **T004 [P]** Test for the visit cap: the 60th visit produces `abandon-leg`; no winner; the starter rotates; 005 summaries skip the leg (FR-009).
- [x] **T005** Implement `js/bot.js`: `skill(shape, sx)`, `cholesky`, `throwDart(aim, L, rand)`, `aimFor(state, bot)`, region centres.
- [x] **T006** Add the `abandon-leg` result to `x01.js` `replay`, with its tests.

## Phase 2: calibration
- [x] **T007** `tools/calibrate-bot.js`: T20 starting guess, 2,000-leg simulation, secant steps, output `js/bot-levels.js` with a header (seed, engine version, date). Columns: round, oval, round-smart, oval-smart.
- [x] **T008** Run calibration; review the printed T20 guesses vs calibrated values, the checkout % and the abandon rate per level.
- [x] **T009** `tests/bot.slow.test.js`: AS-1 and AS-6 for every level and shape; AS-4 at level 40.

## Phase 3: match integration
- [x] **T010** Bot turn in the game screen: darts appear 0.8 s apart, fast option, reduced motion, text list (FR-005).
- [x] **T011** Undo during a bot visit: cancel the animation, pop the human visit, same bot darts on re-throw.
- [x] **T012** "Add Dartbot" in 001 setup: level slider, shape, smart toggle, "Match my level" when data exists (FR-002, FR-007, AS-5).
- [x] **T013** Bots saved as players and hidden from the aim coach picker; bot matches tagged for the 005 filter (FR-008).

## Phase 4: integration
- [x] **T014** Service worker files and cache bump; README (how to rerun calibration); set this spec to **Implemented**. (Smart bot left out of T003, T007 and T012: see the plan's deviations.)
- [ ] **T015** On iPhone: play a 501 leg against levels 40 and 80; check pace, readability and the oval spread.
