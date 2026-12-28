# 003: Checkout advisor, tasks

From [plan.md](plan.md). **[P]** marks tasks that can run in parallel within their phase.

## Phase 1: standard routes
- [x] **T001** Choose the published double-out chart and record its source URL and access date. Type it into `tests/fixtures/checkout-chart.json` twice, independently, and diff the two copies. darts501.com (https://www.darts501.com/Check.html), accessed 2026-12-28. It covers 60 to 170. Both copies were identical; every route adds up and ends on a double or the bull.
- [x] **T002 [P]** `tests/checkout.test.js`: AS-1 to AS-4; `null` for the 7 bogeys under double-out; master-out and straight-out examples (FR-002, edge cases). Also: every route for every rule, score and darts-left is legal and uses the fewest darts (checked against `X01.minDartsToFinish`); set-up advice cases. Master-out and straight-out have three scores with no 3-dart finish too: 163, 166, 169.
- [x] **T003 [P]** Chart comparison test with an `ACCEPTED_DIFFS` list of at most 10 entries, each with a reason (FR-003). **Deviation:** 28 accepted differences, not at most 10; the chart contradicts itself. See the plan's Deviations section.
- [x] **T004** Implement `js/checkout.js`: dart alphabet, enumeration, comparator list, `ROUTES[rule][d][s]` (FR-001). Tune the comparators until T002 and T003 pass. About 30 ms per rule, built on first use.
- [x] **T005** Checkout line in the 001 game screen, standard mode: updates per dart and per visit; nothing shown before double-in (FR-012 display, edge case). The line keeps its space when empty, so the keypad never moves under the thumb. It is a polite live region for screen readers.
- [x] **T006** Reference table under Train → Checkouts, with a rule picker and bogeys marked in text (FR-020). Train is no longer a placeholder: it holds this table until the drills (004) arrive.

## Phase 2: skill-aware maths (worker)
- [ ] **T007** `hitmatrix` message: sparse 62 × 83 matrix from the 1 mm label grid. Test that rows sum to 1, and that at σ = 1 mm, P(T20 | aim T20) > 0.99.
- [ ] **T008** `visitP` DP for V(s, d) with the first aim and follow-up (FR-011, FR-012). Tests: AS-5; a Monte Carlo cross-check within 1 percentage point on 5 states.
- [ ] **T009** σ < 3 mm sanity test: at least 95% agreement with the standard first dart.
- [ ] **T010** `visits` DP for W(s), s = 2–501: the per-dart DP for s ≥ 182; the Dinkelbach loop for s ≤ 181 (FR-013). Tests: the W sanity checks in the plan.
- [ ] **T011** Tie preference within 0.5 percentage points uses W (AS-6). Test on a constructed near-tie.
- [ ] **T012** Chunked background run with progress; cancel when Σ changes.
- [ ] **T013** Measure the full precompute on a real iPhone at σ = 10, 25 and 50 mm. If it takes more than 4 s, switch setup to the 41-aim set and note the deviation in this plan.

## Phase 3: cache and UI
- [ ] **T014** `store.js` DB version 2: `advice` store, key scheme, Float32 buffers, keep the 20 most recent (FR-014).
- [ ] **T015** Trigger precompute when a fit changes and when skill-aware mode is switched on; show standard routes with "working…" until ready.
- [ ] **T016** Skill-aware checkout line: first aim, P %, follow-up; setup advice above 170 and on bogeys (FR-012, FR-013).
- [ ] **T017** Per-player "Skill-aware checkouts" toggle, shown only with a fit or a manual σ; manual σ slider (FR-010).
- [ ] **T018** "Show standard route" reveal next to a skill-aware route.

## Phase 4: integration
- [ ] **T019** Service worker files and cache bump; README; set this spec to **Implemented**.
- [ ] **T020** On iPhone: play one 501 leg in each mode; check the advice appears within 100 ms of each dart once cached.
