# 002: Cricket

**Status:** Implemented 2026-12-28, iPhone check pending: [plan](plan.md), [tasks](tasks.md)
**Feature set:** Play & Train
**Priority:** P3
**Depends on:** 001 (players, match setup, per-dart entry)

## Purpose

Score standard Cricket, the second most common darts game after X01. It is offered by DartCounter, Score Darts, Granboard and Autodarts.

## User stories

- **US-1 (P1)** As two players, we play Cricket and the app tracks marks on 15–20 and the bull, and our points.
- **US-2 (P2)** As a player, I can play a no-points variant, where the first to close everything wins.
- **US-3 (P3)** As a player, I see my marks per round (MPR) after the game.

## Acceptance scenarios

1. **Given** no marks on 20, **when** I hit T20, **then** 20 is closed for me and I score no points.
2. **Given** I have closed 20 and my opponent has not, **when** I hit D20, **then** I score 40 points.
3. **Given** both players have closed 20, **when** either hits 20, **then** nothing is scored.
4. **Given** I have closed every number and have at least as many points as my opponent, **when** that becomes true after my dart, **then** I win at once.
5. **Given** I have closed every number but am behind on points, **when** my visit ends, **then** play continues until I lead or tie.
6. **Given** I hit S7, **when** it is recorded, **then** it counts as a dart thrown with no mark.

## Functional requirements

- **FR-001** Targets are 15, 16, 17, 18, 19, 20 and the bull.
- **FR-002** Marks: a single is 1, a double 2, a treble 3. On the bull, 25 is 1 mark and Bull (50) is 2.
- **FR-003** A target is closed for a player at 3 marks.
- **FR-004** Points: each mark beyond the third scores the target's face value (25 for the bull), but only while at least one opponent has not closed that target.
- **FR-005** Win: a player wins as soon as they have closed all seven targets and have as many points as, or more than, every opponent.
- **FR-006** No-points variant: points are not scored, and the first to close all seven targets wins.
- **FR-007** Entry is per dart only. Visit totals are not meaningful in Cricket.
- **FR-008** Display: the standard Cricket board, with targets down the middle, each player's marks drawn as /, X and Ⓧ, and points. Marks must not rely on colour alone (constitution §7).
- **FR-009** Optional round limit, chosen at setup: none (default), 15, 20 or 25 rounds. When it is reached, the most points wins; on a tie, the most marks wins; if still tied, the game is a draw.
- **FR-010** Legs and sets work as in 001 FR-005 and FR-006.
- **FR-011** MPR (marks per round) = total marks ÷ visits. Every hit on 15–20 or the bull counts, including marks on targets that everyone has closed. It is saved to stats (005).

## Edge cases

- Marks beyond the third on a target every opponent has closed score nothing, but still count towards MPR (FR-011).
- With three or four players, points go to the scoring player (standard Cricket). The cut-throat variant, where points go to opponents, is out of scope for now.

## Out of scope

- Cut-throat, Tactics (10–20) and random-target Cricket variants.

## Decisions (2026-12-27)

1. **Round limit:** optional, off by default, with a choice of 15, 20 or 25 rounds (FR-009).
2. **MPR:** counts every mark, including marks on dead targets, so it measures pure accuracy (FR-011).
