# 005: Stats and history, tasks

From [plan.md](plan.md). **[P]** marks tasks that can run in parallel within their phase.

## Phase 1: stats maths, tests first
- [x] **T001 [P]** `tests/stats.test.js`: averages.
  - AS-1: one leg won in 18 darts → 83.5.
  - AS-2: a 3-dart bust adds 3 darts and 0 points.
  - First-9 on a 2-leg match, worked by hand.
- [x] **T002 [P]** Tests for checkout %: AS-3 gives 25%; `null` with no darts at a double.
- [x] **T003 [P]** Tests for bands and records: 180, 140+, 100+ and 60+ counts; highest finish; best leg; `isNewRecord`. Best leg is kept per start score (a 101 leg in 3 darts says nothing about a 501 leg), and only an existing record can be beaten, so a first match flags none.
- [x] **T004 [P]** Tests for `rolling` with windows 5, 10 and 20, including shorter-than-window series.
- [x] **T005 [P]** Tests for `doublesBreakdown`: attempts are inferred from the remaining score; Bull at 50; weakest three with at least 10 attempts. Straight-out matches are left out, and only finished visits count.
- [x] **T006 [P]** Tests for `toCSV`: quoting, dart text, one row per visit. A `darts_used` column was added after `darts`, since typed visits have no dart text. Darts are written S, D, T, SB, DB, M.
- [x] **T007** Implement `js/stats.js` until T001–T006 pass. 15 tests in `tests/stats.test.js`. The engine now also records each per-dart visit's check-in state at its start (`checkedInBefore`).

## Phase 2: storage hooks
- [x] **T008** On match finish, store `match.summary` with a schema version and flag new records (FR-022). The summary is attached in `saveMatch`, and removed again when Undo reopens a match.
- [x] **T009** Lazy recompute when the summary version is old. Done on opening the Stats tab, in one write.
- [x] **T010** Aim sessions expose `{ date, sigma, playerId }` for the σ trend (FR-023). Computed in `stats-ui.js` with the simple fit; sessions under 10 darts are skipped.

## Phase 3: screens
- [x] **T011** Stats tab replaces the "coming soon" panel. Player picker; overview figures. Player chips appear only with two or more players.
- [x] **T012** Trend chart: average plus rolling line on the left axis, σ on the right; window control; bot-games toggle on by default (AS-4, FR-020, FR-023). **Deviation:** σ is drawn in its own chart under the average chart, on the same time axis, instead of a second right-hand axis: two axes on one small chart were hard to read and clashed with the line labels. The bot toggle only appears once a Dartbot game exists.
- [x] **T013** History list, paged by 50, with game and player filters (FR-010). The player chips are the player filter. The game-type filter will appear with Cricket (002), once there is a second game.
- [x] **T014** Match detail with the visit log; delete one item with confirmation (FR-011, FR-012). Match detail is a dialog with a sticky button bar.
- [x] **T015** Records page; "New record" badge on the 001 match-won overlay (FR-022). Records sit on the Overview screen rather than a screen of their own.
- [x] **T016** Doubles page, with the empty-state note for visit-total-only data (FR-030, AS-5).
- [x] **T017** Export: clipboard, then a selected textarea, then a Blob download on the hosted PWA; JSON backup and import; delete all with a typed confirmation (FR-040, FR-041, AS-6). Delete all removes finished and abandoned matches for everyone; players, aim sessions and a match in progress are kept. An imported in-progress match is stored as abandoned.
- [x] **T018** Accessibility pass: chart aria summaries, labels on highlighted rows, dark and light themes. Weak doubles carry a "Weak" label as well as the colour; checked in dark and light themes.

## Phase 4: integration
- [x] **T019** Add `js/stats.js` and `js/stats-ui.js` to the service worker; bump `CACHE`. `CACHE` is now `aim-coach-v5`.
- [x] **T020** Seed 120 fake matches in a dev-only helper; check the Stats tab stays smooth at 375 × 667. **Deviation:** no helper ships in the app. The 120 matches were generated in the browser console during the check (per-dart, two players, eight against a bot, eight aim sessions); the tab stayed smooth at 375 × 667 and every figure matched an independent replay.
- [x] **T021** Set this spec to **Implemented**; deploy; check on iPhone. Deployed 2026-12-28 (commit 0c69c01); checked on the owner's iPhone 2026-12-28.

## Addition: protecting the data (2026-12-28)
- [x] **T022** Ask for persistent storage on start (`navigator.storage.persist()`); show the result in "Your data" (FR-042).
- [x] **T023** Keep `meta.lastBackup` when a full backup is copied or shown; reminder with "Back up now" and "Not now" (7 days, `meta.backupSnooze`) (FR-043, AS-7).
- [x] **T024** Tests for the reminder rule; browser check; cache bump. *`Stats.backupDue` test (AS-7); checked in the browser at 375 × 667; cache `aim-coach-v14`. The desktop preview browser refused persistent storage, so "Your data" showed the warning there.*
- [x] **T025** On iPhone: check "Your data" says the storage is kept, and that the reminder appears and goes. *Checked on the owner's iPhone 2026-12-28 (commit 6515c25): Safari keeps the storage; the reminder appeared and went after a backup.*
- [x] **T026** "Save backup file" through the share sheet (Web Share with a file), and "Back up now" using it when available; the backup date is kept only when the share completes (FR-044). *Checked in the iOS Simulator: the share sheet offers Save to Files and saves one JSON file. No share title, because iOS saved it as a second text file. The button is hidden where files can't be shared (desktop Chrome).*
- [x] **T027** "Choose a file" in Import backup reads a backup file (AS-8). *Checked in the browser (one new player imported) and in the iOS Simulator (Files opens straight away, JSON only; "Nothing new to import"). On iPhone the text box is no longer focused on Import, and its text is 16 px so Safari doesn't zoom.*
- [x] **T028** On iPhone: save a backup to iCloud Drive, then import it back (nothing new to import). *Checked on the owner's iPhone 2026-12-28 (commit a03a86e).*
