import { validGame } from './game.mjs';
import { analyzePosition } from './cpu.mjs';
import { PUZZLES, puzzleByLevel } from './puzzles.mjs';

export const PUZZLE_PROGRESS_KEY = 'nim-puzzle-progress-v1';
export const PUZZLE_GAME_KEY = 'nim-puzzle-game-v1';

function canonicalPuzzle(puzzle) {
  const canonical = puzzleByLevel(puzzle?.level);
  if (!canonical || puzzle.id !== canonical.id || puzzle.rule !== canonical.rule ||
      puzzle.initialTurn !== canonical.initialTurn || !Array.isArray(puzzle.rows) ||
      puzzle.rows.length !== canonical.rows.length ||
      !canonical.rows.every((row, i) => row === puzzle.rows[i])) return null;
  return canonical;
}

function completeHistory(game) {
  return validGame(game) && game.mode === 'one' && game.difficulty === 'hard' &&
    game.initialTurn === 'player1' && game.historyComplete &&
    (game.history.length ? game.history[0].player === 'player1' : game.turn === 'player1');
}

function validPuzzleGame(puzzle, game) {
  return completeHistory(game) && game.rule === puzzle.rule &&
    game.initialRows.length === puzzle.rows.length &&
    puzzle.rows.every((row, i) => row === game.initialRows[i]);
}

export function puzzleMoveQuality(game) {
  if (!completeHistory(game)) throw new Error('Invalid puzzle game.');
  let moves = 0;
  let mistakes = 0;
  for (const move of game.history) {
    if (move.player !== 'player1') continue;
    moves++;
    const analysis = analyzePosition(move.rowsBefore, game.rule);
    if (!analysis.moves.some(option =>
      option.row === move.row && option.count === move.count)) mistakes++;
  }
  return { moves, optimalMoves: moves - mistakes, mistakes };
}

export function isPuzzleCompleted(puzzle, game) {
  const canonical = canonicalPuzzle(puzzle);
  return Boolean(canonical && validPuzzleGame(canonical, game) &&
    game.phase === 'finished' && game.winner === 'player1' &&
    puzzleMoveQuality(game).mistakes === 0);
}

function calculate(results, ignoredGameIds) {
  const records = {};
  const completedLevelIds = [];
  let unlockedLevel = 1;
  for (const result of results) {
    const record = records[result.puzzleId] ??= {
      wins: 0, completionCount: 0, bestMistakes: null, bestMoves: null,
      firstPlayedAt: result.completedAt, lastPlayedAt: result.completedAt,
      firstCompletedAt: null, lastCompletedAt: null, lastResult: null
    };
    record.lastPlayedAt = result.completedAt;
    record.lastResult = {
      id: result.id, winner: result.winner, mistakes: result.mistakes,
      moves: result.moves, completedAt: result.completedAt
    };
    if (result.winner === 'player1') {
      record.wins++;
      if (record.bestMistakes === null || result.mistakes < record.bestMistakes) {
        record.bestMistakes = result.mistakes;
      }
    }
    if (result.winner === 'player1' && result.mistakes === 0) {
      record.completionCount++;
      record.firstCompletedAt ??= result.completedAt;
      record.lastCompletedAt = result.completedAt;
      if (record.bestMoves === null || result.moves < record.bestMoves) record.bestMoves = result.moves;
      if (!completedLevelIds.includes(result.puzzleId)) completedLevelIds.push(result.puzzleId);
      if (result.level === unlockedLevel) {
        unlockedLevel = Math.min(unlockedLevel + 1, PUZZLES.length);
      }
    }
  }
  return {
    version: 1, unlockedLevel, completedLevelIds,
    completedLevelCount: completedLevelIds.length, records, results, ignoredGameIds
  };
}

export function emptyPuzzleProgress() {
  return calculate([], []);
}

function validateProgress(progress) {
  if (!progress || progress.version !== 1 || !Array.isArray(progress.results) ||
      !Array.isArray(progress.ignoredGameIds) || !progress.records ||
      typeof progress.records !== 'object' || Array.isArray(progress.records)) return false;
  const seen = new Set();
  for (const id of progress.ignoredGameIds) {
    if (typeof id !== 'string' || !id || seen.has(id)) return false;
    seen.add(id);
  }
  let unlockedLevel = 1;
  for (const result of progress.results) {
    const puzzle = puzzleByLevel(result?.level);
    if (!puzzle || result.puzzleId !== puzzle.id || result.level > unlockedLevel ||
        typeof result.id !== 'string' || !result.id || seen.has(result.id) ||
        result.game?.id !== result.id || !validPuzzleGame(puzzle, result.game) ||
        result.game.phase !== 'finished' || result.winner !== result.game.winner ||
        typeof result.completedAt !== 'string' || !Number.isFinite(Date.parse(result.completedAt))) return false;
    const quality = puzzleMoveQuality(result.game);
    if (result.moves !== quality.moves || result.mistakes !== quality.mistakes) return false;
    seen.add(result.id);
    if (result.winner === 'player1' && result.mistakes === 0 && result.level === unlockedLevel) {
      unlockedLevel = Math.min(unlockedLevel + 1, PUZZLES.length);
    }
  }
  const expected = calculate(progress.results, progress.ignoredGameIds);
  if (progress.unlockedLevel !== expected.unlockedLevel ||
      progress.completedLevelCount !== expected.completedLevelCount ||
      !Array.isArray(progress.completedLevelIds) ||
      progress.completedLevelIds.length !== expected.completedLevelIds.length ||
      !expected.completedLevelIds.every((id, i) => progress.completedLevelIds[i] === id) ||
      Object.keys(progress.records).length !== Object.keys(expected.records).length) return false;
  for (const [id, record] of Object.entries(expected.records)) {
    const stored = progress.records[id];
    if (!Object.hasOwn(progress.records, id) || !stored || stored.wins !== record.wins ||
        stored.completionCount !== record.completionCount || stored.bestMistakes !== record.bestMistakes ||
        stored.bestMoves !== record.bestMoves || stored.firstPlayedAt !== record.firstPlayedAt ||
        stored.lastPlayedAt !== record.lastPlayedAt || stored.firstCompletedAt !== record.firstCompletedAt ||
        stored.lastCompletedAt !== record.lastCompletedAt ||
        !stored.lastResult || Object.keys(record.lastResult).some(key =>
          stored.lastResult[key] !== record.lastResult[key])) return false;
  }
  return true;
}

