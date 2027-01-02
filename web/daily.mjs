import { validGame, validRowSizes } from './game.mjs';

export const DAILY_STATS_KEY = 'nim-daily-challenge-stats-v1';
export const DAILY_ACTIVE_KEY = 'nim-daily-active-v1';
const GAME_PREFIX = 'nim-daily-game-v1:';

function dateNumber(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Invalid daily date.');
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  if (year < 1 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error('Invalid daily date.');
  }
  return date.getTime() / 86400000;
}

export function localDate(date = new Date()) {
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function dayDifference(first, second) {
  return dateNumber(second) - dateNumber(first);
}

export function dailyBoard(date) {
  dateNumber(date);
  let hash = 2166136261;
  for (const character of date) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619) >>> 0;
  const count = 3 + hash % 4;
  return Array.from({ length: count }, () => {
    hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0;
    return 1 + hash % 12;
  });
}

function validDailyGame(date, game) {
  return validGame(game) && game.id === `daily-${date}` && game.mode === 'one' &&
    game.difficulty === 'hard' && game.initialTurn === 'player1' && !game.learningMode && game.historyComplete;
}

export function loadDailyGame(storage, date) {
  dateNumber(date);
  const saved = storage.getItem(GAME_PREFIX + date);
  if (saved === null) return null;
  const record = JSON.parse(saved);
  if (record?.version !== 1 || record.date !== date || !validDailyGame(date, record.game)) {
    throw new Error('Invalid daily game.');
  }
  return record.game;
}

export function saveDailyGame(storage, date, game) {
  dateNumber(date);
  if (!validDailyGame(date, game)) throw new Error('Invalid daily game.');
  const current = loadDailyGame(storage, date);
  if (current?.phase === 'finished') return current;
  storage.setItem(GAME_PREFIX + date, JSON.stringify({ version: 1, date, game }));
  return game;
}

function calculate(results, ignored = []) {
  let currentStreak = 0;
  let longestStreak = 0;
  let wins = 0;
  let losses = 0;
  let lastPlayedDate = null;
  for (const date of Object.keys(results).sort()) {
    const result = results[date];
    if (lastPlayedDate && dayDifference(lastPlayedDate, date) !== 1) currentStreak = 0;
    if (result.winner === 'player1') {
      wins++;
      currentStreak++;
      longestStreak = Math.max(longestStreak, currentStreak);
    } else {
      losses++;
      currentStreak = 0;
    }
    lastPlayedDate = date;
  }
  return { version: 1, currentStreak, longestStreak, wins, losses, lastPlayedDate, results, ignored };
}

export function emptyDailyStats() {
  return calculate({});
}

export function loadDailyStats(storage) {
  const saved = storage.getItem(DAILY_STATS_KEY);
  if (saved === null) return emptyDailyStats();
  const stats = JSON.parse(saved);
  if (stats?.version !== 1 || !stats.results || typeof stats.results !== 'object' || Array.isArray(stats.results) ||
      !Array.isArray(stats.ignored) || new Set(stats.ignored).size !== stats.ignored.length) {
    throw new Error('Invalid daily statistics.');
  }
  for (const date of stats.ignored) dateNumber(date);
  for (const [date, result] of Object.entries(stats.results)) {
    dateNumber(date);
    if (!result || result.date !== date || result.id !== `daily-${date}` ||
        !validRowSizes(result.board) || !['last-loses', 'last-wins'].includes(result.rule) ||
        !['player1', 'cpu'].includes(result.winner) ||
        typeof result.completedAt !== 'string' || !Number.isFinite(Date.parse(result.completedAt))) {
      throw new Error('Invalid daily result.');
    }
  }
  if (stats.ignored.some(date => Object.hasOwn(stats.results, date))) throw new Error('Invalid daily statistics.');
  const calculated = calculate(stats.results, stats.ignored);
  for (const key of ['currentStreak', 'longestStreak', 'wins', 'losses', 'lastPlayedDate']) {
    if (stats[key] !== calculated[key]) throw new Error('Invalid daily statistics.');
  }
  return calculated;
}

export function dailyStatsAt(stats, today) {
  dateNumber(today);
  return stats.lastPlayedDate && dayDifference(stats.lastPlayedDate, today) > 1
    ? { ...stats, currentStreak: 0 } : stats;
}

export function dailyStreakForDate(stats, date) {
  dateNumber(date);
  return calculate(Object.fromEntries(
    Object.entries(stats.results).filter(([day]) => day <= date)
  )).currentStreak;
}

export function recordDailyResult(storage, date, game, completedAt = new Date().toISOString()) {
  dateNumber(date);
  if (!validDailyGame(date, game) || game.phase !== 'finished' ||
      typeof completedAt !== 'string' || !Number.isFinite(Date.parse(completedAt))) {
    throw new Error('Invalid daily result.');
  }
  const stats = loadDailyStats(storage);
  if (Object.hasOwn(stats.results, date) || stats.ignored.includes(date)) return stats;
  const result = { id: game.id, date, board: [...game.initialRows], rule: game.rule, winner: game.winner, completedAt };
  const next = calculate({ ...stats.results, [date]: result }, stats.ignored);
  storage.setItem(DAILY_STATS_KEY, JSON.stringify(next));
  return next;
}

export function resetDailyStats(storage) {
  const stats = loadDailyStats(storage);
  const next = calculate({}, [...stats.ignored, ...Object.keys(stats.results)]);
  storage.setItem(DAILY_STATS_KEY, JSON.stringify(next));
  return next;
}
