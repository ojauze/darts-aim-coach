# Constitution

These principles govern every feature of Darts aim coach. A spec or plan that breaks one must say so and explain why. Changing a principle means editing this file in its own commit.

Version 1.2, 2026-12-29: §7 has one dark theme instead of light and dark themes (spec 010).
Version 1.1, 2026-12-27: §5 now includes the shared player list.

## 1. A phone app at the oche

The app is used standing at the board, one-handed, between throws.
- Every frequent action is one tap, with targets at least 44 px.
- The main controls for an in-progress game fit on one iPhone screen (375 × 667 css px) without scrolling.
- Each screen offers the next obvious action. No action is more than two taps from the bottom tab bar.

## 2. Free to install, no store, no account

The app is a Progressive Web App served as static files. It must not need the Apple Developer Program, an app store, a server, or a sign-in.
- **Offline-first:** after the first visit, every feature works with no network.
- **No build step:** plain HTML, CSS and JavaScript files are the shipped product.
- Keep the code packageable with Capacitor later, in case the owner chooses App Store distribution.

## 3. The player's data stays on the device

Throws, games and stats are stored in the browser on the player's device only.
- Nothing is sent anywhere.
- The player can export all data as text and import it again.
- A feature that needs shared or synced data (online play, leagues) is out of scope until this principle is deliberately changed.

## 4. Correct darts, correct maths

- **Rules:** game rules follow the common published conventions (WDF/PDC style for X01). Every rule option is named in the spec, with its default.
- **Maths:** derived numbers (averages, checkout %, expected scores, skill estimates) are defined by a formula in the spec. Each has a test with known inputs and outputs.
- **Statistics:** statistical methods cite their source. The aim engine stays validated against "A Statistician Plays Darts" (Tibshirani, Price & Taylor, 2011).

## 5. Two feature sets, one board

The app has two feature sets that share a board, a throw-entry component, storage, and **one list of local players**:
- **Aim coach:** skill estimation and where-to-aim advice (spec 000).
- **Play & Train:** scoring, games, drills and stats, matching what popular darts apps offer (specs 001 onwards).

Each set must work without the other. When they connect (for example, game darts feeding the skill estimate), the link is optional and switched off by default until its spec is accepted.

## 6. Honest, unobtrusive product

- No ads, no dark patterns, and no locking of basic scoring behind payment.
- Computer opponents and coaching claims must be realistic, and testable against the models they use.

## 7. Accessible and readable

- One dark theme (spec 010, arena style), with text contrast at WCAG AA (4.5:1) or more; visible keyboard focus; motion that respects reduced-motion settings.
- Text is at least 13 px; body text 16 px.
- Colour never carries meaning alone; a label or shape does too.
- Any sound (voice caller) is optional, with an on-screen equivalent.
