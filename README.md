# NIM

### Daily challenge board contract

Each local calendar date is represented as `YYYY-MM-DD` and has ID
`daily-YYYY-MM-DD`. To generate its board, hash the ASCII date with 32-bit
FNV-1a (offset 2166136261, multiplier 16777619). The row count is
`3 + hash % 4`. For each row, update the unsigned 32-bit hash with
`hash = hash * 1664525 + 1013904223`, then use `1 + hash % 12` sticks.
Arithmetic wraps modulo 2³². This contract is independent of locale, time
zone, settings, and random state. Saved boards remain authoritative.

| Date | Rows |
| --- | --- |
| 2024-02-29 | 8, 7, 2 |
| 2025-01-01 | 6, 1, 8, 11, 2 |
| 2026-12-31 | 4, 11, 2 |
| 2027-01-01 | 4, 7, 2 |

Daily streaks count consecutive local calendar days with wins only. Losing or
missing a day resets the current streak; daily statistics are separate from
normal game statistics.

Use **Share NIM** in the main menu to invite others, or **Share result** after
completing a Daily Challenge. Sharing uses the system share sheet when available,
then the clipboard or selectable text as a fallback. Result text includes the
date, outcome, move count, streak at that date, and app link, but no moves or
board details. Sharing requires a public HTTPS deployment; local and desktop-only
origins do not invent a public link.

A Nim game for the web and desktop. Play against another person
on the same device or against the CPU on easy, medium, or hard difficulty. Select
any stick to select it and all sticks to its right in one row, then press
**End turn**. Extend a selection one stick at a time to the left; click the
leftmost selected stick to deselect it, or use **Clear selection** to start over
or choose another row. Whoever takes the
last stick loses by default; the main menu also offers a last-stick-wins
variant. The active rule is displayed during play and in the result. Hard mode
chooses randomly among all winning moves for the selected rule when one is
available; otherwise it makes a random legal move.
Medium mode chooses a winning move 67% of the time when one is available and
otherwise makes a random legal move. Easy mode and the other CPU fallbacks
choose a nonempty row uniformly, then choose how many sticks to remove
uniformly within that row.

After choosing **1 Player** or **2 Player**, select the Classic (1, 3, 5, 7)
layout, the Short (1, 3, 5) layout, or a Custom layout with 1 to 8 rows and
1 to 12 sticks per row. One-player setup also offers difficulty and turn order
on the same screen, defaulting to Classic, Easy, and Play first. Two-player
setup reuses the most recently played board during the current session. The
selected board is displayed during play, and a restored game restores its
starting board. Wider boards can be scrolled horizontally.
Use **Back** to revisit setup screens, or **Quit game** to return to the menu.
The board actions are **Get a hint**, **Clear selection**, and **End turn**,
from left to right, with **Undo move** and **Quit game** in a second row.
Quitting requires confirmation
and removes the saved game. Selection instructions are available in **How to play**.
Hovering previews all sticks that clicking would newly select, and each row
is labeled. Rows are centered
initially and their remaining sticks smoothly recenter after confirmed moves
(without animation when reduced motion is requested). Selected sticks
are bordered, bold, and underlined as well as colored. One status area above the
board names the current player and reports the current selection count and row,
including the CPU's selection and removal stages. This status updates for
assistive technology; the game can still be played with a keyboard.
The result screen announces the winner when focused. Confirmed moves appear
in a move history and can be undone.
Local two-player games undo one move at a time. Against the CPU, undo restores
the latest human move and its following CPU response together when present;
undoing before a pending CPU response is made only restores the human move.
A hint is available during every human turn. It suggests one legal move and
explains the strategy without changing the board, including in restored games.
Wins are tracked locally in separate one-player and two-player scoreboards.
Use **Rematch** to reuse the completed game's settings, or **Reset statistics**
on the main menu to clear both scoreboards.

Use **Settings** on the main menu to choose English, Español, or Français and to
choose Light, Dark, or Christmas. Language selection is available in every screen
and is saved locally. The title and brand name remain **NIM**. Christmas
uses candy cane sticks; the other themes use Classic sticks. Motion defaults to
System, following the device preference. Enabled reduces motion, while Disabled
requests full motion. Settings are saved locally, separately from games and scores.

