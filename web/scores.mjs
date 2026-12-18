export const SCORES_KEY = 'nim-scores-v1';

export function emptyScores(lastGameId = null) {
  return {
    version: 1,
    one: { player1: 0, cpu: 0 },
    two: { player1: 0, player2: 0 },
    lastGameId
  };
}

function validScoreCount(value) {
  return Number.isInteger(value) && value >= 0;
}

export function validScores(scores) {
  return Boolean(scores && typeof scores === 'object' && scores.version === 1 &&
    scores.one && validScoreCount(scores.one.player1) && validScoreCount(scores.one.cpu) &&
    scores.two && validScoreCount(scores.two.player1) && validScoreCount(scores.two.player2) &&
    (scores.lastGameId === null || typeof scores.lastGameId === 'string'));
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
  if (!validScores(scores)) throw new Error('The saved scores contain invalid data.');
  return scores;
}

export function saveScores(storage, scores) {
  if (!validScores(scores)) throw new Error('Cannot save invalid scores.');
  storage.setItem(SCORES_KEY, JSON.stringify(scores));
}

export function recordResult(scores, game) {
  if (game.phase !== 'finished' || !game.winner || scores.lastGameId === game.id) return scores;
  const next = {
    ...scores,
    one: { ...scores.one },
    two: { ...scores.two },
    lastGameId: game.id
  };
  if (game.mode === 'one') next.one[game.winner === 'player1' ? 'player1' : 'cpu']++;
  else next.two[game.winner]++;
  return next;
}

export function undoResult(scores, game) {
  if (game.phase !== 'finished' || scores.lastGameId !== game.id) return scores;
  const next = {
    ...scores,
    one: { ...scores.one },
    two: { ...scores.two },
    lastGameId: null
  };
  if (game.mode === 'one') {
    const key = game.winner === 'player1' ? 'player1' : 'cpu';
    next.one[key] = Math.max(0, next.one[key] - 1);
  } else {
    next.two[game.winner] = Math.max(0, next.two[game.winner] - 1);
  }
  return next;
}
