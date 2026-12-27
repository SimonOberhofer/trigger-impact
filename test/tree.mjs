// node test/tree.mjs [map,map]   the search for what a ray hits and a body touches (src/tree.js) finds the same as the library it replaces, for random rays
// and bodies on a map, and says how much faster it is
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { MAPS, mapOf } from '../src/maps/index.js';
import { mapParts } from '../src/mapkit.js';
import { Collider } from '../src/physics.js';
import { finish, rng, V } from '../src/util.js';
const ok = (good, text) => (console.log(good ? 'ok  ' : 'FAIL', text), good || (process.exitCode = 1)),
  [, , ids = MAPS.map(m => m.id).join()] = process.argv,
  RAYS = 6000,
  BODIES = 4000,
  ray = new THREE.Ray(),
  seg = new THREE.Line3(),
  box = new THREE.Box3(),
  [d, tp, cp] = [V(), V(), V()];
const time = { ray: [0, 0], body: [0, 0] },
  timed = (k, i, f) => {
    const t = performance.now(),
      r = f();
    time[k][i] += performance.now() - t;
    return r;
  };
/** the same as Collider.resolve(), by the library */
function resolve(trees, pos, height, r) {
  const out = { ground: false, wall: false, ceil: false, n: V(0, 1, 0), wn: V() };
  let best = 0.6;
  seg.start.set(pos.x, pos.y + r, pos.z);
  seg.end.set(pos.x, pos.y + Math.max(height - r, r + 0.01), pos.z);
  box.setFromPoints([seg.start, seg.end]).expandByScalar(r);
  for (const t of trees)
    t.shapecast({
      intersectsBounds: b => b.intersectsBox(box),
      intersectsTriangle: tri => {
        const dist = tri.closestPointToSegment(seg, tp, cp);
        if (dist >= r) return;
        if (dist > 1e-5) d.subVectors(cp, tp).multiplyScalar(1 / dist);
        else tri.getNormal(d);
        seg.start.addScaledVector(d, r - dist);
        seg.end.addScaledVector(d, r - dist);
        if (d.y > best) ((best = d.y), (out.ground = true), out.n.copy(d));
        else if (d.y < -0.5) {
          out.ceil = true;
          if (d.y > -0.97) ((out.wall = true), out.wn.set(d.x, 0, d.z).normalize());
        } else if (Math.abs(d.y) < 0.5) ((out.wall = true), out.wn.copy(d));
      }
    });
  pos.set(seg.start.x, seg.start.y - r, seg.start.z);
  return out;
}
for (const id of ids.split(',')) {
  const map = finish(mapParts(mapOf(id))),
    col = new Collider(map.collide, map),
    trees = [map.collide, map.bars].filter(Boolean).map(g => new MeshBVH(g.clone().setIndex(null), { maxLeafSize: 6 })),
    [first] = trees,
    { x, z } = map.bounds,
    r = rng(7),
    place = () => V((r() * 2 - 1) * x, r() * 12 - 2, (r() * 2 - 1) * z),
    bad = { ray: 0, los: 0, body: 0 };
  let hits = 0,
    touched = 0;
  for (let i = 0; i < RAYS; i++) {
    const o = place(),
      // straight down and along the axes as well: there the boxes have no thickness
      way = i % 5 ? V(r() - 0.5, r() - 0.5, r() - 0.5).normalize() : [V(0, -1, 0), V(0, 1, 0), V(1, 0, 0), V(0, 0, -1)][(i / 5) % 4],
      max = i % 3 ? 60 : 3;
    ray.origin.copy(o);
    ray.direction.copy(way);
    const was = timed('ray', 0, () => first.raycastFirst(ray, THREE.DoubleSide, 0, max)),
      is = timed('ray', 1, () => col.ray(o, way, max));
    if (was) hits++;
    // two faces at the same place may take turns, so the side it faces only counts where the triangle is the same
    if (!was !== !is || (was && (Math.abs(was.distance - is.dist) > 1e-6 || was.point.distanceTo(is.point) > 1e-6))) bad.ray++;
    const to = o.clone().addScaledVector(way, max);
    if (col.los(o, to) !== !(was && was.distance <= max - 0.02)) bad.los++;
  }
  const res = { n: V(), wn: V() };
  for (let i = 0; i < BODIES; i++) {
    // mostly on some floor, where people are
    const o = place(),
      down = col.ray(o, V(0, -1, 0), 20);
    if (down) o.y = down.point.y - 0.05 + r() * 0.1;
    const a = o.clone(),
      b = o.clone(),
      was = timed('body', 0, () => resolve(trees, a, 1.8, 0.4)),
      is = timed('body', 1, () => col.resolve(b, 1.8, 0.4, res));
    if (was.ground || was.wall || was.ceil) touched++;
    if (a.distanceTo(b) > 1e-9 || ['ground', 'wall', 'ceil'].some(k => was[k] !== is[k]) || was.n.distanceTo(is.n) > 1e-9) bad.body++;
  }
  ok(
    !bad.ray && !bad.los && !bad.body && hits > RAYS / 4 && touched > BODIES / 4,
    `${id}: ${hits} rays that hit and ${touched} bodies that touch, different: ${JSON.stringify(bad)}`
  );
}
for (const [k, [a, b]] of Object.entries(time)) console.log(`${k}: ${(a / b).toFixed(1)} times as fast`);
