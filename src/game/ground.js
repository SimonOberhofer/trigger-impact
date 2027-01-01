// The ground that belongs to a zone: what of the circle around its middle can be walked to from there without leaving it. So nobody counts through a
// wall, from the floor below or above a drop, and what is drawn on the ground (zones.js) is exactly what counts. Worked out with the map, see survey.js.
import { V } from '../util.js';

/** the circle: metres, and into how many parts all around and from the middle to the rim it is cut */
export const CIRCLE = { r: 3.2, turns: 96, rings: 16 };
/** metres. over: what is lower than this is cover inside of the area, what is higher is a wall; down, up: how far the floor may lie below and
 *  above the middle; head: room somebody needs above it */
const GROUND = { over: 1.3, down: 1, up: 1.4, head: 1.1 },
  /** feet this far below and above the floor of their part still stand or jump on it */
  FEET = { below: 0.6, above: 2.4 };
const DOWN = V(0, -1, 0),
  UP = V(0, 1, 0);

const { r: R, turns: T, rings: K } = CIRCLE;
/** the middle of part k, t, seen from the middle of the circle */
const spot = (k, t) => {
  const a = ((t + 0.5) / T) * 2 * Math.PI,
    r = ((k + 0.5) / K) * R;
  return [Math.cos(a) * r, Math.sin(a) * r];
};

/** The floor of every part as metres above c, NaN where it does not belong: part k, t is number k * turns + t */
export function* groundOf(col, c, pads = []) {
  const floor = new Float32Array(T * K).fill(NaN),
    tried = new Set(),
    line = [];
  const enter = (k, t, x0, y0, z0) => {
    const i = k * T + t;
    if (k >= K || !Number.isNaN(floor[i])) return;
    const [dx, dz] = spot(k, t),
      x = c.x + dx,
      z = c.z + dz,
      eye = y0 + GROUND.over;
    if (!col.los(V(x0, eye, z0), V(x, eye, z))) return;
    if (tried.has(i)) return;
    tried.add(i); // the floor is the same from wherever one comes
    const h = col.ray(V(x, eye, z), DOWN, eye - c.y + GROUND.down);
    if (!h || h.back || h.normal.y < 0.6 || h.point.y > c.y + GROUND.up || col.ray(V(x, h.point.y + 0.05, z), UP, GROUND.head)) return;
    // whoever steps on a pad is gone
    if (pads.some(q => Math.hypot(x - q.a.x, z - q.a.z) < q.r && Math.abs(h.point.y - q.a.y) < 0.5)) return;
    floor[i] = h.point.y - c.y;
    line.push(i);
  };
  for (let t = 0; t < T; t++) enter(0, t, c.x, c.y, c.z);
  for (let n = 0; n < line.length; n++) {
    if (!(n % 64)) yield;
    const i = line[n],
      k = Math.floor(i / T),
      t = i % T,
      [dx, dz] = spot(k, t),
      at = [c.x + dx, c.y + floor[i], c.z + dz];
    enter(k + 1, t, ...at);
    if (k) enter(k - 1, t, ...at);
    enter(k, (t + 1) % T, ...at);
    enter(k, (t + T - 1) % T, ...at);
  }
  return floor;
}
/** of all zones of a map */
export function* groundsOf(col, { zones = [], pads }) {
  const all = [];
  for (const c of zones) all.push(yield* groundOf(col, c, pads));
  return all;
}
/** the floor under x, z as metres above the middle c, NaN outside */
export function floorAt(floor, c, x, z) {
  const dx = x - c.x,
    dz = z - c.z,
    k = Math.floor((Math.hypot(dx, dz) / R) * K),
    t = Math.floor((Math.atan2(dz, dx) / (2 * Math.PI) + 1) * T) % T;
  return k < K ? floor[k * T + t] : NaN;
}
/** does somebody with the feet at p stand in it? */
export const onGround = (floor, c, p) => {
  const up = p.y - c.y - floorAt(floor, c, p.x, p.z);
  return up > -FEET.below && up < FEET.above; // not a number: no
};
/** a place in it, at most r metres from the middle c; dice gives 0 to 1 */
export function placeIn(floor, c, r, dice = Math.random) {
  for (let n = 0; n < 12; n++) {
    const a = dice() * 2 * Math.PI,
      d = (0.15 + 0.85 * dice()) * Math.min(r, R * 0.9),
      x = c.x + Math.cos(a) * d,
      z = c.z + Math.sin(a) * d,
      y = floorAt(floor, c, x, z);
    if (!Number.isNaN(y)) return V(x, c.y + y, z);
  }
  return c.clone();
}
/**
 * What is drawn of it, as a list of corners around the middle: [x, y, z, kind, k, soft] with kind 0 the floor (k: share of the way to the rim), 1 the line at
 * the rim, 2 the glow above it (k: share of its height).
 * soft: 0 where the ground ends at a wall or a drop, so that it fades out there and nobody sees of what parts it is made. water: how deep it is under water there.
 */
export function drawingOf(floor, water = 0) {
  const out = [],
    LINE = 0.09,
    GLOW = 1.1,
    at = (k, t) => (k < 0 || k >= K ? NaN : floor[k * T + ((t + T) % T)]),
    /** the corner between four parts: those of about the same height meet there, so that a slope is smooth and a step stays one */
    corner = (k, t, y) => {
      const near = [at(k, t), at(k, t - 1), at(k - 1, t), at(k - 1, t - 1)].filter(q => Math.abs(q - y) < 0.15);
      return Math.max(water, near.reduce((s, q) => s + q, 0) / near.length);
    },
    whole = (k, t) => +[at(k, t), at(k, t - 1), at(k - 1, t), at(k - 1, t - 1)].every((q, i) => !Number.isNaN(q) || (i < 2 ? k === K : !k)),
    put = (r, t, y, kind, k, soft = 1) => {
      const a = (t / T) * 2 * Math.PI;
      out.push([Math.cos(a) * r, y, Math.sin(a) * r, kind, k, soft]);
    },
    sheet = (a, b, c, d) => {
      for (const q of [a, b, c, b, d, c]) put(...q);
    };
  for (let k = 0; k < K; k++)
    for (let t = 0; t < T; t++) {
      const y = at(k, t);
      if (Number.isNaN(y)) continue;
      const [r0, r1] = [(k / K) * R, ((k + 1) / K) * R],
        y1 = [corner(k + 1, t, y), corner(k + 1, t + 1, y)];
      sheet(
        [r0, t, corner(k, t, y) + 0.05, 0, k / K, whole(k, t)],
        [r1, t, y1[0] + 0.05, 0, (k + 1) / K, whole(k + 1, t)],
        [r0, t + 1, corner(k, t + 1, y) + 0.05, 0, k / K, whole(k, t + 1)],
        [r1, t + 1, y1[1] + 0.05, 0, (k + 1) / K, whole(k + 1, t + 1)]
      );
      if (k < K - 1) continue;
      sheet([R - LINE, t, y1[0] + 0.06, 1, 0], [R, t, y1[0] + 0.06, 1, 0], [R - LINE, t + 1, y1[1] + 0.06, 1, 0], [R, t + 1, y1[1] + 0.06, 1, 0]);
      sheet([R, t, y1[0], 2, 0], [R, t, y1[0] + GLOW, 2, 1], [R, t + 1, y1[1], 2, 0], [R, t + 1, y1[1] + GLOW, 2, 1]);
    }
  return out;
}
