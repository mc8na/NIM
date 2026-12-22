export const SCORES_KEY = 'nim-scores-v1';

function zeroTotals() {
  return { one: { player1: 0, cpu: 0 }, two: { player1: 0, player2: 0 } };
}

function calculate(base, legacyGameIds, results) {
  const one = { ...base.one };
  const two = { ...base.two };
  const streaks = {
    one: { current: { player1: 0, cpu: 0 }, longest: { player1: 0, cpu: 0 } },
    two: { current: { player1: 0, player2: 0 }, longest: { player1: 0, player2: 0 } }
  };
  for (const { mode, winner } of results) {
    const totals = mode === 'one' ? one : two;
    const streak = streaks[mode];
    const opponent = Object.keys(totals).find(player => player !== winner);
    totals[winner]++;
    streak.current[winner]++;
    streak.current[opponent] = 0;
    streak.longest[winner] = Math.max(streak.longest[winner], streak.current[winner]);
  }
  const recordedGameIds = [...legacyGameIds, ...results.map(result => result.id)];
  return { version: 2, one, two, lastGameId: recordedGameIds.at(-1) ?? null,
    recordedGameIds, streaks, base, legacyGameIds, results };
}

export function emptyScores(lastGameId = null) {
  return calculate(zeroTotals(), lastGameId === null ? [] : [lastGameId], []);
}

function validCount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function validTotals(totals) {
  return Boolean(totals?.one && totals?.two &&
    validCount(totals.one.player1) && validCount(totals.one.cpu) &&
    validCount(totals.two.player1) && validCount(totals.two.player2));
}

function validAudit(scores) {
  if (!scores || scores.version !== 2 || !validTotals(scores.base) ||
      !Array.isArray(scores.legacyGameIds) || !Array.isArray(scores.results) ||
      !scores.legacyGameIds.every(id => typeof id === 'string' && id.length > 0) ||
      !scores.results.every(result => result && typeof result.id === 'string' && result.id.length > 0 &&
        (result.mode === 'one' ? ['player1', 'cpu'].includes(result.winner) :
          result.mode === 'two' && ['player1', 'player2'].includes(result.winner)))) return false;
  const ids = [...scores.legacyGameIds, ...scores.results.map(result => result.id)];
  return new Set(ids).size === ids.length;
}

export function validScores(scores) {
  if (!validAudit(scores)) return false;
  const expected = calculate(scores.base, scores.legacyGameIds, scores.results);
  return validTotals(scores) && validTotals(scores.streaks && {
    one: scores.streaks.one?.current, two: scores.streaks.two?.current
  }) && validTotals(scores.streaks && {
    one: scores.streaks.one?.longest, two: scores.streaks.two?.longest
  }) && JSON.stringify(scores.one) === JSON.stringify(expected.one) &&
    JSON.stringify(scores.two) === JSON.stringify(expected.two) &&
    JSON.stringify(scores.streaks) === JSON.stringify(expected.streaks) &&
    JSON.stringify(scores.recordedGameIds) === JSON.stringify(expected.recordedGameIds) &&
    scores.lastGameId === expected.lastGameId;
}

export function loadScores(storage) {
  const saved = storage.getItem(SCORES_KEY);
  if (saved === null) return emptyScores();
  let scores;
  try {
    scores = JSON.parse(saved);
  } catch (error) {
    throw new Error('The saved scores are not valid JSON.', { cause: error });
  }
  if (scores?.version === 1) {
    const ids = scores.recordedGameIds ?? (scores.lastGameId === null ? [] : [scores.lastGameId]);
    if (!validTotals(scores) || !Array.isArray(ids) ||
        !(scores.lastGameId === null || typeof scores.lastGameId === 'string')) {
      throw new Error('The saved scores contain invalid data.');
    }
    scores = calculate({ one: scores.one, two: scores.two }, ids, []);
  }
  if (!validScores(scores)) throw new Error('The saved scores contain invalid data.');
  return scores;
}

export function saveScores(storage, scores) {
  if (!validScores(scores)) throw new Error('Cannot save invalid scores.');
  storage.setItem(SCORES_KEY, JSON.stringify(scores));
}

export function recordResult(scores, game) {
  if (game.phase !== 'finished' || !game.winner || scores.recordedGameIds.includes(game.id)) return scores;
  const result = { id: game.id, mode: game.mode, winner: game.winner };
  const next = calculate(scores.base, scores.legacyGameIds, [...scores.results, result]);
  if (!validScores(next)) throw new Error('Cannot record an invalid result.');
  return next;
}

export function undoResult(scores, game) {
  if (game.phase !== 'finished' || !scores.recordedGameIds.includes(game.id)) return scores;
  const result = scores.results.find(entry => entry.id === game.id);
  if (!result || result.mode !== game.mode || result.winner !== game.winner) {
    throw new Error('The recorded result cannot be safely undone.');
  }
  return calculate(scores.base, scores.legacyGameIds, scores.results.filter(entry => entry.id !== game.id));
}

export function recordStoredResult(storage, game) {
  const current = loadScores(storage);
  const next = recordResult(current, game);
  if (next !== current) saveScores(storage, next);
  return next;
}

export function undoStoredResult(storage, game) {
  const current = loadScores(storage);
  const next = undoResult(current, game);
  if (next !== current) saveScores(storage, next);
  return next;
}
