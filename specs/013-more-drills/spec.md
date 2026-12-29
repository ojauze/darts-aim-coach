# 013: More drills

**Status:** Implemented 2026-12-29, checked on iPhone: [plan](plan.md), [tasks](tasks.md)
**Feature set:** Play & Train
**Priority:** P2
**Depends on:** 004 (drill model, Train tab), 008 (training stats); prepares the My Dart Training import (014)

## Purpose

The owner used My Dart Training (MDT) before this app. MDT offers about twenty solo drills; this app offers six. This spec adds the eight MDT drills whose rules are published and agreed between sources. They also give a home to MDT history in the coming import (014): MDT backups keep JDC Challenge attempts, which this app could not store until now.

The new drills follow the 004 model: one dart per event, undo by replay, one headline score, bests and trends per variant (008).

## User stories

- **US-1 (P1)** As a player, I find the drills I played in MDT (Catch 40, JDC Challenge, Shanghai, Halve-It, 420, Highscore, A1, Round the World Scoring) in the Train tab, with the same rules.
- **US-2 (P1)** As a player, each one gives a score I can compare with my earlier attempts, in Stats › Training.
- **US-3 (P2)** As a player, the drill list stays easy to scan with 14 drills: drills are grouped by what they train.
- **US-4 (P2)** As a player, darts thrown at a single double in these drills count in my Doubles breakdown, as in 008.

## Drills

Each drill: the rules, the headline score, the maximum, and the sources. "Visit" means three darts.

