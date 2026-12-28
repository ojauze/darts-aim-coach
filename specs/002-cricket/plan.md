# 002: Cricket, plan

**Spec:** [spec.md](spec.md), Accepted 2026-12-27
**Status:** Implemented 2026-12-28 (deployed and checked on iPhone)
**Shipping order:** 6 of 7, after 006
**Builds on:**
- `x01.js` match formats (legs, sets, starter rotation), event sourcing via `replayEvents`;
- `entry.js` per-dart keypad; `store.js`; `stats.js` (MPR).

## Constitution check

| Principle | How this plan meets it |
|---|---|
| §1 Oche use | One screen: Cricket board plus a reduced keypad (15–20, Bull, Miss); one tap per dart |
| §4 Correct rules | Pure rules module; every spec scenario is a test; a property test checks that points are never scored on a target all opponents have closed |
| §7 Accessible | Marks drawn as /, X and Ⓧ glyphs with text alternatives ("2 marks"), never colour alone |

## Design

### Shared match formats

The legs, sets and starter-rotation logic moves from `x01.js` into `js/formats.js`, used by both games:
- `formats.advance(matchState, legResult)`, where a leg result is `{ winnerId } | { draw: true } | { abandoned: true }`;
- `formats.starter(settings, setIdx, legIdx, n)`.

A drawn Cricket leg counts for nobody, and the next leg starts with the usual rotation. That is the plan's reading of FR-009 within a multi-leg match.

### Rules (`js/cricket.js`, pure)

```
state: { marks[p][t], points[p], visits[p], dartsInVisit, round, current, winner|draw }
targets t: 15,16,17,18,19,20,25
marksOf(dart): S→1, D→2, T→3 on 15–20; SB→1, DB→2; anything else → 0
```

`applyDart(state, dart)`:
1. `m = marksOf(dart)`; `t` = its target (or none).
2. `before = marks[p][t]`; `marks[p][t] += m`; the count is uncapped (FR-011 counts every mark).
3. `extra = max(0, marks[p][t] − 3) − max(0, before − 3)`.
4. If the points variant is on and some opponent has `marks[o][t] < 3`, add `points[p] += extra × face(t)` (FR-004).
5. **Win check (FR-005):** the player has closed all seven targets, and `points[p] ≥ points[o]` for every opponent. In the no-points variant (FR-006), closing all seven is enough.
6. After 3 darts, or a win, the turn passes. When everyone has thrown, `round += 1`.
7. **Round limit (FR-009):** when `round > limit`, the most points wins; a tie goes to the most marks (the same uncapped total that MPR counts); if still tied, a draw.

**MPR (FR-011):** total uncapped marks ÷ visits, stored in the 005 summary as `mpr`.

Undo is "pop and replay", as in 001.

### Storage and stats

- Matches use the `matches` store with `game: 'cricket'`; events are darts only (FR-007).
- `stats.summarize` dispatches on `game`. The Cricket summary is `{ marks, visits, mpr, legsWon, closesFirst }`.
- 005 trends get an MPR series when the game filter is Cricket. Records add "Best MPR (match)".

### UI

- **Setup:** reuses the 001 setup screen with game = Cricket: points or no-points, round limit (None / 15 / 20 / 25), legs and sets. Dartbot seats are disabled for Cricket (spec: out of scope).
- **Game screen (FR-008):**

  ```
  ┌──────────────────────────────┐
  │  ANNA  48 │ tgt │ BEN  20     │  2 players: marks either side
  │   Ⓧ       │ 20  │   X         │  3–4 players: target column on the left,
  │   /       │ 19  │   Ⓧ         │  one column per player
  │   …       │ …   │   …         │  closed-by-all rows dimmed and labelled "closed"
  ├──────────────────────────────┤
  │ S D T │ 15 16 17 18 19 20 │ Bull 25 │ Miss │ Undo │
  └──────────────────────────────┘
  ```

  - `entry.js` gets a `numbers: [15..20]` option and a "Miss" key that records a 0-mark dart.
  - Tapping a row's target is an extra shortcut for a single of it.
- **Leg won:** winner, MPR per player, round count.

## Validation

- Spec AS-1 to AS-n, one test each.
- Property test over random games: points never increase on a target every opponent has closed, and a player's points never decrease.
- Round-limit tests: points win; a tie goes to marks; a full tie is a draw, and the draw counts for nobody in a first-to-3 match.
- MPR test: a dead-target treble adds 3 marks to MPR and 0 points.

## Risks

| Risk | Mitigation |
|---|---|
| Moving formats out of `x01.js` breaks X01 | All 001 tests run unchanged after the move (T001) |
| 4-player Cricket board is too wide at 375 px | Target column narrows to 36 px; player columns show initials plus points; tested at 375 × 667 |

## Deviations (2026-12-28)

- **Formats API.** `js/formats.js` has `normalize`, `init`, `starter(st)` and `endLeg(st, leg, result)`, which returns whether another leg follows. The game starts that leg itself, since each game's leg holds different things. A drawn or abandoned leg now moves `legInSet` on, so the first thrower also rotates in sets format (in 001 an abandoned leg kept the same starter in sets).
- **A drawn single-leg match** plays another leg: a draw counts for nobody, and the match needs a winner.
- **Solo Cricket** works as practice: with no opponent, no points are ever scored, and the leg ends when all seven are closed.
- **Miss key.** The reduced keypad's Miss is labelled "Miss / other": any number outside 15–20 is entered there (AS-6). Tapping a target on the board enters a single of it.
- **Stats.** The Overview gets an X01 / Cricket switch once the player has a Cricket match: MPR over the last 10 matches, marks, matches won, an MPR trend with the same rolling window, and records for best MPR and most marks in a visit (the latter is extra). History lists Cricket matches with their MPR, and the match detail shows each leg's visits. The Dartbot filter applies to X01 only, since bots don't play Cricket. CSV export stays X01 only; the JSON backup carries Cricket matches.
- **Round limit decided by marks** uses the leg's uncapped marks, the same count as MPR.
