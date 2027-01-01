// What the radar shows of a map: a plan of every floor, worked out from the shape people bump into. src/ui/radar.js only draws it.
import { V } from './util.js';

/** cells of a plan per metre, and how far it reaches past the edge of the map in metres */
export const PER = 4;
const RIM = 2,
  /** what somebody on a floor sees of it, in metres above it: floor up to `step`, then it is in the way up to `head`. Below `drop` it is another floor */
  STEP = 0.8,
  HEAD = 1.95,
  DROP = -1.3,
  DEEP = 6,
  DOWN = V(0, -1, 0);
/** kinds of cells: nothing there, floor, stairs, a floor further down, in the way, and the line around that */
export const [NONE, FLOOR, STAIRS, LOWER, BLOCK, EDGE] = [0, 1, 2, 3, 4, 5];

/** the heights people walk on: as few as possible, so that every place is close to one of them */
function floorsOf(nav) {
  let left = nav.N.filter(n => nav.ok[n.id]).map(n => n.y);
  const all = left.length,
    floors = [];
  while (left.length > all * 0.015 && floors.length < 8) {
    const tally = new Map();
    for (const y of left) tally.set(Math.round(y * 2) / 2, (tally.get(Math.round(y * 2) / 2) || 0) + 1);
    const most = [...tally].reduce((a, b) => (b[1] > a[1] ? b : a))[0],
      here = left.filter(y => Math.abs(y - most) <= 0.8);
    floors.push(here.reduce((a, b) => a + b, 0) / here.length);
    left = left.filter(y => Math.abs(y - most) > 0.8);
  }
  return floors;
}

/** one after the other, bit by bit: { y: height of the floor, X, Z: how far it reaches from the middle, w, h, cells } */
export function* plansOf(nav, bounds) {
  const plans = [],
    at = V();
  for (const y of floorsOf(nav)) {
    const [X, Z] = [bounds.x + RIM, bounds.z + RIM],
      [w, h] = [X, Z].map(v => Math.round(v * 2 * PER)),
      cells = new Uint8Array(w * h),
      kind = (x, z) => {
        const hit = nav.col.ray(at.set(x, y + HEAD, z), DOWN, HEAD + DEEP);
        if (!hit) return NONE;
        const up = hit.point.y - y;
        if (hit.back || up > STEP) return BLOCK;
        if (up < DROP) return LOWER;
        return hit.normal.y < 0.97 ? STAIRS : FLOOR;
      },
      open = (i, j) => i >= 0 && j >= 0 && i < w && j < h && cells[j * w + i] > NONE && cells[j * w + i] < BLOCK;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) cells[j * w + i] = kind((i + 0.5) / PER - X, (j + 0.5) / PER - Z);
      yield;
    }
    // whatever is in the way gets a bright line where the floor begins
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++)
        if (cells[j * w + i] === BLOCK && (open(i - 1, j) || open(i + 1, j) || open(i, j - 1) || open(i, j + 1))) cells[j * w + i] = EDGE;
    plans.push({ y, X, Z, w, h, cells });
  }
  return plans;
}
