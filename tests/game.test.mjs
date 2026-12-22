import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOARD_PRESETS, MAX_ROWS, MAX_STICKS, boardPresetForRows,
  newGame, validGame, selectStick, clearSelection, confirmSelection, applyMove, undoMoves
} from '../web/game.mjs';
import { MEDIUM_WIN_CHANCE, mediumMove, hardMove, randomMove, getHint } from '../web/cpu.mjs';
import { loadGame, saveGame, clearGame, STORAGE_KEY } from '../web/storage.mjs';
import {
  emptyScores, loadScores, saveScores, recordResult, undoResult, recordStoredResult
} from '../web/scores.mjs';

function randomSequence(...values) {
  let index = 0;
  return () => {
    assert.ok(index < values.length, 'Unexpected random draw');
    return values[index++];
  };
}

function storage() {
  const values = new Map();
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
}

test('selection starts anywhere and then extends and retracts one stick at the left boundary', () => {
  let game = newGame('two');
  game = selectStick(game, 2, 2);
  assert.equal(game.selectedCount, 3);
  assert.equal(selectStick(game, 1, 2), game);
  assert.equal(selectStick(game, 2, 0), game);
  game = selectStick(game, 2, 1);
  assert.equal(game.selectedCount, 4);
  assert.equal(selectStick(game, 2, 4), game);
  game = selectStick(game, 2, 1);
  assert.equal(game.selectedCount, 3);
  game = selectStick(game, 2, 2);
  game = selectStick(game, 2, 3);
  assert.equal(game.selectedCount, 1);
  game = selectStick(game, 2, 4);
  assert.equal(game.selectedRow, null);
  assert.equal(game.selectedCount, 0);
});

test('clearing a selection preserves the board and allows choosing another row', () => {
  const initial = newGame('two');
  assert.equal(clearSelection(initial), initial);
  const selected = selectStick(initial, 3, 0);
  assert.equal(selected.selectedCount, 7);
  const cleared = clearSelection(selected);
  assert.deepEqual(cleared, initial);
  assert.equal(selectStick(cleared, 1, 0).selectedCount, 3);
  assert.ok(validGame(cleared));
});

test('board presets are recognized without changing custom layouts', () => {
  assert.deepEqual(BOARD_PRESETS.classic, [1, 3, 5, 7]);
  assert.deepEqual(BOARD_PRESETS.short, [1, 3, 5]);
  assert.equal(boardPresetForRows(BOARD_PRESETS.classic), 'classic');
  assert.equal(boardPresetForRows(BOARD_PRESETS.short), 'short');
  assert.equal(boardPresetForRows([1, 2, 3]), 'custom');
  assert.equal(boardPresetForRows([4, 2]), 'custom');
  assert.equal(boardPresetForRows([]), 'custom');
  assert.throws(() => { BOARD_PRESETS.short.push(4); }, TypeError);
});

test('confirmed moves alternate turns and taking the last stick loses', () => {
  let game = newGame('two');
  assert.equal(confirmSelection(game), game);
  game = selectStick(game, 1, 2);
  game = selectStick(game, 1, 1);
  game = confirmSelection(game);
  assert.deepEqual(game.rows, [1, 1, 5, 7]);
  assert.equal(game.turn, 'player2');
  assert.equal(game.selectedCount, 0);
  game = { ...game, rows: [1, 0, 0, 0], history: [], historyComplete: false };
  game = confirmSelection(selectStick(game, 0, 0));
  assert.equal(game.winner, 'player1');
  assert.equal(game.phase, 'finished');
  assert.ok(validGame(game));
  assert.throws(() => applyMove(game, 0, 1), /Invalid move/);
});

test('move history supports one-step and paired undo operations', () => {
  let game = newGame('two', null, 'player1', [3, 2]);
  game = confirmSelection(selectStick(game, 0, 2));
  assert.deepEqual(game.rows, [2, 2]);
  assert.equal(game.history.length, 1);
  assert.deepEqual(game.history[0], {
    player: 'player1', row: 0, count: 1, rowsBefore: [3, 2]
  });
  game = confirmSelection(selectStick(game, 0, 1));
  assert.equal(game.turn, 'player1');
  assert.equal(game.history.length, 2);

  game = undoMoves(game);
  assert.deepEqual(game.rows, [2, 2]);
  assert.equal(game.turn, 'player2');
  assert.equal(game.history.length, 1);
  assert.ok(validGame(game));

  let cpuGame = applyMove(newGame('one', 'easy', 'player1', [2]), 0, 1);
  cpuGame = applyMove(cpuGame, 0, 1);
  assert.equal(cpuGame.phase, 'finished');
  cpuGame = undoMoves(cpuGame, 2);
  assert.deepEqual(cpuGame.rows, [2]);
  assert.equal(cpuGame.turn, 'player1');
  assert.equal(cpuGame.phase, 'playing');
  assert.equal(cpuGame.history.length, 0);
  assert.ok(validGame(cpuGame));
  assert.throws(() => undoMoves(cpuGame), /Invalid undo/);
});

