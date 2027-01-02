import {
  BOARD_PRESETS, ROW_SIZES, MAX_ROWS, MAX_STICKS, boardPresetForRows,
  newGame, selectStick, clearSelection, confirmSelection, applyMove, undoMoves
} from './game.mjs';
import { randomMove, mediumMove, hardMove, getHint, analyzePosition } from './cpu.mjs';
import { PUZZLES, puzzleByLevel } from './puzzles.mjs';
import {
  loadPuzzleProgress, emptyPuzzleProgress, recordPuzzleResult, loadPuzzleGame,
  savePuzzleGame, resetPuzzleProgress, recoverPuzzleProgress, isPuzzleCompleted, puzzleMoveQuality
} from './puzzle-storage.mjs';
import { loadGame, saveGame, clearGame } from './storage.mjs';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from './settings.mjs';
import {
  SCORES_KEY, emptyScores, loadScores, saveScores, recordStoredResult, undoResult
} from './scores.mjs';
import { applyStaticTranslations, normalizeLocale, t } from './i18n.mjs';
import { publicAppUrl, appSharePayload, dailySharePayload, shareText } from './share.mjs';
import {
  DAILY_STATS_KEY, DAILY_ACTIVE_KEY, dailyBoard, localDate, loadDailyGame, saveDailyGame,
  emptyDailyStats, loadDailyStats, dailyStatsAt, recordDailyResult, resetDailyStats
} from './daily.mjs';

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('./sw.js').catch(error => console.error('Offline support unavailable:', error));
}

const screens = ['menu', 'instructions', 'settings', 'board-settings', 'board-screen', 'result', 'puzzle-browser'];
const PUZZLE_ACTIVE_KEY = 'nim-puzzle-active-v1';
const PUZZLE_GAME_KEY = 'nim-puzzle-game-v1';
const PUZZLE_PROGRESS_KEY = 'nim-puzzle-progress-v1';
const board = document.querySelector('#board');
const boardForm = document.querySelector('#board-form');
const presetInputs = [...document.querySelectorAll('input[name="board-preset"]')];
const ruleInputs = [...document.querySelectorAll('input[name="game-rule"]')];
const customBoardSettings = document.querySelector('#custom-board-settings');
const rowCount = document.querySelector('#row-count');
const rowSettings = document.querySelector('#row-settings');
const onePlayerSettings = document.querySelector('#one-player-settings');
const confirm = document.querySelector('#confirm');
const clearSelectionButton = document.querySelector('#clear-selection');
const gameTools = document.querySelector('#game-tools');
const moveHistory = document.querySelector('#move-history');
const undoButton = document.querySelector('#undo');
const hintButton = document.querySelector('#hint');
const hintOutput = document.querySelector('#hint-output');
const onePlayerScore = document.querySelector('#score-one');
const twoPlayerScore = document.querySelector('#score-two');
const resultScore = document.querySelector('#result-score');
const resultMode = document.querySelector('#result-mode');
const warning = document.querySelector('#storage-warning');
const storageMessage = document.querySelector('#storage-message');
const feedback = document.querySelector('#game-feedback');
const menuFeedback = document.querySelector('#menu-feedback');
const resultFeedback = document.querySelector('#result-feedback');
const setupFeedback = document.querySelector('#setup-feedback');
const installButton = document.querySelector('#install-app');
const settingsInputs = [...document.querySelectorAll('#settings input')];
const settingsFeedback = document.querySelector('#settings-feedback');
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
let settings;
try {
  settings = loadSettings(window.localStorage);
} catch {
  settings = { ...DEFAULT_SETTINGS };
}
function applySettings() {
  document.documentElement.dataset.theme = settings.theme;
  document.documentElement.dataset.motion = 'system';
  settings.locale = normalizeLocale(settings.locale);
  applyStaticTranslations(settings.locale);
  if (window.matchMedia('(display-mode: standalone)').matches || installButton.disabled) {
    installButton.textContent = t(settings.locale, 'appInstalled');
  } else {
    installButton.textContent = t(settings.locale, 'downloadApp');
  }
  for (const input of settingsInputs) input.checked = settings[input.name] === input.value;
}
function reducedMotion() {
  return motionPreference.matches;
}
applySettings();
let screen = 'menu';
let renderedScreen = null;
let game = null;
let setupMode = null;
let difficulty = null;
let rowSizes = [...ROW_SIZES];
let boardPreset = 'classic';
let rule = 'last-loses';
let scores = emptyScores();
let cpuTimers = [];
let cpuPreview = null;
let installPrompt = null;
let scoreBusy = false;
let creditedGameId = null;
let dailyDate = null;
let dailyStats = emptyDailyStats();
let todayGame = null;
let dailyTransient = false;
let dailyMenuDate = null;
let dailySnapshot = null;
let puzzle = null;
let puzzleProgress = emptyPuzzleProgress();
let puzzleSaved = null;
let puzzleSnapshot = JSON.stringify(null);
let puzzleProgressSnapshot = JSON.stringify(puzzleProgress);
let puzzleFeedback = '';
let puzzleRefreshPending = false;
let puzzleRecoverySnapshot = null;
let puzzleCpuRetry = false;

function refreshPuzzles() {
  const progress = loadPuzzleProgress(window.localStorage);
  const saved = loadPuzzleGame(window.localStorage);
  puzzleProgress = progress;
  puzzleSaved = saved;
  puzzleSnapshot = JSON.stringify(puzzleSaved);
  puzzleProgressSnapshot = JSON.stringify(puzzleProgress);
  puzzleRecoverySnapshot = null;
}

function puzzleStorageSnapshot() {
  return [PUZZLE_PROGRESS_KEY, PUZZLE_GAME_KEY, PUZZLE_ACTIVE_KEY]
    .map(key => window.localStorage.getItem(key));
}

function enterPuzzleRecovery() {
  puzzleRecoverySnapshot = puzzleStorageSnapshot();
  puzzleProgress = emptyPuzzleProgress();
  puzzleSaved = null;
  screen = 'puzzle-browser';
  render();
}

function adoptPuzzle(saved) {
  cancelCpu();
  puzzleCpuRetry = false;
  puzzleSaved = saved;
  puzzleSnapshot = JSON.stringify(saved);
  hintOutput.textContent = '';
  puzzleFeedback = '';
  if (!saved) {
    puzzle = null;
    game = null;
    screen = 'puzzle-browser';
  } else {
    ({ puzzle, game } = saved);
    buildBoard(game.initialRows);
    screen = game.phase === 'finished' ? 'result' : 'board-screen';
  }
}

