# 013: More drills, plan

**Spec:** [spec.md](spec.md)
**Builds on:** `js/drills.js` (004 drill interface), `js/train-ui.js` (picker, setup, end screen), `js/train-stats.js` and `js/stats-ui.js` (008), `js/checkout.js` (route hints)

## Constitution check

| Principle | How this plan meets it |
|---|---|
| §1 Oche use | Same drill screen as 004: big target name, highlighted region, keypad always visible |
| §4 Correct rules | Each drill is a pure rules object with tests from the acceptance scenarios; every maximum in the spec (120, 3,380, 1,890, 1,465, −990, 180) is asserted by a perfect game in the tests |
| §5 Feature sets apart | Nothing outside Play & Train changes |

## Design

No new file: each drill is one more object in `js/drills.js` with the 004 interface (`init`, `step`, `done`, `target`, `progress`, `score`), added to `DRILLS`.

| Drill | id | State | Notes |
|---|---|---|---|
| Catch 40 | `catch40` | target, rem, visitStart, dartsInCheckout, dartsInVisit, pts, finished, results | Shares the bust logic of `c121` through a small helper |
| JDC Challenge | `jdc` | part, idx, inVisit, visit rings, parts[3] | 6 visits + 21 single darts + 6 visits = 57 darts |
| Shanghai | `shanghai` | round, inVisit, visit rings, pts, shanghais | Option `to`: 7, 10, 20 |
| Halve-It | `halveit` | round, inVisit, hitInVisit, pts, halvings | Round list as data: `[15, 16, 'D', 17, 18, 'T', 19, 20, 'B']` |
| 420 | `d420` | round, inVisit, pts, hits | Target region is one double, so `doubleDarts` picks it up |
| Highscore | `highscore` | darts, pts | Option `visits`: 3, 10, 20 |
| A1 drill | `a1` | open targets, marks, pos, inVisit, singles, rounds, darts | Option `bull`: false, true |
| Round the World Scoring | `rtw` | round, inVisit, pts, hits | |

- `variantKey` / `variantLabel`: Shanghai `to`, Highscore `visits`, A1 `bull`.
- `doubleDarts`: Catch 40 uses the 121 rule (remaining score finishable with one double).
- `Drills.GROUPS`: the four picker groups with their drill ids (FR-003).

### Screens
- `train-ui.js`: picker renders `GROUPS` with a heading per group; setup options for Shanghai, Highscore and A1; end-of-drill extra line per drill (FR-004); 121's route hint also for Catch 40 (FR-006).
- `train-stats.js`: `extras()` for each new drill; `stats-ui.js`: value format and the extra row.
- `sw.js`: cache bump.

## Risks
- **Picker length on a small phone:** groups with short headings; checked at 375 × 667.
- **JDC visit bonus:** the bonus needs S, D and T of the number in the same visit; tests cover all orders and a visit with two trebles and a single (no bonus).
