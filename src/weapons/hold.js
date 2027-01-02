// How a weapon is held and how it moves, worked out from what it is: its shape (measured on the model), its weight (`kg`) and the way it is
// carried (`held`). Both the hands on the screen and the soldiers go by this, so a new weapon needs no pose of its own.
//   held   nothing for a stock at the shoulder, `pistol` for two stretched arms, `tube` on top of the shoulder, `blade` for a knife
import * as THREE from 'three';
import { clamp } from '../util.js';

/** the weapon everything is compared with: a carbine of this weight */
const KG = 3.4;
/**
 * In front of the eyes, in metres and degrees.
 * at     where the grip is: [right, down, ahead]. So close that the stock is out of the picture and the front hand in the middle of what is seen
 * run    what sprinting adds: [x, y, z, pitch, yaw, roll]
 * one    it runs with one hand; swing: metres that arm goes up and down
 */
const WAYS = {
  stock: { at: [0.152, -0.187, -0.32], run: [-0.012, -0.05, 0.03, 13, 40, 12] },
  tube: { at: [0.16, -0.22, -0.3], run: [0, -0.075, 0.05, 22, 24, -6] },
  pistol: { at: [0.145, -0.138, -0.42], run: [0, -0.05, 0.05, 28, 14, 10], one: true },
  blade: { run: [0.02, -0.04, 0.025, 4, 6, 8], one: true, swing: 0.02 }
};
const box = new THREE.Box3(),
  known = {};

/**
 * m: a weapon from models.js. Returns
 * rear, front   metres from the grip to both ends
 * heavy         its weight, 1 for a carbine
 * move          swings a second of a hand that carries it somewhere, for the springs in motion.js
 * hip, run, one, swing   see WAYS
 */
export function wayOf(id, m) {
  if (known[id]) return known[id];
  m.group.updateMatrixWorld(true);
  box.setFromObject(m.group, true);
  const held = m.held || 'stock',
    w = WAYS[held],
    rear = box.max.z,
    front = -box.min.z,
    heavy = m.kg / KG,
    wide = Math.max(0, box.max.x - box.min.x - 0.06),
    [x, y, z, rx, ry, rz] = w.run;
  return (known[id] = {
    held,
    rear,
    front,
    heavy,
    move: clamp(5.4 * heavy ** -0.32, 3.4, 7.2),
    hip: m.hip || [w.at[0] + wide * 0.2, w.at[1], w.at[2]],
    run: [x, y - 0.012 * clamp(heavy - 1, 0, 2), z, rx, ry, rz], // a heavy one hangs lower
    one: !!w.one,
    swing: w.swing || 0
  });
}
