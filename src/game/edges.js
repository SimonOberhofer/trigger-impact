// Where a hook gets hold: only on edges somebody can pull up on and stand behind. The hook, the point that shows where it will land, the bots and
// test/edges.mjs all ask here, so none of them can say anything else than the others.
import { V, clamp } from '../util.js';
import { MOVE } from '../physics.js';
import { climbAt } from '../climb.js';

/**
 * near: no edge closer than this. aid: degrees beside the line of sight within which an edge is found, step: between two looks for it. above: metres from
 * where the wall is hit up to its top. deep: how far behind the face the top is felt for, rail: how much lower it may go on behind, sill: and how
 * much higher. tall: an edge lower than this above the ground in front is for the legs. down: metres below the eye
 */
const EDGES = { near: 2.5, aid: 4.8, step: 0.8, above: 1.2, deep: 0.07, rail: 1.3, sill: 0.3, tall: 2, down: 2.1 };
/** an edge that has been found is kept in degrees beside the line of sight, and another one has to be so much nearer to it to take over from `near` on:
 *  between two looks for a new one lie gaps, and without this the point would jump and flicker while one turns. slide: metres along it in one frame */
const KEEP = { aid: 6, near: 1.5, better: 1.5, slide: 3 };
/** how far a body may be pushed out of walls on its way over the edge, and how much thinner than usual it is for that */
const ROOM = { most: 0.06, r: MOVE.radius - 0.06 };
/** the shares of the climb at which there has to be room */
const WAY = [0.15, 0.6, 0.8, 1];
const DOWN = V(0, -1, 0),
  res = { n: V(), wn: V() };
/** in this order: what is nearest to the line of sight wins */
const LOOKS = [0];
for (let a = EDGES.step; a <= EDGES.aid + 0.01; a += EDGES.step) LOOKS.push(-a, a);

/** the top right behind a face: from above, and not if that is already inside of something */
function topAt(col, p, n, deep, up, down) {
  const h = col.ray(V(p.x - n.x * deep, p.y + up, p.z - n.z * deep), DOWN, up + down);
  return h && !h.back && h.normal.y > 0.7 ? h.point.y : null;
}
/** whether a body gets from hanging there to standing on it. The legs brush along the wall, so once it goes in only what is above the edge counts */
function room(col, lip, n, floor) {
  return WAY.every(u => {
    const { down, out, crouch } = climbAt(u),
      low = Math.max(lip.y - down, floor),
      feet = out > ROOM.r ? low : Math.max(low, lip.y),
      want = V(lip.x + n.x * out, feet + 0.03, lip.z + n.z * out),
      at = want.clone();
    col.resolve(at, low - feet + MOVE.height + (MOVE.crouchH - MOVE.height) * crouch, ROOM.r, res);
    return at.distanceTo(want) < ROOM.most;
  });
}
/** the edge above the place where the ray hit a wall: { at: on top of the lip, n: level, away from the wall, floor: as low as feet get in front of it,
 *  stand: where one is afterwards }, or null */
function edgeOver(col, eye, h) {
  const L = Math.hypot(h.normal.x, h.normal.z);
  if (h.back || L < 0.85) return null;
  let n = V(h.normal.x / L, 0, h.normal.z / L);
  const y = topAt(col, h.point, n, EDGES.deep, EDGES.above, 0.1);
  if (y === null || y < eye.y - EDGES.down) return null;
  // the face right below the top: a wall may lean, or a gutter stand out from it
  const face = col.ray(V(h.point.x + n.x * 0.5, y - 0.04, h.point.z + n.z * 0.5), n.clone().negate(), 0.7);
  if (!face || face.back || Math.abs(face.normal.y) > 0.5) return null;
  n = face.normal.clone().setY(0).normalize();
  const near = topAt(col, face.point, n, EDGES.deep, 0.3, 0.1),
    far = topAt(col, face.point, n, 0.4, EDGES.sill + 0.1, EDGES.rail + 0.3);
  if (near === null || far === null || far > near + EDGES.sill) return null;
  const at = V(face.point.x, Math.max(near, far), face.point.z),
    front = col.ray(V(at.x + n.x * 0.45, at.y + 0.1, at.z + n.z * 0.45), DOWN, 60),
    floor = front ? front.point.y : -Infinity;
  if (at.y - floor < EDGES.tall || !col.los(eye, V(at.x + n.x * 0.05, at.y + 0.03, at.z + n.z * 0.05)) || !room(col, at, n, floor)) return null;
  return { at, n, floor, stand: V(at.x - n.x * 0.4, far, at.z - n.z * 0.4) };
}
const off = (eye, d, e) => (e.at.clone().sub(eye).angleTo(d) * 180) / Math.PI;
/** the edge `was` again, where the line of sight crosses it now. Where it ends, the point comes to rest */
function along(col, eye, d, range, was) {
  const { at, n } = was,
    turn = -n.z * d.z - n.x * d.x, // how much the line of sight goes across the edge and not along it
    k = Math.abs(turn) < 0.05 ? 0 : clamp(-((at.x - eye.x) * d.z - (at.z - eye.z) * d.x) / turn, -KEEP.slide, KEEP.slide);
  for (const part of [1, 0.5, 0]) {
    const way = V(at.x - n.z * k * part, at.y - 0.06, at.z + n.x * k * part).sub(eye),
      far = way.length();
    if (far < EDGES.near || far > range) continue;
    const h = col.ray(eye, way.normalize(), range + 1),
      e = h && edgeOver(col, eye, h);
    if (e && Math.abs(e.at.y - at.y) < 0.25 && e.n.dot(n) > 0.9 && e.at.distanceTo(eye) < range) return e;
  }
  return null;
}
/** the edge somebody means who looks from `eye` along d, no further away than range; fine() may refuse one. was: the one they meant a moment ago, which
 *  stays as long as it is about as near: then it is `kept` */
export function edgeAt(col, eye, d, range, fine = () => true, was = null) {
  const old = was && along(col, eye, d, range, was),
    a = old && fine(old) ? off(eye, d, old) : Infinity;
  if (a < KEEP.near) return { ...old, kept: true };
  const e = look(col, eye, d, range, fine);
  return a < KEEP.aid && !(e && off(eye, d, e) + KEEP.better < a) ? { ...old, kept: true } : e;
}
function look(col, eye, d, range, fine) {
  const yaw = Math.atan2(d.x, d.z),
    pitch = Math.asin(clamp(d.y, -1, 1)),
    way = V();
  for (const a of LOOKS) {
    const q = pitch + (a * Math.PI) / 180;
    if (Math.abs(q) > 1.5) continue;
    way.set(Math.sin(yaw) * Math.cos(q), Math.sin(q), Math.cos(yaw) * Math.cos(q));
    const h = col.ray(eye, way, range + 1);
    if (!h || h.dist < EDGES.near) continue;
    const e = edgeOver(col, eye, h);
    if (!e) continue;
    way.copy(e.at).sub(eye);
    const far = way.length();
    if (far < EDGES.near || far > range || way.angleTo(d) > (EDGES.aid * Math.PI) / 180 + 0.01) continue;
    if (fine(e)) return e;
  }
  return null;
}
