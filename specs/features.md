# Feature catalogue

Features that popular darts apps offer, and what this app does with each. Sources: an app-store and web survey on 2026-12-27; links at the end. Ratings and user counts are as the stores or vendors reported them that day.

## Popular apps surveyed

| App | Type | Notes |
|---|---|---|
| DartCounter (Target) | Scorer, online play | Vendor claims 1.5M+ active players. Free tier; Ultimate costs $5.99/month or $39.99/year. |
| Russ Bray Darts Scorer Pro | Scorer with referee voice | 4.8★ from 17K UK ratings. One-off £7.99, no subscription. |
| DartConnect | League and tournament scoring | Official PDC scoring app. Premium costs $36/year. |
| Autodarts (Winmau) | Camera auto-scoring, online play | 200K registered users. App free; camera rig about £450. |
| Dartsmind, SmartDart | Phone-camera scoring | Dartsmind Pro costs $14.99/year. |
| Scolia | Camera-scoring hardware | Buy outright, or a FLEX subscription |
| Granboard | Smart soft-tip board and app | Online play and tournaments |
| Arras, All-Round Darts Academy, My Dart Training | Training | Drills and practice logs |
| Dardo, 99darts | Checkout trainers | Memorising finishes from 2 to 170 |
| DartLog | Landing-spot logger | Map of where darts land and your miss direction |
| Dart Scores, Dartist, Score Darts | Simple scoreboards | Bots, offline play |
| Lidarts, n01 | Web scorers, online play | Free |

## Feature map

**Decision** says what this app does: **Adopt** (spec written), **Later** (worth doing, not specced yet), **No** (out of scope under the [constitution](constitution.md)).

### Games and scoring
| Feature | Seen in | Decision | Spec |
|---|---|---|---|
| X01 (301 to 1001), double-out, legs and sets | Every scorer | Adopt (P1) | [001](001-x01-match/spec.md) |
| Double-in, master-out, straight-out options | DartCounter, Dart Scores | Adopt, as options | [001](001-x01-match/spec.md) |
| Local multiplayer, pass and play | Every scorer | Adopt | [001](001-x01-match/spec.md) |
| Per-dart and per-visit entry, undo | DartCounter, Russ Bray | Adopt | [001](001-x01-match/spec.md) |
| Cricket | DartCounter, Score Darts, Granboard | Adopt (P3) | [002](002-cricket/spec.md) |
| Killer, Shanghai and other party games | DartCounter, Autodarts | Later | n/a |
| Tournaments and brackets (local) | Dart Scores, DartConnect | Later | n/a |
| Handicap start scores per player | DartCounter, Dart Scores | Later (decided 2026-12-27) | n/a |

### Help while playing
| Feature | Seen in | Decision | Spec |
|---|---|---|---|
| Checkout suggestions for 2 to 170 | Most scorers, Dardo | Adopt (P2) | [003](003-checkout-advisor/spec.md) |
| Checkout routes matched to the player's skill | None found | Adopt: the differentiator | [003](003-checkout-advisor/spec.md) |
| Voice caller, in French ("Cent quatre-vingts !") | Russ Bray, DartCounter MasterCaller (English) | Adopt (P3) | [007](007-voice-caller/spec.md) |

### Training
| Feature | Seen in | Decision | Spec |
|---|---|---|---|
| Around the clock | DartCounter, Pro Darts | Adopt | [004](004-training-drills/spec.md) |
| Bob's 27 | Russ Bray, DartLog | Adopt | [004](004-training-drills/spec.md) |
| 121 checkout | DartCounter, Pro Darts | Adopt | [004](004-training-drills/spec.md) |
| Doubles practice, target practice | DartLog, Arras | Adopt | [004](004-training-drills/spec.md) |
| Structured programmes, AI coach | All-Round Academy, DartsPro | Later | n/a |
| Throwing-form video analysis | DartsPro, Pose & Tracking | No: needs the camera, which the PWA host blocks | n/a |

### Stats
| Feature | Seen in | Decision | Spec |
|---|---|---|---|
| 3-dart average, first-9 average, checkout % | Every scorer | Adopt (P1) | [005](005-stats-history/spec.md) |
| 180s, 140+, 100+ counts, highest finish, best leg | DartCounter, DartLog | Adopt | [005](005-stats-history/spec.md) |
| Trends over time, weakest doubles | DartLog Premium, DartCounter Ultimate | Adopt, free | [005](005-stats-history/spec.md) |
| CSV export | DartLog Premium | Adopt, free | [005](005-stats-history/spec.md) |

### Opponents
| Feature | Seen in | Decision | Spec |
|---|---|---|---|
| Computer opponent at set levels | DartCounter DartBot, Russ Bray, Dart Scores | Adopt (P2) | [006](006-dartbot/spec.md) |
| Realistic bot whose misses follow a throwing model | None found; reviewers complain bots feel scripted | Adopt: the differentiator | [006](006-dartbot/spec.md) |

### Out of scope
| Feature | Seen in | Reason |
|---|---|---|
| Online play, lobbies, rankings | DartCounter, Autodarts, Granboard, Lidarts | Needs a server and accounts (constitution §2–3) |
| Leagues, DCTV-style live scoring | DartConnect | Same reason |
| Camera auto-scoring | Autodarts, Dartsmind, Scolia | Needs camera access and on-device vision models; a possible later import path instead |
| Smart-board Bluetooth | Granboard | Web Bluetooth is not available in iOS Safari |
| Ads, paid unlocks of basics | Many | Constitution §6 |

## Where the two feature sets meet

Both sets use one shared list of local players, so each player's σ is available everywhere. The aim coach's maths can improve Play & Train features in ways no surveyed app does. Each link is optional, and switched off until its spec is accepted (constitution §5).

1. **Skill-aware checkouts:** with the player's spread σ, the advisor can rank routes by the chance of finishing, not just by convention. See [003](003-checkout-advisor/spec.md).
2. **Realistic bot:** the bot aims like a player and lands with Gaussian spread, so its averages and misses look human. See [006](006-dartbot/spec.md).
3. **Games calibrate your σ:** every game dart has a known target, so games could keep the skill estimate current without a separate session at the bull. This needs the EM fit extended to any aim point. Not specced yet: proposed as spec 008. Target practice (004 FR-006) would send its tapped darts here; that stays off until 008 is accepted.

## Sources
- [DartCounter (App Store)](https://apps.apple.com/us/app/dartcounter/id999533915), [dartcounter.net](https://dartcounter.net)
- [Russ Bray Darts Scorer Pro](https://apps.apple.com/gb/app/id1269100714)
- [DartConnect](https://www.dartconnect.com)
- [Winmau Autodarts](https://winmau.com/pages/autodarts-download)
- [Dartsmind](https://apps.apple.com/us/app/dartsmind/id1018594473), [SmartDart](https://play.google.com/store/apps/details?id=app.smartdart), [Scolia FLEX](https://scoliadarts.com/flex)
- [Granboard](https://apps.apple.com/us/app/granboard/id864870752)
- [Arras](https://apps.apple.com/app/id6748280788), [All-Round Darts Academy](https://apps.apple.com/us/app/-/id6739191378), [Dardo](https://apps.apple.com/app/id6821426385), [DartLog](https://apps.apple.com/app/id6809090345)
- [Dart Scores](https://apps.apple.com/us/app/id961357368), [darts501 app list](https://darts501.com/darts-apps.html)
