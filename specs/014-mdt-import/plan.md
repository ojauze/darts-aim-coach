# 014: Import from My Dart Training, plan

**Spec:** [spec.md](spec.md)
**Builds on:** `js/drills.js` (004, 013), `js/x01.js` (001), the backup import in `js/stats-ui.js` (005 FR-044), `js/bot.js` (006, a Dartbot player)

## Constitution check

| Principle | How this plan meets it |
|---|---|
| §3 Private by default | The `.mdt` file and the converted file stay on the Mac and the iPhone; both are git-ignored (FR-007). Nothing is uploaded |
| §4 Correct rules | Converted games are replayed by the app's own rules in the converter's tests; scenarios use the owner's real figures |
| §5 Feature sets apart | Only Play & Train data; aim sessions are untouched |

## Design

### 1. Number scoring drill (`js/drills.js`)
`numscore`: options `target` (15–20, `Bull`) and `n` (30, 50, 100; any n accepted from an import). State: darts, pts, hits, first50 points. Variant key `target:n`. Train setup: chips for the number, segment for the darts. Stats extras: hit rate, first / second 50.

### 2. Converter (`tools/mdt-convert.js`, Node 22)
- Opens the file with `node:sqlite` (`readOnly: true`). Checks `user_version`; warns, but continues, if it is not 58.
- Builds players: `mdt-profile-<id>` and `mdt-player-<id>` with `mdtName`.
- Converts each table into this app's matches (ids `mdt-<table>-<id>`), sets `createdAt`, `finishedAt`, event `ts`, `imported: 'mdt'`, then **replays every match** with `Drills` / `X01` and drops (and reports) any that fail.
- Writes `mdt-import-<date>.json` next to the input and prints the report.
- Pure parts (`fromRtw`, `fromScoring`, `fromBob27`, `fromX01`, `spreadTimes`) are exported for `tests/mdt.test.js`, which uses small in-memory rows, not the owner's file.

### 3. Import step (`js/stats-ui.js`, `index.html`)
When the backup has `source: 'mdt'`: show a mapping form (one row per MDT player or profile, a select of this app's human players plus "New player: <name>"). On Import, rewrite `playerIds` in every match (and the Dartbot stays as it is), create only the players chosen as new, then run the existing import (ids already present are skipped, FR-003).

### 4. History label
History rows of matches with `imported: 'mdt'` get "Imported from My Dart Training".

## Risks
- **Schema changes in other MDT versions:** the converter checks the columns it needs and stops with a clear message if one is missing.
- **Local times:** MDT stores local time without a zone; the converter reads it as the Mac's local time (Europe/Paris for the owner).
