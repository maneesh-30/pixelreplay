/** Connects the board, the tools and the tape. */
import { CELL_COUNT, emptyBoard, History, SIZE, StrokeRecorder } from './history.js';
import { areaFrom, cellsBetween, mirrored, toIndex } from './shapes.js';
import { Replayer } from './replay.js';
import { load, save } from './storage.js';
import { exampleStrokes } from './example.js';

const PALETTE = [
  ['#1d1d1b', 'Black'], ['#ffffff', 'White'], ['#9a9a94', 'Grey'], ['#8a5a3a', 'Brown'],
  ['#d7352b', 'Red'], ['#f2731c', 'Orange'], ['#f5c52b', 'Yellow'], ['#4f9a3f', 'Green'],
  ['#1f8a86', 'Teal'], ['#2f66c4', 'Blue'], ['#27306b', 'Navy'], ['#e58fb0', 'Pink'],
];
const EXPORT_SCALE = 32; // px per cell in the PNG

const $ = (id) => document.getElementById(id);
const grid = $('grid');
const history = new History();
const saved = load();
if (saved) history.load(saved);

let tool = 'brush';
let color = '#f2731c';
let drag = null; // { recorder, pointer, last } while the pointer is down
let cursor = 0; // the cell that the keyboard is on

/* ---------- Board ---------- */

for (let index = 0; index < CELL_COUNT; index++) {
  const cell = document.createElement('div');
  cell.className = 'cell';
  cell.dataset.index = index;
  grid.append(cell);
}

function showCell(index, value) {
  const cell = grid.children[index];
  cell.style.backgroundColor = value ?? '';
  cell.classList.toggle('filled', value !== null);
}

const showBoard = (board) => board.forEach((value, index) => showCell(index, value));

/* ---------- Painting ---------- */

/** One listener on the grid serves all 256 cells. */
grid.addEventListener('pointerdown', (event) => {
  const cell = event.target.closest('.cell');
  if (!cell || drag || event.button !== 0) return;
  if (replayer.isPlaying) {
    say('The board is locked during a replay. Press Stop to draw.');
    return;
  }
  const index = Number(cell.dataset.index);
  if (tool === 'fill') {
    paintStroke(areaFrom(history.board, index));
    return;
  }
  // With the pointer captured, the release always reaches us, even when it
  // happens outside the grid or outside the window.
  grid.setPointerCapture(event.pointerId);
  drag = { recorder: startStroke(), pointer: event.pointerId, last: cellAt(event) };
  paintCells(drag.recorder, [index]);
});

grid.addEventListener('pointermove', (event) => {
  if (drag?.pointer !== event.pointerId) return;
  const cell = cellAt(event);
  if (cell.column === drag.last.column && cell.row === drag.last.row) return;
  paintCells(drag.recorder, cellsBetween(drag.last, cell));
  drag.last = cell;
});

function endDrag(event) {
  if (drag?.pointer !== event.pointerId) return;
  const { recorder } = drag;
  drag = null;
  finishStroke(recorder);
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) grid.addEventListener(type, endDrag);

/** Column and row under the pointer. They may lie outside the board. */
function cellAt(event) {
  const box = grid.getBoundingClientRect();
  return {
    column: Math.floor(((event.clientX - box.left) / box.width) * SIZE),
    row: Math.floor(((event.clientY - box.top) / box.height) * SIZE),
  };
}

const startStroke = () => new StrokeRecorder(history.board, tool, tool === 'eraser' ? null : color);

function paintCells(recorder, cells) {
  const all = $('mirror').checked ? cells.flatMap((index) => [index, mirrored(index)]) : cells;
  for (const index of all) if (recorder.paint(index)) showCell(index, recorder.color);
}

function finishStroke(recorder) {
  const stroke = recorder.finish();
  if (!stroke) return;
  history.record(stroke);
  historyChanged();
}

function paintStroke(cells) {
  const recorder = startStroke();
  paintCells(recorder, cells);
  finishStroke(recorder);
}

