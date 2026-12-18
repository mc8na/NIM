import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, validGame, selectStick, confirmSelection, applyMove } from '../web/game.mjs';
import { hardMove, randomMove } from '../web/cpu.mjs';
import { loadGame, saveGame, clearGame, STORAGE_KEY } from '../web/storage.mjs';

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

test('selection starts at the right and extends and retracts from the left', () => {
  let game = newGame('two');
  assert.equal(selectStick(game, 2, 0), game);
  game = selectStick(game, 2, 4);
  assert.equal(game.selectedCount, 1);
  assert.equal(selectStick(game, 1, 2), game);
  assert.equal(selectStick(game, 2, 2), game);
  game = selectStick(game, 2, 3);
  assert.equal(selectStick(game, 2, 4), game);
  game = selectStick(game, 2, 3);
  assert.equal(game.selectedCount, 1);
  game = selectStick(game, 2, 4);
  assert.equal(game.selectedRow, null);
  assert.equal(game.selectedCount, 0);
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
  game = { ...game, rows: [1, 0, 0, 0] };
  game = confirmSelection(selectStick(game, 0, 0));
  assert.equal(game.winner, 'player1');
  assert.equal(game.phase, 'finished');
  assert.ok(validGame(game));
  assert.throws(() => applyMove(game, 0, 1), /Invalid move/);
});

test('CPU and human last moves award the other player', () => {
  const first = { ...newGame('one', 'easy'), rows: [1, 0, 0, 0] };
  assert.equal(applyMove(first, 0, 1).winner, 'cpu');
  const second = { ...first, turn: 'cpu' };
  assert.equal(selectStick(second, 0, 0), second);
  assert.equal(applyMove(second, 0, 1).winner, 'player1');
  assert.deepEqual(newGame('one', 'hard', 'cpu').rows, [1, 3, 5, 7]);
});

test('easy mode retries empty rows and selects a count within the chosen row', () => {
  assert.deepEqual(randomMove([0, 0, 4, 0], randomSequence(0, 0.6, 0.99)), { row: 2, count: 4 });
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
  assert.throws(() => hardMove([1, 3, 5, 8]), /Invalid CPU board/);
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
