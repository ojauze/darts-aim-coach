# 003: Checkout advisor

**Status:** Phase 1 (standard routes, checkout line, reference table) implemented and checked on iPhone 2026-12-28. Phase 2 (skill-aware maths) built 2026-12-28, under 4 s on iPhone. Phase 3 (cache and screens) built 2026-12-28; phase 4 (iPhone check of both modes) to do. [Plan](plan.md), [tasks](tasks.md).
**Feature set:** Play & Train, with an optional link to the aim coach
**Priority:** P2
**Depends on:** 001 (remaining score, darts left in the visit, checkout rule). Optionally 000 (player's σ).

## Purpose

Tell the player what to aim at to finish a leg.
- **Standard routes,** like every popular scorer and checkout trainer.
- **Skill-aware routes,** which no surveyed app offers: the best route for this player's accuracy, ranked by their real chance of finishing.

## User stories

- **US-1 (P1)** As a player on 100 with three darts, I see a standard route (T20, D20) without working it out.
- **US-2 (P1)** As a player who just hit S20 from 100, I see the route update for the remaining 80 with two darts.
- **US-3 (P2)** As a player with a measured σ, I see the route that gives me the best chance of finishing this visit, with that chance as a percentage.
- **US-4 (P2)** As a player above 170, I see where to aim to leave myself a good finish (setup advice).
- **US-5 (P3)** As a learner, I can browse every checkout from 2 to 170 in a reference table.

## Acceptance scenarios

1. **Given** 170 with three darts under double-out, **when** the advisor runs, **then** it suggests T20, T20, Bull.
2. **Given** 50 with one dart left, **when** the advisor runs, **then** it suggests Bull.
3. **Given** 169, **when** the advisor runs, **then** it says there is no three-dart finish and gives setup advice.
4. **Given** 41 with three darts, **when** the advisor runs, **then** it suggests a two-dart route, a single then a double (for example S1, D20 or S9, D16), never a three-dart route.
5. **Given** skill-aware mode, σ = 15 mm and 40 left with three darts, **when** the advisor runs, **then** it suggests D20 and shows the chance of finishing within the visit.
6. **Given** skill-aware mode and two routes with nearly equal chances, **when** shown, **then** the route that leaves a finish after a miss is preferred.

## Functional requirements

### Standard routes
- **FR-001** For every remaining score from 2 to 170 and 1–3 darts left, under the active checkout rule, the advisor gives a route with the fewest darts. Ties are broken by these preferences, in order:
  1. finish on a double from the preferred set (D20, D16, D8, D18, D12, D10);
  2. set up with T20, then T19, T18;
  3. avoid needing Bull unless it is the only option or saves a dart.

  Routes are **generated** from these rules, not copied from a table, so they also work under master-out and straight-out.
- **FR-003** A regression test compares the generated double-out routes for 2–170 with a widely used published checkout chart. Each difference is either fixed in the rules or listed in the test as an accepted difference, with the reason. The plan names the chart used.
- **FR-002** If no finish is possible with the darts left, say so.

### Skill-aware routes
- **FR-010** Skill-aware routes appear only when the player has a σ (or Σ) from the aim coach, or set one by hand, and has switched the mode on (constitution §5).
- **FR-011** The advisor maximises **P(finish within the visit)**. Each dart aimed at a target lands according to the player's Gaussian model from 000, and the next aim is chosen from where it landed.
  - Aims considered: the centres of every single, double and treble region, 25 and Bull.
  - Busts end the visit.
- **FR-012** The display shows the first dart to aim at, the planned follow-up if it hits, and P(finish this visit) as a whole percentage.
- **FR-013** Setup advice above 170, or for a bogey score: aim where the **expected number of visits to finish** is lowest, allowing for what each landing would leave. It is not simply where the expected score is highest.
- **FR-014** Visits-to-finish values for every remaining score from 2 to 501 are precomputed for each σ, rounded to 1 mm, in a background worker. They are cached on the device so advice appears within 100 ms of a dart being entered. While a σ is still being computed, standard routes are shown.

### Reference table
- **FR-020** A browsable table of standard routes for 2–170, with the bogey numbers (169, 168, 166, 165, 163, 162, 159) marked as having no three-dart finish.

## Definitions

- **Finishable in one dart:** under double-out, 2–40 and even, or 50.
- **Bogey numbers:** scores of 170 or less with no three-dart double-out finish: 169, 168, 166, 165, 163, 162, 159.

## Edge cases

- Under master-out, routes may end on trebles. Under straight-out, any finishing dart is valid, so routes simplify.
- With double-in not yet hit, the advisor shows nothing.
- For a very accurate σ (under 3 mm), skill-aware routes should match the standard routes almost always. This is a sanity test.

## Out of scope

- Opponent-aware strategy, such as playing safe when the opponent is far from finishing.

## Decisions (2026-12-27)

1. **Standard routes:** generated by rules, checked against a published chart by a regression test (FR-001, FR-003).
2. **Setup objective:** fewest expected visits to finish, precomputed per σ (FR-013, FR-014).
