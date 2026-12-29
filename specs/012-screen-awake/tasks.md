# 012: Screen stays on, tasks

- [x] **T001** `js/awake.js`: the pure rule (`Awake.wanted`) and the controller that takes and releases the lock (FR-001 to FR-005).
- [x] **T002** `tests/awake.test.js`: live views, idle time, hidden app (AS-1 to AS-4).
- [x] **T003** Load the script; add it to the service worker shell; cache bump. *Cache `aim-coach-v18`.*
- [x] **T004** Check in the browser (lock taken and released on each screen) and in the iOS Simulator. *Browser (API stubbed, since the in-app browser refuses the permission): taken on the X01 board and in a drill, released on Stats, Aim, the drill picker and setup, and when a drill is stopped. iOS 26.5 simulator with a Cricket match in progress: not held on load, held after the first tap, released on Stats, held again back on Play.*
- [x] **T005** Deploy; check on iPhone: a match left untouched past Auto-Lock. *Deployed 23f1c6b; checked on the user's iPhone 2026-12-29.*

## Deviations
- **The lock is asked for at the end of each tap (`pointerup`), not at page load or on `pointerdown`.** In the iOS 26.5 simulator Safari refused a request made at load or on `pointerdown` (“Permission was denied”) and granted one made on a click. Opening the app on a match in progress therefore keeps the screen on from the first tap (FR-006, AS-6).
- `tests/awake.test.js` has 8 tests; 168 tests in all.
