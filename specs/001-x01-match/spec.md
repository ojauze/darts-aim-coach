# 001: X01 match scoring

**Status:** Implemented, 2026-12-27: [plan](plan.md), [tasks](tasks.md). Deployed and checked on a real iPhone 2026-12-28.
**Feature set:** Play & Train
**Priority:** P1
**Depends on:** shared board and throw entry (from 000)
**Used by:** 003, 005, 006, 007

## Purpose

Score X01 matches (501, 301 and so on) for one to four local players on one phone, the core feature of every popular darts scorer. This spec also defines the data the other Play & Train features build on: players, matches, legs, visits and darts.

## User stories

- **US-1 (P1)** As a solo player, I play a 501 double-out leg and the app keeps my score, so I can practise without mental arithmetic.
- **US-2 (P1)** As two friends at one board, we pass the phone between visits and the app shows whose turn it is and both scores.
- **US-3 (P1)** As a player, I enter a visit as one total ("60") or dart by dart ("T20, 5, 1"), whichever is quicker for me.
- **US-4 (P1)** As a player who mistyped, I undo the last entry, even across the end of a leg.
- **US-5 (P2)** As a league player, I set up a match as "first to 3 legs" or "first to 2 sets of 3 legs", with alternating throw order.
- **US-6 (P2)** As a player, I choose rule variants: start score, double-in, and double-, master- or straight-out.
- **US-7 (P3)** As a player who closed the app mid-match, I reopen it and continue where I left off.

## Acceptance scenarios

1. **Given** a 501 double-out leg with 32 remaining, **when** I enter D16, **then** the leg is won and the winner is shown.
2. **Given** 32 remaining under double-out, **when** I enter S16 then S16, **then** the visit is a bust: the score returns to 32 and play passes to the next player.
3. **Given** 2 remaining under double-out, **when** I enter S1, **then** it is a bust (1 remaining cannot be finished).
4. **Given** visit-total entry, **when** I type 179, **then** the entry is rejected as impossible.
5. **Given** visit-total entry and 40 remaining, **when** I type 40, **then** the app asks how many darts the visit took (1, 2 or 3) and how many were thrown at a double, before recording the win.
11. **Given** visit-total entry and 120 remaining, **when** I type 60, **then** the app asks how many darts were thrown at a double, with 0 preselected so one tap confirms.
6. **Given** 169 remaining under double-out, **when** I type 169, **then** the entry is rejected (169 cannot be finished in three darts).
7. **Given** a won leg, **when** I press Undo, **then** the leg reopens with the winning visit removed.
8. **Given** "first to 3 legs" and player A threw first in leg 1, **when** leg 2 starts, **then** player B throws first.
9. **Given** double-in, **when** a player's first darts are S20 and T20, **then** neither counts; scoring starts with that player's first double.
10. **Given** a match in progress, **when** the app is closed and reopened, **then** the same match, scores and turn are shown.

## Functional requirements

### Setup
- **FR-001** Start score: 101, 201, 301, 501 (default), 701 or 1001.
- **FR-002** Check-in: straight-in (default) or double-in.
- **FR-003** Checkout: double-out (default), master-out (double or treble), or straight-out.
- **FR-004** One to four players, picked from the app's single shared player list, which the aim coach also uses. A player can be added by name during setup. A Dartbot (006) can fill a seat.
- **FR-005** Format: a single leg (default), first to N legs (N from 1 to 11), or first to S sets, each first to N legs.
- **FR-006** Throw order is chosen at setup (default: the order players were added, or a random draw). The first thrower rotates every leg; in sets format, it also rotates every set.

### Entry
- **FR-010** Two entry modes, switchable at any time:
  - **visit total:** a numeric keypad for 0–180;
  - **per dart:** the Single/Double/Treble keypad from 000, plus the tap board.
