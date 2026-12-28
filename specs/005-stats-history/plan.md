# 005: Stats and history, plan

**Spec:** [spec.md](spec.md), Accepted 2026-12-27
**Status:** Implemented 2026-12-28, checked on a real iPhone the same day; deviations noted in [tasks.md](tasks.md)
**Shipping order:** 2 of 7, after 001
**Builds on:** 001 Phase 0 (`store.js`, players, router) and `x01.js` replay

## Constitution check

| Principle | How this plan meets it |
|---|---|
| §3 Data on device | Stats are computed on the device from stored matches; export copies to the clipboard |
| §4 Correct maths | Every number has a formula in the spec and a test with a hand-checked value |
| §6 Honest product | Trends, doubles breakdown and CSV export are free, though competitors charge for them |
| §7 Accessible | Charts carry text labels and an aria summary; numbers are never shown only as a colour |

## Design

### `js/stats.js` (pure)

**`summarize(match)`** gives one summary per player:

```
{ playerId, darts, points, avg3, first9: { darts, points, avg },
  dartsAtDouble, finishes, checkoutPct,
  highestVisit, highestFinish, bestLegDarts, legsWon,
  bands: { '180': n, '140+': n, '100+': n, '60+': n },
  mpr? }                      // Cricket, added in 002
```

It is computed from `X01.replay(match)`, so the 001 definitions apply directly:
- a bust adds its darts and 0 points;
- first-9 uses each leg's first three visits by that player;
- `checkoutPct` is `null` when `dartsAtDouble` is 0. It is displayed as "–" (spec edge case).

**`computeRecords(summaries)`** gives the records from FR-022. **`isNewRecord(prev, summary)`** flags a record set at a match's finish.

**`rolling(series, w)`** gives a trailing mean (FR-020, with w = 5, 10 or 20).

**`doublesBreakdown(matches, playerId)`** (FR-030) uses only darts entered one by one:
- each dart thrown while the remaining score was finishable in one dart counts as an attempt at that double: remaining ÷ 2, or Bull at 50;
- a hit is that exact double;
- it returns per-double attempts, hits and hit %, and the three weakest with at least 10 attempts.

**`toCSV(matches)`** builds one row per visit with the FR-040 columns. Values are quoted RFC-4180 style, and darts are written like `T20 S5 S1`.

### Caching

- When a match finishes, its summaries are stored on the match record (`match.summary`). The history list and trends then never replay old matches.
- Summaries carry a schema version. A version bump makes them recompute lazily the next time a match is opened.

### Data flow

```
x01 match finishes ──> stats.summarize ──> match.summary (IndexedDB)
                                     └──> isNewRecord ──> "New record" badge
Stats tab ──> store.list('matches', by createdAt desc, page of 50)
          ──> trends: summaries + aim sessions (σ by playerId)
```

### Screens (`js/stats-ui.js`)

1. **Overview** for the chosen player:
   - headline figures (last-10 average, checkout %, 180s);
   - a trend chart, with the 3-dart average on the left axis and aim-coach σ on the right axis (FR-023);
   - the rolling-window control;
   - a "Include bot games" toggle, on by default (decision).
2. **History:** the list of matches and drills, 50 at a time with "Show more", filters for game type and player (FR-010). A row opens the detail page.
3. **Match detail:** a summary table per player and a visit-by-visit log per leg (FR-011). Delete this match.
4. **Records:** FR-022 values with dates.
5. **Doubles:** the FR-030 table, sorted by hit %, with the weakest three highlighted by both a label and colour. With no per-dart data, the FR-030 note explains why it's empty (AS-5).
6. **Export and delete:** CSV and JSON. Delete all, behind a typed confirmation ("DELETE").

### Charts

- SVG drawn at `clientWidth` through a ResizeObserver, the same pattern as the Explore chart in 000.
- Lines are labelled at their right end, with no legend.
- Each chart has an `aria-label` summarising its latest value and trend.

### Export (FR-040, FR-041)

1. Try `navigator.clipboard.writeText` from the button's click handler.
2. If that fails, show the text in a selected `<textarea>` with a note to copy it by hand.
3. When the page is the hosted PWA (`location.hostname` is not claude.ai), also offer a download link built from a Blob URL.

## Risks

| Risk | Mitigation |
|---|---|
| Hundreds of matches slow the trend page | Summaries are cached; the list is paged; charts plot at most 200 points (older ones aggregated by week) |
| Schema drift as 002 adds Cricket | Summaries have a `game` field and a schema version; Cricket adds `mpr` without touching X01 fields |