function renderPuzzles() {
  const container = document.querySelector('#puzzle-levels');
  const focusedLevel = container.contains(document.activeElement)
    ? document.activeElement.dataset.level : null;
  container.replaceChildren();
  for (const entry of PUZZLES) {
    const card = document.createElement('article');
    card.className = 'puzzle-card';
    const heading = document.createElement('h3');
    heading.textContent = t(settings.locale, 'puzzleLevel', {
      level: entry.level, title: localizedPuzzleField(entry, 'title')
    });
    const description = document.createElement('p');
    description.textContent = `${localizedPuzzleField(entry, 'category')} · ${ruleDescription(entry.rule)} · ${localizedPuzzleField(entry, 'objective')}`;
    const status = document.createElement('p');
    status.textContent = entry.level > puzzleProgress.unlockedLevel
      ? `${t(settings.locale, 'puzzleLocked')}. ${t(settings.locale, 'puzzlePrerequisite', { level: entry.level - 1 })}`
      : t(settings.locale, puzzleProgress.completedLevelIds.includes(entry.id) ? 'puzzleCompleted' : 'puzzleAvailable');
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.action = 'puzzle-start';
    button.dataset.level = entry.level;
    button.disabled = Boolean(puzzleRecoverySnapshot) || entry.level > puzzleProgress.unlockedLevel;
    button.textContent = t(settings.locale, puzzleSaved?.puzzle.id === entry.id &&
      puzzleSaved.game.phase === 'playing' ? 'puzzleContinue' : 'puzzlePlay');
    button.setAttribute('aria-label', `${heading.textContent}: ${button.textContent}${status.textContent ? `, ${status.textContent}` : ''}`);
    card.append(heading, description, status, button);
    container.append(card);
  }
  if (focusedLevel) {
    const button = container.querySelector(`[data-level="${focusedLevel}"]`);
    (button && !button.disabled ? button : document.querySelector('#puzzle-browser'))
      .focus({ preventScroll: true });
  }
}

function localizedPuzzleField(entry, field) {
    const value = entry.translations?.[settings.locale]?.[field] ?? entry[field];
    if (value && typeof value === 'object') return value[settings.locale] ?? value.en;
    return value;
}

function explainPuzzleMove(rows, move, rule) {
    const after = [...rows];
    after[move.row] -= move.count;
    if (!after.some(Boolean)) return t(settings.locale,
      rule === 'last-wins' ? 'puzzleTerminalWin' : 'puzzleTerminalLoss');
    const analysis = analyzePosition(after, rule);
    const parts = [t(settings.locale, 'puzzleAfter', {
      ones: analysis.singleRows, large: analysis.largeRows, xor: analysis.xor,
      position: t(settings.locale, analysis.winning ? 'puzzleOpponentWinning' : 'puzzleOpponentLosing')
    })];
    if (rule === 'last-loses') {
      parts.push(t(settings.locale, analysis.largeRows === 0
        ? analysis.singleRows % 2 ? 'puzzleParityOdd' : 'puzzleParityEven'
        : analysis.largeRows === 1 ? 'puzzleTransition' : 'puzzleXor'));
    } else parts.push(t(settings.locale, 'puzzleHintNormal'));
    return parts.join(' ');
}

function showWarning(message, error) {
  console.error(message, error);
  storageMessage.textContent = message;
  warning.hidden = false;
}

async function save() {
  try {
    if (puzzle) {
      const pending = game;
      const expectedSnapshot = puzzleSnapshot;
      const outcome = await withScoreLock(() => {
        const current = loadPuzzleGame(window.localStorage);
        const active = window.localStorage.getItem(PUZZLE_ACTIVE_KEY);
        if (JSON.stringify(current) !== expectedSnapshot || active !== pending.id) return { current, active, stale: true };
        return { current: savePuzzleGame(window.localStorage, puzzle, pending), stale: false };
      });
      if (outcome.stale) {
        adoptPuzzle(outcome.active === outcome.current?.game.id ? outcome.current : null);
        document.querySelector('#puzzle-browser-feedback').textContent = t(settings.locale, 'puzzleChanged');
        render();
        if (game) scheduleCpu();
        return false;
      }
      puzzleSaved = outcome.current;
      puzzleSnapshot = JSON.stringify(outcome.current);
    } else if (dailyDate) {
      const pending = game;
      const saved = await withScoreLock(() => {
        const current = loadDailyGame(window.localStorage, dailyDate);
        if (JSON.stringify(current) !== dailySnapshot) return current;
        return saveDailyGame(window.localStorage, dailyDate, pending);
      });
      if (!saved) throw new Error('The daily game is unavailable.');
      dailySnapshot = JSON.stringify(saved);
      if (saved !== pending) {
        cancelCpu();
        game = saved;
        hintOutput.textContent = '';
        screen = game.phase === 'finished' ? 'result' : 'board-screen';
        await recordFinishedResult();
        render();
        scheduleCpu();
        return false;
      }
    } else saveGame(window.localStorage, game);
  } catch (error) {
    showWarning(t(settings.locale, puzzle ? 'puzzleError' : dailyDate ? 'dailyStorageError' : 'gameSavedError'), error);
    if (puzzle) {
      try {
        adoptPuzzle(loadPuzzleGame(window.localStorage));
        puzzleCpuRetry = Boolean(game && game.phase === 'playing' && game.turn === 'cpu');
      } catch { cancelCpu(); }
      render();
      return false;
    }
  }
  if (dailyDate === localDate()) todayGame = game;
  return true;
}

function refreshDaily() {
  const today = localDate();
  if (dailyMenuDate !== today) {
    todayGame = null;
    dailyTransient = false;
    dailyMenuDate = today;
  }
  try {
    dailyStats = loadDailyStats(window.localStorage);
    todayGame = loadDailyGame(window.localStorage, today);
  } catch (error) {
    showWarning(t(settings.locale, 'dailyStorageError'), error);
  }
}

function clearSaved() {
  try {
    clearGame(window.localStorage);
  } catch (error) {
    showWarning(t(settings.locale, 'gameClearedError'), error);
  }
}

function cancelCpu() {
  for (const timer of cpuTimers) window.clearTimeout(timer);
  cpuTimers = [];
  cpuPreview = null;
}

function playerName(player) {
  return player === 'cpu' ? t(settings.locale, 'cpu') : player === 'player1'
    ? (game?.mode === 'one' ? t(settings.locale, 'you') : t(settings.locale, 'player1'))
    : t(settings.locale, 'player2');
}

function winnerMessage() {
  if (dailyDate && game.winner === 'cpu') return t(settings.locale, 'dailyLoss');
  return game.mode === 'one' && game.winner === 'player1'
    ? t(settings.locale, 'youWin')
    : t(settings.locale, 'playerWins', { player: playerName(game.winner) });
}

function selectionStatus() {
  const count = cpuPreview?.count ?? game.selectedCount;
  const row = cpuPreview?.row ?? game.selectedRow;
  if (count === 0) return '';
  if (game.turn === 'cpu') {
    return t(settings.locale, cpuPreview.ending ? 'removing' : 'selecting', {
      count, row: row + 1
    });
  }
  return t(settings.locale, 'selection', { count, row: row + 1 });
}

function boardDescription(preset, sizes) {
  const label = preset === 'custom'
    ? t(settings.locale, 'custom')
    : t(settings.locale, preset);
  return `${label} (${sizes.join(', ')})`;
}

