import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzePosition, getHint, hardMove } from '../web/cpu.mjs';
import { validRowSizes } from '../web/game.mjs';
import { PUZZLES, PUZZLE_CATALOG_VERSION, puzzleByLevel } from '../web/puzzles.mjs';

// Solve independently by exploring all legal moves, including the last stick.
function oracle(rule) {
  const cache = new Map();
  function winning(rows) {
    const key = rows.join(',');
    if (cache.has(key)) return cache.get(key);
    if (rows.every(n => n === 0)) return rule === 'last-loses';
    const result = rows.some((n, row) => {
      for (let count = 1; count <= n; count++) {
        const next = [...rows];
        next[row] -= count;
        if (!winning(next)) return true;
      }
      return false;
    });
    cache.set(key, result);
    return result;
  }
  return rows => {
    const moves = [];
    rows.forEach((n, row) => {
      for (let count = 1; count <= n; count++) {
        const next = [...rows];
        next[row] -= count;
        if (!winning(next)) moves.push({ row, count });
      }
    });
    return moves;
  };
}

test('analysis returns every and only forced winning move under both rules', () => {
  for (const rule of ['last-wins', 'last-loses']) {
    const expectedMoves = oracle(rule);
    for (let a = 0; a <= 3; a++) for (let b = 0; b <= 3; b++) {
      for (let c = 0; c <= 3; c++) for (let d = 0; d <= 3; d++) {
        const rows = [a, b, c, d];
        if (rows.every(n => n === 0)) continue;
        const original = [...rows];
        const analysis = analyzePosition(rows, rule);
        const moves = expectedMoves(rows);
        assert.deepEqual(analysis, {
          winning: moves.length > 0, moves,
          xor: a ^ b ^ c ^ d,
          largeRows: rows.filter(n => n > 1).length,
          singleRows: rows.filter(n => n === 1).length
        }, `${rule}: ${rows}`);
        assert.deepEqual(rows, original);
        if (moves.length) {
          assert.ok(moves.some(move => JSON.stringify(move) === JSON.stringify(hardMove(rows, () => 0, rule))));
          const hint = getHint(rows, () => 0, rule);
          assert.equal(hint.winning, true);
          assert.deepEqual({ row: hint.row, count: hint.count }, moves[0]);
        }
      }
    }
  }
});

test('analysis validates playable positions and defaults to last-stick-loses', () => {
  assert.deepEqual(analyzePosition([1, 2]), {
    winning: true, moves: [{ row: 1, count: 2 }], xor: 3, largeRows: 1, singleRows: 1
  });
  assert.deepEqual(analyzePosition([1], 'last-loses').moves, []);
  assert.deepEqual(analyzePosition([1], 'last-wins').moves, [{ row: 0, count: 1 }]);
  for (const board of [[], Array(2), [13], [-1], [1.5], Array(9).fill(1), null]) {
    assert.throws(() => analyzePosition(board), /Invalid CPU board/);
  }
  assert.throws(() => analyzePosition([0, 0]), /No legal/);
  assert.throws(() => analyzePosition([1], 'unknown'), /Invalid game rule/);
});