/* Keyboard painting: arrows move a cursor, Space or Enter paints. */
grid.addEventListener('keydown', (event) => {
  const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  const isPaint = event.key === ' ' || event.key === 'Enter';
  if (!move && !isPaint) return;
  event.preventDefault();
  if (move) {
    const column = Math.min(SIZE - 1, Math.max(0, (cursor % SIZE) + move[0]));
    const row = Math.min(SIZE - 1, Math.max(0, Math.floor(cursor / SIZE) + move[1]));
    cursor = toIndex({ column, row });
    showCursor();
  } else if (!replayer.isPlaying && !drag) {
    paintStroke(tool === 'fill' ? areaFrom(history.board, cursor) : [cursor]);
    showCursor();
  }
});
grid.addEventListener('focus', () => { if (grid.matches(':focus-visible')) showCursor(); });
grid.addEventListener('blur', hideCursor);

function hideCursor() { grid.querySelector('.cursor')?.classList.remove('cursor'); }

function showCursor() {
  hideCursor();
  grid.children[cursor].classList.add('cursor');
  const value = history.board[cursor];
  const name = PALETTE.find(([hex]) => hex === value)?.[1] ?? value ?? 'empty';
  $('cursor-text').textContent = `Row ${Math.floor(cursor / SIZE) + 1}, column ${(cursor % SIZE) + 1}, ${name}`;
}

/* ---------- Tools and colours ---------- */

const swatches = PALETTE.map(([hex, name]) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'swatch';
  button.style.setProperty('--swatch', hex);
  button.title = name;
  button.setAttribute('aria-label', name);
  button.addEventListener('click', () => pickColor(hex));
  $('palette').append(button);
  return { hex, button };
});

function pickColor(hex) {
  color = hex;
  if (tool === 'eraser') tool = 'brush';
  renderTools();
}

function pickTool(name) {
  tool = name;
  renderTools();
}

function renderTools() {
  for (const button of $('tools').children) button.setAttribute('aria-pressed', String(button.value === tool));
  for (const { hex, button } of swatches) button.setAttribute('aria-pressed', String(hex === color));
  $('custom').value = color;
  $('custom-value').textContent = color;
  grid.dataset.tool = tool;
}

$('tools').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button) pickTool(button.value);
});
$('custom').addEventListener('input', () => pickColor($('custom').value));

/* ---------- History and tape ---------- */

function historyChanged() {
  say(''); // whatever it said was about the board as it was before
  showBoard(history.board);
  renderTape();
  if (!save(history)) say('This browser would not save the picture, so it will be gone after a reload.');
}

function undo() {
  if (!canEdit() || !history.undo()) return;
  historyChanged();
}

function redo() {
  if (canEdit() && history.redo()) historyChanged();
}

const canEdit = () => !replayer.isPlaying && !drag;

function renderTape() {
  const strokes = [...history.undoStack, ...history.redoStack.slice().reverse()];
  const chips = $('strokes');
  while (chips.children.length > strokes.length) chips.lastChild.remove();
  while (chips.children.length < strokes.length) chips.append(document.createElement('i'));
  strokes.forEach(({ cells }, i) => {
    const chip = chips.children[i];
    chip.style.backgroundColor = cells[0].after ?? '';
    chip.classList.toggle('erase', cells[0].after === null);
    chip.style.height = `${30 + Math.min(1, Math.sqrt(cells.length) / 8) * 70}%`;
  });

  $('position').max = history.length;
  $('tape').classList.toggle('empty', history.length === 0);
  $('tape-empty').hidden = history.length > 0;
  showPosition(history.undoStack.length);
  renderControls();
}

/** Moves the playhead. Strokes to the right of it are not on the board. */
function showPosition(count) {
  $('position').value = count;
  $('position').setAttribute('aria-valuetext', `Stroke ${count} of ${history.length}`);
  $('counter').textContent = `${String(count).padStart(3, '0')} / ${String(history.length).padStart(3, '0')}`;
  [...$('strokes').children].forEach((chip, i) => chip.classList.toggle('ahead', i >= count));
}

