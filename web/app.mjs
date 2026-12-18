import { ROW_SIZES, MAX_ROWS, MAX_STICKS, newGame, selectStick, confirmSelection, applyMove } from './game.mjs';
import { randomMove, hardMove } from './cpu.mjs';
import { loadGame, saveGame, clearGame } from './storage.mjs';

const screens = ['menu', 'instructions', 'board-settings', 'difficulty', 'order', 'board-screen', 'result'];
const board = document.querySelector('#board');
const boardForm = document.querySelector('#board-form');
const rowCount = document.querySelector('#row-count');
const rowSettings = document.querySelector('#row-settings');
const confirm = document.querySelector('#confirm');
const warning = document.querySelector('#storage-warning');
const storageMessage = document.querySelector('#storage-message');
let screen = 'menu';
let game = null;
let difficulty = null;
let rowSizes = [...ROW_SIZES];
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

function scheduleCpu() {
  cancelCpu();
  if (screen !== 'board-screen' || game.phase !== 'playing' || game.turn !== 'cpu') return;
  cpuTimer = window.setTimeout(() => {
    cpuTimer = null;
    const move = game.difficulty === 'easy' ? randomMove(game.rows) : hardMove(game.rows);
    game = applyMove(game, move.row, move.count);
    save();
    screen = game.phase === 'finished' ? 'result' : 'board-screen';
    render();
  }, 2000);
}

function render() {
  for (const id of screens) document.getElementById(id).hidden = id !== screen;
  if (!game) return;
  document.querySelector('#turn').textContent =
    game.turn === 'cpu' ? 'CPU' : game.turn === 'player1' ? 'Player 1' : 'Player 2';
  document.querySelector('#winner').textContent =
    game.winner === 'cpu' ? 'CPU wins!' : game.winner === 'player1' ? 'Player 1 wins!' : 'Player 2 wins!';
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
  game = newGame(mode, mode === 'one' ? difficulty : null, first, rowSizes);
  buildBoard(game.initialRows);
  screen = 'board-screen';
  save();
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
});

boardForm.addEventListener('submit', event => {
  event.preventDefault();
  rowSizes = [...rowSettings.querySelectorAll('input')].map(input => Number(input.value));
  screen = 'menu';
  render();
});

board.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || !game) return;
  const next = selectStick(game, Number(button.dataset.row), Number(button.dataset.index));
  if (next !== game) {
    game = next;
    save();
    render();
  }
});

confirm.addEventListener('click', () => {
  if (!game) return;
  const next = confirmSelection(game);
  if (next === game) return;
  game = next;
  save();
  screen = game.phase === 'finished' ? 'result' : 'board-screen';
  render();
  scheduleCpu();
});

document.addEventListener('click', event => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (!action) return;
  if (action === 'quit' && !window.confirm('Quit this game and return to the main menu? Your current game will be lost.')) return;
  if (action === 'menu' || action === 'quit') {
    cancelCpu();
    game = null;
    difficulty = null;
    clearSaved();
    screen = 'menu';
  } else if (action === 'instructions') screen = 'instructions';
  else if (action === 'board-settings') {
    rowCount.value = rowSizes.length;
    showRowSettings(rowSizes);
    screen = 'board-settings';
  }
  else if (action === 'one') screen = 'difficulty';
  else if (action === 'back-difficulty') screen = 'difficulty';
  else if (action === 'two') return start('two');
  else if (action === 'easy' || action === 'hard') {
    difficulty = action;
    screen = 'order';
  } else if (action === 'first' || action === 'second') {
    return start('one', action === 'first' ? 'player1' : 'cpu');
  } else if (action === 'new') {
    if (game.mode === 'two') return start('two');
    cancelCpu();
    game = null;
    clearSaved();
    screen = 'order';
  }
  render();
});

document.querySelector('#dismiss-warning').addEventListener('click', () => {
  warning.hidden = true;
});

try {
  game = loadGame(window.localStorage);
  if (game) {
    difficulty = game.difficulty;
    rowSizes = [...game.initialRows];
    buildBoard(game.initialRows);
    screen = game.phase === 'finished' ? 'result' : 'board-screen';
  }
} catch (error) {
  showWarning('The saved game could not be restored. Start a new game to continue; browser storage may be unavailable.', error);
}
render();
if (game) scheduleCpu();
