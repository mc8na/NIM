import { ROW_SIZES, validGame } from './game.mjs';

export const STORAGE_KEY = 'nim-game-v1';

function legacyGameId(saved) {
  let hash = 0;
  for (const character of saved) {
    hash = (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0;
  }
  return `legacy-${hash.toString(36)}`;
}

export function loadGame(storage) {
  const saved = storage.getItem(STORAGE_KEY);
  if (saved === null) return null;
  let game;
  try {
    game = JSON.parse(saved);
  } catch (error) {
    throw new Error('The saved game is not valid JSON.', { cause: error });
  }
  if (game && game.version === 1) {
    game = { ...game, version: 2, initialRows: [...ROW_SIZES] };
  }
  if (game && game.version === 2) {
    game = { ...game, version: 3, history: [], historyComplete: false };
  }
  if (game && game.version === 3) {
    game = { ...game, version: 4, learningMode: false };
  }
  if (game && game.version === 4) {
    game = { ...game, version: 5, rule: 'last-loses' };
  }
  if (game && game.version === 5) {
    let initialTurn;
    if (game.history?.length > 0) {
      initialTurn = game.history[0].player;
    } else if (
      game.mode === 'two' || game.historyComplete ||
      game.rows.every((count, index) => count === game.initialRows[index])
    ) {
      initialTurn = game.turn;
    } else {
      initialTurn = null;
    }
    game = {
      ...game,
      version: 6,
      id: legacyGameId(saved),
      initialTurn
    };
  }
  if (!validGame(game)) throw new Error('The saved game contains invalid state.');
  return game;
}

export function saveGame(storage, game) {
  if (!validGame(game)) throw new Error('Cannot save invalid game state.');
  storage.setItem(STORAGE_KEY, JSON.stringify(game));
}

export function clearGame(storage) {
  storage.removeItem(STORAGE_KEY);
}
