# 006: Dartbot computer opponent

**Status:** Implemented 2026-12-28, iPhone check pending: [plan](plan.md), [tasks](tasks.md)
**Feature set:** Play & Train, built on the aim-coach engine
**Priority:** P2
**Depends on:** 001 (X01 match), 003 (routes). Uses the 000 throwing model.

## Purpose

A computer opponent for solo X01 practice that plays like a person.

Reviewers of popular apps complain that bots feel scripted: too consistent at low levels, and unrealistic finishes. This bot instead aims at real targets and lands where a human with a given accuracy would. Its scores, busts and missed doubles then come out of the same Gaussian model as the aim coach.

## User stories

- **US-1 (P1)** As a solo player, I add a Dartbot to an X01 match and pick its level as a target 3-dart average.
- **US-2 (P1)** As a player, I watch the bot's darts land on the board one at a time, so its visits feel like real throws.
- **US-3 (P2)** As a player, I set the bot to my own level (from my σ or my recent average) for an even match.
- **US-4 (P3)** As a player, I can switch the bot from its default oval spread (wider vertically, like a real thrower) to a round one.

## Acceptance scenarios

1. **Given** a bot at level 60, **when** it plays 1,000 simulated legs, **then** its overall 3-dart average is 60 ± 2.
2. **Given** a bot at any level, **when** it needs 40, **then** it aims at D20, and it can miss into S20 or the outer wire like a person.
3. **Given** a bot on 2 remaining, **when** it hits S1, **then** it busts under the normal rules (001 FR-020).
4. **Given** a bot at level 40, **when** it plays a session of legs, **then** its visit scores vary visibly from visit to visit, unlike a fixed-score bot.
5. **Given** "match my level" and a simple fit of σ = 22 mm, **when** the bot is added, **then** it throws with a round spread of σ = 22 mm. With a general fit, it uses my Σ.
6. **Given** a bot at level 60 with the default oval spread, **when** its darts are simulated, **then** its vertical standard deviation is 1.5 × its sideways one and its average is still 60 ± 2.

## Functional requirements

- **FR-001** The bot is a player (001 entity) with `isBot = true` and a skill given as a covariance Σ. The default shape is an oval with σy = 1.5 σx and no tilt. A round shape (σx = σy) is an option.
- **FR-002** Levels are labelled by target 3-dart average, from 20 to 110 in steps of 5. Each level maps, for each shape, to the spread that gives that average when aiming at T20.
  - The mapping starts from the engine's expected score at T20, then each level is **calibrated by simulating full legs** (finishing darts and busts included), so the bot's match average meets its label (AS-1). The result is stored as a table, with linear interpolation between entries.
  - Reference values from the engine, round shape: σ = 5 mm gives about 129; σ = 16 mm about 62; σ = 26.9 mm about 43. The oval-shape table is computed the same way.
- **FR-003** Aiming policy:
  - **Scoring phase** (remaining score above 170, or no finish in reach): aim at T20, or at the player's best spot if the "smart bot" option is on, using the 000 heatmap for the bot's σ.
  - **Finishing phase:** follow the standard route from 003 FR-001, or the skill-aware route if "smart bot" is on.
- **FR-004** Landing: each dart lands at aim + ε, with ε ~ N(0, Σ). The landing point is scored with the board geometry from 000, so wires, bounce-outs and misses happen naturally.
- **FR-005** Pace: darts appear on the board about 0.8 seconds apart, then the visit is confirmed. A "fast" option shows the whole visit at once. Reduced-motion settings remove the animation (constitution §7).
- **FR-006** Randomness is seeded for each match so a match can be replayed for debugging. Seeds differ between matches.
- **FR-007** "Match my level" uses the player's latest aim-coach fit (000): their Σ from a general fit, or a round σ from a simple fit. Without a fit, it uses their 3-dart average over the last 10 matches (005) through the FR-002 table.
- **FR-009** Safety cap: if a leg reaches 60 visits, it ends with no winner and the message "Leg abandoned after 60 visits". It is saved as abandoned and left out of stats.
- **FR-008** Bot visits are recorded like human visits, with every dart and its landing point, and tagged as bot play in history (005).

## Validation

- **Level accuracy:** a simulation test per level (1,000 legs, fixed seed) checks the average is within ±2 of the label (scenario 1).
- **Emergent finishing:** checkout % falls as σ grows, without being set directly. The test records it for each level for review.

## Edge cases

- At very low levels (σ above 60 mm) many darts miss the board, so legs can run long. The FR-009 cap prevents endless legs.
- With double-in, the bot aims at D20 until it checks in.

## Out of scope

- Bot personalities, trash talk, or named professional likenesses.
- A bot for Cricket. It would need a Cricket strategy; possible later.

## Decisions (2026-12-27)

1. **Visit cap:** 60 visits per leg, then the leg is abandoned (FR-009).
2. **Spread shape:** oval by default (σy = 1.5 σx), round as an option (FR-001).
3. **Level calibration (found during planning):** a T20-only mapping would leave every bot below its label, because finishing darts and busts score less. Levels are calibrated by simulating legs instead (FR-002).
