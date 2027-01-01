// How a weapon is held and how it moves, worked out from what it is: its shape (measured on the model), its weight (`kg`) and the way it is
// carried (`held`). Both the hands on the screen and the soldiers go by this, so a new weapon needs no pose of its own.
//   held   nothing for a stock at the shoulder, `pistol` for two stretched arms, `tube` on top of the shoulder, `blade` for a knife
import * as THREE from 'three';
import { clamp } from '../util.js';

/** the weapon everything is compared with: a carbine of this weight and this inertia */
const KG = 3.4,
  TURN = 0.17;
/**
 * In front of the eyes, in metres and degrees.
 * at     where the grip is: [right, down, ahead]; down is counted from the line of sight for half of its height, so high sights do not fill the picture
 * run    what sprinting adds: [x, y, z, pitch, yaw, roll]
 * one    it runs with one hand; swing: metres that arm goes up and down
 */
const WAYS = {
  stock: { at: [0.13, -0.107, -0.385], run: [-0.03, -0.062, 0.05, 13, 40, 12] },
  tube: { at: [0.15, -0.135, -0.34], run: [-0.01, -0.075, 0.06, 22, 24, -6] },
  pistol: { at: [0.14, -0.087, -0.43], run: [0.01, -0.06, 0.06, 28, 14, 10], one: true, swing: 0.018 },
  blade: { run: [0.02, -0.04, 0.025, 4, 6, 8], one: true, swing: 0.032 }
};
const box = new THREE.Box3(),
  known = {};

/**
 * m: a weapon from models.js. Returns
 * rear, front   metres from the grip to both ends
 * heavy         its weight, and `slow` its inertia around the grip, both 1 for a carbine
 * move, turn    swings a second of a hand that carries it there or turns it, for the springs in motion.js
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
    long = rear + front,
    mid = (front - rear) / 4, // what is heavy lies near the grip
    heavy = m.kg / KG,
    slow = (m.kg * ((long * long) / 12 + mid * mid)) / TURN,
    wide = Math.max(0, box.max.x - box.min.x - 0.06),
    // a long weapon is turned less across the body, a heavy one hangs lower
    across = clamp((0.75 / long) ** 0.4, 0.75, 1.1),
    [x, y, z, rx, ry, rz] = w.run;
  return (known[id] = {
    held,
    rear,
    front,
    heavy,
    slow,
    move: clamp(5.4 * heavy ** -0.32, 3.4, 7.2),
    turn: clamp(5.2 * slow ** -0.22, 3.2, 7.2),
    hip: m.hip || [w.at[0] - m.sight.x + wide * 0.2, w.at[1] - m.sight.y / 2, w.at[2]],
    run: [x, y - 0.012 * clamp(heavy - 1, 0, 2), z, rx, held === 'stock' ? ry * across : ry, rz],
    one: !!w.one,
    swing: w.swing || 0
  });
}
