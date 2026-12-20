import test from 'node:test';
import assert from 'node:assert/strict';
import { CELL_COUNT, emptyBoard, History, SIZE, StrokeRecorder } from '../js/history.js';
import { areaFrom, cellsBetween, mirrored } from '../js/shapes.js';
import { createSchedule, Replayer } from '../js/replay.js';
import { parse, serialise } from '../js/storage.js';
import { exampleStrokes } from '../js/example.js';

function paint(history, cells, color, tool = 'brush') {
  const recorder = new StrokeRecorder(history.board, tool, color);
  for (const index of cells) recorder.paint(index);
  const stroke = recorder.finish();
  if (stroke) history.record(stroke);
}
const [RED, BLUE] = ['#ff0000', '#0000ff'];

test('a drag over five cells is one undo step with five changes', () => {
  const history = new History();
  paint(history, [0, 1, 2, 3, 4], RED);
  assert.equal(history.undoStack.length, 1);
  assert.deepEqual(history.undoStack[0].cells[4], { index: 4, before: null, after: RED });
  history.undo();
  assert.deepEqual(history.board, emptyBoard());
});

test('going over a cell twice keeps its original colour', () => {
  const history = new History();
  paint(history, [5], BLUE);
  paint(history, [4, 5, 6, 5, 4], RED);
  assert.deepEqual(history.undoStack[1].cells.map((c) => [c.index, c.before]), [[4, null], [5, BLUE], [6, null]]);
  history.undo();
  assert.equal(history.board[5], BLUE);
});

test('a stroke that changes nothing is not recorded', () => {
  const history = new History();
  paint(history, [1], RED);
  paint(history, [1], RED);
  paint(history, [9], null, 'eraser');
  assert.equal(history.undoStack.length, 1);
});

test('redo works, and a new stroke clears it', () => {
  const history = new History();
  paint(history, [1], RED);
  paint(history, [1, 2], BLUE);
  history.undo();
  assert.equal(history.board[1], RED);
  history.redo();
  assert.deepEqual([history.board[1], history.board[2]], [BLUE, BLUE]);
  history.undo();
  paint(history, [3], RED);
  assert.equal(history.canRedo, false);
});

test('moving to any stroke and back gives the same board', () => {
  const history = new History();
  for (let i = 0; i < 40; i++) paint(history, [i, (i * 7) % 256, (i * 31) % 256], i % 3 ? RED : i % 2 ? BLUE : null);
  const final = [...history.board];
  const total = history.length;
  history.goTo(0);
  assert.deepEqual(history.board, emptyBoard());
  history.goTo(17);
  assert.equal(history.undoStack.length, 17);
  history.goTo(total);
  assert.deepEqual(history.board, final);
});

test('loading another drawing forgets the cleared one', () => {
  const history = new History();
  history.load({ undoStack: exampleStrokes(), redoStack: [] });
  history.clear();
  history.load({ undoStack: exampleStrokes(), redoStack: [] });
  history.goTo(0);
  assert.equal(history.canUndo, false);
  assert.equal(history.undo(), false);
  assert.equal(history.redoStack.length, exampleStrokes().length);
});

test('undo brings back a cleared board, until something new is painted', () => {
  const history = new History();
  paint(history, [1], RED);
  history.clear();
  assert.deepEqual([history.board[1], history.length, history.canUndo], [null, 0, true]);
  history.undo();
  assert.deepEqual([history.board[1], history.length], [RED, 1]);
  history.clear();
  paint(history, [2], BLUE);
  history.undo();
  assert.equal(history.canUndo, false);
});

test('lines have no holes, in any direction, and stop at the edge', () => {
  for (const [a, b] of [[[0, 0], [15, 6]], [[15, 15], [2, 0]], [[3, 12], [3, 1]], [[8, 8], [8, 8]]]) {
    const cells = cellsBetween({ column: a[0], row: a[1] }, { column: b[0], row: b[1] });
    assert.equal(cells.length, Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) + 1);
    cells.slice(1).forEach((cell, i) => {
      assert.ok(Math.abs((cell % SIZE) - (cells[i] % SIZE)) <= 1 && Math.abs(Math.floor(cell / SIZE) - Math.floor(cells[i] / SIZE)) <= 1);
    });
  }
  assert.deepEqual(cellsBetween({ column: 14, row: 0 }, { column: 20, row: 0 }), [14, 15]);
});

