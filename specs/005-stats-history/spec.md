# 005: Stats and history

**Status:** Implemented, 2026-12-28: [plan](plan.md), [tasks](tasks.md). Deployed and checked on a real iPhone 2026-12-28. Data protection (FR-042, FR-043) added 2026-12-28, checked on iPhone. Backup file (FR-044) added 2026-12-28, iPhone check pending.
**Feature set:** Play & Train
**Priority:** P1
**Depends on:** 001 (match data and definitions). Also takes data from 002 and 004.

## Purpose

Show players how they are doing and whether they are improving. Popular apps charge for these stats (DartCounter Ultimate, DartLog Premium); here they are free and stay on the device (constitution §3 and §6).

## User stories

- **US-1 (P1)** As a player, after a match I see my 3-dart average, first-9 average, checkout %, and counts of 180s, 140+ and 100+ visits.
- **US-2 (P1)** As a player, I see my history of matches and drills, newest first, and can open any of them.
- **US-3 (P2)** As a player, I see my average trend over my last matches, to tell if I am improving.
- **US-4 (P2)** As a player who enters dart by dart, I see my hit rate for each double, and which doubles are my weakest.
- **US-5 (P2)** As a player, I export my history as CSV, and can delete it.
- **US-6 (P3)** As a player, I see personal records: highest finish, best leg in darts, highest average match.

## Acceptance scenarios

1. **Given** one 501 leg won in 18 darts, **when** I open the summary, **then** the 3-dart average is 83.5 (501 × 3 ÷ 18).
2. **Given** a leg containing a busted 3-dart visit, **when** averages are computed, **then** the bust adds 3 darts and 0 points.
3. **Given** 4 darts thrown at a double and the leg won on the 4th, **when** checkout % is computed, **then** it is 25%.
4. **Given** 12 finished matches, **when** I open Trends, **then** I see per-match averages and a rolling 5-match average.
5. **Given** visit-total entry only, **when** I open the doubles breakdown, **then** it explains that per-dart entry is needed for that view.
6. **Given** Export CSV, **when** I press it, **then** the CSV is copied to the clipboard, or shown selected for manual copying where the clipboard is blocked.
7. **Given** 5 finished matches and no backup yet, **when** I open Stats, **then** a reminder offers to back up now; **when** I copy a full backup, **then** the reminder goes and "Your data" shows today's date.
8. **Given** a backup file saved to iCloud Drive, **when** I choose Import backup › Choose a file and pick it, **then** its matches, players and sessions are imported, skipping those already here.

## Functional requirements

### Match stats
Definitions are in 001.
- **FR-001** Per player and per match:
  - 3-dart average and first-9 average;
  - checkout % = finishing darts ÷ darts at a double × 100;
  - highest visit, highest finish, legs won, best leg (fewest darts);
  - counts of 180, 140–179, 100–139 and 60–99 visits.
- **FR-002** Cricket: MPR (002 FR-011) and wins.

### History
- **FR-010** A list of finished matches and drills, with date, game type, opponents, result and headline stat. Filter by game type and by player.
- **FR-011** A match detail page shows the visit-by-visit log of each leg.
- **FR-012** Delete one item, or all history, with confirmation. Deleted data cannot be recovered.

### Trends and records
- **FR-020** Trends for X01: per-match 3-dart average over time, with a rolling average over the last 5 matches. The window is configurable to 5, 10 or 20 matches.
- **FR-021** Drill trends: the headline score of each attempt, and the best.
- **FR-022** Records: highest finish, best leg, best match average, most 180s in a match, and best score for each drill. A new record is flagged on the summary screen.
- **FR-023** Aim-coach σ from each session (000) is plotted on the Trends page beside the 3-dart average, on its own axis, for the same player. Lower σ means more accurate.

### Doubles breakdown
- **FR-030** From per-dart data only: for each double D1–D20 and Bull, darts thrown at it while it was a finish, hits, and hit %. The three weakest doubles with at least 10 attempts are highlighted.

### Export
- **FR-040** Export everything as CSV with one row per visit: date, match id, game, leg, player, start score, darts (as text, for example `T20 S5 S1`), total, bust, finished. Plus a JSON export for full backup and import (as in 000 FR-040).
- **FR-041** Downloads are not allowed in every host (the claude.ai sandbox blocks them). Export copies to the clipboard first, then offers a download link where downloads are allowed.
- **FR-042** (added 2026-12-28) On start, the app asks the browser to keep its storage (persistent storage), so that it is not cleared automatically when space runs low or the app is unused. "Your data" says whether the browser agreed.
- **FR-043** (added 2026-12-28) Backup reminder. The date of the last full backup is kept. Stats shows a reminder with a "Back up now" button when the player has at least 5 finished matches or drills and either has never backed up, or backed up more than 30 days ago and has finished something since. "Not now" hides it for 7 days. "Your data" always shows the last backup date.
- **FR-044** (added 2026-12-28) Backup as a file. Where the device can share files (iPhone), "Save backup file" opens the share sheet with the full backup as `darts-backup-YYYY-MM-DD.json`, so it can be saved to Files › iCloud Drive. The reminder's "Back up now" does the same; elsewhere it copies, as before. A backup counts as done once the share completes, not when it is cancelled. "Import backup" can also read such a file.

## Edge cases

- Matches against the Dartbot (006) are tagged. They count in trends and records by default; a filter on the Trends and History pages excludes them.
- Averages with zero darts are shown as "–", not 0.
- Players are matched by local player id, not by name, so a renamed player keeps their history.

## Out of scope

- Comparing with other users, or with online rankings.

## Decisions (2026-12-27)

1. **Bot games:** counted by default, with a filter to exclude them.
2. **σ over time:** shown on the Trends page beside the average (FR-023).
