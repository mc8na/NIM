import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyMove, newGame } from '../web/game.mjs';
import { analyzePosition } from '../web/cpu.mjs';
import { PUZZLES } from '../web/puzzles.mjs';
import {
  emptyPuzzleProgress, loadPuzzleProgress, recordPuzzleResult,
  loadPuzzleGame, savePuzzleGame, clearPuzzleGame, resetPuzzleProgress, recoverPuzzleProgress,
  isPuzzleCompleted, puzzleMoveQuality
} from '../web/puzzle-storage.mjs';

function storage() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key)
  };
}

function gameFor(puzzle) {
  return newGame('one', 'hard', 'player1', puzzle.rows, false, puzzle.rule);
}

function win(puzzle) {
  let game = gameFor(puzzle);
  while (game.phase === 'playing') {
    const row = game.rows.findIndex(n => n > 0);
    const move = game.turn === 'player1'
      ? analyzePosition(game.rows, game.rule).moves[0] ?? { row, count: 1 }
      : { row, count: 1 };
    game = applyMove(game, move.row, move.count);
  }
  assert.equal(game.winner, 'player1');
  return game;
}

test('quality is derived from history under the active rule', () => {
  let game = newGame('one', 'hard', 'player1', [3], false, 'last-wins');
  game = applyMove(game, 0, 1);
  game = applyMove(game, 0, 1);
  game = applyMove(game, 0, 1);
  assert.deepEqual(puzzleMoveQuality(game), { moves: 2, optimalMoves: 1, mistakes: 1 });
  let forced = newGame('one', 'hard', 'player1', [1], false, 'last-loses');
  forced = applyMove(forced, 0, 1);
  assert.deepEqual(puzzleMoveQuality(forced), { moves: 1, optimalMoves: 0, mistakes: 1 });
  assert.throws(() => puzzleMoveQuality({ ...game, historyComplete: false }));
});

test('wins unlock sequentially, deduplicate by game ID, and replay for records', () => {
  const store = storage();
  const [first, second, third] = PUZZLES;
  assert.deepEqual(loadPuzzleProgress(store), emptyPuzzleProgress());
  assert.throws(() => recordPuzzleResult(store, win(second), second));
  const firstGame = win(first);
  assert.ok(isPuzzleCompleted(first, firstGame));
  let progress = recordPuzzleResult(store, firstGame, first);
  assert.equal(progress.unlockedLevel, second.level);
  assert.deepEqual(progress.completedLevelIds, [first.id]);
  assert.equal(progress.completedLevelCount, 1);
  assert.deepEqual(recordPuzzleResult(store, firstGame, first), progress);
  const replay = win(first);
  progress = recordPuzzleResult(store, replay, first);
  assert.equal(progress.records[first.id].wins, 2);
  progress = recordPuzzleResult(store, win(second), second);
  assert.equal(progress.unlockedLevel, third.level);
  assert.deepEqual(loadPuzzleProgress(store), progress);
  const bad = JSON.parse(store.getItem('nim-puzzle-progress-v1'));
  bad.results[0].mistakes++;
  store.setItem('nim-puzzle-progress-v1', JSON.stringify(bad));
  assert.throws(() => loadPuzzleProgress(store));
});

test('saved games require catalog identity, unlocked levels and trustworthy history', () => {
  const store = storage();
  const [first, second] = PUZZLES;
  const game = gameFor(first);
  assert.throws(() => savePuzzleGame(store, second, gameFor(second)));
  assert.throws(() => savePuzzleGame(store, { ...first, rows: [12] }, game));
  assert.throws(() => savePuzzleGame(store, first, { ...game, turn: 'cpu' }));
  assert.throws(() => savePuzzleGame(store, first, { ...game, historyComplete: false }));
  savePuzzleGame(store, first, game);
  assert.deepEqual(loadPuzzleGame(store), { puzzle: first, game });
  const saved = JSON.parse(store.getItem('nim-puzzle-game-v1'));
  saved.game.turn = 'cpu';
  store.setItem('nim-puzzle-game-v1', JSON.stringify(saved));
  assert.throws(() => loadPuzzleGame(store));
  clearPuzzleGame(store);
  assert.equal(loadPuzzleGame(store), null);
});