function ruleDescription(value) {
  return t(settings.locale, value === 'last-wins' ? 'lastWins' : 'lastLoses');
}

function renderScores() {
  const statisticsText = (mode, first, firstKey, second, secondKey) => {
    const streak = scores.streaks[mode];
    const current = streak.current[firstKey] > 0
      ? `${first} - ${streak.current[firstKey]}`
      : streak.current[secondKey] > 0
        ? `${second} - ${streak.current[secondKey]}`
        : t(settings.locale, 'na');
    return t(settings.locale, 'totalWins', {
      first, firstScore: scores[mode][firstKey], second, secondScore: scores[mode][secondKey]
    }) + '\n' +
      t(settings.locale, 'currentStreak', { current }) + '\n' +
      t(settings.locale, 'longestStreak', {
        first, firstScore: streak.longest[firstKey], second, secondScore: streak.longest[secondKey]
      });
  };
  onePlayerScore.textContent = statisticsText(
    'one', t(settings.locale, 'you'), 'player1', t(settings.locale, 'cpu'), 'cpu'
  );
  twoPlayerScore.textContent = statisticsText(
    'two', t(settings.locale, 'player1'), 'player1', t(settings.locale, 'player2'), 'player2'
  );
  const displayed = dailyStatsAt(dailyStats, localDate());
  const dailyText = t(settings.locale, 'dailyStats', {
    wins: displayed.wins, losses: displayed.losses,
    current: displayed.currentStreak, longest: displayed.longestStreak
  });
  document.querySelector('#daily-score').textContent = dailyText;
  document.querySelector('#daily-action').textContent = t(settings.locale,
    todayGame?.phase === 'finished' ? 'dailyView' : todayGame ? 'dailyContinue' : 'dailyPlay',
    { date: localDate() });
  const hasScores = scores.one.player1 > 0 || scores.one.cpu > 0 ||
    scores.two.player1 > 0 || scores.two.player2 > 0;
  document.querySelector('[data-action="reset-scores"]').disabled = !hasScores;
  resultMode.textContent = game
    ? t(settings.locale, dailyDate ? 'dailyChallenge' : game.mode === 'one' ? 'onePlayer' : 'twoPlayer')
    : '';
  resultScore.textContent = dailyDate ? dailyText : game
    ? (game.mode === 'one' ? onePlayerScore.textContent : twoPlayerScore.textContent)
    : '';
}

async function withScoreLock(operation) {
  scoreBusy = true;
  try {
    if (navigator.locks) return await navigator.locks.request('nim-scores', operation);
    const database = await new Promise((resolve, reject) => {
      const request = indexedDB.open('nim-score-lock', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('lock');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const transaction = database.transaction('lock', 'readwrite');
        let result;
        let failure;
        transaction.objectStore('lock').get('score').onsuccess = () => {
          try {
            result = operation();
          } catch (error) {
            failure = error;
            transaction.abort();
          }
        };
        transaction.oncomplete = () => resolve(result);
        transaction.onabort = transaction.onerror = () => reject(failure ?? transaction.error);
      });
    } finally {
      database.close();
    }
  } finally {
    scoreBusy = false;
    if (puzzleRefreshPending) {
      puzzleRefreshPending = false;
      window.setTimeout(() => window.dispatchEvent(new StorageEvent('storage', { key: PUZZLE_GAME_KEY })), 0);
    }
  }
}

async function recordFinishedResult() {
  if (!game || game.phase !== 'finished') return true;
  if (creditedGameId === game.id) return true;
  try {
    const finished = game;
    if (puzzle) {
      const expectedSnapshot = puzzleSnapshot;
      puzzleProgress = await withScoreLock(() => {
        const saved = loadPuzzleGame(window.localStorage);
        if (JSON.stringify(saved) !== expectedSnapshot || saved?.game.id !== finished.id ||
            window.localStorage.getItem(PUZZLE_ACTIVE_KEY) !== finished.id ||
            saved.game.phase !== 'finished') throw new Error('The finished puzzle changed.');
        return recordPuzzleResult(window.localStorage, saved.game, saved.puzzle);
      });
      puzzleProgressSnapshot = JSON.stringify(puzzleProgress);
    } else if (dailyDate) {
      dailyStats = await withScoreLock(() => {
        const saved = loadDailyGame(window.localStorage, dailyDate);
        if (!saved || saved.phase !== 'finished') throw new Error('The finished daily game was not saved.');
        game = saved;
        dailySnapshot = JSON.stringify(saved);
        return recordDailyResult(window.localStorage, dailyDate, game);
      });
      todayGame = dailyDate === localDate() ? game : todayGame;
    } else {
      scores = await withScoreLock(() => recordStoredResult(window.localStorage, finished));
    }
    creditedGameId = finished.id;
    return true;
  } catch (error) {
    showWarning(t(settings.locale, puzzle ? 'puzzleError' : dailyDate ? 'dailyStorageError' : 'scoreAddError'), error);
    return false;
  }
}

async function undoFinishedResult(undone) {
  if (!game || game.phase !== 'finished') return true;
  try {
    const finished = game;
    scores = await withScoreLock(() => {
      const current = loadScores(window.localStorage);
      const next = undoResult(current, finished);
      saveGame(window.localStorage, undone);
      try {
        if (next !== current) saveScores(window.localStorage, next);
      } catch (error) {
        saveGame(window.localStorage, finished);
        throw error;
      }
      return next;
    });
    creditedGameId = null;
    return true;
  } catch (error) {
    showWarning(t(settings.locale, 'scoreUndoError'), error);
    return false;
  }
}

function undoMoveCount() {
  if (!game || game.history.length === 0) return 0;
  if (game.mode === 'two') return 1;
  const humanMove = game.history.findLastIndex(move => move.player === 'player1');
  return humanMove < 0 ? 0 : game.history.length - humanMove;
}

