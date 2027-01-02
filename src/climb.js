// Over the edge of a roof at the end of the rope: hang, pull up, a foot over it, stand up. Everything that has to do with it goes by the share `u` of
// the way, 0 to 1: the body (physics.js), the hands on the screen and the soldiers. So it is the same at every edge and with every weapon, and the hands
// lie on the real edge. How long it takes is CLIMB.time in physics.js.
// A climb is { at, n }: a point of the edge, on top of it, and the level direction away from the wall.
import * as THREE from 'three';
import { track } from './weapons/clips.js';
import { V, angDiff, clamp, lerp, smooth } from './util.js';

/** 0 before a, 1 after b, and soft at both ends */
const span = (u, a, b) => smooth((u - a) / (b - a));
/**
 * Where the body is: `down`, metres of the feet below the edge, `out`, metres of its middle away from the wall, `crouch`, how far it is bent.
 * It pulls twice: with the arms until they are straight, and then up on its foot
 */
export const climbAt = u => ({
  down: 1.85 - 0.12 * span(u, 0, 0.14) - 0.93 * span(u, 0.12, 0.52) - 0.8 * span(u, 0.46, 0.84),
  out: 0.42 - 0.06 * span(u, 0.1, 0.5) - 0.76 * span(u, 0.5, 0.96),
  crouch: 0.75 * (span(u, 0.42, 0.66) - span(u, 0.74, 1))
});
/** how far the weapon is away, hanging from its sling. The hand that holds it comes back for it first */
export const awayAt = u => span(u, 0, 0.2) * (1 - span(u, 0.64, 0.95));
/** when each hand gets hold of the edge and when it lets go. The left one comes from the rope and carries the weight to the end */
const HOLD = { [-1]: [-0.05, 0.05, 0.64, 0.76], 1: [-0.02, 0.06, 0.56, 0.68] };
/** metres between the middle and each hand */
const WIDE = 0.23;
/** the fingers while they hang over the edge, and while the whole hand presses on top of it; the numbers are those of POSE in weapons/handshape.js */
const HANG = [14, 74, 30, 4, 16, 76, 32, 1, 18, 78, 34, -2, 22, 78, 34, -6, 30, 6, -30, 10, 20, 0, 0, 0],
  PRESS = [4, 12, 8, 8, 4, 12, 8, 2, 6, 13, 9, -4, 8, 14, 10, -11, 46, 8, -40, 6, 8, 0, 0, 0];
const across = V(),
  up = V(0, 1, 0),
  m = new THREE.Matrix4(),
  tilt = new THREE.Quaternion();
/**
 * A hand on the edge, in the world. side: 1 right, -1 left, size: how large it is. Fills out: { p, q, k, pose }, k: how firmly it is there, 0 is not at all.
 * First the palm is on the wall and the fingers hang over the edge, then it turns over its heel and presses down from above
 */
export function handOn({ at, n }, side, u, size, out) {
  const [a, b, c, d] = HOLD[side],
    press = span(u, 0.2, 0.44);
  out.k = span(u, a, b) * (1 - span(u, c, d));
  across.crossVectors(up, n); // to the right of whoever looks at the wall
  // flat on top: fingers ahead, palm down
  m.makeBasis(up.clone().multiplyScalar(side), across.clone().multiplyScalar(-side), n);
  out.q.setFromRotationMatrix(m);
  tilt.setFromAxisAngle(up, side * lerp(-0.05, 0.3, press)); // the elbows go out while it presses, and the fingers point in
  out.q.premultiply(tilt);
  tilt.setFromAxisAngle(across, lerp(1.2, 0.1, press));
  out.q.premultiply(tilt);
  out.p
    .copy(at)
    .addScaledVector(across, side * WIDE)
    .addScaledVector(n, lerp(0.028, -0.055, press) * size)
    .addScaledVector(up, lerp(-0.045, 0.004, press) * size);
  for (let i = 0; i < PRESS.length; i++) out.pose[i] = lerp(HANG[i], PRESS[i], press);
  return out;
}
export const handOf = () => ({ p: V(), q: new THREE.Quaternion(), k: 0, pose: [...PRESS] });
/** where the eyes go by themselves, radians up and down: to the hands that hang above, down on them while they press, and ahead again */
export const gazeAt = u => 0.4 * (1 - span(u, 0.12, 0.42)) - 0.95 * span(u, 0.16, 0.46) * (1 - span(u, 0.58, 0.92));
/**
 * How far the view turns by itself while climbing, so that the hands are seen whatever the player looks at; at the end it is where they point it.
 * Only the picture turns, never the aim. Returns [yaw, pitch] to add
 */
export function gaze({ n, u }, yaw, pitch) {
  const k = span(u, 0, 0.16) * (1 - span(u, 0.6, 0.95));
  return [0.7 * k * clamp(angDiff(yaw, Math.atan2(n.x, n.z)), -0.9, 0.9), 0.8 * k * (gazeAt(u) - pitch)];
}
/**
 * The rest of a soldier on the way. FEET: [u, to the right, above the edge, out from the wall, how far the toes point up in degrees] of an ankle: both push
 * off the wall, the right one comes over the edge first and the body gets up on it. LEAN: how far the trunk leans over, radians, and the hips back, metres
 */
const FEET = {
    L: [
      [0, -0.11, -1.76, 0.5, -35],
      [0.11, -0.12, -1.6, 0.4, 0],
      [0.18, -0.13, -1.22, 0.17, 40],
      [0.33, -0.13, -1.22, 0.17, 30],
      [0.43, -0.13, -0.74, 0.18, 35],
      [0.58, -0.13, -0.74, 0.19, 5],
      [0.68, -0.16, -0.24, 0.36, -45],
      [0.76, -0.17, 0.2, 0.14, -35],
      [0.87, -0.14, 0.09, -0.5, 0],
      [1, -0.13, 0.09, -0.53, 0]
    ],
    R: [
      [0, 0.11, -1.74, 0.48, -35],
      [0.17, 0.12, -1.5, 0.36, 0],
      [0.25, 0.13, -0.97, 0.17, 40],
      [0.39, 0.13, -0.97, 0.17, 20],
      [0.48, 0.17, -0.45, 0.3, 10],
      [0.58, 0.18, 0.16, 0.12, 15],
      [0.65, 0.16, 0.09, -0.22, 0],
      [1, 0.14, 0.09, -0.26, 0]
    ]
  },
  LEAN = [
    [0, -0.03, 0],
    [0.14, 0.06, 0.02],
    [0.36, 0.2, 0.04],
    [0.58, 0.55, 0.16],
    [0.72, 0.5, 0.14],
    [1, 0.06, 0]
  ];
/** Where a foot is, side: 'L' or 'R', [to the right, above the edge, out from the wall, degrees] */
export const footAt = (side, u, out = []) => track(FEET[side], u, out);
export const leanAt = (u, out = []) => track(LEAN, u, out);
/** how much of a soldier does what the climb wants, and how much still what it did before or does next */
export const firmAt = u => span(u, -0.04, 0.1) * (1 - span(u, 0.86, 1));
/**
 * How far somebody is whose body is at p. Others arrive late and a film runs slower or faster, so the picture of a body goes by where that body is and
 * not by a clock: hands and feet then fit it whatever happens in between
 */
export function shareOf({ at, n }, p) {
  const left = at.y - p.y + (p.x - at.x) * n.x + (p.z - at.z) * n.z;
  let a = 0,
    b = 1;
  for (let i = 0; i < 12; i++) {
    const u = (a + b) / 2,
      c = climbAt(u);
    if (c.down + c.out > left) a = u;
    else b = u;
  }
  return b;
}
