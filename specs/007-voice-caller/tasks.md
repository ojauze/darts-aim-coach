# 007: Voice caller, tasks

From [plan.md](plan.md). **[P]** marks tasks that can run in parallel within their phase.

## Phase 1: pure parts, tests first
- [x] **T001 [P]** `tests/voice.test.js`: `frWords` cases listed in the plan (FR-003).
- [x] **T002 [P]** Event → phrase tests with a fake `speak`: AS-1 to AS-4; the remaining call only at its level and only when finishable (FR-002).
- [x] **T003** Implement `frWords`, `PHRASES.fr` and the event-to-phrase mapper in `js/voice.js`.

## Phase 2: game events
- [x] **T004** 001 game screen emits `visit`, `turn`, `leg-won`, `set-won` and `match-won` on the bus, for human and bot visits.

## Phase 3: speech and settings
- [x] **T005** `speak` with cancel-before-speak, the French voice and the rate (FR-001, FR-005).
- [x] **T006** Voice list from `getVoices`, refreshed on `voiceschanged`, preferring local voices; "no French voice" help text (FR-004).
- [x] **T007** iOS unlock from the toggle tap and from the first score entry (FR-007, AS-5).
- [x] **T008** Settings: level, voice, rate, Test; stored in `meta.voice`; off by default (FR-002, FR-004, AS-4).
- [x] **T009** On-screen call line with `aria-live="polite"` (FR-006).
- [x] **T010** Hide the section with a note when `speechSynthesis` is missing.

## Phase 4: device checks and integration
- [ ] **T011** On iPhone: measure the call latency (under 300 ms, AS-1); test the silent switch on and off, and add the settings note if it mutes calls.
- [x] **T012** Service worker files and cache bump; README; set this spec to **Implemented**.
