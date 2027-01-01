// Soft shadows where pieces of a soldier touch, worked out once in the fitting pose and kept in the colour of the corners.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBVH } from 'three-mesh-bvh';
import { smooth } from '../util.js';
import { SHADOWS } from './shadows.js';

const REACH = 0.11;
/** name -> what was worked out here; the build takes it from here into `SHADOWS` */
export const made = {};
/** lays the shadows on the corners. set: all geometries; rays: how many directions are tried from every corner; name: under which the build has kept them */
export function occlude(set, rays, name) {
  const corners = set.reduce((n, g) => n + g.attributes.position.count, 0),
    open = SHADOWS[name]?.length === corners ? SHADOWS[name] : (made[name] = openness(set, rays, corners));
  let at = 0;
  for (const g of set) {
    const C = g.attributes.color,
      W = g.attributes.skinWeight;
    for (let i = 0; i < C.count; i++) {
      // where cloth bends, what lies on it now will not lie there later: only a light shadow
      const k = Math.max(open[at++] / 252, 0.6 * smooth(4 * W.getX(i) * W.getY(i)));
      C.setXYZ(i, C.getX(i) * k, C.getY(i) * k, C.getZ(i) * k);
    }
  }
}
/** how much of the sky every corner sees, 252 for all of it, in steps of 6 because they pack twice as well. Seconds of work, and always the same: this is why the build does it */
function openness(set, rays, corners) {
  const all = mergeGeometries(set.map(g => new THREE.BufferGeometry().setAttribute('position', g.attributes.position.clone()))),
    bvh = new MeshBVH(all),
    ray = new THREE.Ray(),
    n = new THREE.Vector3(),
    u = new THREE.Vector3(),
    v = new THREE.Vector3(),
    dirs = Array.from({ length: rays }, (_, i) => {
      const r = Math.sqrt((i + 0.5) / rays),
        a = i * 2.39996;
      return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)];
    }),
    known = new Map(),
    open = new Uint8Array(corners);
  let at = 0;
  for (const g of set) {
    const P = g.attributes.position,
      N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      n.fromBufferAttribute(N, i);
      const key = [P.getX(i), P.getY(i), P.getZ(i)].map(x => Math.round(x * 200)) + '|' + n.toArray().map(x => Math.round(x * 4));
      let k = known.get(key);
      if (k === undefined) {
        u.set(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0)
          .cross(n)
          .normalize();
        v.crossVectors(n, u);
        let sum = 0;
        for (const [x, y, z] of dirs) {
          ray.origin.fromBufferAttribute(P, i).addScaledVector(n, 0.0015);
          ray.direction.set(0, 0, 0).addScaledVector(u, x).addScaledVector(v, y).addScaledVector(n, z);
          const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, REACH);
          if (h) sum += 1 - (h.distance / REACH) ** 2;
        }
        k = Math.round((Math.pow(1 - sum / rays, 1.25) * 0.88 + 0.12) * 42) * 6;
        known.set(key, k);
      }
      open[at++] = k;
    }
  }
  return open;
}
