import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyMove, newGame } from '../web/game.mjs';
import {
  dailyBoard, dayDifference, localDate, loadDailyGame, saveDailyGame,
  loadDailyStats, recordDailyResult, dailyStatsAt, resetDailyStats, DAILY_STATS_KEY
} from '../web/daily.mjs';

function storage() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key)
  };
}

test('daily board contract has stable date vectors and valid sizes', () => {
  assert.deepEqual(dailyBoard('2024-02-29'), [8, 7, 2]);
  assert.deepEqual(dailyBoard('2025-01-01'), [6, 1, 8, 11, 2]);
  assert.deepEqual(dailyBoard('2026-12-31'), [4, 11, 2]);
  assert.deepEqual(dailyBoard('2027-01-01'), [4, 7, 2]);
  for (let day = 1; day <= 31; day++) {
    const board = dailyBoard(`2025-01-${String(day).padStart(2, '0')}`);
    assert.ok(board.length >= 1 && board.length <= 8);
    assert.ok(board.every(n => n >= 1 && n <= 12));
  }
  assert.throws(() => dailyBoard('2025-02-29'));
});

test('date-only arithmetic handles leap, year and DST boundaries', () => {
  assert.equal(dayDifference('2024-02-28', '2024-03-01'), 2);
  assert.equal(dayDifference('2025-12-31', '2026-01-01'), 1);
  assert.equal(dayDifference('2025-03-08', '2025-03-10'), 2);
  assert.equal(dayDifference('2025-11-01', '2025-11-03'), 2);
  assert.equal(localDate(new Date(2025, 0, 2, 0, 30)), '2025-01-02');
});

test('daily saves validate and restore games without touching normal saves', () => {
  const store = storage();
  const date = '2025-01-01';
  const game = newGame('one', 'hard', 'player1', dailyBoard(date), false, 'last-wins');
  game.id = `daily-${date}`;
  saveDailyGame(store, date, game);
  assert.deepEqual(loadDailyGame(store, date), game);
  assert.equal(store.getItem('nim-game-v1'), null);
  store.setItem(`nim-daily-game-v1:${date}`, '{');
  assert.throws(() => loadDailyGame(store, date));
});

test('results deduplicate, count wins and losses and expire after a missed day', () => {
  const store = storage();
  function finish(date, winner) {
    const game = newGame('one', 'hard', 'player1', dailyBoard(date), false, 'last-wins');
    game.id = `daily-${date}`;
    while (game.phase === 'playing') {
      const row = game.rows.findIndex(n => n > 0);
      const count = game.rows[row];
      Object.assign(game, applyMove(game, row, count));
    }
    // Choose the rule which makes the actual final player the requested winner.
    if (game.winner !== winner) {
      game.rule = 'last-loses';
      game.winner = winner;
    }
    return recordDailyResult(store, date, game, '2025-01-01T12:00:00.000Z');
  }
  finish('2025-01-01', 'player1');
  finish('2025-01-01', 'player1');
  let stats = finish('2025-01-02', 'player1');
  assert.equal(stats.wins, 2);
  assert.equal(stats.currentStreak, 2);
  assert.equal(dailyStatsAt(stats, '2025-01-03').currentStreak, 2);
  assert.equal(dailyStatsAt(stats, '2025-01-04').currentStreak, 0);
  stats = finish('2025-01-04', 'cpu');
  assert.equal(stats.losses, 1);
  assert.equal(stats.currentStreak, 0);
  stats = finish('2025-01-05', 'player1');
  assert.equal(stats.currentStreak, 1);
  assert.equal(stats.longestStreak, 2);
  assert.equal(loadDailyStats(store).lastPlayedDate, '2025-01-05');
  finish('2024-12-30', 'cpu');
  assert.equal(loadDailyStats(store).currentStreak, 1);
  resetDailyStats(store);
  assert.equal(finish('2025-01-05', 'player1').wins, 0);
  store.setItem(DAILY_STATS_KEY, '{"version":99}');
  assert.throws(() => loadDailyStats(store));
});
