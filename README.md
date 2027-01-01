<img src="public/icon.svg" width="64" height="64" alt="">

# Picklematcher

Fair pickleball pairings for a group that has just turned up at the courts. Set the courts and players, press Start, and tap **New round** each time games finish.

- Doubles and singles
- Even turns: fewest games plays first, then longest wait
- New partners first, then new opponents
- Fixed pairs, late arrivals, early leavers, courts opening or closing mid-session
- A to Z board: every player finds their own name, court and partner, on one screen
- Tap a name for a full-screen sign: court, partner, opponents
- Landscape tablet shows names and courts together
- Saved group: paste, choose a file (.txt or .csv) or type names once, then untick who is missing each week
- Add someone just for today or keep them in the group; copy the group or save it as a file
- Reshuffle a round, or swap two players, with undo
- Reads rounds aloud, three text sizes, past sessions
- French (Quebec) and English: follows the device, and switches at any time
- Installable, and works offline after the first visit

## Run

```sh
npm start   # http://localhost:5173
npm install # once, for the tests
npm test    # layout tests use your installed Chrome
```

The app has no dependencies and no build step. `playwright-core` is only used by the tests.

## Deploy

`.github/workflows/pages.yml` tests and publishes `public/` to GitHub Pages on every push to `main`. Turn it on once under **Settings > Pages > Source: GitHub Actions**. Any other static host works too, as long as it serves HTTPS (needed for offline use and installing).

## Layout

- `public/engine.js`: pairing logic, pure functions, covered by `test/`
- `public/group.js`: reads names from pasted text and files
- `public/i18n.js`: every word on screen or read aloud, English and French side by side
- `public/app.js`: screens, state and events
- `public/sw.js`: offline cache
- `public/fonts/`: Archivo, self-hosted under the SIL Open Font License
- `testing/chrome.js`: starts and stops the app and Chrome for each test file
- `test/group.test.js`: the saved group, backup and older data
- `test/session.test.js`: plays through a session in Chrome
- `test/language.test.js`: the word list, switching language, sorting, files and voices
- `test/layout-*.test.js`: every screen in each language, checked for cropped, overlapping or untranslated text on narrow screens, a tablet and with enlarged text
- `test/board-*.test.js`: the board and the full-screen sign at many text sizes, with long names
- `testing/layout.js`, `testing/checks.js`: what those two share

Everything is stored in the browser's `localStorage`. Nothing is sent to a server, so sessions do not sync between devices.
