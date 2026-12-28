# 005: Stats and history, tasks

From [plan.md](plan.md). **[P]** marks tasks that can run in parallel within their phase.

## Phase 1: stats maths, tests first
- [ ] **T001 [P]** `tests/stats.test.js`: averages.
  - AS-1: one leg won in 18 darts → 83.5.
  - AS-2: a 3-dart bust adds 3 darts and 0 points.
  - First-9 on a 2-leg match, worked by hand.
- [ ] **T002 [P]** Tests for checkout %: AS-3 gives 25%; `null` with no darts at a double.
- [ ] **T003 [P]** Tests for bands and records: 180, 140+, 100+ and 60+ counts; highest finish; best leg; `isNewRecord`.
- [ ] **T004 [P]** Tests for `rolling` with windows 5, 10 and 20, including shorter-than-window series.
- [ ] **T005 [P]** Tests for `doublesBreakdown`: attempts are inferred from the remaining score; Bull at 50; weakest three with at least 10 attempts.
- [ ] **T006 [P]** Tests for `toCSV`: quoting, dart text, one row per visit.
- [ ] **T007** Implement `js/stats.js` until T001–T006 pass.

## Phase 2: storage hooks
- [ ] **T008** On match finish, store `match.summary` with a schema version and flag new records (FR-022).
- [ ] **T009** Lazy recompute when the summary version is old.
- [ ] **T010** Aim sessions expose `{ date, sigma, playerId }` for the σ trend (FR-023).

## Phase 3: screens
- [ ] **T011** Stats tab replaces the "coming soon" panel. Player picker; overview figures.
- [ ] **T012** Trend chart: average plus rolling line on the left axis, σ on the right; window control; bot-games toggle on by default (AS-4, FR-020, FR-023).
- [ ] **T013** History list, paged by 50, with game and player filters (FR-010).
- [ ] **T014** Match detail with the visit log; delete one item with confirmation (FR-011, FR-012).
- [ ] **T015** Records page; "New record" badge on the 001 match-won overlay (FR-022).
- [ ] **T016** Doubles page, with the empty-state note for visit-total-only data (FR-030, AS-5).
- [ ] **T017** Export: clipboard, then a selected textarea, then a Blob download on the hosted PWA; JSON backup and import; delete all with a typed confirmation (FR-040, FR-041, AS-6).
- [ ] **T018** Accessibility pass: chart aria summaries, labels on highlighted rows, dark and light themes.

## Phase 4: integration
- [ ] **T019** Add `js/stats.js` and `js/stats-ui.js` to the service worker; bump `CACHE`.
- [ ] **T020** Seed 120 fake matches in a dev-only helper; check the Stats tab stays smooth at 375 × 667.
- [ ] **T021** Set this spec to **Implemented**; deploy; check on iPhone.
