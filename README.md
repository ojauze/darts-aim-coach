# Darts aim coach

A phone app that tells you where to aim on a dartboard for **your** accuracy.

Throw about 50 darts at the bullseye and record each one, either on the keypad or by tapping where it landed. The app estimates how widely your darts spread and draws a heatmap of your expected score for every place you could aim. Good players should aim at treble 20. Less accurate players usually score more by aiming at treble 19, or lower-left of the bull.

It implements Tibshirani, Price & Taylor, ["A Statistician Plays Darts"](https://www.stat.cmu.edu/~ryantibs/darts/), *Journal of the Royal Statistical Society A* 174 (2011):

- **Expected-score heatmap:** the board's score function is blurred by your Gaussian spread. It is computed for every aim point with FFTs on a 1 mm grid, or a 2 mm grid for wide spreads.
- **Skill fit:** your spread is estimated with the EM algorithm.
  - Simple model (one σ): the E-step has an exact formula.
  - General model (σx, σy, ρ): importance sampling.
- **σ explorer:** a slider shows how the best aim moves as accuracy changes, with the full path of best aims and the treble 20 → treble 19 switch.

The **Play** tab scores X01 matches (101 to 1001) for one to four players on one phone: double- or straight-in, double-, master- or straight-out, single legs, first to N legs, or sets. Enter each visit as a total, dart by dart, or by tapping the board. Busts, impossible scores and unfinishable checkouts are caught, Undo can reopen a finished leg or match, and a match in progress survives closing the app.

The **Stats** tab shows each player's averages, first 9, checkout percentage and big visits, a trend chart of the 3-dart average with a rolling 5, 10 or 20-match line, the aim-coach spread σ on the same time axis, personal records, a match history with each leg's visits, and a hit rate for every double (from darts entered one by one). History exports as CSV or a full JSON backup, and can be imported or deleted.

The **Train** tab has six solo drills, each with one score to beat: Around the clock (fewest darts, or 3 darts per number scored in hits; any segment, doubles or trebles; optional skip-ahead), Bob's 27, 121 checkout, doubles practice (one double or random), target practice (tap where darts land to see which way you miss) and Scoring 99. The target is named in large type and lit up on the board, Undo works, a drill in progress survives closing the app, and the finish screen shows your best and a chart of your last 20 attempts. Finished drills appear in the Stats history, and **Stats › Overview › Training** shows each drill's attempts, best, recent average, trend chart and its own figures (Bob's 27 completion, 121 finish rate, hit rate per number, miss direction…). The **Doubles** screen counts darts at a double from matches and drills, with a choice of All, Matches or Training.

**Voice calls** (in X01 match setup, or the Match menu during a game) call each visit aloud in French with the device's own voice: "Cent quarante !", "Pas de score", "Jeu, et la manche !", and optionally what a player has left when they can finish ("Anna, il vous reste trente-deux"). Pick the voice and speed and try it with Test. Calls are off by default, also show on screen, and need no network. On iPhone, a French voice can be added in Settings › Accessibility › Spoken Content › Voices.

Choose **Cricket** in match setup to play 15–20 and the bull for one to four players, with points or without (first to close everything wins), and an optional limit of 15, 20 or 25 rounds (then most points wins, then most marks). Marks are drawn as /, X and Ⓧ on a chalk-style board, closed numbers are struck through, and each dart is entered on a keypad of 15–20, 25, Bull and Miss (or tap a number on the board for a single). Legs and sets work as in X01. The Stats tab shows marks per round (MPR) over time, best MPR and most marks in a visit, and lists Cricket matches in the history.

In match setup, **Add Dartbot…** adds a computer opponent. Pick its level as a 3-dart average from 20 to 110, and an oval spread (wider up and down, like most players) or a round one, or let it copy a player's own level from their aim-coach spread or their recent average. The bot aims at real targets (T20, then the standard checkout route) and each dart lands where a player with that spread would put it, so its scores, busts and missed doubles vary from visit to visit. Its darts appear on the board one at a time (all at once with Fast in the Match menu, or when the device asks for reduced motion). Undo takes back your last entry together with the bot visit after it, and the bot then throws the same darts again. A leg that reaches 60 visits is abandoned with no winner and left out of stats.

During a match, a line above the keypad shows the standard checkout route for the player throwing (`Out T20 · T19 · D12`), updated after every dart, or what to aim at when the darts left can't finish. Once a player has a spread (10 darts in the aim coach, or set by hand in the Match menu), they can switch on skill-aware checkouts: the line then shows the aim that gives the best chance of finishing this visit for their accuracy, with that chance (`Aim T19 · 14% this visit · then D12`), and above 170 the set-up aim that leaves them fewest visits to finish. A "Standard" button shows the usual route beside it. The **Train** tab also lists the route for every score from 170 down, under double-, master- or straight-out. Routes are generated from ranking rules (fewest darts, no bull unless it saves a dart, singles before trebles to set up, preferred doubles D20, D16, D12, D8, D18, D10), and a test compares them with a published chart.

## Install on iPhone

1. Open the site in **Safari**.
2. Tap **Share**, then **Add to Home Screen**.
3. Launch it from the new icon. It runs full screen and works offline once it has loaded.

On Android, Chrome offers **Install app** from its menu.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page shell: styles, screens' markup, script tags |
| `engine.js` | The maths: board geometry, FFT heatmaps, EM fits. Runs in a Web Worker. |
| `js/util.js` | Small shared helpers and an event bus |
| `js/board.js` | Board drawing and region names |
| `js/entry.js` | Dart entry: keypad and tap-on-board |
| `js/router.js` | Hash routes and the Play · Train · Stats · Aim tab bar |
| `js/store.js` | On-device storage (IndexedDB, with a localStorage fallback) and the one-time migration |
| `js/aim-ui.js` | Aim coach screens: Throw, Heatmap, Explore, Sessions |
| `js/x01.js` | X01 rules engine: scoring, busts, check-in and checkout rules, legs and sets, undo (no screen code) |
| `js/play-ui.js` | Play tab: match setup, game screen, checkout questions, leg and match results |
| `js/stats.js` | Stats maths: match summaries, records, rolling averages, doubles breakdown, CSV (no screen code) |
| `js/coach.js` | Coach: five rules with thresholds and tests that turn recent games into tips (spec 011, no screen code) |
| `js/awake.js` | Keeps the screen on while a match or drill is live, with the Screen Wake Lock API (spec 012) |
| `js/stats-ui.js` | Stats tab: overview, trend charts, records, history, match detail, doubles, export and import |
| `js/checkout.js` | Checkout routes for every score and rule, generated from ranking rules; set-up advice (no screen code) |
| `js/skill-checkout.js` | Checkout advice for the player's spread: chance of finishing this visit, expected visits, best aims (no screen code; runs in the worker) |
| `js/advice.js` | Builds, caches and hands out the skill-aware checkout models for the game screen |
| `bench.html` | Timing page for the skill-aware advice, to run on a phone |
| `js/formats.js` | Match formats shared by X01 and Cricket: legs, sets, who throws first |
| `js/cricket.js` | Cricket rules: marks, points, wins, round limit, MPR (no screen code) |
| `js/cricket-ui.js` | Cricket game screen: the marks board, keypad, leg and match overlays |
| `js/voice.js` | Voice calls: French number words, the phrase table, which calls a game event makes (no screen code) |
| `js/voice-ui.js` | Voice call settings, the on-screen call line, and speaking the calls |
| `js/bot.js` | Dartbot: spread, aiming policy, where each dart lands, leg simulation (no screen code) |
| `js/bot-levels.js` | The spread for each Dartbot level, written by `tools/calibrate-bot.js` |
| `tools/calibrate-bot.js` | Calibrates the Dartbot levels by simulating legs (Node only, not shipped) |
| `tools/mdt-convert.js` | Converts a My Dart Training backup (`.mdt`) into this app's backup file (spec 014; Node 22, not shipped) |
| `js/drills.js` | Training drill rules: Around the clock, Bob's 27, 121 checkout, doubles, target practice, Scoring 99 (no screen code) |
| `js/train-stats.js` | Training stats: per-drill figures from finished attempts (spec 008, no screen code) |
| `js/train-ui.js` | Train tab: drill picker, setup, drill screen, finish screen, and the checkout reference table |
| `tests/` | Node tests for the aim engine, the X01 and Cricket rules, checkout routes, the stats maths and storage; `tests/fixtures/` holds the published checkout chart the routes are compared with |
| `specs/` | Specs, plans and tasks (spec-driven development) |
| `sw.js` | Offline cache (service worker) |
| `manifest.webmanifest`, `icon-*.png`, `apple-touch-icon.png` | Home-screen install |

There is no build step: these files are the site.

Saved data lives on the device in IndexedDB (database `aim-coach`). Data saved by the first version under the localStorage key `dart-aim-v1` is moved there once, into the player "Me", and the old key is kept as a backup. Players are added and switched from the person button in the aim coach, or added in match setup; each has their own sessions. Matches are stored as the list of entries made, so scores, turns and winners are always worked out the same way, and Undo simply drops the last entry. A finished match also stores a summary of its stats, so the Stats tab never replays old matches; summaries from an older version are recomputed once.

## Updating

Edit the files, commit and push. GitHub Pages redeploys within a minute or two. An installed app picks up the change on its next launch, after it has fetched the new files once. To force every device to drop its old cache, change `CACHE` in `sw.js` (currently `aim-coach-v19`) to a new name.

## Checks

Run the tests (Node 18 or later, no install needed):

```
node --test tests/*.test.js
```

The engine reproduces the paper's published figures:

| Spread | Best aim | Points per dart |
|---|---|---|
| σ = 5 mm | treble 20 | 42.97 |
| σ = 26.9 mm | treble 19 | 15.30 |
| σ = 64.6 mm | single 8 | 12.20 |

With 50 simulated darts, the EM estimate of σ matches the true value on average.

Dartbot levels come from `js/bot-levels.js`. After changing the engine, the checkout routes or the bot's aiming, recalibrate them (about 15 seconds) and rerun the tests, which check every level's average over 1,000 fresh legs:

```
node tools/calibrate-bot.js
```

The switch from treble 20 to treble 19 comes at σ ≈ 16.9 mm. The paper gives 16.4 mm, but its coarser point-sampled grid explains the gap; the two targets are within 0.1 points of each other there.

To bring over a My Dart Training history, convert its backup on a computer with Node 22, move the `mdt-import-….json` it writes to the phone, then use **Stats → History → Import backup → Choose a file**. The app asks whose history each MDT player is. Neither file belongs in the repository (`.gitignore`):

```
node tools/mdt-convert.js path/to/backup.mdt
```

Your throws are stored only in the browser on your device. Use **Sessions → Copy all data** to keep a backup.
