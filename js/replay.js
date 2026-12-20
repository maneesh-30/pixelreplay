/** Plays strokes back from a blank board, cell by cell. */
export const SPEEDS = [1, 2, 4];

const CELL_TIME = 45; // ms per cell at 1x
const PAUSE = 110; // ms between strokes at 1x
const LONGEST_STROKE = 700; // big fills spread quickly instead of taking seconds
const LONGEST_FRAME = 100; // ms; a tab that was hidden carries on where it was

/** Lists every painted cell with the time, at 1x, when it should appear. */
export function createSchedule(strokes) {
  const steps = [];
  let time = 250;
  strokes.forEach((stroke, number) => {
    const cellTime = Math.min(CELL_TIME, LONGEST_STROKE / stroke.cells.length);
    for (const { index, after } of stroke.cells) {
      steps.push({ time, index, color: after, stroke: number + 1 });
      time += cellTime;
    }
    time += PAUSE;
  });
  return steps;
}

export class Replayer {
  speed = 1;
  isPaused = false;
  #steps = [];
  #next = 0;
  #elapsed = 0;
  #lastFrame = null;
  #frame = 0;

  /**
   * @param options.onStep (step) => void
   * @param options.onEnd () => void, when it reaches the end by itself
   */
  constructor({ onStep, onEnd }) {
    this.onStep = onStep;
    this.onEnd = onEnd;
  }

  get isPlaying() { return this.#frame !== 0; }

  play(strokes) {
    this.stop();
    this.#steps = createSchedule(strokes);
    this.#next = 0;
    this.#elapsed = 0;
    this.#lastFrame = null;
    this.#frame = requestAnimationFrame((now) => this.#tick(now));
  }

  stop() {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.isPaused = false;
  }

  /**
   * Time is added up frame by frame, multiplied by the speed of that moment.
   * Changing the speed therefore only affects what is still to come, and a
   * pause simply adds nothing.
   */
  #tick(now) {
    if (!this.isPaused) this.#elapsed += Math.min(now - (this.#lastFrame ?? now), LONGEST_FRAME) * this.speed;
    this.#lastFrame = now;
    while (this.#steps[this.#next]?.time <= this.#elapsed) this.onStep(this.#steps[this.#next++]);
    if (this.#next < this.#steps.length) {
      this.#frame = requestAnimationFrame((time) => this.#tick(time));
    } else {
      this.#frame = 0;
      this.onEnd();
    }
  }
}
