# 006: Dartbot, plan

**Spec:** [spec.md](spec.md), Accepted 2026-12-27
**Status:** Planned
**Shipping order:** 5 of 7, after 004
**Builds on:**
- `engine.js` (`region`, `rng`, `heat`, `lookup`), `x01.js` (match events, the `abandon-leg` event);
- `checkout.js` (standard routes, and skill-aware routes for "smart bot");
- `store.js` players (`isBot`, `botLevel`), and 005 stats (tagging, the bot filter).

## Spec amendment found during planning

FR-002 says each level maps to the spread that gives that average **when aiming at T20**. AS-1 instead requires the bot's **match** average over 1,000 legs to be within ±2 of the label. These differ: finishing darts aimed at doubles score less than darts at T20, and busts score nothing. A T20-only mapping would leave every bot below its label, failing AS-1.

**Change:** keep the T20 mapping as the starting guess, then calibrate each level by simulating legs, so AS-1 holds. FR-002 in the spec has been updated (decision 3 in its log), because the acceptance scenario is what the user agreed to.

## Constitution check

| Principle | How this plan meets it |
|---|---|
| §4 Correct maths | Bot darts come from the same Gaussian model and board geometry as the aim coach; levels are calibrated and tested by simulation |
| §6 Honest product | No fake "real player" likenesses; the bot's darts are shown landing, so nothing is hidden |
| §7 Accessible | Reduced motion removes the dart animation; each bot dart is also listed in text |

## Design

### Skill and sampling (`js/bot.js`, pure)

- **Skill** is a covariance `S = [sxx, sxy, syy]`:
  - round shape: σx = σy = σ;
  - oval shape (the default): σy = 1.5 σx, ρ = 0.
- **Cholesky factor:** `L` with `L·Lᵀ = S`. A dart lands at `aim + L·z`, where z is two standard normals from Box–Muller on the bot's `rng`, as `engine.simulate` already does.
- **Scoring** uses `Darts.region(x, y)`, so wires and misses come out of the geometry (FR-004).
- **RNG:** `mulberry32(match.seed ^ hash(playerId))`, advanced once per normal draw (FR-006). Bot darts are stored as normal dart events with their landing points (FR-008), so replays never need the rng. The seed exists to regenerate a match when debugging.

### Aiming policy (FR-003)

```
aimFor(state, bot):
  if double-in and not checked in   -> D20 centre
  if no finish in reach for darts left (minDartsToFinish > dartsLeft or remaining > 170):
      smart ? bestSpot(bot.S) : T20 centre
  else
      route = smart ? skillRoute(remaining, dartsLeft, bot.S) : standardRoute(remaining, dartsLeft)
      -> centre of route's first dart
```

- **Region centres:** the radial midpoint of each ring at the sector's angle; the Bull is (0, 0).
- **`bestSpot(S)`:** the `heat(S).best` point, cached per bot for the match.
- **`skillRoute`:** the 003 worker result for this Σ, if cached. Otherwise the standard route is used, so a bot never waits on maths.

### Level calibration (FR-002, amended)

**Offline script `tools/calibrate-bot.js`** (Node; it is never shipped to the phone):
1. For each shape (round, oval) and each level L in 20, 25 … 110, take the starting σx where the expected T20 score × 3 equals L, using `heat` and `lookup`.
2. Simulate 2,000 501 double-out legs with the standard policy and a fixed seed, and measure the 3-dart average.
3. Adjust σx by secant steps until the average is within ±0.5 of L, with at most 12 steps.
4. Write `js/bot-levels.js`: `BOT_LEVELS = { round: [[L, sx], …], oval: [[L, sx], …] }`, with a header that records the seed, the engine version and the date.

**At run time:** `sigmaForLevel(shape, L)` interpolates linearly between entries. Levels are fixed steps, so this is a lookup in practice.

**Reverse mapping** for "match my level" from an average (FR-007): the same table, inverted.

**Expected shape:** lower levels need a much wider spread than the T20-only guess suggests. The script prints the T20 guess beside the calibrated value for review.

### "Match my level" (FR-007)

| Player data | Bot skill |
|---|---|
| Latest general fit (000) | That Σ, unchanged |
| Latest simple fit only | Round shape, that σ (AS-5) |
| No fit, but ≥ 1 finished X01 match | Average of the last 10 matches → `sigmaForLevel(oval, avg)` |
| Nothing | Level picker only, with a hint to play or throw a session first |

### Visit cap (FR-009)

In the 001 engine, after the 60th visit of a leg (counting all players), `replay` emits an `abandon-leg` result:
- no winner, and the starter still rotates;
- the overlay says "Leg abandoned after 60 visits";
- 005 summaries skip abandoned legs.

The cap applies to every leg, not only bot legs, which keeps the rule simple. At levels of 30 or more it is practically never reached; the calibration script reports the abandon rate per level.

### Presentation (FR-005)

- On the bot's turn, darts are drawn one at a time, about 0.8 s apart, as markers on the board, with the score called (007) and listed in text. Then the visit commits.
- **Fast:** all three darts at once. With `prefers-reduced-motion`, no animation.
- Undo during a bot visit cancels the animation and pops the human's last visit. The bot then re-throws from the same rng position, so it gets the same darts.

### Setup UI

- In 001 setup, **Add Dartbot** opens: level (20–110, a slider with stepped labels), "Match my level" (shown only when data exists), shape (Oval / Round), Smart bot on or off.
- A bot is saved in `players` with `isBot: true`, `botLevel` and `botShape`, so it can be picked again.
- Bots are hidden from the aim coach's player picker.

## Validation

| Test | Method |
|---|---|
| AS-1, per level | `tests/bot.slow.test.js`: 1,000 legs per level and shape with a fixed seed; the average is within ±2. Run with `node --test tests/*.slow.test.js`; takes about 20 s |
| AS-2 | Bot on 40 aims at the D20 centre; with σ = 20, at least 20% of 10k darts land in S20 or outside the board |
| AS-3 | A bot on 2 that hits S1 busts (through the 001 engine) |
| AS-4 | At level 40, the standard deviation of visit scores over 200 visits is > 15 |
| AS-6 | Oval at level 60: the sample sd ratio y/x over 10k darts is 1.5 ± 0.05, and the average is within ±2 |
| Emergent finishing | Calibration output lists checkout % per level, for review |

## Risks

| Risk | Mitigation |
|---|---|
| Calibration drifts when the engine or routes change | `bot-levels.js` records the engine version; the slow test catches drift; rerun the script |
| Undo during an animated bot visit leaves odd state | The animation is view-only; state changes only on commit |
| "Smart bot" is too strong for its label | Smart bots are calibrated with the smart policy, in a separate table column |
