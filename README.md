# NIM

A browser version of the original iOS Nim game. Play against another person
on the same device or against the CPU on easy, medium, or hard difficulty. Select
sticks from right to left in one row, then press the arrow. Whoever takes the
last stick loses by default; the main menu also offers a last-stick-wins
variant. The active rule is displayed during play and in the result. Hard mode
chooses randomly among all winning moves for the selected rule when one is
available; otherwise it makes a random legal move.
Medium mode chooses a winning move 67% of the time when one is available and
otherwise makes a random legal move. Easy mode and the other CPU fallbacks
choose a nonempty row uniformly, then choose how many sticks to remove
uniformly within that row.

Choose **Board settings** on the main menu to use the Classic (1, 3, 5, 7)
layout, the Quick (1, 2, 3) layout, or a Custom layout with 1 to 8 rows and
1 to 12 sticks per row. The selected board is displayed in the menu and
during play, and is reused for new games during the current session. A
restored game also restores its starting board. Wider boards can be scrolled
horizontally.
Use **Back** to revisit setup screens, or **Quit game** to return to the menu.
Quitting requires confirmation and removes the saved game.
Selected sticks are bold and underlined as well as colored. Moves and results
are displayed and announced to assistive technology; the game can be played
with a keyboard. Confirmed moves appear in a move history and can be undone.
Local two-player games undo one move at a time. Against the CPU, undo restores
the latest human move and its following CPU response together when present;
undoing before a pending CPU response is made only restores the human move.
Enable **Learning mode** to show a hint control during human turns. A hint
suggests one legal move and explains the strategy without changing the board;
the mode and current game are restored together after a refresh.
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
version are restored with the classic starting layout.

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
