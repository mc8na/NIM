# NIM repository instructions

## Preserve game and persistence invariants

- Treat saved game and score shapes as versioned data. When either shape changes,
  update validation and migration in the existing storage modules without
  making older browser saves unrestorable.
- Before recording or undoing a result, reload the latest score data from
  local storage. Never overwrite scores from a stale in-memory snapshot.
- Keep game IDs in score bookkeeping so a completed game is credited once.
  Completion, undo, rematch, and score reset must leave game state and scores
  consistent.

## Keep rules and strategy aligned

- All CPU difficulties and learning hints must follow the active rule:
  last-stick-loses or last-stick-wins.
- Reuse the shared winning-move logic in `web/cpu.mjs`. Do not independently
  reimplement Nim or misere calculations in UI, game, or hint code.

## Verify every behavior change

- Run `npm test` for game, CPU, storage, and score behavior.
- Run `npm run test:browser` for setup flows, persistence, CPU timing, undo,
  navigation, focus, accessibility, and responsive UI behavior.
- For bug fixes, add a focused test that reproduces the failure before changing
  the implementation.
