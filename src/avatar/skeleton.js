// Bones of the soldier: their lengths, how a limb bends, and the pose in which clothes and equipment are fitted.
import * as THREE from 'three';
import { FEW } from '../weapons/handshape.js';
import { V, clamp } from '../util.js';

export const THIGH = 0.43,
  SHIN = 0.385,
  UPPER = 0.292,
  FORE = 0.262;
export const SIDES = [
  ['L', -1],
  ['R', 1]
];
const mm = new THREE.Matrix4();
/**
 * Bends a limb of two bones (a and b long) from its root to a target, with the joint towards `pole`. Bones hang along -y.
 * pads: which way the pads on the joint look, 1 for elbows (+z), -1 for knees (-z). Returns the end that was really reached.
 */
export function ik(root, tgt, pole, a, b, A, B, pads) {
  const d = tgt.clone().sub(root),
    L = clamp(d.length(), Math.abs(a - b) + 0.02, a + b - 0.002);
  d.normalize();
  const c = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1),
    s = Math.sqrt(1 - c * c),
    side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(),
    joint = root
      .clone()
      .addScaledVector(d, a * c)
      .addScaledVector(side, a * s),
    end = root.clone().addScaledVector(d, L);
  const set = (o, p, to) => {
    const y = p.clone().sub(to).normalize(),
      z = side.clone().multiplyScalar(pads);
    z.addScaledVector(y, -z.dot(y)).normalize();
    o.position.copy(p);
    o.quaternion.setFromRotationMatrix(mm.makeBasis(y.clone().cross(z), y, z));
  };
  set(A, root, joint);
  set(B, joint, end);
  return end;
}
/** place and turn of every bone in the fitting pose: legs straight, arms half raised and bent, in the middle of what they do later */
export const FIT = {};
const at = (n, x, y, z) => ((FIT[n] = new THREE.Object3D()).position.set(x, y, z), FIT[n]);
at('pelvis', 0, 0.905, 0.02);
at('chest', 0, 1.01, 0.02);
at('neck', 0, 1.42, 0.02);
at('head', 0, 1.57, 0.005);
for (const [n, s] of SIDES) {
  at('th' + n, s * 0.1, 0.855, 0.02);
  at('sh' + n, s * 0.1, 0.855 - THIGH, 0.02);
  at('ft' + n, s * 0.1, 0.855 - THIGH - SHIN, 0.02);
  const end = ik(V(s * 0.222, 1.342, 0.02), V(s * 0.2, 1.17, -0.38), V(s * 0.56, -1, 0.08), UPPER, FORE, at('ua' + n), at('fa' + n), 1);
  at('hd' + n, ...end).quaternion.copy(FIT['fa' + n].quaternion);
}
// Cloth pivots share the limb's bind origin. They only deform the live mesh.
export const CLOTH = {};
for (const [n] of SIDES) {
  for (const [pivot, limb] of [
    ['hip', 'th'],
    ['cap', 'ua']
  ]) {
    CLOTH[pivot + n] = limb + n;
    at(pivot + n, ...FIT[limb + n].position);
  }
}

// Share rotation between trunk and limb to limit pinching at the joint.
// When the knee lifts, let the cloth fold below the belt.
const relative = new THREE.Quaternion(),
  offset = V();
export function drape(b) {
  for (const [n] of SIDES) {
    const thigh = b['th' + n],
      hip = b['hip' + n],
      arm = b['ua' + n],
      cap = b['cap' + n];
    hip.quaternion.copy(b.pelvis.quaternion).slerp(thigh.quaternion, 0.47);
    relative.copy(b.pelvis.quaternion).invert().multiply(thigh.quaternion);
    const lift = Math.max(0, -offset.set(0, -1, 0).applyQuaternion(relative).z);
    hip.position
      .set(0, -0.009 * lift * lift, 0)
      .applyQuaternion(b.pelvis.quaternion)
      .add(thigh.position);
    relative
      .copy(FIT['ua' + n].quaternion)
      .invert()
      .premultiply(arm.quaternion);
    cap.quaternion.copy(b.chest.quaternion).slerp(relative, 0.14);
    offset
      .copy(FIT['ua' + n].position)
      .sub(FIT.chest.position)
      .applyQuaternion(b.chest.quaternion)
      .add(b.chest.position);
    cap.position.copy(arm.position).lerp(offset, 0.14);
  }
}
// the fingers lie in the same place as their hand, because poseFingers() moves them from there
export const FINGERS = Object.fromEntries(SIDES.map(([n]) => [n, Array.from({ length: FEW - 1 }, (_, i) => 'hd' + n + (i + 1))]));
for (const [n] of SIDES) for (const f of FINGERS[n]) at(f, ...FIT['hd' + n].position).quaternion.copy(FIT['hd' + n].quaternion);
export const BONES = Object.keys(FIT);
for (const o of Object.values(FIT)) o.updateMatrix();
export const INVERSE = BONES.map(n => FIT[n].matrix.clone().invert());