function renderMoveHistory() {
  gameTools.hidden = !game || !['board-screen', 'result'].includes(screen);
  moveHistory.replaceChildren();
  const moves = game?.history ?? [];
  if (moves.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty-history';
    empty.textContent = t(settings.locale, 'noMoves');
    moveHistory.append(empty);
  } else {
    for (const move of moves) {
      const item = document.createElement('li');
      item.textContent = t(settings.locale, 'removedMove', {
        player: playerName(move.player), count: move.count, row: move.row + 1
      });
      moveHistory.append(item);
    }
  }
  undoButton.hidden = Boolean((dailyDate || puzzle) && game?.phase === 'finished');
  undoButton.disabled = undoMoveCount() === 0 || Boolean((dailyDate || puzzle) && game?.phase === 'finished');
  ruleInputs.forEach(input => { input.checked = input.value === rule; });
  hintButton.hidden = Boolean(dailyDate) || screen !== 'board-screen';
  document.querySelector('[data-action="quit"]').hidden = screen !== 'board-screen';
  hintButton.disabled = Boolean(dailyDate) || !game || game.phase !== 'playing' ||
    game.turn === 'cpu' || screen !== 'board-screen';
  hintOutput.hidden = Boolean(dailyDate) || hintOutput.textContent === '' || screen !== 'board-screen';
  document.querySelector('[data-action="new"]').hidden = Boolean(dailyDate || puzzle);
  document.querySelector('[data-action="puzzle-retry"]').hidden = !puzzle;
  document.querySelector('[data-action="puzzle-levels"]').hidden = !puzzle;
  document.querySelector('[data-action="puzzle-next"]').hidden = !puzzle ||
    game?.phase !== 'finished' || !isPuzzleCompleted(puzzle, game) ||
    puzzle.level >= PUZZLES.length || puzzleProgress.unlockedLevel <= puzzle.level;
  document.querySelector('#result-statistics').hidden = Boolean(puzzle);
  const puzzleResult = document.querySelector('#puzzle-result');
  puzzleResult.hidden = !puzzle || game?.phase !== 'finished';
  puzzleResult.textContent = puzzle && game?.phase === 'finished'
    ? t(settings.locale, 'puzzleQuality', puzzleMoveQuality(game)) +
      (puzzleProgress.completedLevelCount === PUZZLES.length
        ? ` ${t(settings.locale, 'puzzleAllCompleted', { completed: PUZZLES.length, total: PUZZLES.length })}` : '') : '';
  document.querySelector('#puzzle-label').textContent = puzzle
    ? t(settings.locale, 'puzzleLevel', { level: puzzle.level, title: localizedPuzzleField(puzzle, 'title') }) : '';
  const objective = document.querySelector('#puzzle-objective');
  objective.hidden = !puzzle;
  objective.textContent = puzzle ? localizedPuzzleField(puzzle, 'objective') : '';
  const resultLabel = document.querySelector('#puzzle-result-label');
  const resultObjective = document.querySelector('#puzzle-result-objective');
  resultLabel.hidden = resultObjective.hidden = !puzzle;
  resultLabel.textContent = document.querySelector('#puzzle-label').textContent;
  resultObjective.textContent = puzzle
    ? `${localizedPuzzleField(puzzle, 'category')} · ${objective.textContent} ${localizedPuzzleField(puzzle, 'hintIntro')}` : '';
  const moveFeedback = document.querySelector('#puzzle-move-feedback');
  moveFeedback.hidden = !puzzle || !puzzleFeedback;
  moveFeedback.textContent = puzzleFeedback ? t(settings.locale, puzzleFeedback) : '';
  document.querySelector('[data-action="puzzle-cpu-retry"]').hidden = !puzzleCpuRetry ||
    !puzzle || screen !== 'board-screen' || game?.turn !== 'cpu';
  let hasDailyResult = false;
  if (dailyDate && game?.phase === 'finished') {
    try {
      hasDailyResult = Boolean(loadDailyStats(window.localStorage).results[dailyDate] &&
        loadDailyGame(window.localStorage, dailyDate)?.phase === 'finished');
    } catch {
      hasDailyResult = false;
    }
  }
  document.querySelector('[data-action="share-result"]').hidden = !hasDailyResult;
  document.querySelector('#result').setAttribute('aria-describedby', dailyDate ? 'winner result-score' : 'winner');
  document.querySelector('#daily-label').textContent = dailyDate
    ? t(settings.locale, 'dailyProgress', { date: dailyDate }) : '';
  document.querySelector('#game-rule-label').textContent = game
    ? `${t(settings.locale, 'rule')}: ${ruleDescription(game.rule)}`
    : '';
  document.querySelector('#result-rule-label').textContent = game
    ? `${t(settings.locale, 'rule')}: ${ruleDescription(game.rule)}`
    : '';
}

async function share(payload, section, status) {
  const fallback = section.querySelector('[data-share-fallback]');
  fallback.hidden = true;
  status.textContent = '';
  if (!payload) {
    status.textContent = t(settings.locale, 'shareUnavailable');
    return;
  }
  try {
    if (typeof navigator.share === 'function' &&
        (typeof navigator.canShare !== 'function' || navigator.canShare(payload))) {
      await navigator.share(payload);
      status.textContent = t(settings.locale, 'shareSuccess');
      return;
    }
  } catch (error) {
    if (error?.name === 'AbortError') return;
  }
  const text = shareText(payload);
  try {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      status.textContent = t(settings.locale, 'shareCopied');
      return;
    }
  } catch {
    // The text remains available for manual selection when clipboard access is denied.
  }
  fallback.querySelector('textarea').value = text;
  fallback.hidden = false;
  status.textContent = t(settings.locale, 'shareManual');
}

function setBoardPreset(preset, sizes = rowSizes) {
  const custom = preset === 'custom';
  presetInputs.forEach(input => { input.checked = input.value === preset; });
  customBoardSettings.hidden = !custom;
  rowCount.disabled = !custom;
  for (const input of rowSettings.querySelectorAll('input')) input.disabled = !custom;
  rowCount.value = sizes.length;
  showRowSettings(sizes);
  for (const input of rowSettings.querySelectorAll('input')) input.disabled = !custom;
}

function scheduleCpu() {
  cancelCpu();
  puzzleCpuRetry = false;
  if (screen !== 'board-screen' || game.phase !== 'playing' || game.turn !== 'cpu') return;
  const move = game.difficulty === 'easy'
    ? randomMove(game.rows)
    : game.difficulty === 'medium'
      ? mediumMove(game.rows, Math.random, game.rule)
      : hardMove(game.rows, Math.random, game.rule);
  cpuPreview = { row: move.row, count: 0, ending: false };
  for (let count = 1; count <= move.count; count++) {
    cpuTimers.push(window.setTimeout(() => {
      if (reducedMotion()) return;
      cpuPreview.count = count;
      render();
      const stick = board.querySelector(`button[data-row="${move.row}"][data-index="${game.rows[move.row] - count}"]`);
      const boardBounds = board.getBoundingClientRect();
      const stickBounds = stick.getBoundingClientRect();
      const labelWidth = stick.closest('.row').querySelector('.row-label').offsetWidth;
      if (stickBounds.right > boardBounds.right) board.scrollLeft += stickBounds.right - boardBounds.right;
      else if (stickBounds.left < boardBounds.left + labelWidth) {
        board.scrollLeft -= boardBounds.left + labelWidth - stickBounds.left;
      }
    }, 400 + (count - 1) * 200));
  }
  const lastSelectionTime = 400 + (move.count - 1) * 200;
  cpuTimers.push(window.setTimeout(async () => {
    cancelCpu();
    hintOutput.textContent = '';
    game = applyMove(game, move.row, move.count);
    if (!await save()) return;
    screen = game.phase === 'finished' ? 'result' : 'board-screen';
    await recordFinishedResult();
    render();
  }, lastSelectionTime + 1100));
  cpuTimers.push(window.setTimeout(() => {
    cpuPreview.ending = true;
    render();
  }, lastSelectionTime + 700));
}

