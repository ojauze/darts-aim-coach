# 014: Import from My Dart Training

**Status:** Built 2026-12-29, checked in the browser; not yet deployed: [plan](plan.md), [tasks](tasks.md)
**Feature set:** Play & Train
**Priority:** P2
**Depends on:** 004 and 013 (drills), 001 (X01), 005 (backup import)

## Purpose

The owner played with My Dart Training (MDT) for most of 2026 before switching to this app. That history should not be lost: averages, drill bests and trends should start from where MDT left off.

MDT exports a backup file (`.mdt`). It is a SQLite database (schema `user_version` 58 in the owner's file of 2026-12-29), readable without MDT. This spec turns it into this app's backup format, then imports it with a step that says whose history it is.

## What the owner's backup holds

Read from `2026-12-29_09.31.27.mdt` (read-only, on the Mac):

| MDT data | Count | Dates | Detail kept by MDT | In this app |
|---|---|---|---|---|
| Round the world, 3 darts per number (`rtw`, segment Single, mode THREE_DART) | 409 | 2026-03-17 to 2026-12-28 | hits on each number and the bull, out of 3 | **Around the clock, 3 darts per number, any segment** (004) |
| Scoring (`scoring`): darts at one number | 90 (7,369 darts) | 2026-04-06 to 2026-12-20 | singles, doubles, trebles, misses; points; first and second 50; visits by marks | **Number scoring**, a new drill (FR-001) |
| Bob's 27 (`Bob27`) | 5 | 2026-12-27 to 2026-12-28 | hits on each double, out of 3 | **Bob's 27** (004) |
| X01 501 against the computer (`challenge`, `xGame`) | 5 (3 won, 2 lost) | 2026-04-26 to 2026-12-23 | each visit: score, darts, darts at a double, checkout; the computer's visits for 1 of the 5 | **X01** (001) |
| X01 501, two players (`xGameMp`) | 1 | 2026-12-24 | every dart of both players | **X01** (001) |
| Cricket, two players (`cricketMp`) | 10 | 2026-03-16 to 2026-12-24 | totals per player only (marks, rounds, darts, points) | not imported (decision 3) |
| Halve-It (`HalveIt`) | 0 games | | only MDT's two templates | nothing to import |
| Players (`Spieler`) and profile (`Profile`) | 2 players, 1 profile | | names | mapped to this app's players (FR-004) |
| Play time (`playTime`) | 520 | | seconds per game | used for the darts' times (FR-006) |

## User stories

- **US-1 (P1)** As the owner, my MDT drills and matches appear in Stats and in the Train tab bests, as if I had played them here.
- **US-2 (P1)** As the owner, I choose which of my players gets MDT's history, so it is not split between "Me" and a copy of me.
- **US-3 (P2)** As the owner, I keep my 90 MDT scoring sessions with a drill that scores them the same way.
- **US-4 (P2)** As the owner, importing the same file twice adds nothing the second time.

## The new drill: Number scoring

MDT's "Scoring" drill, needed to keep the 90 sessions (US-3).
- **Rules:** N darts (30, 50 or 100) at one number: 15 to 20, or the bull. A single scores 1, a double 2, a treble 3; at the bull, the outer bull 1 and the inner bull 2. Other darts score 0.
- **Score:** points, higher is better (maximum 3 × N). Also shown: hit rate, and for 100 darts the first and second 50.
- Placed in the **Scoring** group (013 FR-003), after Target practice.
- Each number and dart count is its own variant.

## Mapping rules

- **Around the clock:** for each number, the hits as singles of the number and the rest as misses (the bull: outer bull, then misses). The score (hits out of 63) and the per-number hit rate are exact; the order of hits and misses within a number is not known.
- **Number scoring:** darts rebuilt so that the singles, doubles, trebles and misses, the points, the first-50 / second-50 split and the visits by marks (`rp0` to `rp9`) all match MDT's figures. The order of darts inside these limits is not known. A session of 99 darts keeps N = 99.
- **Bob's 27:** for each double, the hits then the misses. The app's rules give the same end as MDT on all 5 attempts (checked: busts in rounds 5, 15, 7, 5 and 13).
- **X01 against the computer:** a won game is a one-player 501 match, double-out, entered by visit total with darts used and darts at a double. A lost game is kept as an abandoned match (history only, out of the averages, as an unfinished match here). The one game with the computer's visits is imported as a two-player match against a Dartbot named after its MDT level.
- **X01 two players:** every dart as a per-dart event, both players.
- **Times:** MDT saves a game when it ends, so its `created_at` (local time) is the end, and the start is that minus its play time (`playTime`), or 15 seconds a dart where MDT has none. X01 entries are spread evenly between the two.

## Acceptance scenarios

1. **Given** MDT Round the world #1 (15 hits), **when** imported, **then** it is an Around the clock attempt, 3 darts per number, scoring 15 of 63, finished 2026-03-17 21:06.
2. **Given** MDT Scoring #90 (100 darts at 20: 40 singles, 3 doubles, 1 treble, 49 points, 27 in the first 50), **when** imported, **then** it is a Number scoring attempt at 20, 100 darts, 49 points, 27 then 22.
3. **Given** MDT Bob's 27 #2 (8 hits, ended at D15), **when** imported, **then** the attempt busts in round 15 with −25.
4. **Given** MDT X01 #1 (won, 14 visits, 40 darts, finished 24 with one dart at a double), **when** imported, **then** the match average is 37.58 and the checkout 24 is 1 of 1.
5. **Given** MDT X01 #5 (lost to computer level 8, whose visits MDT kept), **when** imported, **then** it is a two-player match won by the bot, which finished 5 in its 29th dart.
6. **Given** the MDT two-player match of 2026-12-24, **when** imported, **then** both players' darts are per-dart events and the winner finished 22 with D5 in 36 darts.
7. **Given** the import screen, **when** the file holds MDT's profile "Default" and players "Olivier" and "Elias", **then** I choose for each an existing player or "New player", and "Default" and "Olivier" can both go to the same player.
8. **Given** an MDT file already imported, **when** I import it again, **then** the app says there is nothing new.
9. **Given** the 10 Cricket games, **then** the converter's report lists them as not imported, with the reason.
10. **Given** Number scoring at 20, 30 darts, **when** I throw S20, D20, T20 and 27 misses, **then** the score is 6 with 3 of 30 hit.

## Functional requirements

- **FR-001** Number scoring drill, as above, with the 004 interface, a setup with number and dart count, its end-screen and Stats › Training figures.
- **FR-002** A converter, `tools/mdt-convert.js` (Node 22, no dependency), reads an `.mdt` file read-only and writes this app's backup file (`app: 'aim-coach', kind: 'backup'`) with `source: 'mdt'`, plus a report of what it converted and skipped.
- **FR-003** Every imported game gets a fixed id from MDT's table and row (for example `mdt-rtw-1`), so a second import skips it (US-4).
- **FR-004** When a backup with `source: 'mdt'` is imported, the app shows each MDT player and profile with a choice: one of this app's players, or a new player with that name. The default is "Me" (the first human player) for the profile and for a player of the same name; otherwise a new player. Matches and drills are then given the chosen players.
- **FR-005** Imported games carry `imported: 'mdt'`; History shows "Imported from My Dart Training" on them.
- **FR-006** Event times follow the mapping rules, so Stats trends and the Coach's session rule (011 R5) see real dates.
- **FR-007** The `.mdt` file and the converter's output never go into the repository: both are in `.gitignore`. They stay on the Mac until the owner moves the output to the iPhone.

## Decisions (2026-12-29)

1. **A converter on the Mac, not an `.mdt` reader in the app.** The owner has left MDT, so this runs once; reading SQLite in the browser would add about 1 MB (sql.js) to every install for a one-off.
2. **Rebuilt dart order** where MDT kept only counts. Scores, hit rates, bests and trends are exact; only within-number or within-session order is made up, and the games are marked as imported.
3. **Cricket is not imported.** MDT kept only totals per player, so the games can't be replayed, and this app's Cricket stats are built from replays. The report lists them.
4. **Lost games against the computer without its visits are abandoned matches**, not invented visits for the computer.
5. **A new Number scoring drill** rather than mapping MDT Scoring to Target practice: Target practice counts one exact region, so 90 sessions would lose their singles or their trebles.

## Deviations (2026-12-29)

- **Times:** `created_at` is read as the end of a game, not its start (see the mapping rules): it matches MDT's play-time rows, which carry the same time.
- **The MDT computer** becomes a Dartbot player named "MDT computer, level N", whose app level comes from its average in that game (level 50 for MDT level 8).
- **Only new games are offered:** before asking whose history it is, the app drops the games it already has; when none is left it says there is nothing new, and it creates only the players that new games use.
- **Two MDT players mapped to one player** in a game they played together is refused, with a message.
- **Scoring rebuild:** a search over all visits at once (not visit by visit) matches every count for all 90 sessions in the owner's file.

## Out of scope

- MDT drills the owner never played (none of Catch 40, JDC, Shanghai and others hold data in this file).
- Reading `.mdt` files on the iPhone.
