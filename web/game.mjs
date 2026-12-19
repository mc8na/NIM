export const BOARD_PRESETS = Object.freeze({
  classic: Object.freeze([1, 3, 5, 7]),
  short: Object.freeze([1, 3, 5])
});
export const ROW_SIZES = BOARD_PRESETS.classic;
export const MAX_ROWS = 8;
export const MAX_STICKS = 12;

function newGameId() {
  return globalThis.crypto?.randomUUID?.() ??
    `game-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function validRowSizes(rows) {
  return Array.isArray(rows) && rows.length >= 1 && rows.length <= MAX_ROWS &&
    Array.from(rows).every(n => Number.isInteger(n) && n >= 1 && n <= MAX_STICKS);
}

export function boardPresetForRows(rows) {
  if (!validRowSizes(rows)) return 'custom';
  const match = Object.entries(BOARD_PRESETS).find(([, sizes]) =>
    sizes.length === rows.length && sizes.every((size, index) => size === rows[index]));
  return match?.[0] ?? 'custom';
}

export function newGame(
  mode, difficulty = null, first = 'player1', rowSizes = ROW_SIZES,
  learningMode = false, rule = 'last-loses'
) {
  if (!['one', 'two'].includes(mode) ||
      (mode === 'one' && !['easy', 'medium', 'hard'].includes(difficulty)) ||
      (mode === 'two' && difficulty !== null) ||
      !['player1', 'cpu'].includes(first) ||
      (mode === 'two' && first !== 'player1') || !validRowSizes(rowSizes) ||
      typeof learningMode !== 'boolean' ||
      !['last-loses', 'last-wins'].includes(rule)) {
    throw new Error('Invalid game settings');
  }
  return {
    version: 6, id: newGameId(), mode, difficulty, learningMode, rule,
    initialRows: [...rowSizes], rows: [...rowSizes],
    initialTurn: first, turn: first, selectedRow: null, selectedCount: 0,
    phase: 'playing', winner: null, history: [], historyComplete: true
  };
}

export function validGame(game) {
  if (!game || typeof game !== 'object' || game.version !== 6 ||
      typeof game.id !== 'string' || game.id.length === 0 ||
      !['one', 'two'].includes(game.mode) ||
      (game.mode === 'one' ? !['easy', 'medium', 'hard'].includes(game.difficulty) : game.difficulty !== null) ||
      typeof game.learningMode !== 'boolean' ||
      !['last-loses', 'last-wins'].includes(game.rule) ||
      !validRowSizes(game.initialRows) ||
      !Array.isArray(game.rows) || game.rows.length !== game.initialRows.length ||
      !Array.from(game.rows).every((n, i) => Number.isInteger(n) && n >= 0 && n <= game.initialRows[i]) ||
      !['playing', 'finished'].includes(game.phase) ||
      !(game.initialTurn === null
        ? game.mode === 'one' && !game.historyComplete
        : ['player1', game.mode === 'one' ? 'cpu' : 'player2'].includes(game.initialTurn)) ||
      !['player1', game.mode === 'one' ? 'cpu' : 'player2'].includes(game.turn) ||
      !Array.isArray(game.history) ||
      typeof game.historyComplete !== 'boolean' ||
      !Number.isInteger(game.selectedCount)) return false;

  if (game.history.length > 0 || game.historyComplete) {
    let expectedRows = game.historyComplete ? [...game.initialRows] : null;
    let previousPlayer = null;
    for (const move of game.history) {
      if (expectedRows === null) {
        if (!Array.isArray(move?.rowsBefore)) return false;
        expectedRows = [...move.rowsBefore];
      }
      if (!move || typeof move !== 'object' ||
          !['player1', game.mode === 'one' ? 'cpu' : 'player2'].includes(move.player) ||
          move.player === previousPlayer ||
          !Number.isInteger(move.row) || move.row < 0 || move.row >= expectedRows.length ||
          !Number.isInteger(move.count) || move.count < 1 || move.count > expectedRows[move.row] ||
          !Array.isArray(move.rowsBefore) || move.rowsBefore.length !== expectedRows.length ||
          !move.rowsBefore.every((n, index) =>
            Number.isInteger(n) && n >= 0 && n <= game.initialRows[index]) ||
          !move.rowsBefore.every((n, index) => n === expectedRows[index]) ||
          expectedRows.every(n => n === 0)) return false;
      expectedRows[move.row] -= move.count;
      previousPlayer = move.player;
    }
    if (expectedRows === null || !expectedRows.every((n, index) => n === game.rows[index])) return false;
    if (previousPlayer !== null) {
      const expectedNext = previousPlayer === 'player1'
        ? (game.mode === 'one' ? 'cpu' : 'player2')
        : 'player1';
      if ((game.phase === 'playing' && game.turn !== expectedNext) ||
          (game.phase === 'finished' && game.turn !== previousPlayer)) return false;
    }
  }

  const remaining = game.rows.reduce((sum, n) => sum + n, 0);
  if (game.phase === 'finished') {
    const otherPlayer = game.turn === 'player1'
      ? (game.mode === 'one' ? 'cpu' : 'player2') : 'player1';
    const expectedWinner = game.rule === 'last-wins' ? game.turn : otherPlayer;
    return remaining === 0 && game.selectedRow === null &&
      game.selectedCount === 0 && game.winner === expectedWinner;
  }
  if (remaining === 0 || game.winner !== null) return false;
  if (game.selectedCount === 0) return game.selectedRow === null;
  return game.turn !== 'cpu' && Number.isInteger(game.selectedRow) &&
    game.selectedRow >= 0 && game.selectedRow < game.rows.length &&
    game.selectedCount > 0 && game.selectedCount <= game.rows[game.selectedRow];
}

export function selectStick(game, row, index) {
  if (game.phase !== 'playing' || game.turn === 'cpu' ||
      !Number.isInteger(row) || row < 0 || row >= game.rows.length ||
      !Number.isInteger(index) || index < 0 || index >= game.rows[row]) return game;
  const count = game.selectedCount;
  if (!count) {
    return { ...game, selectedRow: row, selectedCount: game.rows[row] - index };
  }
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

export function clearSelection(game) {
  if (game.phase !== 'playing' || game.turn === 'cpu' || game.selectedCount === 0) return game;
  return { ...game, selectedRow: null, selectedCount: 0 };
}

export function applyMove(game, row, count) {
  if (game.phase !== 'playing' || !Number.isInteger(row) || row < 0 || row >= game.rows.length ||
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
    winner: finished ? (game.rule === 'last-wins' ? game.turn : next) : null,
    turn: finished ? game.turn : next,
    history: [...game.history, {
      player: game.turn,
      row,
      count,
      rowsBefore: [...game.rows]
    }]
  };
}

export function confirmSelection(game) {
  if (game.turn === 'cpu' || game.selectedCount === 0) return game;
  return applyMove(game, game.selectedRow, game.selectedCount);
}

export function undoMoves(game, count = 1) {
  if (count === 0) return game;
  if (!Number.isInteger(count) || count < 1 || count > game.history.length) {
    throw new Error('Invalid undo count');
  }
  const firstRemoved = game.history.length - count;
  const move = game.history[firstRemoved];
  return {
    ...game,
    rows: [...move.rowsBefore],
    turn: move.player,
    selectedRow: null,
    selectedCount: 0,
    phase: 'playing',
    winner: null,
    history: game.history.slice(0, firstRemoved)
  };
}