function render() {
  if (dailyMenuDate !== localDate()) refreshDaily();
  for (const id of screens) document.getElementById(id).hidden = id !== screen;
  renderScores();
  const completed = puzzleProgress.completedLevelCount;
  document.querySelector('#puzzle-menu-summary').textContent = t(settings.locale,
    completed === PUZZLES.length ? 'puzzleAllCompleted' : 'puzzleSummary',
    { completed, total: PUZZLES.length, next: puzzleProgress.unlockedLevel });
  document.querySelector('#puzzle-browser-summary').textContent = document.querySelector('#puzzle-menu-summary').textContent;
  if (screen === 'puzzle-browser') renderPuzzles();
  onePlayerSettings.hidden = setupMode !== 'one';
  boardForm.querySelector('input[name="first-player"]').required = setupMode === 'one';
  renderMoveHistory();
  if (renderedScreen !== null && renderedScreen !== screen) {
    document.getElementById(screen).focus({ preventScroll: true });
  }
  renderedScreen = screen;
  feedback.textContent = game?.phase === 'playing' ? selectionStatus() : '';
  if (!game) return;
  document.querySelector('#turn').textContent = game.mode === 'one'
    ? t(settings.locale, game.turn === 'player1' ? 'yourTurn' : 'cpuTurn')
    : playerName(game.turn);
  document.querySelector('#game-board-label').textContent =
    `${t(settings.locale, 'board')}: ${boardDescription(dailyDate || puzzle ? boardPresetForRows(game.initialRows) : boardPreset, game.initialRows)}`;
  document.querySelector('#winner').textContent = game.winner
    ? puzzle ? t(settings.locale, isPuzzleCompleted(puzzle, game) ? 'puzzleWin'
      : game.winner === 'player1' ? 'puzzleImperfect' : 'puzzleLoss') : winnerMessage() : '';
  for (const [row, element] of [...board.querySelectorAll('.row')].entries()) {
    element.style.setProperty('--remaining', game.rows[row]);
    element.setAttribute('aria-label', t(settings.locale, 'row', { row: row + 1 }));
    const rowLabel = element.querySelector('.row-label');
    if (rowLabel) rowLabel.textContent = t(settings.locale, 'row', { row: row + 1 });
  }
  for (const button of board.querySelectorAll('button')) {
    const row = Number(button.dataset.row);
    const index = Number(button.dataset.index);
    button.setAttribute('aria-label', t(settings.locale, 'rowStick', {
      row: row + 1, stick: index + 1
    }));
    const removed = index >= game.rows[row];
    const selectedRow = cpuPreview?.row ?? game.selectedRow;
    const selectedCount = cpuPreview?.count ?? game.selectedCount;
    const selected = row === selectedRow && index >= game.rows[row] - selectedCount && !removed;
    button.classList.toggle('removed', removed);
    button.classList.toggle('selected', selected);
    button.disabled = selectStick(game, row, index) === game;
    button.setAttribute('aria-pressed', String(selected));
  }
  confirm.disabled = game.selectedCount === 0 || game.turn === 'cpu' || game.phase !== 'playing';
  clearSelectionButton.disabled = confirm.disabled;
}

async function start(mode, first = 'player1') {
  cancelCpu();
  dailyDate = null;
  hintOutput.textContent = '';
  game = newGame(mode, mode === 'one' ? difficulty : null, first, rowSizes, true, rule);
  buildBoard(game.initialRows);
  screen = 'board-screen';
  await save();
  render();
  scheduleCpu();
}

function buildBoard(sizes) {
  board.replaceChildren();
  const columns = Math.max(...sizes);
  board.style.setProperty('--columns', columns);
  for (let row = 0; row < sizes.length; row++) {
    const rowElement = document.createElement('div');
    rowElement.className = 'row';
    rowElement.setAttribute('role', 'group');
    rowElement.setAttribute('aria-label', t(settings.locale, 'row', { row: row + 1 }));
    const rowLabel = document.createElement('span');
    rowLabel.className = 'row-label';
    rowLabel.textContent = t(settings.locale, 'row', { row: row + 1 });
    rowLabel.setAttribute('aria-hidden', 'true');
    rowElement.append(rowLabel);
    rowElement.style.setProperty('--remaining', game.rows[row]);
    const sticks = document.createElement('div');
    sticks.className = 'row-sticks';
    for (let index = 0; index < sizes[row]; index++) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'stick';
      button.dataset.row = row;
      button.dataset.index = index;
      button.style.setProperty('--index', index);
      button.setAttribute('aria-label', t(settings.locale, 'rowStick', {
        row: row + 1, stick: index + 1
      }));
      button.textContent = 'I';
      sticks.append(button);
    }
    rowElement.append(sticks);
    board.append(rowElement);
  }
}

function showRowSettings(sizes) {
  rowSettings.replaceChildren();
  sizes.forEach((size, index) => {
    const label = document.createElement('label');
    label.textContent = t(settings.locale, 'rowSticks', { row: index + 1 });
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '1';
    input.max = String(MAX_STICKS);
    input.step = '1';
    input.required = true;
    input.value = size;
    label.append(input);
    rowSettings.append(label);
  });
}

rowCount.max = String(MAX_ROWS);
rowCount.addEventListener('input', () => {
  if (!rowCount.validity.valid) return;
  const sizes = [...rowSettings.querySelectorAll('input')].map(input => input.value);
  showRowSettings(Array.from({ length: Number(rowCount.value) }, (_, index) => sizes[index] ?? 1));
  for (const input of rowSettings.querySelectorAll('input')) input.disabled = false;
});

for (const input of presetInputs) {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    const preset = input.value;
    const sizes = preset === 'custom' ? rowSizes : BOARD_PRESETS[preset];
    setBoardPreset(preset, sizes);
  });
}

boardForm.addEventListener('submit', event => {
  event.preventDefault();
  const selectedPreset = presetInputs.find(input => input.checked)?.value ?? 'custom';
  boardPreset = selectedPreset;
  rowSizes = selectedPreset === 'custom'
    ? [...rowSettings.querySelectorAll('input')].map(input => Number(input.value))
    : [...BOARD_PRESETS[selectedPreset]];
  if (setupMode === 'one') {
    difficulty = boardForm.elements.namedItem('difficulty').value;
    return start('one', boardForm.elements.namedItem('first-player').value);
  }
  start('two');
});

for (const input of ruleInputs) {
  input.addEventListener('change', () => {
    if (!input.checked || game) return;
    rule = input.value;
    render();
  });
}

