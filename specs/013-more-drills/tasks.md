# 013: More drills, tasks

- [x] **T001** `js/drills.js`: Catch 40, JDC Challenge, Shanghai, Halve-It, 420, Highscore, A1, Round the World Scoring; variants; `doubleDarts` for Catch 40; `GROUPS` (FR-001, FR-002, FR-005).
- [x] **T002** `tests/drills.test.js`: AS-1 to AS-13 and a perfect game for each maximum.
- [x] **T003** `js/train-ui.js`: grouped picker, setup options, end-of-drill extra figure, route hint in Catch 40 (FR-003, FR-004, FR-006).
- [x] **T004** `js/train-stats.js` and `js/stats-ui.js`: extras and value formats for the new drills (FR-004); tests in `tests/train-stats.test.js`.
- [x] **T005** Cache bump; check every new drill at 375 × 667 and in the iOS Simulator (AS-14). *Cache `aim-coach-v19`. Browser at 375 × 667: grouped picker; Halve-It played to the end (142 pts, halved 5 times, any-double highlight); Catch 40 route hint (Out D8 on 16); JDC through its three parts (160, Purple); A1 setup and first visit; Stats › Training › JDC figures; no console error. iOS Simulator: grouped picker.*
- [x] **T006** Deploy; check on iPhone. *Deployed 7a1a205; checked on the user's iPhone 2026-12-29.*

## Deviations
- **Halve-It maximum is 1,465, not 835.** The spec first added one dart per number; three trebles at each number give 1,465. Spec and plan corrected; the test plays the perfect game.
- **Short score texts.** The new drills' headline is the score alone (for example "142 pts"); the extra figure (halvings, Shanghais, hits) is on the line below, so the end screen doesn't repeat it. JDC keeps its grade in the headline.
- The 008 test that listed drill groups in the old order now expects the Train tab's new order (Scoring first).
- Tests: 179 in all (11 new drill tests, 1 new training-stats test).
