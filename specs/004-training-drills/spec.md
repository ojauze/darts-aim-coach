# 004: Training drills

**Status:** Implemented 2026-12-28: six drills in the Train tab, checked on iPhone. Around the clock "3 darts per number" mode added 2026-12-28, iPhone check pending. [Plan](plan.md), [tasks](tasks.md)
**Feature set:** Play & Train
**Priority:** P2
**Depends on:** per-dart entry (000/001), stats (005)

## Purpose

Structured solo practice with scores you can compare over time, as offered by DartCounter, Russ Bray, Arras and DartLog. Each drill has fixed rules and one headline score.

## User stories

- **US-1 (P1)** As a player, I pick a drill, follow on-screen targets, and get a score at the end.
- **US-2 (P1)** As a player, I see my best and recent scores for each drill.
- **US-3 (P2)** As a player, I practise one double, or random doubles, and see my hit rate.
- **US-4 (P3)** As a player using tap entry, my target-practice darts can optionally update my aim-coach σ.

## Drills

### Around the clock
- **Rules:** hit 1, 2 … 20, then the bull, in order. A dart counts only if it hits the current target.
- **Variants:**
  - any segment of the number (default);
  - doubles only;
  - trebles only.
  - **Skip-ahead** option, off by default: a double of the target moves 2 numbers on, a treble 3. Moving past 20 goes to the bull.
- **Modes** (added 2026-12-28):
  - **Fewest darts** (default): stay on a number until it is hit. **Score:** darts needed to finish (lower is better).
  - **3 darts per number:** exactly three darts at each number from 1 to 20, then three at the bull, hit or not: 21 rounds, 63 darts. Skip-ahead does not apply. **Score:** hits out of 63, with the hit rate (higher is better).
  - Each mode and hit option has its own bests and trends.

### Bob's 27
- **Rules:** start on 27 points. Round k (k = 1 … 20) is three darts at Dk; the bull is round 21.
  - Each double hit adds 2k (Bull adds 50).
  - A round with no hits subtracts 2k (the bull round subtracts 50).
  - The game ends early if the score falls to 0 or below.
- **Score:** final points (higher is better). The maximum is 1,437.

### 121 checkout
- **Rules:** start with a target of 121. Each attempt is up to three visits (9 darts) to check out under double-out, with busts as in 001.
  - A success raises the next target by 1, never above 170.
  - A failure lowers it by 1, never below 121.
  - Session length: 10 attempts (default), or a set time.
- **Score:** highest target reached, plus the success rate.

### Doubles practice
- **Rules:** throw N darts (default 30) at a chosen double, or at a random double that changes after each hit.
- **Score:** hit % overall and per double.

### Target practice
- **Rules:** throw N darts (default 30) at a chosen target (T20, T19, Bull and so on). Each dart counts as a hit or a miss; tap entry also records the landing point.
- **Score:** hit %. With tap entry, also the mean miss direction and spread.

### Scoring 99
- **Rules:** 33 visits (99 darts) aimed at T20.
- **Score:** 3-dart average (higher is better).

## Acceptance scenarios

1. **Given** Bob's 27 on 27 points, **when** I miss all three darts at D1, **then** my score becomes 25.
2. **Given** Bob's 27 on 2 points at round 3, **when** I miss all three at D3, **then** the game ends with a score of −4, shown as a failure.
3. **Given** Around the clock with target 7, **when** I hit S8, **then** the target stays 7 and the dart is counted.
4. **Given** 121 checkout on target 121, **when** I check out in 6 darts, **then** the next target is 122.
5. **Given** a finished drill, **when** I open its page, **then** I see this score, my best, and a sparkline of my last 20 attempts.
6. **Given** Around the clock, 3 darts per number, with 9 darts missed at 1, 2 and 3, **when** I throw three darts at 4 and hit only the second, **then** the target becomes 5 and my score is 1 hit.
7. **Given** Around the clock, 3 darts per number, **when** I hit 5 with my first dart, **then** the target stays 5 until my third dart.

## Functional requirements

- **FR-001** A drill picker shows each drill's rules in one or two sentences, with my best score.
- **FR-002** During a drill, the current target is highlighted on the board and named in large text. The entry keypad stays on screen (constitution §1).
- **FR-003** Undo works within a drill, as in 001 FR-014.
- **FR-004** Every finished attempt is saved with its date, drill, variant, score and darts (005).
- **FR-005** An abandoned drill is not saved, after confirmation.
- **FR-006** Target practice with tap entry can send its landing points to the aim coach as aimed darts. This needs an aim fit for any target (proposed as spec 009) and is off until that spec is accepted.

## Out of scope

- Coach-written programmes, daily plans and streaks (listed under Later in [features.md](../features.md)).

## Decisions (2026-12-27)

1. **Around the clock:** one number per hit by default; skip-ahead (double +2, treble +3) is an option.
2. **121 checkout:** up 1 on success, down 1 on failure, kept between 121 and 170.

## Decisions (2026-12-28)

3. **Around the clock, 3 darts per number:** a second mode, scored as hits out of 63 (not weighted points), so the per-number hit rate is comparable. Its stats are in spec 008.