for (const input of settingsInputs) {
  input.addEventListener('change', () => {
    if (!input.checked) return;
    const localeChanged = input.name === 'locale' && settings.locale !== input.value;
    settings = { ...settings, [input.name]: input.value };
    applySettings();
    if (localeChanged) {
      menuFeedback.textContent = '';
      setupFeedback.textContent = '';
      hintOutput.textContent = '';
      settingsFeedback.textContent = '';
      if (!warning.hidden) storageMessage.textContent = t(settings.locale, 'storageWarning');
    }
    if (screen === 'board-settings') setBoardPreset(boardPreset, rowSizes);
    render();
    let saved = false;
    try {
      saved = saveSettings(window.localStorage, settings);
    } catch {
      saved = false;
    }
    settingsFeedback.textContent = saved
      ? '' : t(settings.locale, 'settingsSaveError');
  });
}

motionPreference.addEventListener('change', () => {
  if (reducedMotion() && cpuPreview) {
    cpuPreview.count = 0;
    cpuPreview.ending = false;
    render();
  }
});

board.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button || !game || scoreBusy) return;
  const next = selectStick(game, Number(button.dataset.row), Number(button.dataset.index));
  if (next !== game) {
    game = next;
    hintOutput.textContent = '';
    if (!await save()) return;
    render();
  }
});

clearSelectionButton.addEventListener('click', async () => {
  if (!game || scoreBusy) return;
  const next = clearSelection(game);
  if (next === game) return;
  game = next;
  hintOutput.textContent = '';
  if (!await save()) return;
  render();
  document.getElementById('board-screen').focus({ preventScroll: true });
});

confirm.addEventListener('click', async () => {
  if (!game || scoreBusy) return;
  const hadFocus = document.activeElement === confirm;
  const next = confirmSelection(game);
  if (next === game) return;
  if (puzzle) {
    const analysis = analyzePosition(game.rows, game.rule);
    puzzleFeedback = analysis.winning
      ? analysis.moves.some(move => move.row === game.selectedRow && move.count === game.selectedCount)
        ? 'puzzleOptimal' : 'puzzleMistake'
      : 'puzzleNoForced';
  }
  hintOutput.textContent = '';
  game = next;
  if (!await save()) return;
  screen = game.phase === 'finished' ? 'result' : 'board-screen';
  await recordFinishedResult();
  render();
  if (hadFocus && screen === 'board-screen') document.getElementById(screen).focus({ preventScroll: true });
  scheduleCpu();
});

