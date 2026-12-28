# 007: Voice caller

**Status:** Implemented 2026-12-28, iPhone check pending: [plan](plan.md), [tasks](tasks.md)
**Feature set:** Play & Train
**Priority:** P3
**Depends on:** 001 (visit results and remaining scores)

## Purpose

Announce scores aloud like a match caller, so players can keep their eyes on the board. A referee-style voice is the main selling point of Russ Bray Darts Scorer (17K ratings) and DartCounter's MasterCaller. This app uses the device's built-in speech voices, with no recorded or imitated real person.

## User stories

- **US-1 (P1)** As a player, I hear each visit's score called in French ("Cent quarante !").
- **US-2 (P2)** As a player on a finish, I hear "Il vous reste 32".
- **US-3 (P2)** As a player, I hear "Jeu, et la manche !" when a leg is won.
- **US-4 (P3)** As a player, I choose a voice and speed, and turn calls on or off.

## Acceptance scenarios

1. **Given** voice is on, **when** a 180 is entered, **then** "Cent quatre-vingts !" is spoken within 300 ms.
2. **Given** voice is on and a player is left on 32 after their visit, **when** it is their turn again, **then** "[name], il vous reste 32" is spoken.
3. **Given** a bust, **when** it is entered, **then** "Pas de score" is spoken.
4. **Given** voice is off (the default), **when** scores are entered, **then** nothing is spoken.
5. **Given** iOS Safari, **when** the player switches voice on, **then** a short test phrase plays from that tap, which unlocks speech for the session.

## Functional requirements

- **FR-001** Speech uses the Web Speech API (`speechSynthesis`), which is available in iOS Safari. No audio files and no network are needed.
- **FR-002** Call levels:
  - **Off** (default);
  - **Scores:** visit totals, "Pas de score" for busts and zero visits, and "Jeu, et la manche !" (or "et le set", "et le match");
  - **Scores and remaining:** also "il vous reste N" for finishable remaining scores.
- **FR-003** Calls are in **French** (fr-FR). Numbers are spoken in full by the device voice ("cent quarante", "cent quatre-vingts"). Phrases live in one table so other languages can be added later.
- **FR-004** Voice choice from the device's installed French voices, plus speed (0.8× to 1.3×) and a test button. If no French voice is installed, the setting explains how to add one in iOS Settings.
- **FR-005** Calls never block entry. A new call cancels any call still speaking.
- **FR-006** Every spoken call also shows on screen as text (constitution §7).
- **FR-007** Speech must start from a user gesture, as iOS requires. The first call of a session is triggered by the on/off toggle or the first score entry.

## Edge cases

- The iPhone silent switch may or may not mute Web Speech, depending on the iOS version. This is a test task, not an open question: check it on a real iPhone during implementation, and if the switch mutes calls, say so in the voice settings.
- If speech synthesis is missing or fails, the setting is hidden, with a short note.

## Out of scope

- Recorded or imitated voices of real referees or players.
- Speech recognition (calling scores by voice), which the claude.ai host blocks. Possible later in the hosted PWA.

## Decisions (2026-12-27)

1. **Language:** French only for now (FR-003). Other languages can be added through the phrase table.
2. **Silent switch:** to be tested on a real iPhone during implementation.
