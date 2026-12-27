// What a pair of hands is doing and for how long: the clip that runs, what happens in the middle of it, and how far the weapon is up
// again after a sprint. There is no picture here. Every bot has one of these, and the hands on the screen (viewmodel.js) are the same
// with a picture on top, so nothing takes longer or shorter for one than for the other.
import { clamp } from '../util.js';
import { WEAPONS, readyIn } from './data.js';
import { clipOf, clipTime } from './clips.js';

/** seconds until the weapon hangs all the way down when a sprint begins */
const LOWER = 0.24;
/** seconds for which a blade stops dead in what it hits */
const BITE = 0.05;
/** events of a clip that are only seen or heard */
const SHOW = new Set(['s', 'k', 'ready']);
/** what is left of a clip without them, by its length in seconds */
const bare = new WeakMap();
function deeds(c, dur) {
  if (!bare.has(c)) bare.set(c, new Map());
  const of = bare.get(c);
  if (!of.has(dur))
    of.set(
      dur,
      (c.ev || [])
        .filter(([, kind]) => !SHOW.has(kind))
        .map(([t, kind]) => [t * dur, kind])
        .sort((a, b) => a[0] - b[0])
    );
  return of.get(dur);
}

export class HandClock {
  constructor() {
    this.main = null; // the clip that keeps the hands busy
    this.fireC = null; // what the weapon does by itself after a shot
    this.kit = null; // { t1, t2 }: the grenades of whoever these hands belong to
    this.sprint = 0; // 1: the weapon hangs down, at 0 it can fire
    this.freeze = 0;
    this.onEvent = () => {};
  }
  /** pace: of taking it up, less than 1 is faster. quiet: it is in the hands already */
  set(id, quiet, pace = 1) {
    this.id = id;
    this.w = WEAPONS[id];
    this.fireC = this.main = null;
    if (!quiet) this.play('draw', pace);
  }
  /** pace: less than 1 is faster, then: what follows at once when it is over */
  play(name, pace = 1, then) {
    const c = clipOf(this.id, name),
      on = this.main?.c.next === name; // the second half of what it is doing, with the same thing in the hand
    this.main = { ...this.start(c, clipTime(this.id, name) * pace), name, pace, then, on };
  }
  /** a clip from its beginning, with everything that is done in it */
  start(c, dur) {
    return { c, dur, t: 0, ei: 0, ev: this.events(c, dur) };
  }
  /** what happens in a clip, in order: [seconds, kind, ...] */
  events(c, dur) {
    return deeds(c, dur);
  }
  stop() {
    this.main = null;
  }
  /** the parts of the weapon go back to their places */
  rest() {}
  /** the knife lands */
  impact() {
    this.freeze = BITE;
  }
  fire() {
    const c = clipOf(this.id, 'fire');
    if (c) this.fireC = this.start(c, c.dur);
  }
  get busy() {
    return this.main?.name;
  }
  /** has the running clip already gone past this event? */
  passed(kind) {
    const r = this.main;
    return !!r?.ev.some((e, i) => i < r.ei && e[1] === kind);
  }
  /** a clip that waits at its end for what comes next: the grenade is ready to be thrown */
  get waiting() {
    return !!this.main?.c.stay && this.main.t >= this.main.dur;
  }
  happen(kind) {
    this.onEvent(kind);
  }
  /** advances the running clips; show(clip) for each that still runs */
  run(dt, show) {
    let gone = null,
      over = null;
    for (const key of ['fireC', 'main']) {
      const r = this[key];
      if (!r) continue;
      if (this.freeze > 0 && key === 'main') this.freeze -= dt;
      else r.t += dt;
      while (r.ev[r.ei]?.[0] <= r.t) this.happen(...r.ev[r.ei++].slice(1));
      if (this[key] !== r) continue; // an event replaced the clip
      show?.(r);
      if (r.t < r.dur || r.c.stay) continue;
      if (key === 'main') over = r;
      else gone = r;
    }
    if (gone && this.fireC === gone) this.fireC = null;
    if (!over || this.main !== over) return;
    this.main = null;
    this.ended();
    over.then?.();
    if (over.then && this.main) this.main.t = over.t - over.dur; // clips in a row do not lose time to the frame rate
    if (!this.main) this.onEvent('done:' + over.name);
  }
  /** a clip is over, before anything follows */
  ended() {}
  /** evenly down and up again; what the hands are busy with has it up already */
  lower(dt, sprinting, raise) {
    this.sprint = clamp(this.sprint + (sprinting && !this.main ? dt / LOWER : -dt / readyIn(this.id, raise)), 0, 1);
  }
  /** s: { sprint, raise } and whatever a picture needs besides */
  update(dt, s) {
    this.run(dt);
    this.lower(dt, s.sprint, s.raise);
  }
}
