# 011: Coach

**Status:** Implemented 2026-12-29, checked on iPhone: [plan](plan.md), [tasks](tasks.md)
**Feature set:** Play & Train
**Priority:** P2
**Depends on:** 001 (X01 darts and visits), 004 (drills, to suggest one), 005 (Stats tab, doubles breakdown), 008 (training doubles)

## Purpose

Stats show numbers; the player still has to work out what they mean. The coach reads the player's recent games and says, in plain words, what is costing them the most and which drill helps. Every tip rests on a stated rule, enough darts, and a difference too large to be chance. The analysis runs on the phone (constitution §3).

## User stories

- **US-1 (P1)** As a player, I open Stats › Coach and see up to 3 tips about my recent games, the strongest first, each with the numbers behind it.
- **US-2 (P1)** As a player, I tap a tip's button to open the drill it suggests, with its options already set.
- **US-3 (P2)** As a player without enough data, I see what the coach looks at and how much more it needs, rather than weak advice.

## Acceptance scenarios

1. **Given** 60 darts in the 20, 5 and 1 segments while scoring, with 34 in 5 and 12 in 1, **when** I open Coach, **then** a tip says that I miss 20 to the left, with both counts, and offers Target practice at T20.
2. **Given** 80 darts at D16 with 25 hits and 34 at D8 with 3 hits, **when** I open Coach, **then** a tip names D8 as my weak double against D16 and offers Doubles practice at D8.
3. **Given** 40 scoring visits of which 10 are under 41, **when** I open Coach, **then** a tip gives the share (25%) and how many points a 3-dart average would gain if half of them were typical visits.
4. **Given** only 12 darts entered per dart, **when** I open Coach, **then** the miss-direction rule says it needs 30 darts in 5 and 1, and no tip about it is shown.
5. **Given** a tip that opens a drill, **when** I tap its button, **then** Train opens that drill's setup with the suggested options.

## Functional requirements

- **FR-001** Stats gets a fourth screen, **Coach**, after Doubles. It uses the chosen player's finished X01 matches (bot games included: the darts are real) and finished drills from the **last 90 days**.
- **FR-002** Each rule below gives a tip only when its data threshold and its test both pass. Tips are sorted by test strength (|z|, largest first); at most 3 are shown.
- **FR-003** A tip shows a title, the finding with its numbers, why it matters, the basis ("from 214 darts in 23 matches"), and at most one action button.
- **FR-004** Below the tips, "What the coach looks at" lists every rule with its state: a tip shown, no clear pattern, or the data it still needs.
- **FR-005** The action opens Train on the drill's setup screen with the given options (the player can still change them).
- **FR-006** Visit-total entry has no per-dart data: rules that need darts say so ("needs per-dart or board entry").

### Rules

Tests use the normal approximation; a result counts when |z| ≥ 1.96 (5% two-sided). Sources: Agresti, *Categorical Data Analysis*, 3rd ed. (2013), §1.4 (one proportion) and §3.1 (two proportions); Welch, *Biometrika* 34 (1947) for unequal variances.

**R1 Miss direction at 20.** Darts thrown while the player's remaining score before the dart is 171 or more (scoring, not finishing), entered per dart. L = darts in segment 5, R = darts in segment 1 (any ring).
- Threshold: L + R ≥ 30.
- Test: z = (L − R) / √(L + R); tip when |z| ≥ 1.96 and the larger side is at least 1.5 times the smaller.
- Tip: "You miss 20 to the left/right". Action: Target practice at T20 (tap where darts land to see the miss).

**R2 Low scoring visits.** Visits of 3 darts started at 171 or more, in matches with a straight check-in (any entry mode). Low = total under 41.
- Threshold: 30 visits.
- Share p = low / visits. Gain G = (m − l) × p / 2, where m is the median total of the other scoring visits and l the mean of the low ones: the 3-dart average gained if half the low visits were typical. G is in points per visit, which equals the 3-dart average.
- Test: z = (p − 0.10) / √(0.10 × 0.90 / n); tip when z ≥ 1.96 and G ≥ 2.
- Tip: share, count and G. Action: Scoring 99.

**R3 Weak double.** Darts at a double from matches and drills (the 008 "all" source). Doubles with at least 15 darts.
- Threshold: two such doubles.
- Each double is compared with all the other eligible doubles pooled (two-proportion z, pooled rate). The weakest is w. Because w is the worst of k doubles, the threshold is Bonferroni-corrected: z ≥ z(0.025 / k) (2.24 for 2 doubles, 2.84 for 11), and its rate is at least 10 points below the others'.
- Tip: w's rate against the others', and the best double; advice to leave the best double when there is a choice. Action: Doubles practice at w.
- The normal quantile uses Abramowitz & Stegun 26.2.23.

**R4 Doubles under pressure.** Hit rate at doubles in matches against drills, same counting as R3.
- Threshold: 30 darts in each.
- Test: two-proportion z; tip when the match rate is lower with z ≤ −1.96.
- Tip: both rates. Action: Bob's 27.

**R5 Session timing.** Sessions: matches in start order; a new session starts when the previous match finished more than 30 minutes earlier. Each match's 3-dart average counts once.
- Fading: matches starting 30 minutes or more into a session against earlier ones. Warm-up: each session's first match against its later ones.
- Threshold: 5 matches in each group.
- Test: Welch z = (mean₁ − mean₂) / √(s₁²/n₁ + s₂²/n₂); tip when the later (fading) or first (warm-up) group is lower by 4 points or more with |z| ≥ 1.96. If both pass, the larger |z| is kept.
- Tip: both averages. No drill; the advice is a break after 30 minutes, or a warm-up before the first match.

## Decisions

1. **Rules, not a language model** (2026-12-28). Each tip is a formula with a test (constitution §4); sending games to an AI service would break §3.
2. **No outside benchmarks** (2026-12-28). Tips compare the player with themselves (one side against the other, one double against another, matches against training), so no unsourced "club player" figures are needed. R2's 10% reference is a stated target, not a benchmark.
3. **90 days** (2026-12-28): recent enough to reflect today's game, long enough to reach the thresholds for a regular player.
4. **Later:** route choices against the checkout advisor, finishing under match pressure, Cricket. Each needs more data or a heavier model.
