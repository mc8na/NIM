import {
  BOARD_PRESETS, ROW_SIZES, MAX_ROWS, MAX_STICKS, boardPresetForRows,
  newGame, selectStick, confirmSelection, applyMove, undoMoves
} from './game.mjs';
import { randomMove, mediumMove, hardMove, getHint } from './cpu.mjs';
import { loadGame, saveGame, clearGame } from './storage.mjs';
import {
  SCORES_KEY, emptyScores, loadScores, saveScores, recordStoredResult, undoStoredResult
} from './scores.mjs';

const screens = ['menu', 'instructions', 'board-settings', 'difficulty', 'order', 'board-screen', 'result'];
const board = document.querySelector('#board');
const boardForm = document.querySelector('#board-form');
const presetInputs = [...document.querySelectorAll('input[name="board-preset"]')];
const ruleInputs = [...document.querySelectorAll('input[name="game-rule"]')];
const customBoardSettings = document.querySelector('#custom-board-settings');
const rowCount = document.querySelector('#row-count');
const rowSettings = document.querySelector('#row-settings');
const selectedBoardLabel = document.querySelector('#selected-board-label');
const confirm = document.querySelector('#confirm');
const gameTools = document.querySelector('#game-tools');
const moveHistory = document.querySelector('#move-history');
const undoButton = document.querySelector('#undo');
const hintButton = document.querySelector('#hint');
const hintOutput = document.querySelector('#hint-output');
const learningModeToggle = document.querySelector('#learning-mode');
const onePlayerScore = document.querySelector('#score-one');
const twoPlayerScore = document.querySelector('#score-two');
const resultScore = document.querySelector('#result-score');
const warning = document.querySelector('#storage-warning');
const storageMessage = document.querySelector('#storage-message');
const feedback = document.querySelector('#game-feedback');
let screen = 'menu';
let renderedScreen = null;
let game = null;
let difficulty = null;
let rowSizes = [...ROW_SIZES];
let boardPreset = 'classic';
let learningMode = false;
let rule = 'last-loses';
let scores = emptyScores();
let cpuTimer = null;

function showWarning(message, error) {
  console.error(message, error);
  storageMessage.textContent = message;
  warning.hidden = false;
}

function save() {
  try {
    saveGame(window.localStorage, game);
  } catch (error) {
    showWarning('This game could not be saved. You can keep playing, but it may not be restored after refresh.', error);
  }
}

function clearSaved() {
  try {
    clearGame(window.localStorage);
  } catch (error) {
    showWarning('The previous saved game could not be cleared. It may reappear after refresh.', error);
  }
}

function cancelCpu() {
  if (cpuTimer !== null) window.clearTimeout(cpuTimer);
  cpuTimer = null;
}

function playerName(player) {
  return player === 'cpu' ? 'CPU' : player === 'player1' ? 'Player 1' : 'Player 2';
}

function gameStatus() {
  return game.phase === 'finished' ? `${playerName(game.winner)} wins!` : `${playerName(game.turn)}'s turn.`;
}

function boardDescription(preset, sizes) {
  const label = preset === 'custom' ? 'Custom' : `${preset[0].toUpperCase()}${preset.slice(1)}`;
  return `${label} (${sizes.join(', ')})`;
}

function ruleDescription(value) {
  return value === 'last-wins' ? 'Last stick wins' : 'Last stick loses';
}

function renderScores() {
  onePlayerScore.textContent = `Player 1 ${scores.one.player1} - CPU ${scores.one.cpu}`;
  twoPlayerScore.textContent = `Player 1 ${scores.two.player1} - Player 2 ${scores.two.player2}`;
  resultScore.textContent = game
    ? game.mode === 'one'
      ? `Score: Player 1 ${scores.one.player1} - CPU ${scores.one.cpu}`
      : `Score: Player 1 ${scores.two.player1} - Player 2 ${scores.two.player2}`
    : '';
}

function recordFinishedResult() {
  if (!game || game.phase !== 'finished') return true;
  try {
    scores = recordStoredResult(window.localStorage, game);
    return true;
  } catch (error) {
    showWarning('This win could not be added to the score. The finished game will remain saved so it can be retried.', error);
    return false;
  }
}