test('fill stays inside its area and does not wrap round the sides', () => {
  const board = emptyBoard();
  assert.equal(areaFrom(board, 100).length, CELL_COUNT);
  for (let row = 0; row < SIZE; row++) board[row * SIZE + 8] = RED;
  assert.equal(areaFrom(board, 0).length, 8 * SIZE);
  assert.equal(areaFrom(board, 8).length, SIZE);
  assert.equal(areaFrom(board, 15).length, 7 * SIZE);
});

test('the replay schedule ends with the same picture', () => {
  const history = new History();
  history.load({ undoStack: exampleStrokes(), redoStack: [] });
  const board = emptyBoard();
  const steps = createSchedule(history.undoStack);
  steps.forEach((step, i) => {
    assert.ok(!i || step.time >= steps[i - 1].time);
    board[step.index] = step.color;
  });
  assert.deepEqual(board, history.board);
  assert.ok(board.filter(Boolean).length > 150);
});

test('changing speed mid-replay affects only the rest, and stop stops', () => {
  let callback = null;
  globalThis.requestAnimationFrame = (fn) => { callback = fn; return 1; };
  globalThis.cancelAnimationFrame = () => { callback = null; };
  const cells = Array.from({ length: 10 }, (_, index) => ({ index, before: null, after: RED }));
  const seen = [];
  let ended = 0;
  const replayer = new Replayer({ onStep: (step) => seen.push(step.index), onEnd: () => ended++ });
  let now = 0;
  const run = (ms) => {
    for (const end = now + ms; now < end;) {
      now += 5;
      const due = callback;
      callback = null; // like the browser, call each request once
      due?.(now);
    }
  };

  replayer.play([{ tool: 'brush', cells }]);
  run(5 + 250 + 45 * 2);
  assert.deepEqual(seen, [0, 1, 2]);
  replayer.isPaused = true;
  run(1000);
  assert.deepEqual([seen.length, replayer.isPlaying], [3, true], 'a pause holds the replay where it is');
  replayer.isPaused = false;
  replayer.speed = 2;
  run(45);
  assert.deepEqual(seen, [0, 1, 2, 3, 4]);
  replayer.stop();
  run(1000);
  assert.deepEqual([seen.length, ended, replayer.isPlaying], [5, 0, false]);

  seen.length = 0;
  replayer.speed = 4;
  replayer.play([{ tool: 'brush', cells }]);
  run(1000);
  assert.deepEqual([seen.length, ended, replayer.isPlaying], [10, 1, false]);
});

test('mirroring keeps the row, swaps the side, and undoes itself', () => {
  assert.deepEqual([0, 7, 16, 255].map(mirrored), [15, 8, 31, 240]);
  for (let index = 0; index < CELL_COUNT; index++) assert.equal(mirrored(mirrored(index)), index);
});

test('saving and loading keeps the picture and both stacks', () => {
  const history = new History();
  paint(history, [1, 2], RED);
  paint(history, [2], null, 'eraser');
  paint(history, [7], BLUE);
  history.undo();
  const copy = new History();
  copy.load(parse(serialise(history)));
  assert.deepEqual([copy.board, copy.undoStack, copy.redoStack], [history.board, history.undoStack, history.redoStack]);
});

test('damaged saves are refused', () => {
  const save = (cell) => JSON.stringify({ undoStack: [{ tool: 'brush', cells: [cell] }], redoStack: [] });
  assert.ok(parse(save([0, null, RED])));
  for (const json of [null, '', '{}', '[]', save([256, null, RED]), save([0, null, 'url(x)']), save([0.5, null, RED]), save(null)]) {
    assert.equal(parse(json), null, String(json));
  }
});
