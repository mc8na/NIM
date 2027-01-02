import { MAX_ROWS, MAX_STICKS } from './game.mjs';

export const MEDIUM_WIN_CHANCE = 2 / 3;

function randomInt(min, max, random) {
  return min + Math.floor(random() * (max - min + 1));
}

export function randomMove(rows, random = Math.random) {
  const nonempty = [];
  rows.forEach((count, row) => {
    if (count > 0) nonempty.push(row);
  });
  if (nonempty.length === 0) throw new Error('No legal CPU move');
  const row = nonempty[randomInt(0, nonempty.length - 1, random)];
  return { row, count: randomInt(1, rows[row], random) };
}

function validateBoard(rows) {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > MAX_ROWS ||
      !Array.from(rows).every(n => Number.isInteger(n) && n >= 0 && n <= MAX_STICKS)) {
    throw new Error('Invalid CPU board');
  }
  if (!rows.some(n => n > 0)) throw new Error('No legal CPU move');
}

function validateRule(rule) {
  if (!['last-loses', 'last-wins'].includes(rule)) throw new Error('Invalid game rule');
}

// Analyze playable positions using the same validation as the CPU. Finished
// (all-zero) boards have no player to move and are rejected.
export function analyzePosition(rows, rule = 'last-loses') {
  validateBoard(rows);
  validateRule(rule);
  const moves = [];
  const xor = rows.reduce((total, n) => total ^ n, 0);
  const largeRows = rows.filter(n => n > 1).length;
  const singleRows = rows.filter(n => n === 1).length;
  if (rule === 'last-wins') {
    rows.forEach((n, row) => {
      const remaining = n ^ xor;
      if (remaining < n) moves.push({ row, count: n - remaining });
    });
  } else if (largeRows === 0) {
    // With at most one large row, leave an odd number of single sticks.
    if (singleRows % 2 === 0) {
      rows.forEach((n, row) => { if (n === 1) moves.push({ row, count: 1 }); });
    }
  } else if (largeRows === 1) {
    const row = rows.findIndex(n => n > 1);
    const remaining = singleRows % 2 === 0 ? 1 : 0;
    moves.push({ row, count: rows[row] - remaining });
  } else {
    rows.forEach((n, row) => {
      const remaining = n ^ xor;
      if (remaining < n) moves.push({ row, count: n - remaining });
    });
  }
  return { winning: moves.length > 0, moves, xor, largeRows, singleRows };
}

export function hardMove(rows, random = Math.random, rule = 'last-loses') {
  const { moves } = analyzePosition(rows, rule);
  if (moves.length === 0) return randomMove(rows, random);
  return moves[randomInt(0, moves.length - 1, random)];
}

export function mediumMove(rows, random = Math.random, rule = 'last-loses') {
  const { moves } = analyzePosition(rows, rule);
  if (moves.length > 0 && random() < MEDIUM_WIN_CHANCE) {
    return moves[randomInt(0, moves.length - 1, random)];
  }
  return randomMove(rows, random);
}

export function getHint(rows, random = Math.random, rule = 'last-loses') {
  const { moves, largeRows } = analyzePosition(rows, rule);
  if (moves.length === 0) {
    return {
      ...randomMove(rows, random),
      winning: false,
      explanation: 'No forced winning move is available from this position, so this is a legal move chosen at random.'
    };
  }

  const move = moves[randomInt(0, moves.length - 1, random)];
  let explanation;
  if (rule === 'last-wins') {
    explanation =
      'This move makes the nim-sum zero, leaving the opponent without a forced winning move.';
  } else if (largeRows === 0) {
    explanation =
      'Taking one stick leaves an odd number of one-stick rows, which is a winning pattern when the last stick loses.';
  } else if (largeRows === 1) {
    explanation =
      'Reducing this row leaves an odd number of one-stick rows, putting the opponent in a losing endgame.';
  } else {
    explanation =
      'This move makes the nim-sum zero, leaving the opponent without a forced winning move.';
  }
  return { ...move, winning: true, explanation };
}
