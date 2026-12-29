# 011: Coach, tasks

- [x] **T001** `js/coach.js`: window, replay, R1 to R5, ranking (FR-001, FR-002).
- [x] **T002** `tests/coach.test.js`: AS-1 to AS-4 and each rule's formula.
- [x] **T003** Coach screen in Stats: tips, basis, "What the coach looks at" (FR-003, FR-004, FR-006).
- [x] **T004** Tip actions open the drill setup in Train (FR-005, AS-5).
- [x] **T005** Service worker, cache bump; browser check at 375 × 667; iOS Simulator. *Cache `aim-coach-v17`. Checked with the 89 local test matches (no tip: every rule clear or short of data), with two injected tips (layout, D8 action opens Doubles practice at D8 for Me), and with no data in the simulator.*
- [x] **T006** Deploy; check on iPhone. *Deployed 0d6279a; checked on the user's iPhone 2026-12-29.*

## Deviations
- **R3 compares the weakest double with all the others, with a Bonferroni threshold**, not best against worst at 1.96. On the local test data (random darts) best-against-worst gave a false tip (D12 50% against D1 19%, z 2.38) because the extremes of 21 doubles were picked; the corrected rule gives none. The spec now says so.
- `tests/coach.test.js` has 12 tests (AS-1 to AS-4, each rule, the window and the ranking); 160 tests in all.