function undoFinishedResult() {
  if (!game || game.phase !== 'finished') return true;
  try {
    scores = undoStoredResult(window.localStorage, game);
    return true;
  } catch (error) {
    showWarning('The score could not be updated, so this finished move was not undone.', error);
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
    empty.textContent = 'No moves yet.';
    moveHistory.append(empty);
  } else {
    for (const move of moves) {
      const item = document.createElement('li');
      item.textContent =
        `${playerName(move.player)} removed ${move.count} ${move.count === 1 ? 'stick' : 'sticks'} from row ${move.row + 1}.`;
      moveHistory.append(item);
    }
  }
  undoButton.disabled = undoMoveCount() === 0;
  learningModeToggle.checked = learningMode;
  ruleInputs.forEach(input => { input.checked = input.value === rule; });
  hintButton.hidden = !learningMode || screen !== 'board-screen';
  hintButton.disabled = !learningMode || !game || game.phase !== 'playing' ||
    game.turn === 'cpu' || screen !== 'board-screen';
  hintOutput.hidden = !learningMode || hintOutput.textContent === '';
  document.querySelector('#game-rule-label').textContent = game ? `Rule: ${ruleDescription(game.rule)}` : '';
  document.querySelector('#result-rule-label').textContent = game ? `Rule: ${ruleDescription(game.rule)}` : '';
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

function announceMove(player, row, count) {
  feedback.textContent = `${playerName(player)} removed ${count} ${count === 1 ? 'stick' : 'sticks'} from row ${row + 1}. ${gameStatus()}`;
}

function scheduleCpu() {
  cancelCpu();
  if (screen !== 'board-screen' || game.phase !== 'playing' || game.turn !== 'cpu') return;
  cpuTimer = window.setTimeout(() => {
    cpuTimer = null;
    hintOutput.textContent = '';
    const move = game.difficulty === 'easy'
      ? randomMove(game.rows)
      : game.difficulty === 'medium'
        ? mediumMove(game.rows, Math.random, game.rule)
        : hardMove(game.rows, Math.random, game.rule);
    game = applyMove(game, move.row, move.count);
    save();
    screen = game.phase === 'finished' ? 'result' : 'board-screen';
    recordFinishedResult();
    render();
    announceMove('cpu', move.row, move.count);
  }, 2000);
}

function render() {
  for (const id of screens) document.getElementById(id).hidden = id !== screen;
  renderScores();
  selectedBoardLabel.textContent = boardDescription(boardPreset, rowSizes);
  renderMoveHistory();
  if (renderedScreen !== null && renderedScreen !== screen) {
    document.getElementById(screen).focus({ preventScroll: true });
  }
  renderedScreen = screen;
  if (!game) return;
  document.querySelector('#turn').textContent = playerName(game.turn);
  document.querySelector('#game-board-label').textContent =
    `Board: ${boardDescription(boardPreset, game.initialRows)}`;
  document.querySelector('#winner').textContent = game.winner ? `${playerName(game.winner)} wins!` : '';
  for (const button of board.querySelectorAll('button')) {
    const row = Number(button.dataset.row);
    const index = Number(button.dataset.index);
    const removed = index >= game.rows[row];
    const selected = row === game.selectedRow && index >= game.rows[row] - game.selectedCount && !removed;
    button.classList.toggle('removed', removed);
    button.classList.toggle('selected', selected);
    button.disabled = removed || game.turn === 'cpu' || game.phase !== 'playing';
    button.setAttribute('aria-pressed', String(selected));
  }
  confirm.disabled = game.selectedCount === 0 || game.turn === 'cpu' || game.phase !== 'playing';
}

function start(mode, first = 'player1') {
  cancelCpu();
  hintOutput.textContent = '';
  game = newGame(mode, mode === 'one' ? difficulty : null, first, rowSizes, learningMode, rule);
  buildBoard(game.initialRows);
  screen = 'board-screen';
  save();
  render();
  feedback.textContent = gameStatus();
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
    rowElement.setAttribute('aria-label', `Row ${row + 1}`);
    for (let index = 0; index < columns; index++) {
      if (index >= sizes[row]) {
        const spacer = document.createElement('span');
        spacer.className = 'stick';
        spacer.setAttribute('aria-hidden', 'true');
        rowElement.append(spacer);
        continue;
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'stick';
      button.dataset.row = row;
      button.dataset.index = index;
      button.setAttribute('aria-label', `Row ${row + 1}, stick ${index + 1}`);
      button.textContent = 'I';
      rowElement.append(button);
    }
    board.append(rowElement);
  }
}

function showRowSettings(sizes) {
  rowSettings.replaceChildren();
  sizes.forEach((size, index) => {
    const label = document.createElement('label');
    label.textContent = `Row ${index + 1} sticks`;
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
  screen = 'menu';
  render();
});

learningModeToggle.addEventListener('change', () => {
  learningMode = learningModeToggle.checked;
  hintOutput.textContent = '';
  if (game) {
    game = { ...game, learningMode };
    save();
  }
  render();
});

for (const input of ruleInputs) {
  input.addEventListener('change', () => {
    if (!input.checked || game) return;
    rule = input.value;
    render();
  });
}

board.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || !game) return;
  const next = selectStick(game, Number(button.dataset.row), Number(button.dataset.index));
  if (next !== game) {
    game = next;
    hintOutput.textContent = '';
    save();
    render();
  }
});

