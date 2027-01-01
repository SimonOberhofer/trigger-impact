// How much of the chosen graphics this machine can take. When the pictures come too slowly the resolution goes down in small steps, and only when that
// is used up the quality. Both come back when there is room, and at once when it did not help, because then something else is slow. At the very first
// start a few pictures behind the loading screen say where to begin. What was found is remembered, so that the next match does not begin with stutter
// again. The setting itself is never touched, and choosing it once more starts from the top.
import { kept } from './storage.js';

const KEY = 'impact-room',
  LOWER = { high: 'medium', medium: 'low' },
  HIGHER = { low: 'medium', medium: 'high' },
  /** the lowest resolution, as a share of the whole; the smallest and the largest step down, and the step back up */
  LEAST = 0.65,
  STEP = [0.94, 0.8],
  /** with less than this share of the pace the resolution alone will not do, and the quality goes down at once */
  FAR = 0.45,
  BACK = 1.07,
  /** so much faster than it has to be counts as room to spare; a monitor with 60 shows no more than that */
  SPARE = 1.05,
  /** seconds: one look at the pace, how long it has to be fine before a step back up, and how soon after that it may turn out to be too much */
  SPAN = 1.5,
  FINE = 20,
  TRIAL = 12,
  /** the resolution a higher quality begins with, so that it asks for little more than the lower one did */
  ENTRY = 0.85,
  /** with only so much of the work left, the pictures have to come faster by this factor, or it was not the graphics. Then it rests for so many seconds */
  LESS = 0.6,
  HELPED = 1.06,
  REST = 120,
  /** milliseconds that a picture of the menu may take at the first start: a match has more to do */
  ROOM = 13,
  /** so much of the work of `high` is left in the others, measured on an RTX 3090 on three maps, and in a picture without any points */
  WORK = { high: 1, medium: 0.9, low: 0.48 },
  FIXED = 0.2,
  /** a single picture that took longer than this (seconds) is a hitch and says nothing about the graphics */
  HITCH = 0.2;

export class Effort {
  /** note() is told when the quality had to go down */
  constructor({ R, set, pace, note }) {
    Object.assign(this, { R, set, pace, note });
    this.trial = 0; // seconds in which a step up may still prove too much
    this.roof = 1; // no use trying a higher resolution than this one
    this.top = set.quality; // nor a higher quality
    this.rest = 0;
    this.clear();
    const was = kept.read(KEY);
    if (was?.set !== set.quality || !(was.scale >= LEAST && was.scale <= 1)) return;
    if (was.quality !== R.quality && ['medium', 'low'].includes(was.quality)) R.setQuality(was.quality);
    this.scale(was.scale);
  }
  clear() {
    this.time = this.n = this.slow = this.fine = 0;
  }
  /** what is missing at the moment, in words for the settings */
  get lowered() {
    const { quality, scale } = this.R;
    return quality !== this.set.quality ? `now ${quality}` : scale < 0.99 ? `now at ${Math.round(scale * 100)} %` : '';
  }
  /** how much of the work of everything is left */
  get work() {
    return WORK[this.R.quality] * (FIXED + (1 - FIXED) * this.R.scale ** 2);
  }
  scale(v) {
    this.R.scale = v;
    this.R.resize();
  }
  /** the player has chosen a quality */
  chosen() {
    this.roof = 1;
    this.top = this.set.quality;
    this.trial = this.rest = 0;
    this.before = this.from = null;
    this.clear();
    this.R.setQuality(this.set.quality);
    this.scale(1);
    this.keep();
  }
  keep() {
    kept.write(KEY, { set: this.set.quality, quality: this.R.quality, scale: +this.R.scale.toFixed(3) });
  }
  /** the first start: a picture of the menu took so many milliseconds with everything on */
  begin(ms) {
    const { R } = this;
    for (let share, was; (share = ROOM / (ms * this.work)) < 1 && was !== R.quality + R.scale;) {
      was = R.quality + R.scale;
      this.down(share, true);
    }
  }
  /** called with every picture of a match */
  tick(dt) {
    const alone = dt > HITCH && !this.hitch;
    this.hitch = dt > HITCH;
    if (alone) return;
    this.time += dt;
    this.n++;
    this.trial = Math.max(0, this.trial - dt);
    this.rest = Math.max(0, this.rest - dt);
    if (this.time < SPAN) return;
    const fps = this.n / this.time,
      least = this.pace.slow;
    this.fine = fps > least * SPARE ? this.fine + this.time : 0;
    this.time = this.n = 0;
    if (fps >= least) {
      this.slow = 0;
      this.from = null;
      if (this.fine >= FINE) this.up();
    } else if (++this.slow >= 2) this.late(fps, least);
  }
  /** too slow: back to what was fine before the last step up, or something less, unless that has just proved to be of no use */
  late(fps, least) {
    const { R, from, before } = this;
    if (this.trial) {
      this.trial = 0;
      if (before) {
        this.top = before.quality;
        return this.back(before);
      }
      this.roof = R.scale * 0.99;
    }
    if (this.rest) return;
    if (!from || this.work <= from.work * LESS) {
      if (from && fps < from.fps * HELPED) {
        this.rest = REST;
        return this.back(from);
      }
      this.from = { fps, work: this.work, quality: R.quality, scale: R.scale };
    }
    this.down(fps / least);
  }
  back({ quality, scale }) {
    this.clear();
    this.before = this.from = null;
    if (quality !== this.R.quality) this.R.setQuality(quality);
    this.scale(scale);
    this.keep();
  }
  /** room to spare: first the whole resolution, then the next quality */
  up() {
    const { R } = this,
      more = Math.min(1, R.scale * BACK),
      whole = R.scale === 1;
    if (whole ? R.quality === this.top : more > this.roof) return;
    this.before = whole ? { quality: R.quality, scale: 1 } : null;
    if (whole) {
      R.setQuality(HIGHER[R.quality]);
      this.roof = 1;
    }
    this.scale(whole ? ENTRY : more);
    this.clear();
    this.trial = TRIAL;
    this.keep();
  }
  /** share: how much of the pace it should have there is */
  down(share, quiet) {
    const { R } = this;
    this.clear();
    if (R.scale > LEAST + 0.01 && !(share < FAR && LOWER[R.quality]))
      this.scale(Math.max(LEAST, R.scale * Math.min(STEP[0], Math.max(STEP[1], Math.sqrt(share)))));
    else if (LOWER[R.quality]) {
      R.setQuality(LOWER[R.quality]);
      this.roof = 1;
      this.scale(1);
      if (!quiet) this.note('Graphics lowered to keep it smooth');
    }
    this.keep();
  }
}
