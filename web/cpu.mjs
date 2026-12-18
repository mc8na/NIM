import { ROW_SIZES } from './game.mjs';

function randomInt(min, max, random) {
  return min + Math.floor(random() * (max - min + 1));
}

export function randomMove(rows, random = Math.random) {
  if (!rows.some(n => n > 0)) throw new Error('No legal CPU move');
  let row;
  do {
    row = randomInt(0, 3, random);
  } while (rows[row] === 0);
  return { row, count: randomInt(1, rows[row], random) };
}

const weights = [192, 48, 8, 1];
const winningMoves = [[]];

// Each move leads to a lower index, so its opponent's position is already known.
for (let code = 1; code < 384; code++) {
  const rows = weights.map((weight, row) => Math.floor(code / weight) % (ROW_SIZES[row] + 1));
  const moves = [];
  for (let row = 0; row < rows.length; row++) {
    for (let count = 1; count <= rows[row]; count++) {
      const next = code - count * weights[row];
      // Taking the last stick loses, even though no reply is possible.
      if (next !== 0 && winningMoves[next].length === 0) moves.push({ row, count });
    }
  }
  winningMoves.push(moves);
}

export function hardMove(rows, random = Math.random) {
  if (!Array.isArray(rows) || rows.length !== ROW_SIZES.length ||
      !rows.every((n, row) => Number.isInteger(n) && n >= 0 && n <= ROW_SIZES[row])) {
    throw new Error('Invalid CPU board');
  }
  const code = rows.reduce((total, count, row) => total + count * weights[row], 0);
  if (code === 0) throw new Error('No legal CPU move');
  const moves = winningMoves[code];
  if (moves.length === 0) return randomMove(rows, random);
  return { ...moves[randomInt(0, moves.length - 1, random)] };
}
