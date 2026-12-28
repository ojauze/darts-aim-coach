# 000: Aim coach

**Status:** Implemented. Baseline written after the fact, 2026-12-27.
**Feature set:** Aim coach.
**Source:** Tibshirani, Price & Taylor, "A Statistician Plays Darts", JRSS-A 174 (2011), and its supplement.

## Purpose

Tell a player where to aim on a dartboard to maximise their expected score, given how accurately they throw. The player supplies that accuracy by aiming darts at the bullseye.

## User stories

- **US-1 (P1)** As a player, I record darts aimed at the bullseye, so the app can measure my accuracy.
- **US-2 (P1)** As a player, I see a heatmap of my expected score for every aim point, and the best spot to aim.
- **US-3 (P2)** As a player whose spread is wider vertically than sideways, I can use a model that allows for that.
- **US-4 (P2)** As a curious player, I drag a skill slider and watch how the best aim moves.
- **US-5 (P3)** As a returning player, I keep sessions and can back them up.

## Acceptance scenarios

1. **Given** the sample session (60 simulated darts, σ ≈ 27 mm), **when** the Aim screen opens, **then** it recommends treble 19 at about 15.5 points per dart.
2. **Given** any sample dart, **when** I press the keypad, **then** a new session of my own starts, and the sample session is kept.
3. **Given** Double is selected, **when** I press 25, **then** the dart is recorded as Bull (50).
4. **Given** fewer than 10 darts, **when** I open Aim, **then** I see a prompt to record throws instead of a heatmap.
5. **Given** σ = 26.9 mm in Explore, **when** the heatmap renders, **then** the best aim is treble 19 at 15.3 points; treble 20 gives 14.4.

## Functional requirements

### Throw entry
- **FR-001** Keypad entry records a ring and a number: Single, Double or Treble with 1–20, or 25, Bull, or Miss. Undo removes the last dart.
- **FR-002** Tap entry records the exact landing point in mm, with the origin at the board centre and y pointing up. The marker is drawn 34 px above a touching finger.
- **FR-003** The board shows recorded darts. A keypad dart is drawn at a fixed random spot inside its region.

### Skill fit
A throw is modelled as Z = μ + ε, aimed at the bull (μ = 0).
- **FR-010** Simple model: ε ~ N(0, σ²I). σ² is fitted by EM with an exact E-step:
  - **E-step:** E[r² | region] = Σ N / Σ D over the region's annuli [a, b], with N(a, b) = (a² + 2s)e^(−a²/2s) − (b² + 2s)e^(−b²/2s) and D(a, b) = e^(−a²/2s) − e^(−b²/2s), evaluated in log space for stability.
  - **M-step:** s ← Σ E[r²] / 2n.
- **FR-011** General model: ε ~ N(0, Σ).
  - **E-step:** importance sampling, uniform over the dart's region (2,000 samples per region; 4,000 for a miss, drawn over 170–680 mm), with self-normalised weights.
  - **M-step:** Σ ← mean of E[zzᵀ].
  - Runs 120 iterations from the simple fit. The random seed is fixed, so results repeat.
- **FR-012** Tapped darts enter both fits with their exact squared distances.

### Heatmap
- **FR-020** Expected score is E(μ) = (f_Σ ∗ s)(μ). It is computed by FFT on a 512 × 512 grid, multiplying by the Gaussian's analytic transfer function exp(−2π² fᵀΣf).
  - Grid spacing is 1 mm when the larger standard deviation is ≤ 25 mm, otherwise 2 mm.
  - The score is averaged over each cell (4 × 4 subsamples).
- **FR-021** The best aim is the grid maximum, refined to sub-cell precision with a parabolic fit.
- **FR-022** The Aim screen shows:
  - the best spot, named in words (for example "Treble 19, toward the 7");
  - points per dart and per visit;
  - σ, or σx, σy and ρ;
  - bars for best spot, T20, T19 and Bull;
  - the cost of aiming at T20;
  - the half-mass contour (Mahalanobis radius 1.1774).
- **FR-023** Touching the heatmap reads out the region and expected score at that point.

### Explorer
- **FR-030** A σ slider from 0 to 100 mm in 0.1 mm steps redraws the heatmap.
- **FR-031** The best-aim path is computed for σ from 0 to 100 mm in 0.5 mm steps. A jump of more than 30 mm between steps is marked as the switch point.
- **FR-032** A chart plots the best expected score and the T20 expected score against σ.

### Sessions and PWA
- **FR-040** Sessions are saved in localStorage under the key `dart-aim-v1`. The player can create, open, delete (with a second tap to confirm), copy and import them.
- **FR-041** A manifest, icons and a cache-first service worker (`aim-coach-v1`) make the app installable and usable offline when hosted on HTTPS.

## Validation (regression tests)

| Case | Expected |
|---|---|
| Uniform throws over the board | 12.82 points |
| σ = 5 mm | Treble 20, 42.97 |
| σ = 26.9 mm | Treble 19, 15.30 |
| σ = 64.6 mm | Inner single 8, 12.20 |
| Paper's Σ for author 2 | Just above T20, 16.05 |
| Paper's Σ for author 1 | 12.79 |
| T20 → T19 switch | σ ≈ 16.9 mm (paper: 16.4, from its coarser point-sampled grid) |
| EM bias, 50 darts, 40 trials each | Mean estimate within 2% of true σ, for σ from 8 to 90 mm |

## Known gaps

- The tests above were run by hand in Node. A test file should go into the repo (`tests/engine.test.js`).
- The model assumes darts land centred on the aim point. A player with a consistent bias (for example always low) is measured as having a wider spread.
- The skew-Gaussian model from §4.1 of the paper is not implemented; the paper found it changed little.
- Sessions belong to a player (shared player list, decided in 001). Sessions saved before players existed were moved to the default player "Me". The aim coach is now the Aim tab, with Throw, Heatmap and Explore as sub-tabs.
