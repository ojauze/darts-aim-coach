# 004: Training drills, tasks

From [plan.md](plan.md). **[P]** marks tasks that can run in parallel within their phase.

## Phase 1: rules, tests first
- [ ] **T001** Extract `replayEvents(init, apply, events)` into `util.js`; make `x01.js` use it, with all 001 tests still passing. *Not done, by choice: `x01.js` already has its own replay/add/undo and drills reuse the same pattern in `js/drills.js`; a shared helper would save a few lines and touch tested 001 code. See plan deviations.*
- [x] **T002 [P]** Tests for Around the clock: AS-3; the three variants; skip-ahead (D +2, T +3, capped at the bull); skip-ahead never needs more darts (property test). *Done in `tests/drills.test.js`, with a 300-run property test.*
- [x] **T003 [P]** Tests for Bob's 27: AS-1, AS-2; maximum 1,437; early end at 0 or below. *Done; AS-2 starts part-way with `opts.from`, since 2 points at round 3 can't be reached from 27.*
- [x] **T004 [P]** Tests for 121 checkout: AS-4; failure after 9 darts; target stays within 121–170 over 1,000 random attempts; a bust ends the visit as in 001. *Done; the session test runs 1,000 attempts with a player who follows the standard route 80% of the time.*
- [x] **T005 [P]** Tests for doubles practice, target practice (mean miss vector, RMS distance) and Scoring 99. *Done.*
- [x] **T006** Implement `js/drills.js` with the shared interface until T002–T005 pass. *Done 2026-12-28: `js/drills.js`, 16 drill tests passing.*

## Phase 2: storage
- [x] **T007** Save finished attempts to `matches` with `game: 'drill'` and a summary; resume from `meta.currentDrill`; abandon with confirmation (FR-004, FR-005). *Done.*
- [x] **T008** 005 integration: drills in the history list and drill trends (005 FR-021); a "best" query per drill and variant. *Done for the history list (drill name, options, score) and bests per drill and variant. Drill trends are on the drill's finish screen (last 20), not in the Stats tab; see plan deviations. X01 stats, CSV and the doubles table skip drill attempts.*

## Phase 3: screens
- [x] **T009** Drill picker in the Train tab, with one-line rules and bests; the Checkouts row links to 003 (FR-001). *Done; the checkout table stays below the list on the same page.*
- [x] **T010** Drill setup screen with variants and options. *Done; with more than one player, a player picker too.*
- [x] **T011** Drill screen: large target name, highlighted regions (outline plus fill), progress line, shared keypad, Undo (FR-002, FR-003). *Done; a small board beside the target in keypad mode, a full board in board mode. The rest of the board is dimmed and the target is filled and outlined.*
- [x] **T012** 121 checkout shows the 003 route line. *Done; the board also lights up the route's next dart.*
- [x] **T013** Finish screen: score, best, "New best", last-20 sparkline (AS-5). *Done; plus per-double rates, the miss direction (target practice) and the success rate (121).*
- [x] **T014** Layout check at 375 × 667 for each drill. *Done in the browser at 375 × 667 for Bob's 27, 121, Around the clock and target practice (board mode); the keypad stays fully on screen.*

## Phase 4: integration
- [x] **T015** Service worker files and cache bump; README; set this spec to **Implemented**. *Done 2026-12-28: cache v9 with `js/drills.js`, README updated, spec set to Implemented after T016.*
- [x] **T016** On iPhone: play one full Bob's 27 and one 121 session; check resume after closing the app. *Checked on the owner's iPhone 2026-12-28 (commit 94d2e1e): all fine.*
- [x] **T017** FR-006 stays off. Add a note in `features.md` that it waits for spec 008 (renumbered 009 on 2026-12-28, when 008 became training stats). *Done: note added in features.md.*

## Addition: Around the clock, 3 darts per number (2026-12-28)
- [x] **T018** Tests: AS-6, AS-7, a full 63-dart attempt, the bull round, variant keys and labels; older attempts unchanged.
- [x] **T019** Implement the mode in `js/drills.js`.
- [x] **T020** Setup screen Mode choice; progress line and finish screen (per-number hits).
- [ ] **T021** On iPhone: play one attempt in each mode.
