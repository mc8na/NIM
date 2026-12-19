# NIM

A browser version of the original iOS Nim game. Play against another person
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

## Run locally

No dependencies or build step are needed. From the repository root, run:

```sh
python3 -m http.server 8000 --directory web
```

Open <http://localhost:8000/>. The original iOS project remains in `NIM2.0/`.

## Publish

Publish the contents of `web/` to any static web host, using that directory
as the site's root. No backend is needed.

## Saved games

The current game is saved in browser local storage and restored after a page
refresh, including a pending CPU move. Storage is specific to the browser,
device, and site origin; clearing browser data removes the saved game. If
storage is unavailable, the game reports the problem and can still be played
without reliable refresh recovery. Saved games from the original fixed-board
version are restored with the classic starting layout. Former Quick (1, 2, 3)
boards remain playable and restore as Custom layouts.

## Tests

With Node.js installed, run `node --test tests/*.test.mjs` for the unit tests;
they use only Node's built-in test runner.

The browser tests require Node.js 20 or newer, npm, Python 3, and Playwright's
Chromium browser:

```sh
npm ci
npx playwright install chromium
npm run test:browser
```

On Linux, Playwright may also require system libraries; see
<https://playwright.dev/docs/intro#system-requirements>. The test runner starts
its own local server on port 4173, which must be available.
