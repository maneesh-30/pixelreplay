/**
 * The board, and everything that has been done to it.
 *
 * board   256 entries, left to right and top to bottom: a colour or null
 * stroke  { tool, cells: [{ index, before, after }] }  one press, drag or fill
 *
 * undoStack holds the strokes that made the current picture, oldest first.
 * redoStack holds the strokes that were undone, the next one to redo last.
 */
export const SIZE = 16;
export const CELL_COUNT = SIZE * SIZE;

export const emptyBoard = () => new Array(CELL_COUNT).fill(null);

/** Collects the cells of one drag while the pointer is down. */
export class StrokeRecorder {
  #before = new Map(); // index -> the colour it had when the drag began

  constructor(board, tool, color) {
    Object.assign(this, { board, tool, color });
  }

  /** Paints one cell. Returns false if this stroke has already been over it. */
  paint(index) {
    // Only the first visit may record the old colour. By the second visit the
    // board already holds the new one, and undo would have nothing to go back to.
    if (this.#before.has(index)) return false;
    this.#before.set(index, this.board[index]);
    this.board[index] = this.color;
    return true;
  }

  /** The finished stroke, or null if it changed nothing. */
  finish() {
    const cells = [...this.#before]
      .filter(([, before]) => before !== this.color)
      .map(([index, before]) => ({ index, before, after: this.color }));
    return cells.length ? { tool: this.tool, cells } : null;
  }
}

export class History {
  board = emptyBoard();
  undoStack = [];
  redoStack = [];
  #cleared = null; // what Clear Board removed, until something new is painted

  get canUndo() { return this.undoStack.length > 0 || this.#cleared !== null; }
  get canRedo() { return this.redoStack.length > 0; }
  get length() { return this.undoStack.length + this.redoStack.length; }

  /** Records a finished stroke. The board already shows it. */
  record(stroke) {
    this.undoStack.push(stroke);
    this.redoStack = []; // a new edit starts a new future
    this.#cleared = null;
  }

  undo() {
    const stroke = this.undoStack.pop();
    if (!stroke) return this.#restoreCleared();
    for (const { index, before } of stroke.cells) this.board[index] = before;
    this.redoStack.push(stroke);
    return true;
  }

  redo() {
    const stroke = this.redoStack.pop();
    if (!stroke) return false;
    for (const { index, after } of stroke.cells) this.board[index] = after;
    this.undoStack.push(stroke);
    return true;
  }

  /** Undoes or redoes until exactly `count` strokes are applied. */
  goTo(count) {
    while (this.undoStack.length > count) this.undo();
    while (this.undoStack.length < count && this.redo());
  }

  /** Empties the board and its history. Undo can bring both back. */
  clear() {
    if (!this.length) return;
    const { undoStack, redoStack } = this;
    this.load({ undoStack: [], redoStack: [] });
    this.#cleared = { undoStack, redoStack };
  }

  /** Replaces the history and rebuilds the board from it, so they always agree. */
  load({ undoStack, redoStack }) {
    this.undoStack = undoStack;
    this.redoStack = redoStack;
    this.#cleared = null;
    this.board = emptyBoard();
    for (const { cells } of undoStack) for (const { index, after } of cells) this.board[index] = after;
  }

  #restoreCleared() {
    if (!this.#cleared) return false;
    this.load(this.#cleared);
    return true;
  }
}
