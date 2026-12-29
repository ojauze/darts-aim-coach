# 010: Arena style

**Status:** Implemented 2026-12-28, checked on iPhone: [tasks](tasks.md)
**Feature set:** whole app
**Priority:** P3
**Depends on:** nothing; changes how every screen looks, not what it does

## Purpose

Give the app the look of a televised darts event: a dark arena, bright red for what is live, sky blue for scores. The reference is the PDC tournament hub (pdc.tv, World Championship page, studied 2026-12-28). We take its design language only: no PDC name, logo, sponsor art or images.

## What the reference does

| Element | Reference | In the app |
|---|---|---|
| Page | near-black navy `#050810` | page background |
| Cards | navy `#0B1223`, 8 px corners | cards, dialogs, tab bar |
| Raised areas | `#142342`, borders `#1A2D55` | keys, segmented controls, list rows |
| Live and selected | red `#D91F11` fill, white text | current player, selected option, main button, current tab |
| Scores and times | sky blue `#0DA1FD`; a won score is a blue box with dark text | trebles, Enter key, positive figures, σ line |
| Headings | Bebas Neue, capitals | titles, big numbers, remaining score |
| Text | Figtree 400–700 | all other text |
| Match card | thin coloured bar on the left; red border when live | player cards, reminders, notes |

## Functional requirements

- **FR-001** One dark theme everywhere, whatever the phone's light or dark setting. The browser bar and installed-app splash use `#050810`.
- **FR-002** Colours as in the table. Red text uses a lighter red (`#FF5A4D`) so it stays readable on navy; red fills keep `#D91F11` with white text. Text on blue is dark.
- **FR-003** Headings and big numbers use Bebas Neue; body text uses Figtree. No synthetic bold.
- **FR-004** Corners are 8 px on cards, keys and buttons (12 px on dialogs).
- **FR-005** The selected option of a segmented control is a red tile, as the reference marks the current round.
- **FR-006** The player whose turn it is gets a red border and a red bar on the left; other cards get a blue bar.
- **FR-007** The dartboard keeps its real colours (black, cream, red and green).
- **FR-008** Text contrast stays at WCAG AA (4.5:1) or more; muted text is `#8E9BB7` (6.7:1 on cards).

## Acceptance scenarios

1. **Given** the phone in light mode, **when** I open the app, **then** it is dark navy with white text.
2. **Given** an X01 match, **when** it is my turn, **then** my card has a red border and red left bar, and the other card a blue bar.
3. **Given** any setup screen, **when** I pick an option, **then** it shows as a red tile.
4. **Given** the iPhone SE size (375 × 667), **when** I play a match, **then** the whole keypad still fits (constitution §1).

## Decisions

1. **Dark only** (2026-12-28). The reference is dark, and a dark screen suits a darts room. The light palette is removed rather than kept half-styled. This broke constitution §7 (light and dark themes); §7 was amended to one dark theme on 2026-12-29 (constitution 1.2).
2. **Green becomes blue in the interface** (2026-12-28). The reference has no green; blue takes its place for trebles, Enter and good results. The board keeps green.
3. **Fonts from Google Fonts**, as before (Bebas Neue and Figtree are open licence); the service worker caches them after the first visit.
