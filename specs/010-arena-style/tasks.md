# 010: Arena style, tasks

- [x] **T001** Tokens: dark navy palette, `--blue`, `--redt`; dark only; theme colour in the page and manifest (FR-001, FR-002).
- [x] **T002** Fonts: Bebas Neue and Figtree; `font-synthesis: none` (FR-003).
- [x] **T003** Shapes: 8 px corners; red selected tiles; left bars on cards (FR-004 to FR-006).
- [x] **T004** Replace interface green with blue, with dark text on blue; chart colours in the scripts (decision 2).
- [x] **T005** Check every tab at 375 × 667 and in the iOS Simulator; contrast check (AS-1 to AS-4, FR-008). *Every tab checked at 375 × 667 in the browser and on the iPhone 17 simulator (X01 with 3 players fits, Cricket, Stats, Train, Aim, match dialog). Contrast: text 17:1, muted 6.7:1, white on red 5.1:1, light red text 5.6:1, dark on blue 7.2:1.*
- [x] **T006** Cache bump; deploy; check on iPhone. *Cache `aim-coach-v16`; deployed 2026-12-28 (commit dd3ba73); checked on the owner's iPhone 2026-12-28.*

## Deviations
- Player chips and the small window and source controls (`.seg.sm`) don't use red tiles: on Stats four red tiles in a row competed with each other. Chips get a red outline; small controls a lighter navy tile.
- Lists (drills, history, players) are navy cards with a blue bar on the left, as the reference's match cards; the drill to resume has a red bar.
- The home-screen icon keeps its old dark green background: iPhone keeps the icon from install time, so a new one would only show after reinstalling.
