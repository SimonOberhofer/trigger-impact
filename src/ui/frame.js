// Dead, or watching a film: the picture gets black bars at the top and bottom, drawn on the canvas of the HUD, with the texts in them. Every change between
// the match, a film and the next life is a cut of its own, see slash.js.
import { CUT } from './flow.js';
import { slash } from './slash.js';
import { clamp, damp, lerp, smooth } from '../util.js';

/** height of the open bars, in parts of the screen */
export const TOP = 0.095;
export const BOTTOM = 0.18;
/** seconds the field of a cut takes to cover the picture, and the bars to come and go */
export const CLOSE = CUT.close;
const OPEN = CUT.open,
  QUICK = CUT.quick;

export class Frame {
  bars = 0;
  film = 0; // how much of the colour is gone, for the last pass of the renderer
  /** a cut happens now: whatever comes next is uncovered */
  cut() {
    slash.close(this, true);
    this.fresh = true;
  }
  reset() {
    this.fresh = false;
    this.bars = this.film = 0;
    slash.clear(this);
  }
  /** on: bars wanted, shut: a cut is about to happen or its words are still being read, film: 0 colour, 1 grey */
  update(dt, on, shut, film) {
    // nobody sees the bars come behind the field
    this.bars = this.fresh ? +on : clamp(this.bars + (on ? dt / OPEN : -dt / QUICK), 0, 1);
    this.film = this.fresh ? film : damp(this.film, film, 5, dt);
    if (shut) slash.close(this);
    else if (!this.fresh) slash.open(this);
    this.fresh = false; // covered for one whole picture
  }
  draw(x, { W, H }) {
    const b = smooth(this.bars);
    if (b <= 0) return;
    const lean = W * 0.008 * b, // both edges lean by the same amount
      y0 = lerp(0, H * TOP, b),
      y1 = lerp(H, H * (1 - BOTTOM), b);
    x.globalAlpha = 1;
    x.fillStyle = '#0b0b0c';
    for (const [edge, y] of [
      [0, y0],
      [H, y1]
    ]) {
      x.beginPath();
      x.moveTo(0, edge);
      x.lineTo(W, edge);
      x.lineTo(W, y - lean);
      x.lineTo(0, y + lean);
      x.fill();
    }
  }
}
