// Over the edge of a roof at the end of the rope: hang, pull up, a foot over it, stand up. Everything that has to do with it goes by the share `u` of
// the way, 0 to 1: the body (physics.js), the hands on the screen and the soldiers. So it is the same at every edge and with every weapon, and the hands
// lie on the real edge. How long it takes is CLIMB.time in physics.js.
// A climb is { at, n }: a point of the edge, on top of it, and the level direction away from the wall.
import * as THREE from 'three';
import { V, lerp, smooth } from './util.js';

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
export const awayAt = u => span(u, 0, 0.1) * (1 - span(u, 0.66, 0.97));
/** when each hand gets hold of the edge and when it lets go. The left one comes from the rope and carries the weight to the end */
const HOLD = { [-1]: [-0.05, 0.05, 0.64, 0.76], 1: [0.03, 0.14, 0.56, 0.68] };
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