- **FR-011** Visit totals of 163, 166, 169, 172, 173, 175, 176, 178, 179 or above 180 are rejected as impossible.
- **FR-012** After every visit-total entry whose visit started on 170 or less, the app asks how many darts were thrown at a double: 0–3, with 0 preselected so one tap confirms. When the entry finishes the leg, it also asks how many darts the visit took (1–3). This matches DartCounter, and keeps checkout % complete in visit-total mode.
- **FR-013** In per-dart mode, the visit ends after three darts, on a bust, or when the leg is won. Darts at a double are counted automatically (see the definitions below).
- **FR-014** Undo steps back one entry (one dart, or one visit total) and can reopen a finished leg, set or match. Redo is not required.

### Rules
- **FR-020 Bust.** A visit busts when, after any dart:
  - the remaining score goes below zero;
  - under double-out or master-out, exactly 1 remains;
  - the remaining score reaches zero on a dart that the checkout rule does not allow.

  A bust scores 0, ends the visit at once, and returns the remaining score to its value before the visit.
- **FR-021 Valid finish.**
  - Double-out: the last dart is a double, or Bull (50).
  - Master-out: a double, a treble, or Bull.
  - Straight-out: any dart.
- **FR-022 Double-in.** Darts count only from the player's first double (Bull counts) in each leg. That double scores.
- **FR-023 Unfinishable totals.** In visit-total mode, a total that would finish from a remaining score that can't be finished in three darts is rejected. Under double-out those remaining scores are above 170, and 169, 168, 166, 165, 163, 162 and 159.

### Display
- **FR-030** The game screen shows each player's remaining score, legs and sets won, darts thrown in the current leg, and the current 3-dart average. The active player is highlighted and named.
- **FR-031** A checkout suggestion appears when the active player's remaining score is finishable (003).
- **FR-032** At the end of a leg: the winner, the darts used, and that leg's average. At the end of the match: a summary with the stats from 005.
- **FR-033** The main controls (scores, keypad, undo) fit on one iPhone screen, 375 × 667 css px (constitution §1).

### Persistence
- **FR-040** Every entry is saved at once. An unfinished match resumes on the next launch (US-7).
- **FR-041** Finished matches go to history (005). An abandoned match can be discarded, after confirmation.

## Definitions

These definitions are shared with 005 Stats and history.

- **Dart:** `{ ring: S|D|T|SB|DB|M, n }`, plus an optional landing point `{ x, y }` in mm. In visit-total mode a dart's region is unknown.
- **Visit:** up to three darts by one player, with its total, a bust flag, and its darts if entered per dart.
- **Dart at a double:** a dart thrown when the remaining score could be finished with that one dart: 2–40 and even, or 50. Master-out also counts finishing trebles.
- **3-dart average:** 3 × points scored ÷ darts thrown. A busted visit scores 0 but its darts count: 3 in visit-total mode, the actual number in per-dart mode.
- **First-9 average:** 3 × points from a leg's first three visits ÷ the darts in them, taken over all legs.

## Entities

- **Player:** `id`, `name`, `isBot`, `botLevel`. One shared list across the app. Aim-coach sessions, games and stats all belong to a player.
- **Match:** `id`, `createdAt`, `settings`, `players[]`, `legs[]`, `winner`, `status` (`in-progress`, `finished` or `abandoned`)
- **Leg:** `index`, `set`, `starter`, `visits[]`, `winner`
- **Visit:** `player`, `startScore`, `total`, `bust`, `darts[]`, `dartsUsed`, `dartsAtDouble`, `ts`

## Edge cases

- Undo past the start of a leg or set restores the previous starter and the scores before.
- With 2 remaining under double-out, a single 1 is a bust (1 left). With 3 remaining, S1 then D1 finishes.
- Under double-in, a player who never hits a double stays on the start score; their visits count as 0 points with darts thrown.
- In a solo game the leg ends when the player checks out. There is no opponent.
- Very long legs (over 30 visits) must keep the screen responsive.

## Out of scope

- Online play, tournaments and brackets.
- Handicap start scores per player (moved to Later).
- Camera or smart-board input.

## Decisions (2026-12-27)

1. **Darts at a double in visit-total mode:** always asked, on every visit that started on 170 or less, with 0 preselected (FR-012).
2. **Players:** one shared list across the aim coach and Play & Train, so each player's σ follows them into games, checkout advice and the bot (FR-004).
3. **Handicaps:** not now. Moved to Later in [features.md](../features.md).
