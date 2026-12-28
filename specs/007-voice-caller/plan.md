# 007: Voice caller, plan

**Spec:** [spec.md](spec.md), Accepted 2026-12-27
**Status:** Implemented 2026-12-28 (deployed and checked on iPhone)
**Shipping order:** 7 of 7
**Builds on:** the 001 game screen and its event bus (`util.js`); Dartbot visits (006) are called the same way as human visits.

## Constitution check

| Principle | How this plan meets it |
|---|---|
| §2 Free, offline | Web Speech only; no audio files, no network |
| §6 Honest product | Device voices only, with no imitation of a real referee |
| §7 Accessible | Every call is also shown as on-screen text (FR-006); off by default |

## Design

### Game events

The 001 game screen emits these events on the `util.js` bus; 007 only listens:

| Event | Payload | Call (level) |
|---|---|---|
| `visit` | `{ playerName, total, bust }` | "Cent quarante !" or "Pas de score" (Scores) |
| `turn` | `{ playerName, remaining, finishable }` | "Anna, il vous reste 32" when `finishable` (Scores and remaining) |
| `leg-won` / `set-won` / `match-won` | `{ playerName }` | "Jeu, et la manche !" / "Jeu, et le set !" / "Jeu, et le match !" (Scores) |

- A total of 0 that is not a bust is also called "Pas de score" (FR-002).
- `finishable` means the remaining score is 170 or less and not a bogey, from `minDartsToFinish ≤ 3`.

### French number words (`js/voice.js`, pure part)

FR-003 says numbers are spoken in full. Passing digits to the voice usually works, but voices differ. So the module builds the words itself, which also gives the on-screen text (FR-006) and makes the calls testable.

`frWords(n)` for 0–501 follows standard French rules:
- `21` "vingt et un", `71` "soixante et onze";
- `80` "quatre-vingts", `81` "quatre-vingt-un", `91` "quatre-vingt-onze";
- `100` "cent", `200` "deux cents", `201` "deux cent un", `180` "cent quatre-vingts".

Calls capitalise the first letter and add " !" for scores, in French typography with a space before "!".

### Phrase table

```js
PHRASES.fr = {
  score:     n    => cap(frWords(n)) + ' !',
  noScore:   ()   => 'Pas de score',
  remaining: (name, n) => `${name}, il vous reste ${frWords(n)}`,
  legWon:    ()   => 'Jeu, et la manche !',
  setWon:    ()   => 'Jeu, et le set !',
  matchWon:  ()   => 'Jeu, et le match !',
};
```

Only `fr` ships. Another language means a new table and a number-words function (FR-003).

### Speech (`js/voice.js`, browser part)

- `speak(text)`: `speechSynthesis.cancel()` first (FR-005), then a `SpeechSynthesisUtterance` with `lang = 'fr-FR'`, the chosen voice and the rate.
- **Voices:** `getVoices()` filtered on `lang.startsWith('fr')`, refreshed on `voiceschanged`. Prefer a local voice (`localService`) so calls work offline.
- **iOS unlock (FR-007):** switching voice on speaks "Annonces activées" from that tap, which unlocks speech for the page session. If the page reloads, the first score entry (also a tap) unlocks it again.
- **Missing support:** if `speechSynthesis` is missing, the voice section is hidden with a note. If no French voice exists, the section says how to add one: Settings → Accessibility → Spoken Content → Voices → French.
- **Display (FR-006):** every call also appears in a toast-style line above the keypad for 2 s, with `aria-live="polite"`.

### Settings

`meta.voice = { level: 'off' | 'scores' | 'remaining', voiceURI, rate }`, with a rate from 0.8 to 1.3 and a "Test" button (FR-004). The setting lives in the Play setup screen and in a gear menu on the game screen.

## Validation

| Test | Method |
|---|---|
| `frWords` | Unit tests for 0–29, every ten, 70–99, 100, 101, 121, 140, 171, 180, 200, 201, 301, 501 |
| Event → phrase | Unit tests with a fake `speak`: bust → "Pas de score"; 180 → "Cent quatre-vingts !"; remaining only at the matching level and only when finishable |
| Off by default | A new install with no `meta.voice` speaks nothing (AS-4) |
| Latency (AS-1) | On an iPhone, time from the Enter tap to `utterance.onstart` is under 300 ms, logged in debug mode |
| Silent switch | On a real iPhone with the switch on and off. If it mutes calls, add "Le mode silencieux coupe les annonces" to the settings (spec edge case) |

## Risks

| Risk | Mitigation |
|---|---|
| A French voice mispronounces a word form | Words are generated, so a single table fix covers every call |
| iOS drops speech after the app is backgrounded | Re-unlock on the next tap; document it in the setting's help text |

## Deviations (2026-12-28)

- **One event, not five.** The game screen emits a single bus event, `call`, after each finished visit (human or Dartbot): `{ total, bust, next: { name, remaining, finishable } }`, or `{ won: 'leg' | 'set' | 'match' }` when a leg ends. `Voice.phrasesFor(event, level)` turns it into the phrases. Nothing is called mid-visit, nor for a leg abandoned at 60 visits.
- **Score and remaining in one entry.** After a visit, the score call and the next player's "il vous reste" are queued together after one `cancel()`. Cancelling between them (FR-005 read literally) would cut the score call off.
- **No name in a solo match:** "Il vous reste quarante".
- **The winning visit** is called "Jeu, et la manche !" (or le set, le match) without its score, as a caller would. A single-leg match ends with "Jeu, et le match !".
- **iOS unlock after a reload.** Besides the toggle tap, the first tap of a session (any tap, while calls are on) speaks a silent phrase, so a Dartbot visit, which starts from a timer, can be called.
- **Settings** sit in a "Voice calls" dialog opened from X01 setup and from the Match menu, not a separate gear menu. It is hidden for Cricket, which has no calls yet.
- **Silent switch note.** The settings say that some iPhones mute calls with the silent switch. The iPhone check (T011, 2026-12-28) found voice, latency and the silent switch all fine, so the note stays as a general hint for other iOS versions.
- **Latency logging.** Open the app with `?debug` to log, for each call, the time from the entry to the voice starting.