## Run locally

No dependencies or build step are needed. From the repository root, run:

```sh
python3 -m http.server 8000 --directory web
```

Open <http://localhost:8000/>.

## Publish

Publish the contents of `web/` to any static web host, using that directory
as the site's root or a subdirectory. No backend is needed. Use HTTPS for
installation and offline support; local HTTP is for development only.

After enabling GitHub Pages for this repository with **GitHub Actions** as the
source, changes pushed to `main` automatically deploy `web/` to
<https://mc8na.github.io/NIM/>. Enable it in
<https://github.com/mc8na/NIM/settings/pages>.

## Install and play offline

On a supported browser, open the HTTPS site and use its **Install app** or
**Add to Home Screen** action (on iOS/iPadOS, use Safari's Share menu). The
installed NIM opens in its own window. After the first successful load and
offline setup, the app and its saved games are available without a connection.
Browser support and install prompts vary. If offline play is unavailable,
reconnect, open NIM, and wait a moment before trying again.

Updates download in the background. Close all NIM tabs and windows, then
reopen the app to activate an update. When releasing changed web assets, bump
the cache version in `web/sw.js` and deploy the worker and all assets together;
the old cache remains in use until existing clients close. The icons were
created for this project from `web/icons/icon.svg`.

## Desktop app

Download the unsigned package for your platform, install it, and launch NIM
from your applications menu or desktop. Windows SmartScreen, macOS Gatekeeper,
or your Linux desktop may warn about an unsigned or unrecognized download;
confirm or allow it only if you trust its source. On macOS, you may need to
open it from Finder's context menu and confirm in Privacy & Security. On Linux,
install the `.deb` with your package manager, or make the AppImage executable
and run it. Uninstall the package through the usual OS application/package
manager. The desktop app needs no server or internet connection.

For development and unsigned packaging, use Node.js 22.12 or newer:

```sh
npm ci
npm run desktop:dev
npm run desktop:dist
```

Artifacts are written to `dist/`. The default command builds targets for the
host OS: Windows NSIS installer, macOS DMG/ZIP, or Linux AppImage/DEB. To select
targets explicitly, for example, use `npm run desktop:dist -- --linux deb`,
`npm run desktop:dist -- --win nsis`, or `npm run desktop:dist -- --mac dmg zip`.
Build on each target OS for reliable releases; cross-builds may require
platform-specific tools such as Wine, and macOS builds require macOS. Packages
are unsigned, not notarized, and have no automatic updater. Dependency and
packaging downloads require internet during the build, not at runtime.

## Saved games

The current game is saved in browser local storage and restored after a page
refresh, including a pending CPU move. Storage is specific to the browser,
device, and site origin; clearing browser data removes the saved game. If
storage is unavailable, the game reports the problem and can still be played
without reliable refresh recovery. Saved games from the original fixed-board
version are restored with the classic starting layout. Former Quick (1, 2, 3)
boards remain playable and restore as Custom layouts.
The desktop app has its own persistent local storage, separate from browser
sites and other installations; it does not import or sync browser saves.

Statistics, including total wins and current and longest streaks, are stored
separately for each mode.
Older win totals are preserved, but their streaks start at zero because their
result order is unknown. A previously recorded legacy result without an audit
entry cannot be undone safely; its score is left unchanged rather than guessed.
Reset statistics clears the records and streak history.

## Tests

With Node.js installed, run `node --test tests/*.test.mjs` for the unit tests;
they use only Node's built-in test runner.

The browser tests require Node.js 22.12 or newer, npm, Python 3, and Playwright's
Chromium browser:

```sh
npm ci
npx playwright install chromium
npm run test:browser
npm run test:pwa
npm run test:desktop
```

On Linux, Playwright may also require system libraries; see
<https://playwright.dev/docs/intro#system-requirements>. The test runner starts
its own local server on port 4173, which must be available.
The desktop test needs a graphical session (or `xvfb-run -a npm run test:desktop`
on Linux). To test an unpacked build instead of the development app, set
`NIM_ELECTRON_EXECUTABLE` to its absolute executable path before running the
desktop test. The test uses a temporary profile and does not change your saves.
