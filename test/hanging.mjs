// node test/hanging.mjs [map id ...]   finds columns, posts and rods that end just short of what they carry, hang from or stand on
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadMap, mapIds, piecesOf } from './_pieces.mjs';
import { buildMap } from '../src/mapkit.js';
import { Collider } from '../src/physics.js';
import { V } from '../src/util.js';
const ray = new THREE.Ray();
const ids = process.argv.length > 2 ? process.argv.slice(2) : await mapIds(),
  LEAST = 0.012, // a smaller gap is not seen
  MOST = 0.6, // and what is further away was not meant to touch
  SOFT = ['leaf', 'water'], // plants carry nothing
  ENDS = [
    [0, 0],
    [0.5, 0.5],
    [-0.5, 0.5],
    [0.5, -0.5],
    [-0.5, -0.5]
  ],
  SIDES = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];
let bad = 0;
/** everything one sees on a map, as one shape for rays */
const seen = ({ visual }) =>
  new Collider(
    mergeGeometries(
      Object.entries(visual)
        .filter(([m]) => !SOFT.includes(m))
        .map(([, g]) => {
          const p = new THREE.BufferGeometry().setAttribute('position', g.attributes.position.clone());
          return p.setIndex(g.index.clone());
        })
    ).toNonIndexed(),
    {}
  );
/**
 * Inside of something: on the way out, up or down, more faces are seen from behind than from the front at some point. Both ways and not the sum of all
 * faces, because ground has no underside and a board on a wall no back
 */
const within = (all, q) => {
  ray.origin.copy(q);
  return [1, -1].some(y => {
    ray.direction.set(0.003, y, 0.002).normalize();
    let n = 0;
    return (all.bvh ||= new MeshBVH(all.geo))
      .raycast(ray, THREE.DoubleSide)
      .sort((a, b) => a.distance - b.distance)
      .some(h => (n += Math.sign(h.face.normal.dot(ray.direction))) > 0);
  });
};
for (const id of ids) {
  const def = await loadMap(id),
    { pieces } = piecesOf(id, def),
    all = seen(buildMap(def)),
    found = new Set();
  let posts = 0;
  for (const p of pieces) {
    const [w, h, d] = p.h,
      [slim, wide] = [Math.min(w, d), Math.max(w, d)];
    // upright, about as wide as deep and clearly higher: boards and shutters on a wall are not meant
    if (p.twin || p.rough || SOFT.includes(p.mat) || p.ax[1].y < 0.999 || wide > 2 * slim || wide > 1.3 || h < 1.6 * wide || h < 0.35) continue;
    posts++;
    /** a point of the post: a and b from -1 to 1 across it, y above the ground */
    const at = (a, b, y) =>
      p.c
        .clone()
        .addScaledVector(p.ax[0], a * w)
        .addScaledVector(p.ax[2], b * d)
        .setY(y);
    for (const s of [1, -1]) {
      const end = s > 0 ? p.hi[1] : p.lo[1];
      let gap = Infinity;
      for (const [a, b] of ENDS) {
        const from = at(a, b, end + s * 0.002),
          hit = all.ray(from, V(0, s, 0), MOST);
        if (within(all, from)) gap = 0;
        else if (hit) gap = Math.min(gap, hit.dist);
      }
      if (gap < LEAST || gap > MOST) continue;
      // held from the side, like a lamp on a wall
      if ([0.03, 0.15, 0.3].some(k => SIDES.some(([a, b]) => within(all, at(a * (1 + 0.02 / w), b * (1 + 0.02 / d), end - s * k * 2 * h))))) continue;
      found.add(
        `${p.part || 'block'} in ${p.mat}, line ${p.call.split('<').pop()}, ${s > 0 ? 'ends' : 'starts'} ${gap.toFixed(2)} m ${s > 0 ? 'below' : 'above'} the next piece, at ${[p.c.x, end, p.c.z].map(v => v.toFixed(1))}`
      );
    }
  }
  for (const t of found) console.log(`FAIL ${id}: ${t}`);
  if (!found.size) console.log(`ok   ${id}: ${posts} posts`);
  bad += found.size;
}
process.exit(bad ? 1 : 0);
