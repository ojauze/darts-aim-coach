# Darts aim coach

A phone app that tells you where to aim on a dartboard for **your** accuracy.

Throw about 50 darts at the bullseye and record each one, either on the keypad or by tapping where it landed. The app estimates how widely your darts spread and draws a heatmap of your expected score for every place you could aim. Good players should aim at treble 20. Less accurate players usually score more by aiming at treble 19, or lower-left of the bull.

It implements Tibshirani, Price & Taylor, ["A Statistician Plays Darts"](https://www.stat.cmu.edu/~ryantibs/darts/), *Journal of the Royal Statistical Society A* 174 (2011):

- **Expected-score heatmap:** the board's score function is blurred by your Gaussian spread. It is computed for every aim point with FFTs on a 1 mm grid, or a 2 mm grid for wide spreads.
- **Skill fit:** your spread is estimated with the EM algorithm.
  - Simple model (one σ): the E-step has an exact formula.
  - General model (σx, σy, ρ): importance sampling.
- **σ explorer:** a slider shows how the best aim moves as accuracy changes, with the full path of best aims and the treble 20 → treble 19 switch.

## Install on iPhone

1. Open the site in **Safari**.
2. Tap **Share**, then **Add to Home Screen**.
3. Launch it from the new icon. It runs full screen and works offline once it has loaded.

On Android, Chrome offers **Install app** from its menu.

## Files

| File | Purpose |
|---|---|
| `index.html` | The app: screens, drawing, sessions |
| `engine.js` | The maths: board geometry, FFT heatmaps, EM fits. Runs in a Web Worker. |
| `sw.js` | Offline cache (service worker) |
| `manifest.webmanifest`, `icon-*.png`, `apple-touch-icon.png` | Home-screen install |

There is no build step: these files are the site.

## Updating

Edit the files, commit and push. GitHub Pages redeploys within a minute or two. An installed app picks up the change on its next launch, after it has fetched the new files once. To force every device to drop its old cache, change `CACHE` in `sw.js`, for example to `aim-coach-v2`.

## Checks

The engine reproduces the paper's published figures:

| Spread | Best aim | Points per dart |
|---|---|---|
| σ = 5 mm | treble 20 | 42.97 |
| σ = 26.9 mm | treble 19 | 15.30 |
| σ = 64.6 mm | single 8 | 12.20 |

With 50 simulated darts, the EM estimate of σ matches the true value on average.

The switch from treble 20 to treble 19 comes at σ ≈ 16.9 mm. The paper gives 16.4 mm, but its coarser point-sampled grid explains the gap; the two targets are within 0.1 points of each other there.

Your throws are stored only in the browser on your device. Use **Sessions → Copy all data** to keep a backup.