test('the immutable catalog has 100 distinct, playable and winning levels', () => {
  assert.equal(PUZZLE_CATALOG_VERSION, 1);
  assert.equal(PUZZLES.length, 100);
  assert.ok(Object.isFrozen(PUZZLES));
  const ids = new Set();
  const boards = new Set();
  for (const [index, puzzle] of PUZZLES.entries()) {
    const { id, level, rows, rule, initialTurn, difficulty } = puzzle;
    assert.equal(level, index + 1);
    assert.strictEqual(puzzleByLevel(level), puzzle);
    assert.ok(!ids.has(id));
    ids.add(id);
    const boardKey = `${rule}:${rows.join(',')}`;
    assert.ok(!boards.has(boardKey), `duplicate ${boardKey}`);
    boards.add(boardKey);
    assert.ok(Object.isFrozen(puzzle) && Object.isFrozen(rows));
    assert.ok(validRowSizes(rows), `level ${level}`);
    assert.ok(['last-wins', 'last-loses'].includes(rule));
    assert.equal(initialTurn, 'player1');
    assert.equal(difficulty, 'hard');
    for (const key of ['title', 'category', 'objective', 'hintIntro', 'hintDetail']) {
      assert.equal(typeof puzzle[key], 'string');
      assert.ok(puzzle[key].trim());
    }
    assert.ok(Object.isFrozen(puzzle.translations));
    for (const locale of ['en', 'es', 'fr']) {
      const text = puzzle.translations[locale];
      assert.ok(Object.isFrozen(text));
      for (const key of ['title', 'category', 'objective', 'hintIntro', 'hintDetail']) {
        assert.equal(typeof text[key], 'string');
        assert.ok(text[key].trim(), `${locale} ${key} level ${level}`);
        if (locale === 'en') assert.equal(text[key], puzzle[key]);
      }
      if (locale !== 'en') {
        assert.notEqual(text.title, puzzle.title);
        assert.notEqual(text.objective, puzzle.objective);
        assert.notEqual(text.hintIntro, puzzle.hintIntro);
        assert.notEqual(text.hintDetail, puzzle.hintDetail);
      }
    }
    const analysis = analyzePosition(rows, rule);
    assert.ok(analysis.winning, `level ${level}`);
    const match = /^Remove (\d+) from row (\d+), leaving ([\d, ]+):/.exec(puzzle.hintDetail);
    assert.ok(match, `level ${level} needs a worked move`);
    const count = Number(match[1]);
    const row = Number(match[2]) - 1;
    assert.ok(analysis.moves.some(move => move.row === row && move.count === count), `level ${level} clue`);
    const remaining = [...rows];
    remaining[row] -= count;
    assert.equal(match[3], remaining.join(', '));
    for (const locale of ['es', 'fr']) {
      const detail = puzzle.translations[locale].hintDetail;
      assert.ok(detail.includes(String(count)) && detail.includes(String(row + 1)));
      assert.ok(detail.includes(remaining.join(', ')));
    }
    // Independent losing-position test for the worked example, including the
    // special empty-board outcome for each last-stick rule.
    const singles = remaining.filter(n => n === 1).length;
    const large = remaining.filter(n => n > 1).length;
    const xor = remaining.reduce((x, n) => x ^ n, 0);
    const opponentLoses = rule === 'last-wins'
      ? xor === 0
      : large === 0 ? singles % 2 === 1 : xor === 0;
    assert.ok(opponentLoses, `level ${level} example must leave a losing position`);
  }
  assert.throws(() => { PUZZLES[0].rows[0] = 9; }, TypeError);
  assert.throws(() => { PUZZLES[0].title = 'changed'; }, TypeError);
  assert.throws(() => { PUZZLES.push(PUZZLES[0]); }, TypeError);
});

test('catalog lookup is strictly 1-based and the curriculum introduces both rules', () => {
  for (const invalid of [0, -1, 101, 1.5, '1', null, undefined, NaN, Infinity]) {
    assert.equal(puzzleByLevel(invalid), null);
  }
  assert.deepEqual(PUZZLES.slice(0, 4).map(p => p.rows), [[1], [2], [3], [1, 2]]);
  assert.equal(PUZZLES[0].rule, 'last-wins');
  assert.equal(PUZZLES[40].rule, 'last-loses');
  assert.equal(PUZZLES[99].rows.length, 7);
  assert.ok(new Set(PUZZLES.map(p => p.category)).size >= 4);
});

test('lessons scaffold mirrors, XOR, misère parity, endgames and move choices', () => {
  assert.ok(PUZZLES.slice(0, 3).every(p => p.rows.length === 1));
  assert.ok(PUZZLES.slice(3, 6).every(p => p.rows.length === 2));
  assert.ok(PUZZLES.slice(6, 10).every(p => p.rows.length === 3));
  for (const p of PUZZLES.slice(10, 20)) {
    assert.equal(p.rows.length, 2);
    const { row, count } = analyzePosition(p.rows, p.rule).moves[0];
    const next = [...p.rows];
    next[row] -= count;
    assert.equal(next[0], next[1], `level ${p.level} mirrors`);
  }
  assert.ok(PUZZLES.slice(30, 40).every(p => p.category === 'Nim-sum'));
  assert.ok(PUZZLES.slice(40, 44).every(p => p.rule === 'last-loses' && p.rows.every(n => n === 1)));
  assert.ok(PUZZLES.slice(44, 50).every(p => p.rule === 'last-loses' && p.rows.filter(n => n > 1).length === 1));
  assert.ok(PUZZLES.slice(60, 70).every(p => p.rule === 'last-loses' && p.rows.filter(n => n > 1).length === 1));
  assert.ok(PUZZLES.slice(70, 80).every(p => analyzePosition(p.rows, p.rule).moves.length > 1));
  assert.ok(PUZZLES.slice(80, 90).every(p => analyzePosition(p.rows, p.rule).moves.length === 1));
  assert.deepEqual(new Set(PUZZLES.slice(90).map(p => p.rule)), new Set(['last-wins', 'last-loses']));
  assert.ok(new Set(PUZZLES.slice(90).map(p => p.rows.length)).size >= 4);
  assert.ok(PUZZLES.slice(90).some(p => p.rule === 'last-loses' && p.rows.filter(n => n > 1).length <= 1));
  for (const p of PUZZLES.slice(1)) {
    assert.match(p.hintIntro, /Compared with the previous level/);
    assert.ok(p.hintIntro.includes(PUZZLES[p.level - 2].rows.join(', ')));
    assert.ok(p.hintIntro.includes(p.rows.join(', ')));
  }
});
