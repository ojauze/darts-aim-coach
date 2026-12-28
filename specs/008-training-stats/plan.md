# 008: Training stats, plan

**Spec:** [spec.md](spec.md), Accepted 2026-12-28
**Status:** Implemented 2026-12-28 (deployed and checked on iPhone); deviations below
**Builds on:** `js/drills.js` (004), `js/stats.js` and `js/stats-ui.js` (005)

## Constitution check

| Principle | How this plan meets it |
|---|---|
| §3 Data stays on the device | Computed from the matches store, nothing new is stored |
| §4 Correct rules | Pure functions with tests from the acceptance scenarios |
| §6 No paywall | Same free Stats tab |
| §7 Accessible | Tables and charts with text labels, as in 005 |

## Design

### Pure maths (`js/train-stats.js`, new; loaded after `drills.js`)

- `entries(matches, playerId)`: finished drill attempts of the player, oldest first: `{ match, date, drillId, variant, value, better, failed }`.
- `groups(entries)`: drills, then variants, with counts and the latest date, for the pickers (FR-002).
- `summary(list)`: `{ count, best, recent, last, series }` for one drill and variant (FR-003). `recent` is the mean of the last 10 values.
- `extras(list)`: the FR-004 figures, by drill, from `Drills.replay` of each attempt.

### Darts at a double from drills (`Drills.doubleDarts(attempt)`, in `drills.js`)

Replays the attempt. Before each dart, it asks the drill for its target: when that is exactly one region and it is a double or the bull, the dart is an attempt at it. In 121 checkout the target is the remaining score; it counts as an attempt at Dn when the remaining is 2n (2–40), or at the Bull on 50, as in 005. Returns `[{ target: 'D16' | 'Bull', hit }]`.

`Stats.doublesBreakdown(matches, playerId, opts)` gains `opts.source` ('all' | 'matches' | 'training'). Training darts come from `Drills.doubleDarts` when `Drills` is loaded.

### Screens (`js/stats-ui.js`, `index.html`)

- `#sGame` gets a third button, Training (`data-g="train"`), and a `#sTrain` panel:
  - drill chips and variant chips;
  - tiles: attempts, best, last 10, last;
  - chart: dots per attempt and the rolling line, reusing `chart()`;
  - a drill-specific block (FR-004): text tiles and, for per-number or per-double rates, a table like the Doubles one.
- Doubles screen: a small seg (All, Matches, Training) above the table; the note names the sources.

## Risks

| Risk | Mitigation |
|---|---|
| Replaying every attempt is slow with a long history | Drill replays are tiny (≤ 99 darts); cached per attempt id and event count |
| Variant names grow long | The picker uses `Drills.variantLabel`, which is short |

## Deviations (2026-12-28)

- **Around the clock, 3 darts per number:** the per-number rates are shown as a grid of 21 cells (as on the drill's finish screen), with the three weakest outlined and named, instead of a table sorted weakest first.
- **Variant chips** show how many attempts each variant has; drills without variants (Bob's 27, Scoring 99) show no variant chip.
- **Rolling window** (5, 10, 20) is the one the X01 and Cricket charts use, stored in `meta.statsWindow`.
- **Training darts at a double** count every dart of a finished attempt; X01 darts still count only in finished visits (005).