test('losses do not unlock and better wins improve records', () => {
  const store = storage();
  const [first, second, third] = PUZZLES;
  recordPuzzleResult(store, win(first), first);
  let loss = applyMove(gameFor(second), 0, 1);
  loss = applyMove(loss, 0, 1);
  assert.equal(loss.winner, 'cpu');
  let progress = recordPuzzleResult(store, loss, second);
  assert.equal(progress.unlockedLevel, second.level);
  assert.equal(progress.records[second.id].lastResult.winner, 'cpu');
  assert.equal(progress.records[second.id].completionCount, 0);
  recordPuzzleResult(store, win(second), second);
  let imperfect = applyMove(gameFor(third), 0, 1);
  imperfect = applyMove(imperfect, 0, 1);
  imperfect = applyMove(imperfect, 0, 1);
  assert.equal(isPuzzleCompleted(third, imperfect), false);
  progress = recordPuzzleResult(store, imperfect, third);
  assert.equal(progress.unlockedLevel, third.level);
  assert.equal(progress.records[third.id].wins, 1);
  assert.equal(progress.records[third.id].completionCount, 0);
  assert.equal(progress.records[third.id].bestMistakes, 1);
  assert.equal(progress.records[third.id].bestMoves, null);
  assert.equal(progress.records[third.id].firstCompletedAt, null);
  assert.equal(progress.records[third.id].lastCompletedAt, null);
  assert.equal(progress.records[third.id].firstPlayedAt, progress.records[third.id].lastPlayedAt);
  progress = recordPuzzleResult(store, win(third), third);
  assert.equal(progress.records[third.id].wins, 2);
  assert.equal(progress.records[third.id].completionCount, 1);
  assert.equal(progress.records[third.id].bestMistakes, 0);
  assert.equal(progress.records[third.id].bestMoves, 1);
  assert.equal(progress.records[third.id].firstCompletedAt, progress.records[third.id].lastCompletedAt);
  assert.equal(progress.records[third.id].firstCompletedAt, progress.records[third.id].lastResult.completedAt);
  assert.equal(progress.records[third.id].lastResult.winner, 'player1');
});

test('progress rejects altered game history, fabricated records and skipped levels', () => {
  const store = storage();
  const [first, second] = PUZZLES;
  recordPuzzleResult(store, win(first), first);
  recordPuzzleResult(store, win(second), second);
  const saved = store.getItem('nim-puzzle-progress-v1');
  const corruptions = [
    progress => { progress.results[0].game.history[0].rowsBefore[0]++; },
    progress => { progress.records[first.id].wins++; },
    progress => { progress.records[first.id].firstCompletedAt = '2000-01-01T00:00:00.000Z'; },
    progress => { progress.completedLevelIds.pop(); },
    progress => { progress.results.reverse(); },
    progress => { progress.results[1].id = progress.results[0].id; }
  ];
  for (const corrupt of corruptions) {
    const progress = JSON.parse(saved);
    corrupt(progress);
    store.setItem('nim-puzzle-progress-v1', JSON.stringify(progress));
    assert.throws(() => loadPuzzleProgress(store));
  }
});

test('reset prevents an already credited game from unlocking again', () => {
  const store = storage();
  const first = PUZZLES[0];
  const game = win(first);
  recordPuzzleResult(store, game, first);
  savePuzzleGame(store, first, game);
  resetPuzzleProgress(store);
  assert.throws(() => savePuzzleGame(store, first, game));
  assert.equal(loadPuzzleGame(store), null);
  assert.equal(recordPuzzleResult(store, game, first).unlockedLevel, 1);
  assert.equal(loadPuzzleProgress(store).results.length, 0);
});

test('reset ignores the saved active game even if a stale tab later finishes it', () => {
  const store = storage();
  const first = PUZZLES[0];
  const game = gameFor(first);
  savePuzzleGame(store, first, game);
  resetPuzzleProgress(store);
  const completed = applyMove(game, 0, game.rows[0]);
  assert.equal(isPuzzleCompleted(first, completed), true);
  assert.equal(recordPuzzleResult(store, completed, first).unlockedLevel, 1);
  assert.equal(loadPuzzleProgress(store).results.length, 0);
});

test('corrupt-save recovery retains trustworthy game IDs and leaves other data untouched', () => {
  const first = PUZZLES[0];
  for (const damaged of ['nim-puzzle-progress-v1', 'nim-puzzle-game-v1']) {
    const store = storage();
    const finished = win(first);
    const active = gameFor(first);
    recordPuzzleResult(store, finished, first);
    savePuzzleGame(store, first, active);
    store.setItem('nim-game-v1', 'normal');
    store.setItem('nim-daily-challenge-stats-v1', 'daily');
    store.setItem(damaged, '{');
    recoverPuzzleProgress(store);
    const stale = damaged === 'nim-puzzle-progress-v1' ? applyMove(active, 0, 1) : finished;
    assert.equal(recordPuzzleResult(store, stale, first).unlockedLevel, 1);
    assert.equal(loadPuzzleProgress(store).results.length, 0);
    assert.equal(loadPuzzleGame(store), null);
    assert.equal(store.getItem('nim-game-v1'), 'normal');
    assert.equal(store.getItem('nim-daily-challenge-stats-v1'), 'daily');
  }
});

test('invalid and blocked storage failures propagate', () => {
  const store = storage();
  store.setItem('nim-puzzle-progress-v1', '{');
  assert.throws(() => loadPuzzleProgress(store));
  const blocked = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
    removeItem() { throw new Error('blocked'); }
  };
  assert.throws(() => loadPuzzleProgress(blocked), /blocked/);
  assert.throws(() => clearPuzzleGame(blocked), /blocked/);
  const readOnly = { ...storage(), setItem() { throw new Error('read only'); } };
  assert.throws(() => savePuzzleGame(readOnly, PUZZLES[0], gameFor(PUZZLES[0])), /read only/);
  assert.throws(() => recordPuzzleResult(readOnly, win(PUZZLES[0]), PUZZLES[0]), /read only/);
});