function renderControls() {
  const isPlaying = replayer.isPlaying;
  $('undo').disabled = isPlaying || !history.canUndo;
  $('redo').disabled = isPlaying || !history.canRedo;
  $('position').disabled = isPlaying || history.length === 0;
  $('drawing').disabled = isPlaying;
  $('clear').disabled = history.length === 0;
  $('export').disabled = isPlaying || history.undoStack.length === 0;
  $('replay').disabled = history.undoStack.length === 0;
  $('replay').classList.toggle('playing', isPlaying);
  $('replay-text').textContent = isPlaying ? 'Stop' : 'Replay';
  grid.classList.toggle('locked', isPlaying);
}

$('undo').addEventListener('click', undo);
$('redo').addEventListener('click', redo);
$('position').addEventListener('input', () => {
  history.goTo($('position').valueAsNumber);
  historyChanged();
});

/** Works during a replay too: the replay stops first, then the board is cleared. */
$('clear').addEventListener('click', () => {
  if (drag) return; // a second finger, while the first is still drawing
  stopReplay();
  history.clear();
  historyChanged();
  say('Board cleared. Undo brings it back.');
});

$('example').addEventListener('click', () => {
  if (drag) return;
  history.load({ undoStack: exampleStrokes(), redoStack: [] });
  historyChanged();
  startReplay();
});

/* ---------- Replay ---------- */

const replayer = new Replayer({
  onStep({ index, color: value, stroke }) {
    showCell(index, value);
    showPosition(stroke);
  },
  onEnd: stopReplay,
});

/** Only the cells on screen change. history.board and both stacks stay as they are. */
function startReplay() {
  showBoard(emptyBoard());
  showPosition(0);
  // Some browsers restore the chosen speed when the page is reloaded.
  replayer.speed = Number($('speeds').querySelector(':checked').value);
  replayer.play(history.undoStack);
  say('Press P to pause.');
  renderControls();
}

function stopReplay() {
  replayer.stop();
  showBoard(history.board);
  showPosition(history.undoStack.length);
  say('');
  renderControls();
}

$('replay').addEventListener('click', () => {
  if (replayer.isPlaying) stopReplay();
  else if (!drag) startReplay();
});
function togglePause() {
  replayer.isPaused = !replayer.isPaused;
  say(replayer.isPaused ? 'Paused. Press P to carry on.' : 'Press P to pause.');
}
$('speeds').addEventListener('change', (event) => { replayer.speed = Number(event.target.value); });

/* ---------- Export ---------- */

$('export').addEventListener('click', () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * EXPORT_SCALE;
  const context = canvas.getContext('2d');
  history.board.forEach((value, index) => {
    if (value === null) return; // empty cells stay transparent
    context.fillStyle = value;
    context.fillRect((index % SIZE) * EXPORT_SCALE, Math.floor(index / SIZE) * EXPORT_SCALE, EXPORT_SCALE, EXPORT_SCALE);
  });
  // toBlob() can wait up to a second for a quiet moment. This is immediate, and
  // the picture is small enough for it.
  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = 'pixelreplay.png';
  link.click();
  say(`Saved a ${canvas.width} by ${canvas.height} PNG.`);
});

/* ---------- Shortcuts ---------- */

addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (event.ctrlKey || event.metaKey) {
    if (event.altKey || (key !== 'z' && key !== 'y')) return;
    event.preventDefault();
    if (key === 'y' || event.shiftKey) redo();
    else undo();
    return;
  }
  if (key === 'p' && !event.altKey && !event.repeat && replayer.isPlaying) togglePause();
  if (key === 'm' && !event.altKey && canEdit()) $('mirror').checked = !$('mirror').checked;
  const name = { b: 'brush', e: 'eraser', f: 'fill' }[key];
  if (name && !event.altKey && !replayer.isPlaying) pickTool(name);
});

function say(text) { $('message').textContent = text; }

renderTools();
showBoard(history.board);
renderTape();