document.addEventListener('click', async event => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (!action || scoreBusy) return;
  if (action === 'select-share') {
    const text = event.target.closest('[data-share-fallback]').querySelector('textarea');
    text.focus();
    text.select();
    return;
  }
  if (action === 'share-app' && screen === 'menu') {
    return share(appSharePayload(settings.locale, publicAppUrl(import.meta.url)),
      document.querySelector('#menu'), menuFeedback);
  }
  if (action === 'share-result' && screen === 'result' && dailyDate && game?.phase === 'finished') {
    let payload = null;
    try {
      payload = dailySharePayload(settings.locale, publicAppUrl(import.meta.url), dailyDate,
        loadDailyGame(window.localStorage, dailyDate), loadDailyStats(window.localStorage));
    } catch {
      payload = null;
    }
    return share(payload, document.querySelector('#result'), resultFeedback);
  }
  if (action === 'undo') {
    if ((dailyDate || puzzle) && game?.phase === 'finished') return;
    const count = undoMoveCount();
    if (count === 0) return;
    const finished = game.phase === 'finished';
    const undone = undoMoves(game, count);
    if (!await undoFinishedResult(undone)) return;
    cancelCpu();
    hintOutput.textContent = '';
    puzzleFeedback = '';
    game = undone;
    if (!finished && !await save()) return;
    screen = 'board-screen';
    render();
    scheduleCpu();
    return;
  }
  if (action === 'hint') {
    if (dailyDate || !game || game.phase !== 'playing' ||
        game.turn === 'cpu' || screen !== 'board-screen') return;
    if (puzzle) {
      const analysis = analyzePosition(game.rows, game.rule);
      const explanation = t(settings.locale, 'puzzleAnalysis', {
        xor: analysis.xor, large: analysis.largeRows, single: analysis.singleRows
      });
      const move = analysis.moves[0];
      let rejected = null;
      for (let row = 0; row < game.rows.length && !rejected; row++) {
        for (let count = 1; count <= game.rows[row]; count++) {
          if (!analysis.moves.some(option => option.row === row && option.count === count)) {
            rejected = { row, count };
            break;
          }
        }
      }
      hintOutput.textContent = [
        localizedPuzzleField(puzzle, 'hintIntro'),
        analysis.winning
          ? t(settings.locale, 'puzzleHintMove', { count: move.count, row: move.row + 1 })
          : t(settings.locale, 'puzzleNoForced'),
        explanation,
        ...game.rows.map((value, row) => t(settings.locale, 'puzzleBinary',
          { row: row + 1, value, binary: value.toString(2) })),
        move ? explainPuzzleMove(game.rows, move, game.rule) : '',
        rejected && move ? t(settings.locale, 'puzzleRejected', { count: rejected.count, row: rejected.row + 1 }) : '',
        rejected && move ? explainPuzzleMove(game.rows, rejected, game.rule) : '',
        game.history.length === 0 ? localizedPuzzleField(puzzle, 'hintDetail') : ''
      ].filter(Boolean).join(' ');
      render();
      return;
    }
    const hint = getHint(game.rows, Math.random, game.rule);
    let explanation;
    if (!hint.winning) explanation = t(settings.locale, 'hintNoForced');
    else if (game.rule === 'last-wins') explanation = t(settings.locale, 'hintNimSum');
    else if (game.rows.filter(count => count > 1).length === 0) {
      explanation = t(settings.locale, 'hintOneRow');
    } else if (game.rows.filter(count => count > 1).length === 1) {
      explanation = t(settings.locale, 'hintLongRow');
    } else {
      explanation = t(settings.locale, 'hintNimSum');
    }
    hintOutput.textContent = t(settings.locale, 'tryHint', {
      count: hint.count, row: hint.row + 1
    }) + ' ' + explanation;
    render();
    return;
  }
  if (action === 'install-app') {
    if (installPrompt) {
      installPrompt.prompt();
      installPrompt.userChoice.finally(() => {
        installPrompt = null;
      });
    } else if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
      menuFeedback.textContent = t(settings.locale, 'safariInstall');
    } else if (window.matchMedia('(display-mode: standalone)').matches) {
      menuFeedback.textContent = t(settings.locale, 'alreadyInstalled');
    } else {
      menuFeedback.textContent = t(settings.locale, 'installInstructions');
    }
    return;
  }
  if (action === 'puzzles') {
    try {
      refreshPuzzles();
      document.querySelector('#puzzle-browser-feedback').textContent = '';
      screen = 'puzzle-browser';
      render();
    } catch (error) {
      showWarning(t(settings.locale, 'puzzleError'), error);
      try {
        enterPuzzleRecovery();
      } catch {
        // Storage is unavailable, rather than a readable damaged save.
      }
    }
    return;
  }
  if (action === 'puzzle-cpu-retry' && puzzleCpuRetry && puzzle && game?.turn === 'cpu') {
    scheduleCpu();
    render();
    return;
  }
  if (action === 'puzzle-menu') {
    screen = 'menu';
    render();
    return;
  }
  if (action === 'reset-puzzles' && screen === 'puzzle-browser') {
    if (!window.confirm(t(settings.locale, 'puzzleResetConfirm'))) return;
    const expectedGame = puzzleSnapshot;
    const expectedProgress = puzzleProgressSnapshot;
    const recoverySnapshot = puzzleRecoverySnapshot;
    try {
      const reset = await withScoreLock(() => {
        if (recoverySnapshot) {
          if (JSON.stringify(puzzleStorageSnapshot()) !== JSON.stringify(recoverySnapshot)) return false;
          recoverPuzzleProgress(window.localStorage);
          window.localStorage.removeItem(PUZZLE_ACTIVE_KEY);
          return true;
        }
        const progress = loadPuzzleProgress(window.localStorage);
        const saved = loadPuzzleGame(window.localStorage);
        if (JSON.stringify(progress) !== expectedProgress ||
            JSON.stringify(saved) !== expectedGame) return false;
        resetPuzzleProgress(window.localStorage);
        window.localStorage.removeItem(PUZZLE_ACTIVE_KEY);
        return true;
      });
      try {
        refreshPuzzles();
      } catch (error) {
        if (reset) throw error;
        puzzleRecoverySnapshot = puzzleStorageSnapshot();
      }
      document.querySelector('#puzzle-browser-feedback').textContent = t(settings.locale,
        reset ? 'puzzleReset' : 'puzzleChanged');
      render();
    } catch (error) {
      showWarning(t(settings.locale, 'puzzleError'), error);
    }
    return;
  }
  if ((action === 'puzzle-start' && screen === 'puzzle-browser') ||
      (['puzzle-retry', 'puzzle-next'].includes(action) && puzzle && screen === 'result')) {
    const level = action === 'puzzle-retry' ? puzzle.level
      : action === 'puzzle-next' ? puzzle.level + 1 : Number(event.target.closest('[data-level]').dataset.level);
    const entry = puzzleByLevel(level);
    if (!entry || level > puzzleProgress.unlockedLevel) return;
    const continuing = action === 'puzzle-start' && puzzleSaved?.puzzle.id === entry.id &&
      puzzleSaved.game.phase === 'playing';
    if (!continuing && puzzleSaved?.game.phase === 'playing' &&
        !window.confirm(t(settings.locale, 'puzzleReplaceConfirm'))) return;
    const expectedGame = puzzleSnapshot;
    const expectedProgress = puzzleProgressSnapshot;
    try {
      const selected = await withScoreLock(() => {
        const progress = loadPuzzleProgress(window.localStorage);
        const current = loadPuzzleGame(window.localStorage);
        if (JSON.stringify(current) !== expectedGame ||
            JSON.stringify(progress) !== expectedProgress || level > progress.unlockedLevel) return null;
        const next = continuing ? current : savePuzzleGame(window.localStorage, entry,
          newGame('one', entry.difficulty, entry.initialTurn, entry.rows, true, entry.rule));
        window.localStorage.setItem(PUZZLE_ACTIVE_KEY, next.game.id);
        return next;
      });
      if (!selected) {
        refreshPuzzles();
        document.querySelector('#puzzle-browser-feedback').textContent = t(settings.locale, 'puzzleChanged');
        screen = 'puzzle-browser';
        puzzle = null;
        game = null;
      } else {
        dailyDate = null;
        creditedGameId = null;
        adoptPuzzle(selected);
      }
      render();
      if (game) scheduleCpu();
    } catch (error) {
      showWarning(t(settings.locale, 'puzzleError'), error);
    }
    return;
  }
  if ((action === 'puzzle-levels' || action === 'quit' || action === 'menu') && puzzle) {
    if (action === 'quit' && !window.confirm(t(settings.locale, 'puzzleQuitConfirm'))) return;
    if (game.phase === 'finished' && !await recordFinishedResult()) return;
    const expectedGame = puzzleSnapshot;
    const expectedId = game.id;
    try {
      const left = await withScoreLock(() => {
        const current = loadPuzzleGame(window.localStorage);
        if (JSON.stringify(current) !== expectedGame ||
            window.localStorage.getItem(PUZZLE_ACTIVE_KEY) !== expectedId) return false;
        window.localStorage.removeItem(PUZZLE_ACTIVE_KEY);
        return true;
      });
      refreshPuzzles();
      if (!left) {
        const active = window.localStorage.getItem(PUZZLE_ACTIVE_KEY);
        adoptPuzzle(active === puzzleSaved?.game.id ? puzzleSaved : null);
        document.querySelector('#puzzle-browser-feedback').textContent = t(settings.locale, 'puzzleChanged');
      } else {
        cancelCpu();
        puzzle = null;
        game = null;
        hintOutput.textContent = '';
        puzzleFeedback = '';
        screen = action === 'menu' ? 'menu' : 'puzzle-browser';
      }
      render();
      if (game) scheduleCpu();
    } catch (error) {
      showWarning(t(settings.locale, 'puzzleError'), error);
    }
    return;
  }
  if (action === 'reset-scores') {
    if (!window.confirm(t(settings.locale, 'resetConfirm'))) return;
    try {
      scores = await withScoreLock(() => {
        loadScores(window.localStorage);
        const next = emptyScores();
        saveScores(window.localStorage, next);
        return next;
      });
      menuFeedback.textContent = t(settings.locale, 'scoresReset');
      render();
    } catch (error) {
      showWarning(t(settings.locale, 'scoresResetError'), error);
    }
    return;
  }
  if (action === 'reset-daily') {
    if (!window.confirm(t(settings.locale, 'resetDailyConfirm'))) return;
    try {
      dailyStats = await withScoreLock(() => resetDailyStats(window.localStorage));
      menuFeedback.textContent = t(settings.locale, 'resetDailyDone');
      render();
    } catch (error) {
      showWarning(t(settings.locale, 'dailyStorageError'), error);
    }
    return;
  }
  if (action === 'daily') {
    const date = localDate();
    let selected;
    try {
      if (dailyTransient && todayGame && date === localDate()) {
        selected = todayGame;
      } else {
        selected = await withScoreLock(() => {
          const stats = loadDailyStats(window.localStorage);
          const saved = loadDailyGame(window.localStorage, date);
          if (saved) return saved;
          if (Object.hasOwn(stats.results, date) || stats.ignored.includes(date)) {
            throw new Error('The completed daily game is unavailable.');
          }
          const created = newGame('one', 'hard', 'player1', dailyBoard(date), false, rule);
          created.id = `daily-${date}`;
          return saveDailyGame(window.localStorage, date, created);
        });
        window.localStorage.setItem(DAILY_ACTIVE_KEY, date);
      }
    } catch (error) {
      showWarning(t(settings.locale, 'dailyStorageError'), error);
      if (!['SecurityError', 'QuotaExceededError'].includes(error?.name)) return;
      dailyTransient = true;
      selected ??= newGame('one', 'hard', 'player1', dailyBoard(date), false, rule);
      selected.id = `daily-${date}`;
    }
    cancelCpu();
    hintOutput.textContent = '';
    dailyDate = date;
    game = selected;
    dailySnapshot = JSON.stringify(selected);
    creditedGameId = null;
    todayGame = selected;
    buildBoard(game.initialRows);
    screen = game.phase === 'finished' ? 'result' : 'board-screen';
    await recordFinishedResult();
    render();
    scheduleCpu();
    return;
  }
  if (action === 'quit' && !window.confirm(t(settings.locale, 'quitConfirm'))) return;
  if (action === 'settings-back') {
    settingsFeedback.textContent = '';
    screen = 'menu';
  } else if (action === 'settings') {
    settingsFeedback.textContent = '';
    screen = 'settings';
  } else if (action === 'menu' || action === 'quit') {
    if (game?.phase === 'finished' && !await recordFinishedResult() && !dailyDate) return;
    cancelCpu();
    const wasDaily = Boolean(dailyDate);
    game = null;
    dailyDate = null;
    dailySnapshot = null;
    setupMode = null;
    difficulty = null;
    hintOutput.textContent = '';
    if (wasDaily) {
      try {
        window.localStorage.removeItem(DAILY_ACTIVE_KEY);
      } catch (error) {
        showWarning(t(settings.locale, 'dailyStorageError'), error);
      }
      refreshDaily();
    } else clearSaved();
    menuFeedback.textContent = '';
    setupFeedback.textContent = '';
    screen = 'menu';
  } else if (action === 'instructions') screen = 'instructions';
  else if (action === 'one' || action === 'two') {
    setupFeedback.textContent = '';
    setupMode = action;
    if (action === 'one') {
      boardForm.elements.namedItem('difficulty').value = 'easy';
      boardForm.elements.namedItem('first-player').value = 'player1';
      setBoardPreset('classic', ROW_SIZES);
    } else {
      setBoardPreset(boardPreset);
    }
    screen = 'board-settings';
  }
  else if (action === 'new') {
    if (dailyDate) return;
    if (!await recordFinishedResult()) return;
    const mode = game.mode;
    const first = game.initialTurn;
    setupMode = mode;
    if (mode === 'one') difficulty = game.difficulty;
    rule = game.rule;
    if (first === null) {
      game = null;
      clearSaved();
      setBoardPreset(boardPreset);
      boardForm.elements.namedItem('difficulty').value = difficulty;
      for (const input of boardForm.querySelectorAll('input[name="first-player"]')) input.checked = false;
      setupFeedback.textContent = t(settings.locale, 'rematchChooseFirst');
      screen = 'board-settings';
      render();
      return;
    }
    return start(mode, first);
  }
  render();
});