confirm.addEventListener('click', () => {
  if (!game) return;
  const player = game.turn;
  const row = game.selectedRow;
  const count = game.selectedCount;
  const hadFocus = document.activeElement === confirm;
  const next = confirmSelection(game);
  if (next === game) return;
  hintOutput.textContent = '';
  game = next;
  save();
  screen = game.phase === 'finished' ? 'result' : 'board-screen';
  recordFinishedResult();
  render();
  if (hadFocus && screen === 'board-screen') document.getElementById(screen).focus({ preventScroll: true });
  announceMove(player, row, count);
  scheduleCpu();
});

document.addEventListener('click', event => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (!action) return;
  if (action === 'undo') {
    const count = undoMoveCount();
    if (count === 0 || !undoFinishedResult()) return;
    cancelCpu();
    hintOutput.textContent = '';
    game = undoMoves(game, count);
    save();
    screen = 'board-screen';
    render();
    feedback.textContent = `${count === 1 ? 'Undid the last move.' : 'Undid the last player and CPU moves.'} ${gameStatus()}`;
    scheduleCpu();
    return;
  }
  if (action === 'hint') {
    if (!learningMode || !game || game.phase !== 'playing' ||
        game.turn === 'cpu' || screen !== 'board-screen') return;
    const hint = getHint(game.rows, Math.random, game.rule);
    hintOutput.textContent =
      `Try taking ${hint.count} ${hint.count === 1 ? 'stick' : 'sticks'} from row ${hint.row + 1}. ${hint.explanation}`;
    render();
    return;
  }
  if (action === 'reset-scores') {
    if (!window.confirm('Reset all local win statistics?')) return;
    const next = emptyScores();
    try {
      saveScores(window.localStorage, next);
      scores = next;
      feedback.textContent = 'All scores were reset.';
      render();
    } catch (error) {
      showWarning('The scores could not be reset.', error);
    }
    return;
  }
  if (action === 'quit' && !window.confirm('Quit this game and return to the main menu? Your current game will be lost.')) return;
  if (action === 'menu' || action === 'quit') {
    if (game?.phase === 'finished' && !recordFinishedResult()) return;
    cancelCpu();
    game = null;
    difficulty = null;
    hintOutput.textContent = '';
    clearSaved();
    feedback.textContent = '';
    screen = 'menu';
  } else if (action === 'instructions') screen = 'instructions';
  else if (action === 'board-settings') {
    setBoardPreset(boardPreset);
    screen = 'board-settings';
  }
  else if (action === 'one') screen = 'difficulty';
  else if (action === 'back-difficulty') screen = 'difficulty';
  else if (action === 'two') return start('two');
  else if (action === 'easy' || action === 'medium' || action === 'hard') {
    difficulty = action;
    screen = 'order';
  } else if (action === 'first' || action === 'second') {
    return start('one', action === 'first' ? 'player1' : 'cpu');
  } else if (action === 'new') {
    if (!recordFinishedResult()) return;
    const mode = game.mode;
    const first = game.initialTurn;
    if (mode === 'one') difficulty = game.difficulty;
    learningMode = game.learningMode;
    rule = game.rule;
    if (first === null) {
      game = null;
      clearSaved();
      screen = 'order';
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

window.addEventListener('storage', event => {
  if (event.key !== SCORES_KEY) return;
  try {
    scores = loadScores(window.localStorage);
    render();
  } catch (error) {
    showWarning('The updated scores could not be restored from another browser tab.', error);
  }
});

try {
  game = loadGame(window.localStorage);
  if (game) {
    difficulty = game.difficulty;
    rowSizes = [...game.initialRows];
    learningMode = game.learningMode;
    rule = game.rule;
    boardPreset = boardPresetForRows(rowSizes);
    buildBoard(game.initialRows);
    screen = game.phase === 'finished' ? 'result' : 'board-screen';
  }
} catch (error) {
  showWarning('The saved game could not be restored. Start a new game to continue; browser storage may be unavailable.', error);
}
try {
  scores = loadScores(window.localStorage);
} catch (error) {
  showWarning('The saved scores could not be restored. New scores may not persist until browser storage is available.', error);
}
recordFinishedResult();
render();
if (game) {
  feedback.textContent = gameStatus();
  scheduleCpu();
}
