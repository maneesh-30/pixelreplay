/** Works out which cells a tool touches. */
import { SIZE } from './history.js';

const isOnBoard = ({ column, row }) => column >= 0 && column < SIZE && row >= 0 && row < SIZE;
export const toIndex = ({ column, row }) => row * SIZE + column;

/** The cell at the same height on the other side of the middle. */
export const mirrored = (index) => index + SIZE - 1 - 2 * (index % SIZE);

/**
 * Every cell on the straight line between two points (Bresenham).
 *
 * A fast drag may report only one position every few cells. Joining them up
 * leaves no holes. Points off the board are allowed and simply left out.
 */
export function cellsBetween(from, to) {
  const cells = [];
  const dx = Math.abs(to.column - from.column);
  const dy = -Math.abs(to.row - from.row);
  const stepX = Math.sign(to.column - from.column);
  const stepY = Math.sign(to.row - from.row);
  const at = { ...from };
  let error = dx + dy;
  for (;;) {
    if (isOnBoard(at)) cells.push(toIndex(at));
    if (at.column === to.column && at.row === to.row) return cells;
    const doubled = 2 * error;
    if (doubled >= dy) { error += dy; at.column += stepX; }
    if (doubled <= dx) { error += dx; at.row += stepY; }
  }
}

/** The connected area that shares a cell's colour, nearest cells first. */
export function areaFrom(board, start) {
  const target = board[start];
  const found = new Set([start]);
  for (const index of found) { // a Set also visits items added along the way
    const column = index % SIZE;
    if (column > 0) add(index - 1);
    if (column < SIZE - 1) add(index + 1);
    add(index - SIZE);
    add(index + SIZE);
  }
  function add(index) {
    if (index >= 0 && index < board.length && board[index] === target) found.add(index);
  }
  return [...found];
}
