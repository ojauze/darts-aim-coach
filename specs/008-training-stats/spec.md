# 008: Training stats

**Status:** Implemented 2026-12-28, iPhone check pending: [plan](plan.md), [tasks](tasks.md)
**Feature set:** Play & Train
**Priority:** P2
**Depends on:** 004 (drill attempts, stored dart by dart) and 005 (Stats tab, doubles breakdown)

## Purpose

Drills (004) are saved dart by dart, but the Stats tab only lists them in the history. A player who practises wants to see, for each drill, whether they are improving. They also want one view of their doubles that uses every dart thrown at a double, in matches and in training.

## User stories

- **US-1 (P1)** As a player, I open Stats › Overview › Training, pick a drill and its variant, and see how many attempts I made, my best, my recent average, my last score, and a trend chart.
- **US-2 (P2)** As a player, I see figures specific to each drill: Bob's 27 completion rate, 121 finish rate, my per-number hit rate at Around the clock (3 darts per number), my miss direction at target practice, and my Scoring 99 average next to my match average.
- **US-3 (P2)** As a player, the Doubles screen counts my darts at a double from drills too, and I can show matches only, training only, or both.

## Acceptance scenarios

1. **Given** three finished Bob's 27 attempts scoring 120, 85 and −4 (failed), **when** I open Training › Bob's 27, **then** I see 3 attempts, best 120, average 67 and last −4, and completion 2 of 3 (67%).
2. **Given** Around the clock attempts in "fewest darts" and in "3 darts per number", **when** I pick the drill, **then** each mode and hit option is a separate variant, and I never see their scores mixed in one chart.
3. **Given** a Bob's 27 attempt with 2 hits out of 3 darts at D1, **when** I open Doubles with source "Training", **then** D1 shows 3 darts and 2 hits.
4. **Given** a lower-is-better drill (Around the clock, fewest darts), **when** I see the trend, **then** the best is the lowest score and the chart says that lower is better.
5. **Given** a player with no finished drill, **when** I open Overview, **then** the Training choice is not offered.

## Functional requirements

- **FR-001** Overview gets a third game choice, **Training**, shown once the player has a finished drill attempt (as 002 does for Cricket).
- **FR-002** Training shows the drills the player has attempted, then the variants of the chosen drill (the same groups as 004 bests, by `variantKey`). It opens on the most recent attempt's drill and variant.
- **FR-003** For the chosen drill and variant: attempts, best, average of the last 10, last score, and a chart of every attempt with a rolling average (window 5, 10 or 20, shared with the X01 chart). Lower-is-better drills say so.
- **FR-004** Drill-specific figures, over every attempt of the chosen variant:
  - **Around the clock, fewest darts:** darts per number (score ÷ 21), last 10.
  - **Around the clock, 3 darts per number:** hit rate for each number and the bull, with the three weakest marked and named.
  - **Bob's 27:** completed (no bust) as a count and a rate; for busts, the average round reached.
  - **121 checkout:** finishes ÷ attempts over all sessions, and the highest target ever reached.
  - **Doubles practice:** overall hit rate; per double when the variant is random.
  - **Target practice:** hit rate; for darts tapped on the board, the mean miss as a clock direction and a distance in mm.
  - **Scoring 99:** 3-dart average, next to the X01 match average of the last 10 matches.
- **FR-005** The Doubles screen (005 FR-030) gets a source choice: **All** (default), **Matches**, **Training**. A training dart counts at a double when the drill's target for that dart is exactly one double or the bull:
  - Bob's 27 rounds, Doubles practice, Around the clock with doubles only, target practice at a double or the bull;
  - in 121 checkout, as in matches: when the remaining score could be finished with that one double.
- **FR-006** Everything is computed from the stored darts, so attempts made before this feature are included.
- **FR-007** Drill attempts are never mixed into X01 or Cricket figures.

## Out of scope

- Goals, streaks and training plans (features.md, Later).
- A per-segment heatmap of training darts.

## Decisions (2026-12-28)

1. Training stats sit under Overview as a third game, next to X01 and Cricket, not on a new screen.
2. The Doubles screen merges sources by default; a choice narrows it to matches or training.
3. Scoring 99 is compared with the match average, since both are 3-dart averages.
