# 011: Coach, plan

## Files

| File | Change |
|---|---|
| `js/coach.js` (new) | Pure engine, `Coach.analyze(matches, playerId, { now })`, returning `{ cards, rules, basis }`. Uses X01 replay, `Stats.doublesBreakdown`, `Stats.summaryOf`. Classic script with `module.exports`. |
| `tests/coach.test.js` (new) | AS-1 to AS-4 and the formulas of R1 to R5, with hand-worked numbers. |
| `js/stats-ui.js` | Coach screen: `renderCoach()`, tab button, action buttons emitting `bus 'train:open'`. |
| `js/train-ui.js` | Listens to `'train:open'`: sets drill and options, shows the setup, routes to `#train` (FR-005). |
| `index.html` | Coach tab, `#sCoach` panel, tip card CSS, script tag after `stats.js`. |
| `sw.js` | Add `js/coach.js`; bump the cache. |

## Data flow

1. `analyze` keeps the player's finished X01 matches and drills with a finish time in the last 90 days.
2. One replay per match gives visits (R2), darts with the remaining score before each (R1) and the match average (R5).
3. R3 and R4 call `Stats.doublesBreakdown` with sources 'all', 'matches' and 'training'.
4. Each rule returns `{ id, name, state: 'tip' | 'clear' | 'need', need, z, card }`.

## Card shape

`{ id, title, finding, why, basis, action: { label, drillId, opts } | null, z }`
