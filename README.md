# NIM

A browser version of the original iOS Nim game. Play against another person
on the same device or against the CPU on easy or hard difficulty. Select
sticks from right to left in one row, then press the arrow. Whoever takes the
last stick loses. Hard mode chooses randomly among all winning moves when one
is available; otherwise it makes a random legal move.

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
without reliable refresh recovery.

## Tests

With Node.js installed, run `node --test tests/*.test.mjs`. The tests use only
Node's built-in test runner.