document.querySelector('#dismiss-warning').addEventListener('click', () => {
  warning.hidden = true;
});

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  installButton.textContent = t(settings.locale, 'downloadApp');
});

window.addEventListener('appinstalled', () => {
  installPrompt = null;
  installButton.textContent = t(settings.locale, 'appInstalled');
  installButton.disabled = true;
  menuFeedback.textContent = t(settings.locale, 'installed');
});

window.addEventListener('storage', async event => {
  if ([PUZZLE_PROGRESS_KEY, PUZZLE_GAME_KEY, PUZZLE_ACTIVE_KEY].includes(event.key)) {
    if (scoreBusy) {
      puzzleRefreshPending = true;
      return;
    }
    try {
      const previous = puzzleSnapshot;
      refreshPuzzles();
      if (puzzle && !scoreBusy) {
        const active = window.localStorage.getItem(PUZZLE_ACTIVE_KEY);
        if (active !== puzzleSaved?.game.id) {
          adoptPuzzle(null);
          document.querySelector('#puzzle-browser-feedback').textContent = t(settings.locale, 'puzzleChanged');
        } else if (puzzleSnapshot !== previous) {
          adoptPuzzle(puzzleSaved);
          await recordFinishedResult();
          scheduleCpu();
        }
      }
      render();
    } catch (error) {
      showWarning(t(settings.locale, 'puzzleError'), error);
      if (screen === 'puzzle-browser') {
        try { enterPuzzleRecovery(); } catch { /* Storage is unavailable. */ }
      }
    }
    return;
  }
  if (event.key === DAILY_STATS_KEY || event.key?.startsWith('nim-daily-game-v1:')) {
    refreshDaily();
    if (dailyDate && event.key === `nim-daily-game-v1:${dailyDate}`) {
      try {
        const saved = loadDailyGame(window.localStorage, dailyDate);
        if (saved && !scoreBusy && JSON.stringify(saved) !== dailySnapshot) {
          cancelCpu();
          game = saved;
          dailySnapshot = JSON.stringify(saved);
          hintOutput.textContent = '';
          screen = game.phase === 'finished' ? 'result' : 'board-screen';
          await recordFinishedResult();
          scheduleCpu();
        }
      } catch (error) {
        showWarning(t(settings.locale, 'dailyStorageError'), error);
      }
    }
    render();
    return;
  }
  if (event.key !== SCORES_KEY) return;
  try {
    scores = loadScores(window.localStorage);
    render();
  } catch (error) {
    showWarning(t(settings.locale, 'scoresRestoredError'), error);
  }
});

try {
  refreshPuzzles();
} catch (error) {
  showWarning(t(settings.locale, 'puzzleError'), error);
}
try {
  const puzzleActive = window.localStorage.getItem(PUZZLE_ACTIVE_KEY);
  const active = window.localStorage.getItem(DAILY_ACTIVE_KEY);
  if (puzzleActive && puzzleSaved?.game.id === puzzleActive) {
    ({ puzzle, game } = puzzleSaved);
  } else if (active) {
    game = loadDailyGame(window.localStorage, active);
    if (!game) throw new Error('The active daily game is unavailable.');
    dailyDate = active;
    dailySnapshot = JSON.stringify(game);
  } else game = loadGame(window.localStorage);
  if (game) {
    if (!dailyDate && !puzzle) {
      difficulty = game.difficulty;
      rowSizes = [...game.initialRows];
      rule = game.rule;
      boardPreset = boardPresetForRows(rowSizes);
    }
    buildBoard(game.initialRows);
    screen = game.phase === 'finished' ? 'result' : 'board-screen';
  }
} catch (error) {
  showWarning(t(settings.locale, 'gameRestoredError'), error);
}
refreshDaily();
try {
  scores = loadScores(window.localStorage);
} catch (error) {
  showWarning(t(settings.locale, 'scoresRestoredLoadError'), error);
}
if (window.matchMedia('(display-mode: standalone)').matches) {
  installButton.textContent = t(settings.locale, 'appInstalled');
  installButton.disabled = true;
}
await recordFinishedResult();
render();
if (game) scheduleCpu();
