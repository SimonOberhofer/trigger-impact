// How a soldier carries a weapon. Nothing here is about one weapon: where the stock ends, how far the supporting hand can be and how heavy
// it is comes from wayOf() in weapons/hold.js. Lengths in metres, angles in radians, x to the right, y up from the collar bone's base.
import { wayOf } from '../weapons/hold.js';

/**
 * stock   whether the third-person model has a shoulder stock beside the cheek
 * relief  extra clearance along the bore when looking straight up
 * butt    from the grip back to the point that rests against the shoulder; for a pistol the length of the arms
 * x, y, z that point on the body; the weapon turns around it when looking up and down
 * blade   how far the body turns sideways behind the weapon
 * dip     how far the muzzle sinks while nobody is being shot at, `drop` by how much the whole weapon
 * meet    how far the weapon may leave that point to come up to the eye behind the sight, see poseHead(). The neck does not do it
 * run     place and angles [x, y, z, pitch, yaw, roll] while sprinting, `rest` the same while standing around in the menu,
 * lay     how the hand under a barrel lies around it then: turned [around the barrel, across it], in radians. Behind the sight the palm looks up, and
 *         an arm that hangs down would have to twist for that. `steep` the same with the muzzle straight down. A hand around a post stays as it is
 * work    the same while reloading
 *         (for one hand only the angles count: it swings with the arms)
 * one     the same while the other hand is busy with something else
 * low     the same while nobody is being attacked, for what is not aimed
 * free    one hand is enough: where the other fist waits while something is going on, `loose` the same while standing around in the menu
 */
const WAYS = {
  stock: {
    stock: true,
    relief: 0.068,
    x: 0.052,
    y: 0.375,
    z: -0.075,
    blade: 0.38,
    dip: 0.2,
    drop: 0.055,
    meet: 0.08,
    run: [0.12, 0.17, -0.3, 0.42, 0.98, -0.12],
    rest: [0.089, 0.047, -0.313, 0.59, 0.592, 0.068],
    lay: [-0.28, -0.07],
    steep: [-0.75, 0.3],
    work: [0.08, 0.24, -0.3, 0.2, 0.26, 0.12],
    one: [0.19, 0.15, -0.22, -0.32, 0.02, -0.16]
  },
  pistol: {
    butt: 0.47,
    x: 0.05,
    y: 0.4,
    z: 0,
    blade: 0.06,
    dip: 0.42,
    drop: 0.07,
    meet: 0.08,
    run: [0, 0, 0, 0, 0.3, 0.1],
    rest: [0.04, 0.02, -0.29, -0.75, 0.18, 0],
    work: [0.05, 0.27, -0.36, 0.1, 0.1, 0],
    one: [0.18, 0.12, -0.3, -0.25, 0.05, 0]
  },
  blade: {
    butt: 0.36,
    x: 0.17,
    y: 0.3,
    z: 0,
    gy: 0.3,
    blade: 0.3,
    dip: 0.05,
    drop: 0.03,
    free: [-0.16, 0.22, -0.414],
    loose: [-0.3, -0.17, -0.09],
    low: [0.21, 0.12, -0.28, -0.25, 0.4, 0.1],
    meet: 0,
    run: [0, 0, 0, -0.9, 0.3, 0.1],
    rest: [0.29, -0.11, -0.15, -0.75, 0.1, 0.1],
    work: [0.08, 0.32, -0.36, 0, 0.1, 0]
  },
  tube: {
    butt: 0.3,
    x: 0.2,
    y: 0.492,
    z: 0.0,
    gy: 0.409,
    blade: 0.3,
    dip: -0.1,
    drop: 0,
    meet: 0.04,
    run: [0.19, 0.41, -0.22, 0.06, 0.06, 0],
    rest: [0.11, 0.121, -0.252, 0.366, 0.581, -0.023],
    lay: [-0.11, 0.3],
    work: [0.15, 0.27, -0.13, 0.22, 0.16, 0]
  }
};
/** height of the eye above the base of the chest when it is down behind the sight */
const EYE = 0.542,
  /** how far in front of the shoulder the supporting hand can be, in metres: on a longer weapon it lies further back than where the hands on the screen do */
  REACH = 0.57,
  FLAT = [0, 0],
  ready = {};
/** the hold of a weapon, with everything filled in */
export function holdOf(id, model) {
  if (ready[id]) return ready[id];
  const way = wayOf(id, model),
    w = WAYS[way.held],
    under = model.L?.[3] === 'U' || way.held === 'tube';
  return (ready[id] = {
    ...w,
    butt: w.butt ?? way.rear,
    way,
    gy: w.gy ?? EYE - model.sight.y,
    back: w.stock ? Math.max(0, way.rear + model.L[2] - REACH) : 0,
    lay: (under && w.lay) || FLAT,
    steep: (under && w.steep) || FLAT
  });
}