test('CPU and human last moves award the other player', () => {
  const first = { ...newGame('one', 'easy'), rows: [1, 0, 0, 0] };
  assert.equal(applyMove(first, 0, 1).winner, 'cpu');
  const second = { ...first, turn: 'cpu' };
  assert.equal(selectStick(second, 0, 0), second);
  assert.equal(applyMove(second, 0, 1).winner, 'player1');
  assert.deepEqual(newGame('one', 'hard', 'cpu').rows, [1, 3, 5, 7]);
  assert.equal(newGame('one', 'medium').difficulty, 'medium');
  assert.ok(validGame(newGame('one', 'medium')));
  assert.equal(newGame('two', null, 'player1', BOARD_PRESETS.short, true).learningMode, true);
  const lastWins = confirmSelection(selectStick(
    newGame('two', null, 'player1', [1], false, 'last-wins'), 0, 0
  ));
  assert.equal(lastWins.winner, 'player1');
  assert.ok(validGame(lastWins));
  assert.throws(() => newGame('two', null, 'player1', [1], false, 'unknown'), /Invalid game/);
});

test('custom boards validate their starting layout and support moves in any row', () => {
  const sizes = [12, 1, 3, 5, 2, 4, 6, 8];
  let game = newGame('two', null, 'player1', sizes);
  sizes[7] = 1;
  assert.equal(game.initialRows[7], 8);
  game = confirmSelection(selectStick(game, 7, 7));
  assert.equal(game.rows[7], 7);
  assert.equal(game.initialRows[7], 8);
  assert.ok(validGame(game));
  assert.throws(() => applyMove(game, 8, 1), /Invalid move/);
  assert.throws(() => newGame('two', null, 'player1', []), /Invalid game settings/);
  assert.throws(() => newGame('two', null, 'player1', Array(MAX_ROWS + 1).fill(1)), /Invalid game settings/);
  assert.throws(() => newGame('two', null, 'player1', Array(2)), /Invalid game settings/);
  for (const invalid of [0, -1, 1.5, MAX_STICKS + 1]) {
    assert.throws(() => newGame('two', null, 'player1', [invalid]), /Invalid game settings/);
  }
  assert.equal(validGame({ ...game, rows: [1] }), false);
  assert.equal(validGame({ ...game, rows: [13, ...game.rows.slice(1)] }), false);
  assert.equal(validGame({ ...game, rows: Array(8) }), false);
});

test('random moves choose nonempty rows uniformly and then a count in that row', () => {
  const rows = [0, 2, 0, 4, 0, 1];
  for (const [draw, row] of [[0, 1], [1 / 3, 3], [2 / 3, 5], [0.999, 5]]) {
    assert.deepEqual(randomMove(rows, randomSequence(draw, 0)), { row, count: 1 });
    assert.deepEqual(randomMove(rows, randomSequence(draw, 0.999)), { row, count: rows[row] });
  }
  assert.deepEqual(randomMove([0, 0, 0, 0, 0, 0, 0, 5], randomSequence(0, 0.999)), { row: 7, count: 5 });
  assert.throws(() => randomMove([0, 0, 0, 0]), /No legal/);
});

function losingPosition(rows) {
  const nonempty = rows.filter(n => n > 0);
  if (nonempty.length === 0) return false;
  if (nonempty.every(n => n === 1)) return nonempty.length % 2 === 1;
  return rows.reduce((xor, n) => xor ^ n, 0) === 0;
}