export function loadPuzzleProgress(storage) {
  const saved = storage.getItem(PUZZLE_PROGRESS_KEY);
  if (saved === null) return emptyPuzzleProgress();
  const progress = JSON.parse(saved);
  if (!validateProgress(progress)) throw new Error('Invalid puzzle progress.');
  return calculate(progress.results, progress.ignoredGameIds);
}

export function recordPuzzleResult(storage, game, puzzle) {
  const canonical = canonicalPuzzle(puzzle);
  if (!canonical || !validPuzzleGame(canonical, game) || game.phase !== 'finished') {
    throw new Error('Invalid puzzle result.');
  }
  const progress = loadPuzzleProgress(storage);
  if (progress.ignoredGameIds.includes(game.id)) return progress;
  const existing = progress.results.find(result => result.id === game.id);
  if (existing) {
    if (existing.puzzleId !== canonical.id) throw new Error('Puzzle game ID already recorded.');
    return progress;
  }
  if (canonical.level > progress.unlockedLevel) throw new Error('Puzzle is locked.');
  const { moves, mistakes } = puzzleMoveQuality(game);
  const result = {
    id: game.id, puzzleId: canonical.id, level: canonical.level,
    winner: game.winner, mistakes, moves, completedAt: new Date().toISOString(), game
  };
  const next = calculate([...progress.results, result], progress.ignoredGameIds);
  storage.setItem(PUZZLE_PROGRESS_KEY, JSON.stringify(next));
  return next;
}

export function loadPuzzleGame(storage) {
  const saved = storage.getItem(PUZZLE_GAME_KEY);
  if (saved === null) return null;
  const snapshot = JSON.parse(saved);
  const puzzle = puzzleByLevel(snapshot?.level);
  const progress = loadPuzzleProgress(storage);
  if (snapshot?.version !== 1 || !puzzle || snapshot.puzzleId !== puzzle.id ||
      !validPuzzleGame(puzzle, snapshot.game) ||
      puzzle.level > progress.unlockedLevel || progress.ignoredGameIds.includes(snapshot.game.id)) {
    throw new Error('Invalid saved puzzle game.');
  }
  return { puzzle, game: snapshot.game };
}

export function savePuzzleGame(storage, puzzle, game) {
  const canonical = canonicalPuzzle(puzzle);
  const progress = loadPuzzleProgress(storage);
  if (!canonical || !validPuzzleGame(canonical, game) ||
      canonical.level > progress.unlockedLevel || progress.ignoredGameIds.includes(game.id)) {
    throw new Error('Invalid puzzle game.');
  }
  storage.setItem(PUZZLE_GAME_KEY, JSON.stringify({
    version: 1, puzzleId: canonical.id, level: canonical.level, game
  }));
  return { puzzle: canonical, game };
}

export function clearPuzzleGame(storage) {
  storage.removeItem(PUZZLE_GAME_KEY);
}

export function resetPuzzleProgress(storage) {
  const current = loadPuzzleProgress(storage);
  const active = loadPuzzleGame(storage);
  const ignoredGameIds = new Set([...current.ignoredGameIds, ...current.results.map(result => result.id)]);
  if (active) ignoredGameIds.add(active.game.id);
  const next = calculate([], [...ignoredGameIds]);
  storage.setItem(PUZZLE_PROGRESS_KEY, JSON.stringify(next));
  clearPuzzleGame(storage);
  return next;
}

export function recoverPuzzleProgress(storage) {
  const rawProgress = storage.getItem(PUZZLE_PROGRESS_KEY);
  const rawGame = storage.getItem(PUZZLE_GAME_KEY);
  const ignoredGameIds = new Set();
  try {
    const progress = JSON.parse(rawProgress);
    if (validateProgress(progress)) {
      for (const id of progress.ignoredGameIds) ignoredGameIds.add(id);
      for (const result of progress.results) ignoredGameIds.add(result.id);
    }
  } catch { /* The damaged progress cannot supply trusted IDs. */ }
  try {
    const snapshot = JSON.parse(rawGame);
    const puzzle = puzzleByLevel(snapshot?.level);
    if (snapshot?.version === 1 && puzzle && snapshot.puzzleId === puzzle.id &&
        validPuzzleGame(puzzle, snapshot.game)) ignoredGameIds.add(snapshot.game.id);
  } catch { /* The damaged game cannot supply a trusted ID. */ }
  const next = calculate([], [...ignoredGameIds]);
  storage.setItem(PUZZLE_PROGRESS_KEY, JSON.stringify(next));
  clearPuzzleGame(storage);
  return next;
}
