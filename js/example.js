/** A small drawing of a cassette, so there is something to replay straight away. */
import { SIZE } from './history.js';

const COLORS = { k: '#1d1d1b', o: '#f2731c', w: '#ffffff', r: '#d7352b', y: '#f5c52b', g: '#9a9a94' };

const PICTURE = `
................
................
.kkkkkkkkkkkkkk.
kooooooooooooook
kowwwwwwwwwwwwok
kowrrrrrrrrrrwok
kowwwwwwwwwwwwok
kowkkkwwwwkkkwok
kowkwkyyyykwkwok
kowkkkwwwwkkkwok
kowwwwwwwwwwwwok
kooooooooooooook
koooggggggggoook
kooogwggggwgoook
.kkkkkkkkkkkkkk.
................`.trim().split('\n');

/** Turns the picture into strokes: one colour at a time, one run at a time. */
export function exampleStrokes() {
  const strokes = [];
  for (const [letter, color] of Object.entries(COLORS)) {
    PICTURE.forEach((line, row) => {
      for (const run of line.matchAll(new RegExp(`${letter}+`, 'g'))) {
        const cells = [...run[0]].map((_, i) => ({ index: row * SIZE + run.index + i, before: null, after: color }));
        strokes.push({ tool: 'brush', cells });
      }
    });
  }
  return strokes;
}