### Catch 40 (checkouts)
- **Rules:** check out 61, then 62, and so on to 100: 40 checkouts, double-out, with busts as in 001 (a bust ends the visit and the score goes back to where the visit started; its unused darts count as thrown).
- Up to **6 darts** per checkout. After 6 darts without a finish, the checkout scores 0 and the next one starts.
- **Points:** finished in 2 darts = 3, in 3 darts = 2, in 4 to 6 darts = 1. **99 finished in 3 darts scores 3**, because 99 cannot be finished in 2.
- **Score:** points, higher is better; maximum 120. Also shown: checkouts finished out of 40.
- Sources: [GoDartsPro, Catch 40](https://www.godartspro.com/?p=835), [GoDartsPro, practice games](https://godartspro.com/?p=1430).

### JDC Challenge (all round)
The Junior Darts Corporation skills test, 57 darts in three parts.
- **Part 1, Shanghai 10 to 15:** a visit at each of 10, 11 … 15. Each dart on the visit's number scores its value (single n, double 2n, treble 3n). A single, a double and a treble of the number in one visit, in any order, adds **100**.
- **Part 2, doubles:** one dart at each double from D1 to D20, then one at the bull. A double hit scores **50**; the bull (inner bull only) scores **100**.
- **Part 3, Shanghai 15 to 20:** as part 1, on 15 to 20.
- **Score:** points, higher is better; maximum 3,380 (1,050 + 1,100 + 1,230). Also shown: the JDC grade (White 0–149, Purple 150–299, Yellow 300–449, Green 450–599, Blue 600–699, Red 700–849, Black 850+) and each part's points.
- Sources: [dolfdarts, JDC Challenge](https://dolfdarts.com/games/jdc-challenge), [GoDartsPro](https://godartspro.com/?p=1430).

### Shanghai (all round)
- **Rules:** round k is a visit at number k: 1 to 20 (default), or 1 to 7, or 1 to 10. Only the round's number scores: single k, double 2k, treble 3k. A single, a double and a treble of the number in one visit is a **Shanghai**.
- **Score:** points, higher is better; maximum 1,890 (1 to 20), 252 (1 to 7), 495 (1 to 10). Also shown: number of Shanghais.
- Sources: [dolfdarts, Shanghai](https://dolfdarts.com/games/shanghai), [DartCounter, Shanghai](https://dartcounter.net/games/shanghai).

### Halve-It (all round)
- **Rules:** start on **40**. Nine visits, at 15, 16, any double, 17, 18, any treble, 19, 20, bull.
  - Only darts on the visit's target count, at their full value. In the "any double" visit the inner bull counts as a double (50). In the bull visit the outer bull scores 25 and the inner bull 50.
  - A visit with **no dart on its target halves the score**, rounded down.
- **Score:** final points, higher is better; maximum 1,465 (40, then three trebles at each number, three inner bulls in the double and bull visits, three T20 in the treble visit). Also shown: how many times the score was halved.
- Sources: [dart-o-mat, Halve-It](https://dart-o-mat-3000.readthedocs.io/en/stable/Games.html), [dolfdarts, Double Down](https://dolfdarts.com/games/double-down).

### 420 (doubles)
- **Rules:** start on **420** (the sum of D1 to D20). 21 visits, at D1, D2 … D20, then the inner bull. Each dart in the visit's double takes its value off (the bull takes 50); every hit counts, and the score may go below zero.
- **Score:** what is left, **lower is better**; 0 is the benchmark, the best possible is −990. Also shown: doubles hit out of 63.
- Sources: [dolfdarts, 420](https://dolfdarts.com/games/420), [GoDartsPro](https://godartspro.com/?p=1430).

### Highscore (scoring)
- **Rules:** a set number of visits (10 by default, or 3 or 20) aimed anywhere; every dart scores its value.
- **Score:** total points, higher is better; maximum 180 per visit. Also shown: 3-dart average.
- Sources: [DartCounter, Score Training](https://dartcounter.net/games/score-training).

### A1 drill (scoring)
George Silberzahn's straight-throwing drill.
- **Rules:** targets 20, 19, 18 … 13 in that order; the bull can be added at the end (option, off by default).
  - One visit at each open target in turn, then the list starts again with the targets still open.
  - A visit with **at least two singles** of its number scores a mark on that target. **Five marks close it.**
  - It ends when every target is closed.
- **Score:** passes through the list (rounds), **lower is better**; the best possible is 5. Also shown: darts thrown.
- Sources: [GoDartsPro, A1](https://www.godartspro.com/gameon/a1/), [dartsnutz forum, Silberzahn](https://www.dartsnutz.net/forum/thread-15340.html).

### Round the World Scoring (all round)
- **Rules:** a visit at each number from 1 to 20 in order, moving on after every visit. A single of the number scores 1, a double 2, a treble 3; other darts score 0.
- **Score:** points, higher is better; maximum 180. Also shown: hit rate.
- Source: [dolfdarts, Points Around the World](https://dolfdarts.com/games/paw).

### Not in this spec
MDT's Finishing 50, Priestley's Triples, Practice Guru 100 and Combination, Checkout Training and Catch 40 "Amateur" are left out. Their rules are only in MDT's in-app help ("?" on each game), and no published source agrees on them. They can be added once the owner shares those help pages.

## Acceptance scenarios

1. **Given** Catch 40 on 61, **when** I throw T15 then D8, **then** 61 is finished in 2 darts for 3 points and the target becomes 62.
2. **Given** Catch 40 on 62, **when** I throw T20 then S2, **then** the visit is a bust, 62 stays, 3 darts are used, and 3 darts are left.
3. **Given** Catch 40 on 63 after 6 darts without a finish, **then** 63 scores 0 and the target becomes 64.
4. **Given** Catch 40 on 99, **when** I finish it with T19, S10, D16, **then** it scores 3 points.
5. **Given** JDC part 1 at 10, **when** I throw S10, T10, D10, **then** the visit scores 160 (10 + 30 + 20 + 100).
6. **Given** JDC part 2 at D7, **when** I hit D7, **then** it scores 50; **given** the bull, **when** I hit the outer bull, **then** it scores 0.
7. **Given** a perfect JDC, **then** the score is 3,380 and the grade Black.
8. **Given** Shanghai round 3, **when** I throw T3, S3, D3, **then** the round scores 18 and counts one Shanghai.
9. **Given** Halve-It on 40 at 15, **when** all three darts miss 15, **then** the score is 20; **given** 55 and a blank visit, **then** it is 27.
10. **Given** Halve-It at "any double", **when** I throw D20, D5 and the inner bull, **then** the visit adds 100.
11. **Given** 420 at D1, **when** I hit D1 twice and miss once, **then** the score is 416.
12. **Given** A1 at 20, **when** I throw S20, S20, T20, **then** 20 gets a mark; **when** I throw S20, T20, D20, **then** it does not.
13. **Given** Round the World Scoring at 1, **when** I throw S1, D1, T1, **then** the round scores 6 and the next target is 2.
14. **Given** the Train tab, **then** drills are listed in four groups: Scoring, Doubles, Checkouts, All round.

## Functional requirements

- **FR-001** The eight drills follow the 004 model: rules module in `js/drills.js`, one dart per event, undo, target highlight and name, progress line, headline score, saved attempt with summary (004 FR-001 to FR-005).
- **FR-002** Options that change the score are variants with their own bests and trends: Shanghai range (1–7, 1–10, 1–20), Highscore visits (3, 10, 20), A1 with or without the bull.
- **FR-003** The drill picker shows four groups: **Scoring** (Scoring 99, Highscore, Target practice, A1), **Doubles** (Doubles practice, Bob's 27, 420), **Checkouts** (121 checkout, Catch 40), **All round** (Around the clock, Round the World Scoring, Shanghai, Halve-It, JDC Challenge).
- **FR-004** The end-of-drill screen and Stats › Training show each drill's extra figure: checkouts finished (Catch 40), part points and grade (JDC), Shanghais (Shanghai), halvings (Halve-It), doubles hit (420), 3-dart average (Highscore), darts thrown (A1), hit rate (Round the World Scoring).
- **FR-005** Darts aimed at one double count in the Doubles breakdown (008 FR-005): JDC part 2 and 420 automatically (their target is one double); Catch 40 as 121 checkout does, when the remaining score can be finished with one double.
- **FR-006** During Catch 40, the checkout route hint shows as in 121 checkout (003).

## Decisions (2026-12-29)

1. **Only drills with published, agreed rules.** Rules guessed from a drill's name would give scores that don't match what the owner knew in MDT.
2. **JDC: one pass of the doubles and three darts per number**, as dolfdarts and GoDartsPro; one source has five darts and five passes. The outer bull scores nothing in part 2.
3. **Shanghai solo: no instant win and no bonus.** A Shanghai is counted and shown, so the score stays comparable with the standard maximum.
4. **Halve-It: start on 40, halve rounded down, nine visits** (the common steel-tip list). The inner bull counts as a double.
5. **A1: any single of the number counts**, inner or outer. Silberzahn's drill asks for the outer single, but the keypad has one Single key; Board entry could tell them apart, but scores from the two entry modes would then differ.
6. **Picker groups** rather than a longer flat list: 14 drills no longer fit on one iPhone screen.
