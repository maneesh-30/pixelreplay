# PixelReplay

Draw on a 16×16 grid, then play the drawing back from the first stroke to the last.

It is laid out like a desktop tape recorder, because that is how it works: every stroke goes on the tape, and you can wind back to any point.

Built for Script Wars 2026 (Task 02) with plain HTML, CSS and JavaScript. No libraries, no build step.

**Live demo:** https://maneesh-30.github.io/pixelreplay/

![Drawing a sailing boat, undoing and redoing a fill, then replaying the whole drawing](screenshots/demo.gif)

## Try it in 30 seconds

1. Press **load an example** on the empty tape to see a replay straight away, and change the speed while it runs.
2. Draw a few strokes of your own.
3. Drag along the tape to move back and forth through the drawing.
4. Press **Clear board**, then **Undo**. It all comes back.

| A drawing and its tape | During a replay |
|---|---|
| ![A finished drawing](screenshots/drawing.png) | ![A replay in progress, with editing locked](screenshots/replay.png) |

## Features

**Required**
- A 16×16 CSS Grid with one set of listeners on the parent, not 256
- Click or drag to paint. Fast drags leave no holes, and letting go outside the grid ends the stroke cleanly
- Twelve colours, a custom colour picker and an eraser
- Undo and redo, with a whole drag as one step
- Replay from a blank board at 1x, 2x or 4x, with editing locked
- The picture and its history are saved in `localStorage` after every stroke
- Clear board

**Optional extras from the brief**
- Both of them: flood fill, and export to a 512×512 PNG with a transparent background

**Beyond the brief**
- **The tape.** Each stroke is a block in its own colour, and taller if it covers more cells. Drag along it to go to any moment
- Undo also brings back a cleared board, until you draw again or reload
- **Mirror.** Draw one half and the other half draws itself, as a single undo step
- Pausing a replay, and painting with the keyboard

### Keyboard

| Key | Action |
|---|---|
| Ctrl+Z | Undo |
| Ctrl+Y or Ctrl+Shift+Z | Redo |
| B / E / F | Brush / eraser / fill |
| M | Turn mirror drawing on or off |
| P | Pause or carry on with a replay |
| Arrow keys, then Space | Move over the board and paint, when it is focused |

## User stories

Every story in the brief is done, with the optional ones:

- [x] A 16×16 CSS Grid with one set of listeners on the parent
- [x] Click or drag to paint, and let go outside the grid: the stroke still ends cleanly
- [x] Colour palette, custom colour picker and eraser
- [x] Undo and Redo buttons, plus Ctrl+Z and Ctrl+Y
- [x] Painting after an undo clears the redo stack
- [x] **Replay** plays the drawing from a blank grid, in the order it was made
- [x] 1x, 2x and 4x speeds, with editing locked during a replay
- [x] The drawing survives a reload, and **Clear board** empties it
- [x] No console errors
- [x] Optional: both flood fill and PNG export
- [x] Undo, redo and replay data explained and both questions answered below

## How it works

There is one kind of record, the **stroke**. A click, a drag and a fill each make one:

```js
{ tool: 'brush', cells: [{ index, before, after }, …] }
```

`index` is 0 to 255, left to right and top to bottom. `before` and `after` are colours, or `null` for empty.

| Stack | Holds |
|---|---|
| `undoStack` | The strokes that made the current picture, oldest first |
| `redoStack` | The strokes that were undone |

- **Undo** takes the last stroke, writes each `before` back, and moves the stroke to `redoStack`.
- **Redo** does the reverse with `after`.
- **A new stroke** empties `redoStack`.
- **Loading** rebuilds the picture from `undoStack`, so the picture and its history cannot disagree.

## Questions from the brief

### 1. Dragging across five cells, and passing over the same cell twice

**One** stroke is pushed, not five. If you drag orange over cells 34 to 38, and cell 36 was already blue, this goes onto `undoStack`:

```js
{
  tool: 'brush',
  cells: [
    { index: 34, before: null,      after: '#f2731c' },
    { index: 35, before: null,      after: '#f2731c' },
    { index: 36, before: '#2f66c4', after: '#f2731c' },
    { index: 37, before: null,      after: '#f2731c' },
    { index: 38, before: null,      after: '#f2731c' }
  ]
}
```

While the pointer is down, `StrokeRecorder` in [js/history.js](js/history.js) keeps a `Map` from each cell to the colour it had **before the drag**:

```js
paint(index) {
  if (this.#before.has(index)) return false;
  this.#before.set(index, this.board[index]);
  this.board[index] = this.color;
  return true;
}
```

The first visit saves the original colour. On a second visit the cell is already in the map, so the method stops there. Without that check, the second visit would save orange as the "original", and undo would not bring back the blue.

Cells that were already the right colour are left out when the stroke ends. If nothing changed, nothing is pushed, so Undo never seems to do nothing.

### 2. What replay reads, and what happens if you change speed or clear

Replay reads **`undoStack`**. There is no separate log. The stack already holds every stroke in the order it was made, each with its cells in order, and it always adds up to the picture on screen. Strokes you undid are not part of the picture, so they are not replayed.

`startReplay()` empties the cells **on screen** only. `createSchedule()` in [js/replay.js](js/replay.js) then lists every cell with the time it should appear at 1x. The board and both stacks are not touched, so stopping early only means drawing the real board again.

**Changing the speed.** Each frame adds its own duration, multiplied by the speed at that moment:

```js
this.#elapsed += Math.min(now - (this.#lastFrame ?? now), LONGEST_FRAME) * this.speed;
```

Then every cell whose time has come is painted. A new speed applies from the next frame on. What has already been drawn stays, and nothing restarts or jumps.

**Pressing Clear board.** The handler does this, in order:

1. `stopReplay()` cancels the waiting animation frame. There is only ever one, so no late frame can paint on the cleared board. It also unlocks the controls.
2. `history.clear()` empties the board and both stacks, and keeps them aside so that Undo can bring them back.
3. `historyChanged()` redraws the board and the tape, and saves.

## Run it locally

The code uses JavaScript modules, which browsers only load over HTTP, so open it through any static server:

```
python -m http.server 8000
```

Then visit `http://localhost:8000`.

To run the tests (Node 20 or later, nothing to install):

```
node --test
```

## Files

| File | Job |
|---|---|
| `js/history.js` | The board, strokes, undo and redo |
| `js/shapes.js` | Lines between two points, and flood fill |
| `js/replay.js` | Replay timing |
| `js/storage.js` | Saving, and checking saved data before using it |
| `js/example.js` | The example drawing |
| `js/main.js` | User input and what is shown on screen |
| `tests/pixelreplay.test.js` | Tests for everything that does not need a browser |
