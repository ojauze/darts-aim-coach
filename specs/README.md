# Specs

This folder drives the app through **spec-driven development (SDD)**: each feature is written down and agreed before any code. The spec is the source of truth, the code implements it, and the tests prove it.

## Workflow

| Step | File | Content | Done when |
|---|---|---|---|
| 1. Specify | `NNN-name/spec.md` | What and why: user stories, acceptance scenarios, requirements, rules, edge cases. No implementation choices. | No `[NEEDS CLARIFICATION]` markers left; status set to **Accepted** |
| 2. Plan | `NNN-name/plan.md` | How: files touched, data model, algorithms, how it fits the constitution | Reviewed against [constitution.md](constitution.md) |
| 3. Tasks | `NNN-name/tasks.md` | Ordered, testable steps; tests written before code where practical | Every requirement maps to at least one task |
| 4. Implement | code + tests | Built task by task | Every acceptance scenario passes |

A spec moves through these statuses: **Draft → Accepted → Planned → Implemented**. Change a spec before changing behaviour, never after.

### Spec conventions

- **Requirement IDs:** `FR-001`, `FR-002`… for functional requirements, numbered within each spec. Later documents refer to them by ID.
- **Acceptance scenarios:** written as *Given / When / Then*, one checkable behaviour each.
- **Priorities on user stories:** P1 is the smallest slice worth shipping, then P2, P3.
- **Open questions:** marked inline as `[NEEDS CLARIFICATION: …]` and listed again at the end of the spec.

## Index

### Foundation
- [constitution.md](constitution.md): principles every feature must follow
- [features.md](features.md): what popular darts apps offer and how each feature maps to this app

### Aim coach (built)
| # | Feature | Status |
|---|---|---|
| [000](000-aim-coach/spec.md) | Aim coach: skill fit, heatmap, σ explorer | Implemented (baseline written after the fact) |

### Play & Train (new feature set)
| # | Feature | Priority | Status |
|---|---|---|---|
| [001](001-x01-match/spec.md) | X01 match scoring (501, 301…), players, legs and sets | P1 | Implemented (deployed and checked on iPhone) |
| [002](002-cricket/spec.md) | Cricket | P3 | Implemented (deployed and checked on iPhone) |
| [003](003-checkout-advisor/spec.md) | Checkout advisor | P2 | Implemented (deployed and checked on iPhone) |
| [004](004-training-drills/spec.md) | Training drills | P2 | Implemented (deployed and checked on iPhone) |
| [005](005-stats-history/spec.md) | Stats and history | P1 | Implemented (deployed and checked on iPhone) |
| [006](006-dartbot/spec.md) | Dartbot computer opponent | P2 | Implemented (deployed and checked on iPhone) |
| [007](007-voice-caller/spec.md) | Voice caller | P3 | Implemented (deployed and checked on iPhone) |
| [008](008-training-stats/spec.md) | Training stats, and doubles from drills | P2 | Implemented (deployed and checked on iPhone) |
| [010](010-arena-style/spec.md) | Arena style (dark, inspired by the PDC tournament hub) | P3 | Implemented (deployed and checked on iPhone) |
| [011](011-coach/spec.md) | Coach: tips from your recent games | P2 | Implemented (deployed and checked on iPhone) |
| [012](012-screen-awake/spec.md) | Screen stays on while you play | P2 | Implemented (deployed and checked on iPhone) |
| [013](013-more-drills/spec.md) | More drills: Catch 40, JDC, Shanghai, Halve-It, 420, Highscore, A1, Round the World Scoring | P2 | Implemented (deployed and checked on iPhone) |
| [014](014-mdt-import/spec.md) | Import from My Dart Training (and a Number scoring drill) | P2 | Implemented (deployed and checked on iPhone) |

All open questions were resolved on 2026-12-27; each spec ends with its decisions log. Every Play & Train spec now has a `plan.md` and `tasks.md`. The 001 plan also holds the shared groundwork (file split, IndexedDB storage, shared players, tab bar, Node tests) that later plans build on.

Shipping order proposal: 001 and 005 first (a usable scorer with stats), then 003, 004 and 006, then 002 and 007.