test('hard mode picks uniformly among all winning moves for every board', () => {
  let positions = 0;
  for (let a = 0; a <= 1; a++) for (let b = 0; b <= 3; b++) {
    for (let c = 0; c <= 5; c++) for (let d = 0; d <= 7; d++) {
      const rows = [a, b, c, d];
      if (rows.every(n => n === 0)) continue;
      positions++;
      const expected = [];
      for (let row = 0; row < rows.length; row++) {
        for (let count = 1; count <= rows[row]; count++) {
          const next = [...rows];
          next[row] -= count;
          if (losingPosition(next)) expected.push(`${row}:${count}`);
        }
      }
      if (expected.length) {
        const actual = [];
        for (let i = 0; i < expected.length; i++) {
          let draws = 0;
          const move = hardMove(rows, () => {
            assert.ok(++draws <= 8, `Too many random draws for rows ${rows}`);
            return (i + 0.5) / expected.length;
          });
          actual.push(`${move.row}:${move.count}`);
        }
        assert.deepEqual(actual.sort(), expected.sort(), `rows ${rows}`);
      } else {
        let value = 123456;
        const random = () => ((value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296);
        const { row, count } = hardMove(rows, random);
        assert.ok(row >= 0 && row < 4 && count >= 1 && count <= rows[row], `rows ${rows}`);
      }
    }
  }
  assert.equal(positions, 383);
});

test('hard mode handles the last-stick rule and random fallback', () => {
  for (const [draw, row] of [[0, 1], [0.5, 2], [0.999, 3]]) {
    assert.deepEqual(hardMove([0, 2, 2, 2], randomSequence(draw)), { row, count: 2 });
  }
  assert.deepEqual(hardMove([0, 0, 1, 1], randomSequence(0)), { row: 2, count: 1 });
  assert.deepEqual(hardMove([0, 0, 0, 1], randomSequence(0.9, 0)), { row: 3, count: 1 });
  assert.throws(() => hardMove([0, 0, 0, 0]), /No legal/);
  assert.throws(() => hardMove([1, MAX_STICKS + 1]), /Invalid CPU board/);
  assert.throws(() => hardMove(Array(2)), /Invalid CPU board/);
});

test('hard and learning modes use last-stick-wins strategy', () => {
  assert.deepEqual(hardMove([1], randomSequence(0), 'last-wins'), { row: 0, count: 1 });
  assert.deepEqual(hardMove([1, 2], randomSequence(0), 'last-wins'), { row: 1, count: 1 });
  const hint = getHint([1], randomSequence(0), 'last-wins');
  assert.equal(hint.winning, true);
  assert.match(hint.explanation, /nim-sum zero/);
  assert.throws(() => hardMove([1], randomSequence(0), 'unknown'), /Invalid game rule/);
});

test('medium mode sometimes selects a winning move and otherwise moves randomly', () => {
  assert.equal(MEDIUM_WIN_CHANCE, 2 / 3);
  assert.deepEqual(
    mediumMove([3, 4, 5], randomSequence(0.66, 0)),
    hardMove([3, 4, 5], randomSequence(0))
  );
  const random = mediumMove([3, 4, 5], randomSequence(2 / 3, 0.999, 0.999));
  assert.deepEqual(random, { row: 2, count: 5 });
  assert.deepEqual(mediumMove([0, 0, 1], randomSequence(0.1, 0, 0)), { row: 2, count: 1 });
  assert.throws(() => mediumMove([0, 0]), /No legal/);
  assert.throws(() => mediumMove([MAX_STICKS + 1]), /Invalid CPU board/);
});

test('learning hints explain winning moves and identify random fallbacks', () => {
  const winning = getHint([1, 2], randomSequence(0));
  assert.equal(winning.row, 1);
  assert.equal(winning.count, 2);
  assert.equal(winning.winning, true);
  assert.match(winning.explanation, /odd number of one-stick rows/);
  const fallback = getHint([1], randomSequence(0, 0));
  assert.deepEqual(
    { row: fallback.row, count: fallback.count, winning: fallback.winning },
    { row: 0, count: 1, winning: false }
  );
  assert.match(fallback.explanation, /No forced winning move/);
  assert.throws(() => getHint([0, 0]), /No legal/);
});

test('hard mode finds every winning move on varied boards using misere rules', () => {
  const memo = new Map();
  function isWinning(rows) {
    const key = rows.join(',');
    if (memo.has(key)) return memo.get(key);
    for (let row = 0; row < rows.length; row++) {
      for (let count = 1; count <= rows[row]; count++) {
        const next = [...rows];
        next[row] -= count;
        if (next.some(n => n > 0) && !isWinning(next)) {
          memo.set(key, true);
          return true;
        }
      }
    }
    memo.set(key, false);
    return false;
  }
  for (const limits of [[4], [3, 3], [3, 3, 3, 3], [2, 2, 2, 2, 2], [1, 1, 1, 1, 1, 1, 1, 1]]) {
    function check(rows) {
      if (rows.length < limits.length) {
        for (let n = 0; n <= limits[rows.length]; n++) check([...rows, n]);
        return;
      }
      if (!rows.some(n => n > 0)) return;
      const expected = [];
      rows.forEach((n, row) => {
        for (let count = 1; count <= n; count++) {
          const next = [...rows];
          next[row] -= count;
          if (next.some(value => value > 0) && !isWinning(next)) expected.push(`${row}:${count}`);
        }
      });
      if (expected.length) {
        const actual = expected.map((_, i) => {
          const move = hardMove(rows, () => (i + 0.5) / expected.length);
          return `${move.row}:${move.count}`;
        });
        assert.deepEqual(actual.sort(), expected.sort(), `rows ${rows}`);
      } else {
        const first = rows.findIndex(n => n > 0);
        const move = hardMove(rows, randomSequence(0, 0));
        assert.equal(move.row, first);
        assert.equal(move.count, 1);
      }
    }
    check([]);
  }
});

test('saved classic games migrate and custom layouts survive save and restore', () => {
  const store = storage();
  const original = selectStick(newGame('one', 'hard'), 3, 6);
  const { initialRows, ...oldGame } = original;
  store.setItem(STORAGE_KEY, JSON.stringify({ ...oldGame, version: 1 }));
  const migrated = loadGame(store);
  const { id: migratedId, ...migratedState } = migrated;
  const { id: originalId, ...originalState } = original;
  assert.match(migratedId, /^legacy-/);
  assert.notEqual(migratedId, originalId);
  assert.deepEqual(migratedState, {
    ...originalState, version: 6, historyComplete: false, learningMode: false, rule: 'last-loses'
  });
  store.setItem(STORAGE_KEY, JSON.stringify({ ...oldGame, version: 1, rows: [1, 3, 5, 8] }));
  assert.throws(() => loadGame(store), /invalid state/);
  const custom = applyMove(newGame('one', 'hard', 'cpu', [12, 2, 1, 3, 5]), 4, 3);
  saveGame(store, custom);
  assert.deepEqual(loadGame(store), custom);
  assert.equal(loadGame(store).version, 6);
});

test('scores are stored by mode, credited once, and reversible after undo', () => {
  const store = storage();
  let scores = emptyScores();
  const local = applyMove(newGame('two', null, 'player1', [1]), 0, 1);
  scores = recordResult(scores, local);
  assert.deepEqual(scores.two, { player1: 0, player2: 1 });
  assert.equal(recordResult(scores, local), scores);
  scores = undoResult(scores, local);
  assert.deepEqual(scores.two, { player1: 0, player2: 0 });
  const cpu = applyMove(newGame('one', 'easy', 'player1', [1]), 0, 1);
  scores = recordResult(scores, cpu);
  assert.deepEqual(scores.one, { player1: 0, cpu: 1 });
  saveScores(store, scores);
  assert.deepEqual(loadScores(store), scores);
  store.setItem('nim-scores-v1', JSON.stringify({ ...scores, one: { player1: -1, cpu: 0 } }));
  assert.throws(() => loadScores(store), /invalid data/);
});

test('scores retain independently recorded games from separate stale snapshots', () => {
  const store = storage();
  const first = applyMove(newGame('two', null, 'player1', [1]), 0, 1);
  const second = applyMove(newGame('two', null, 'player1', [1]), 0, 1);
  recordStoredResult(store, first);
  const mergedAfterSecond = recordStoredResult(store, second);

  assert.deepEqual(mergedAfterSecond.two, { player1: 0, player2: 2 });
  assert.equal(recordResult(mergedAfterSecond, first), mergedAfterSecond);
  assert.deepEqual(undoResult(mergedAfterSecond, first).two, { player1: 0, player2: 1 });
});

test('undoing a finished game after reload restores the exact previous streaks', () => {
  const store = storage();
  const win = rule => applyMove(newGame('two', null, 'player1', [1], false, rule), 0, 1);
  const first = win('last-wins');
  const second = win('last-wins');
  const last = win('last-loses');
  recordStoredResult(store, first);
  const before = recordStoredResult(store, second);
  recordStoredResult(store, last);
  const restored = undoResult(loadScores(store), last);
  assert.deepEqual(restored.two, before.two);
  assert.deepEqual(restored.streaks, before.streaks);
  assert.deepEqual(restored.streaks.two, {
    current: { player1: 2, player2: 0 },
    longest: { player1: 2, player2: 0 }
  });
});

test('score audit reconstructs streaks when an earlier result is undone', () => {
  const win = (mode, rule) => applyMove(
    newGame(mode, mode === 'one' ? 'easy' : null, 'player1', [1], false, rule), 0, 1
  );
  const a = win('two', 'last-wins');
  const b = win('two', 'last-loses');
  const c = win('two', 'last-wins');
  const solo = win('one', 'last-loses');
  let scores = [a, b, c, solo].reduce(recordResult, emptyScores());
  assert.deepEqual(scores.streaks.two.current, { player1: 1, player2: 0 });
  scores = undoResult(scores, b);
  assert.deepEqual(scores.streaks.two.current, { player1: 2, player2: 0 });
  assert.deepEqual(scores.streaks.two.longest, { player1: 2, player2: 0 });
  assert.deepEqual(scores.streaks.one.current, { player1: 0, cpu: 1 });
  assert.equal(recordResult(scores, a), scores);
  assert.deepEqual(emptyScores().streaks, {
    one: { current: { player1: 0, cpu: 0 }, longest: { player1: 0, cpu: 0 } },
    two: { current: { player1: 0, player2: 0 }, longest: { player1: 0, player2: 0 } }
  });
});

test('legacy scores migrate without inventing streaks or unsafe undo history', () => {
  const store = storage();
  const old = applyMove(newGame('two', null, 'player1', [1]), 0, 1);
  store.setItem('nim-scores-v1', JSON.stringify({
    version: 1, one: { player1: 3, cpu: 1 }, two: { player1: 0, player2: 1 },
    lastGameId: old.id
  }));
  const migrated = loadScores(store);
  assert.equal(migrated.version, 2);
  assert.deepEqual(migrated.streaks, emptyScores().streaks);
  assert.equal(recordResult(migrated, old), migrated);
  assert.throws(() => undoResult(migrated, old), /safely undone/);
  const fresh = applyMove(newGame('two', null, 'player1', [1]), 0, 1);
  const after = undoResult(recordStoredResult(store, fresh), fresh);
  assert.deepEqual(after.two, { player1: 0, player2: 1 });
  saveScores(store, after);
  const damaged = JSON.parse(store.getItem('nim-scores-v1'));
  damaged.streaks.two.current.player1 = 10;
  store.setItem('nim-scores-v1', JSON.stringify(damaged));
  assert.throws(() => loadScores(store), /invalid data/);
});

test('legacy saves with incomplete history do not invent a rematch starting player', () => {
  const store = storage();
  store.setItem(STORAGE_KEY, JSON.stringify({
    version: 5,
    mode: 'one',
    difficulty: 'easy',
    learningMode: false,
    rule: 'last-loses',
    initialRows: [1, 3],
    rows: [0, 2],
    turn: 'cpu',
    selectedRow: null,
    selectedCount: 0,
    phase: 'playing',
    winner: null,
    history: [],
    historyComplete: false
  }));

  assert.equal(loadGame(store).initialTurn, null);
});

test('saved games restore selections and CPU turns; invalid or unavailable storage is reported', () => {
  const store = storage();
  assert.equal(loadGame(store), null);
  let game = selectStick(newGame('one', 'hard'), 3, 6);
  saveGame(store, game);
  assert.deepEqual(loadGame(store), game);
  game = confirmSelection(game);
  saveGame(store, game);
  assert.equal(loadGame(store).turn, 'cpu');
  clearGame(store);
  assert.equal(loadGame(store), null);
  store.setItem(STORAGE_KEY, '{');
  assert.throws(() => loadGame(store), /not valid JSON/);
  store.setItem(STORAGE_KEY, JSON.stringify({ ...game, rows: [1, 3, 5, 8] }));
  assert.throws(() => loadGame(store), /invalid state/);
  assert.throws(() => saveGame(store, { ...game, turn: 'player2' }), /invalid game/);
  const unavailable = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  assert.throws(() => loadGame(unavailable), /denied/);
  assert.throws(() => saveGame(unavailable, game), /denied/);
  assert.throws(() => clearGame(unavailable), /denied/);
});
