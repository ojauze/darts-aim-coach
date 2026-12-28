# 004: Training drills, plan

**Spec:** [spec.md](spec.md), Accepted 2026-12-27
**Status:** Planned
**Shipping order:** 4 of 7, after 003
**Builds on:**
- `entry.js` (per-dart and tap entry), `board.js` (target highlight), `x01.js` (121 checkout);
- `checkout.js` (route hints in 121);
- `stats.js` and the history screens (005).

## Constitution check

| Principle | How this plan meets it |
|---|---|
| §1 Oche use | Big target name, highlighted region, keypad always visible; one tap per dart |
| §4 Correct rules | Every drill is a pure rules module with tests from the spec's scenarios; Bob's 27 maximum (1,437) is asserted |
| §5 Feature sets apart | FR-006 (darts to the aim coach) stays off until spec 008 is accepted |

## Design

### One interface for every drill (`js/drills.js`, pure)

```js
Drill = {
  id, name, summary,              // picker text (FR-001)
  variants: [{ id, label }],
  init(opts)        -> state,
  target(state)     -> { label, regions: [{ ring, n }] }  // what to highlight (FR-002)
  apply(state, dart) -> state,    // pure; never mutates
  done(state)       -> bool,
  score(state)      -> { value, better: 'higher' | 'lower', detail },
}
```

**Event sourcing:** attempts are event-sourced like 001 matches: `{ drillId, variant, opts, events: [dart…] }`. Undo (FR-003) is "pop and replay", and the code is shared with `x01.js` through a small `replayEvents(init, apply, events)` helper in `util.js`.

### The drills

| Drill | State | Rules implementation |
|---|---|---|
| Around the clock | `{ idx: 0..20, darts }`; 20 = bull | A hit is a region matching the variant (any / D / T) on number `ORDER[idx]` (1–20) or the bull. With skip-ahead, D adds 2 and T adds 3, capped at the bull. Done after the bull. Score: darts (lower is better). |
| Bob's 27 | `{ round: 1..21, pts, dartsInRound, hitsInRound }` | Each hit on Dk (or DB in round 21) adds 2k (50 for the bull). After 3 darts with 0 hits, subtract 2k (or 50). Done after round 21, or when pts ≤ 0 (a failure). Score: pts (higher is better). |
| 121 checkout | `{ target, attempt, x01 }`, where `x01` is a 1-player double-out leg from `target` | Up to 9 darts per attempt. A finish moves the target to min(target + 1, 170); 9 darts without a finish move it to max(target − 1, 121). Session: 10 attempts, or a timer. Score: highest target, plus success %. |
| Doubles practice | `{ current, n, hits, perDouble }` | Fixed double, or random (seeded) that changes after each hit. Score: hit % overall and per double. |
| Target practice | `{ target, n, hits, points[] }` | A hit is the exact region. With tap entry, keep (x, y). Score: hit %, mean miss vector (mm, with a clock direction) and RMS distance from the aim point. |
| Scoring 99 | `{ darts, points }` | 99 darts aimed at T20. Score: 3-dart average. |

**Randomness:** random doubles use the `mulberry32` rng from `engine.js`, with a seed stored in the attempt, so replays are exact.

### Storage

Finished attempts go in the existing `matches` store with `game: 'drill'`, `drillId`, `variant`, `events` and a cached `summary: { value, better, detail }` (FR-004).
- 005's history list and trends pick them up through the `game` field with no new store, and 005 FR-021 drill trends read `summary.value`.
- In-progress attempts are kept in `meta.currentDrill`, so closing the app resumes them.
- An abandoned attempt is deleted after confirmation (FR-005).

### Screens (`js/train-ui.js`)

1. **Train tab, drill picker (FR-001):** a list of the six drills, each with a one-sentence rule and "Best: …". A seventh row, "Checkouts", opens the 003 reference table.
2. **Drill setup:** variant and options (N darts, the target, skip-ahead, session length), then Start.
3. **Drill screen (FR-002):**
   - the target name in large display type ("D7", "Target 133");
   - the board with the target regions highlighted (outline plus fill, not colour alone);
   - a progress line ("Round 7 of 21 · 63 pts");
   - the shared keypad; tap mode where it helps (target practice);
   - in 121 checkout, the 003 route line under the target.
4. **Finish screen (AS-5):** this score, best score, "New best" if it applies, and a sparkline of the last 20 attempts of the same drill and variant, built from 005's chart code.

## Validation

- Every spec scenario (AS-1 to AS-5) has a unit test.
- **Bob's 27 maximum:** a test feeds hits on every dart and asserts 1,437.
- **Around the clock:** the darts count with skip-ahead on is never more than with it off, for the same dart sequence (property test over random sequences).
- **121 checkout:** the target always stays within 121–170 over 1,000 random attempts.

## Risks

| Risk | Mitigation |
|---|---|
| The drill screen is crowded on small phones | Same 375 × 667 check as 001; the board shrinks before the keypad does |
| History mixes drills and matches confusingly | 005 filters by game type; drill rows show the drill name and score, never an "average" |
