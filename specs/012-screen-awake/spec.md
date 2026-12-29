# 012: Screen stays on while you play

**Status:** Implemented 2026-12-29, checked on iPhone: [tasks](tasks.md)
**Feature set:** Play & Train
**Priority:** P2
**Depends on:** 001 X01, 002 Cricket, 004 drills

## Purpose

Between visits the phone sits on a table or in a pocket for a minute or more, and iPhone's Auto-Lock turns the screen off. The player then has to unlock it at every visit. During a match or a drill the app asks the phone to keep the screen on, and lets it sleep again as soon as there is nothing to play.

## User stories

- **US-1** As a player, during an X01 or Cricket match the screen does not go off between my visits.
- **US-2** As a player, during a drill the screen does not go off either.
- **US-3** As a player, the app does not drain my battery when I leave it open on a match and walk away, or when I am on the setup, Stats or Aim screens.

## Acceptance scenarios

1. **Given** an X01 match in progress, **when** I leave the phone untouched longer than my Auto-Lock delay, **then** the screen stays on.
2. **Given** a drill in progress, **when** I leave the phone untouched, **then** the screen stays on.
3. **Given** a match in progress, **when** I go to Stats, finish the match or leave the app, **then** the screen follows Auto-Lock again.
4. **Given** a match in progress and no tap for 10 minutes, **then** the screen follows Auto-Lock again; **when** I come back and tap, **then** it stays on again.
6. **Given** I open the app on a match in progress (or come back to it), **when** I make my first tap, **then** the screen stays on from then on.
5. **Given** a browser without the Screen Wake Lock API, **then** nothing changes and nothing is shown.

## Functional requirements

- **FR-001** The screen is kept on while a game is live: an X01 or Cricket match on the Play tab, or a drill on the Train tab, shown on screen.
- **FR-002** It is released when no game is live: setup screens, other tabs, the end of a match or drill.
- **FR-003** It is released after 10 minutes without a tap or key press, and taken again at the next one while a game is live.
- **FR-004** When the app goes to the background the phone drops the lock; when the app comes back with a game live, the app takes it again, at the first tap if Safari wants one.
- **FR-006** Safari grants the lock only right after a tap (iOS 26.5 simulator: refused on page load and on `pointerdown`, granted on `click`). The app therefore asks again at the end of every tap (`pointerup`) while a game is live and no lock is held.
- **FR-005** It uses the Screen Wake Lock API (`navigator.wakeLock.request('screen')`), available in Safari and home-screen apps from iOS 18.4. Where it is missing or refused (Low Power Mode can refuse it), the app does nothing and shows nothing.

## Decisions

1. **No setting.** The lock only runs during a live game and stops after 10 idle minutes, so the battery cost is small; a switch would add a choice nobody needs. A setting can come later if asked for.
2. **No silent-video trick** for older iPhones: the owner's iPhone runs iOS 26, and the trick plays media in the background.
3. **10 minutes** covers a long visit by an opponent and a short break, but not a forgotten phone for an evening.
