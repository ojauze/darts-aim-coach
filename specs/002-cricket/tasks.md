# 002: Cricket, tasks

From [plan.md](plan.md). **[P]** marks tasks that can run in parallel within their phase.

## Phase 1: shared formats
- [ ] **T001** Move legs, sets and starter rotation from `x01.js` into `js/formats.js`, adding `draw` and `abandoned` leg results. All 001 and 006 tests pass unchanged.

## Phase 2: rules, tests first
- [ ] **T002 [P]** `tests/cricket.test.js`: marks (FR-002), closing (FR-003), points only while an opponent is open (FR-004), the win rule (FR-005), each spec acceptance scenario.
- [ ] **T003 [P]** No-points variant (FR-006); round limit with points, then marks, then a draw (FR-009).
- [ ] **T004 [P]** MPR counts every mark, including dead targets (FR-011); property tests on points.
- [ ] **T005** Implement `js/cricket.js` until T002–T004 pass.

## Phase 3: UI and stats
- [ ] **T006** Setup: game = Cricket, variant, round limit, legs and sets; bot seats disabled.
- [ ] **T007** `entry.js` `numbers` option and Miss key; reduced Cricket keypad (FR-007).
- [ ] **T008** Cricket board: 2-player and 3–4-player layouts, mark glyphs with text alternatives, closed rows labelled (FR-008).
- [ ] **T009** Leg-won and match-won overlays with MPR; persistence and resume as in 001.
- [ ] **T010** `stats.summarize` for Cricket; MPR trend and "Best MPR" record in 005 (FR-011).
- [ ] **T011** Layout check at 375 × 667 with 2 and 4 players.

## Phase 4: integration
- [ ] **T012** Service worker files and cache bump; README; set this spec to **Implemented**.
- [ ] **T013** On iPhone: play one 2-player and one 3-player Cricket game, with a round limit.
