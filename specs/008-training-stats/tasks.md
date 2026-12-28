# 008: Training stats, tasks

From [plan.md](plan.md).

## Phase 1: maths, tests first
- [x] **T001** `tests/train-stats.test.js`: AS-1 (Bob's 27 summary and completion), AS-2 (Around the clock modes are separate variants), AS-4 (best is the lowest when lower is better).
- [x] **T002** Tests for `Drills.doubleDarts`: AS-3 (Bob's 27 D1), Doubles practice, Around the clock doubles only, target practice at D16, 121 checkout on 32; nothing for Around the clock any segment or Scoring 99.
- [x] **T003** Tests for `doublesBreakdown` sources: all, matches, training.
- [x] **T004** Implement `js/train-stats.js`, `Drills.doubleDarts` and the `source` option until T001–T003 pass. *6 tests in `tests/train-stats.test.js`.*

## Phase 2: screens
- [x] **T005** Training choice and panel in Overview: pickers, tiles, chart (FR-001 to FR-003, AS-5).
- [x] **T006** Drill-specific block for every drill (FR-004).
- [x] **T007** Doubles screen source choice (FR-005).
- [x] **T008** Layout check at 375 × 667. *Done in the browser: pickers wrap, the chart label fits, the per-number grid has 7 columns.*

## Phase 3: integration
- [x] **T009** Service worker files and cache bump; README; this spec set to **Implemented**.
- [ ] **T010** On iPhone: open Training for each drill played; check the Doubles sources.
