export const ROW_SIZES = [1, 3, 5, 7];

export function newGame(mode, difficulty = null, first = 'player1') {
  if (!['one', 'two'].includes(mode) ||
      (mode === 'one' && !['easy', 'hard'].includes(difficulty)) ||
      (mode === 'two' && difficulty !== null) ||
      !['player1', 'cpu'].includes(first) ||
      (mode === 'two' && first !== 'player1')) {
    throw new Error('Invalid game settings');
  }
  return {
    version: 1, mode, difficulty, rows: [...ROW_SIZES],
    turn: first, selectedRow: null, selectedCount: 0,
    phase: 'playing', winner: null
  };
}

export function validGame(game) {
  if (!game || typeof game !== 'object' || game.version !== 1 ||
      !['one', 'two'].includes(game.mode) ||
      (game.mode === 'one' ? !['easy', 'hard'].includes(game.difficulty) : game.difficulty !== null) ||
      !Array.isArray(game.rows) || game.rows.length !== 4 ||
      !game.rows.every((n, i) => Number.isInteger(n) && n >= 0 && n <= ROW_SIZES[i]) ||
      !['playing', 'finished'].includes(game.phase) ||
      !['player1', game.mode === 'one' ? 'cpu' : 'player2'].includes(game.turn) ||
      !Number.isInteger(game.selectedCount)) return false;

  const remaining = game.rows.reduce((sum, n) => sum + n, 0);
  if (game.phase === 'finished') {
    const expectedWinner = game.turn === 'player1'
      ? (game.mode === 'one' ? 'cpu' : 'player2') : 'player1';
    return remaining === 0 && game.selectedRow === null &&
      game.selectedCount === 0 && game.winner === expectedWinner;
  }
  if (remaining === 0 || game.winner !== null) return false;
  if (game.selectedCount === 0) return game.selectedRow === null;
  return game.turn !== 'cpu' && Number.isInteger(game.selectedRow) &&
    game.selectedRow >= 0 && game.selectedRow < 4 &&
    game.selectedCount > 0 && game.selectedCount <= game.rows[game.selectedRow];
}

export function selectStick(game, row, index) {
  if (game.phase !== 'playing' || game.turn === 'cpu' ||
      !Number.isInteger(row) || row < 0 || row >= 4 ||
      !Number.isInteger(index) || index < 0 || index >= game.rows[row]) return game;
  const count = game.selectedCount;
  if (count && game.selectedRow !== row) return game;
  const boundary = game.rows[row] - count;
  if (index === boundary - 1) {
    return { ...game, selectedRow: row, selectedCount: count + 1 };
  }
  if (count && index === boundary) {
    return { ...game, selectedRow: count === 1 ? null : row, selectedCount: count - 1 };
  }
  return game;
}

export function applyMove(game, row, count) {
  if (game.phase !== 'playing' || !Number.isInteger(row) || row < 0 || row >= 4 ||
      !Number.isInteger(count) || count < 1 || count > game.rows[row]) {
    throw new Error('Invalid move');
  }
  const rows = [...game.rows];
  rows[row] -= count;
  const next = game.turn === 'player1' ? (game.mode === 'one' ? 'cpu' : 'player2') : 'player1';
  const finished = rows.every(n => n === 0);
  return {
    ...game, rows, selectedRow: null, selectedCount: 0,
    phase: finished ? 'finished' : 'playing',
    winner: finished ? next : null, turn: finished ? game.turn : next
  };
}

export function confirmSelection(game) {
  if (game.turn === 'cpu' || game.selectedCount === 0) return game;
  return applyMove(game, game.selectedRow, game.selectedCount);
}
