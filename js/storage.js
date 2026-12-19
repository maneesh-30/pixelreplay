/** Saves the picture and its history in localStorage. */
import { CELL_COUNT } from './history.js';

const KEY = 'pixelreplay';
const TOOLS = ['brush', 'eraser', 'fill'];

const isColor = (value) => value === null || /^#[0-9a-f]{6}$/.test(value);

function parseStroke(raw) {
  const cells = raw.cells.map(([index, before, after]) => ({ index, before, after }));
  const isValid = TOOLS.includes(raw.tool) && cells.length > 0 && cells.every((cell) =>
    Number.isInteger(cell.index) && cell.index >= 0 && cell.index < CELL_COUNT && isColor(cell.before) && isColor(cell.after));
  if (!isValid) throw new Error('Damaged stroke');
  return { tool: raw.tool, cells };
}

/** Returns the saved stacks, or null if there is nothing usable. */
export function parse(json) {
  try {
    const { undoStack, redoStack } = JSON.parse(json);
    return { undoStack: undoStack.map(parseStroke), redoStack: redoStack.map(parseStroke) };
  } catch { return null; }
}

/** Cells are stored as [index, before, after] to take up less room. */
export function serialise({ board, undoStack, redoStack }) {
  const pack = ({ tool, cells }) => ({ tool, cells: cells.map(({ index, before, after }) => [index, before, after]) });
  return JSON.stringify({ board, undoStack: undoStack.map(pack), redoStack: redoStack.map(pack) });
}

export function load() {
  try { return parse(localStorage.getItem(KEY)); } catch { return null; }
}

/** Returns false if the browser would not store it. */
export function save(history) {
  try {
    localStorage.setItem(KEY, serialise(history));
    return true;
  } catch { return false; }
}
