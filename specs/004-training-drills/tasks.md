# 004: Training drills, tasks

From [plan.md](plan.md). **[P]** marks tasks that can run in parallel within their phase.

## Phase 1: rules, tests first
- [ ] **T001** Extract `replayEvents(init, apply, events)` into `util.js`; make `x01.js` use it, with all 001 tests still passing.
- [ ] **T002 [P]** Tests for Around the clock: AS-3; the three variants; skip-ahead (D +2, T +3, capped at the bull); skip-ahead never needs more darts (property test).
- [ ] **T003 [P]** Tests for Bob's 27: AS-1, AS-2; maximum 1,437; early end at 0 or below.
- [ ] **T004 [P]** Tests for 121 checkout: AS-4; failure after 9 darts; target stays within 121–170 over 1,000 random attempts; a bust ends the visit as in 001.
- [ ] **T005 [P]** Tests for doubles practice, target practice (mean miss vector, RMS distance) and Scoring 99.
- [ ] **T006** Implement `js/drills.js` with the shared interface until T002–T005 pass.

## Phase 2: storage
- [ ] **T007** Save finished attempts to `matches` with `game: 'drill'` and a summary; resume from `meta.currentDrill`; abandon with confirmation (FR-004, FR-005).
- [ ] **T008** 005 integration: drills in the history list and drill trends (005 FR-021); a "best" query per drill and variant.

## Phase 3: screens
- [ ] **T009** Drill picker in the Train tab, with one-line rules and bests; the Checkouts row links to 003 (FR-001).
- [ ] **T010** Drill setup screen with variants and options.
- [ ] **T011** Drill screen: large target name, highlighted regions (outline plus fill), progress line, shared keypad, Undo (FR-002, FR-003).
- [ ] **T012** 121 checkout shows the 003 route line.
- [ ] **T013** Finish screen: score, best, "New best", last-20 sparkline (AS-5).
- [ ] **T014** Layout check at 375 × 667 for each drill.

## Phase 4: integration
- [ ] **T015** Service worker files and cache bump; README; set this spec to **Implemented**.
- [ ] **T016** On iPhone: play one full Bob's 27 and one 121 session; check resume after closing the app.
- [ ] **T017** FR-006 stays off. Add a note in `features.md` that it waits for spec 008.
