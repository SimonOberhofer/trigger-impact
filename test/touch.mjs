// node test/touch.mjs [map id ...]   everything on a map is held by something and nobody walks through it: no piece hangs in the air, and only leaves, ropes, water and thin trim are not solid
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { buildMap } from '../src/mapkit.js';
import { MATERIALS, themeOf } from '../src/theme.js';
import { V } from '../src/util.js';
import { loadMap, mapIds, piecesOf } from './_pieces.mjs';

const GAP = 0.031, // a smaller gap is not seen
  OUT = 0.35, // trim may stand out this far from what stops people
  CLOUDS = -7, // what goes down deeper than this stands on something nobody sees
  REACH = 10, // and so far beside a map nobody gets before he falls
  PLANTS = ['bush', 'blob', 'tree', 'spruce', 'fir', 'palm', 'creeper'],
  ids = process.argv.slice(2);
let bad = 0;

/** numbers that belong together */
const groups = n => {
  const up = Int32Array.from({ length: n }, (_, i) => i),
    root = i => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    };
  return { root, join: (a, b) => (up[root(a)] = root(b)) };
};
/** every closed or open surface of what is drawn: triangles that share corners. Returns them and the surface of each triangle */
function surfaces(visual) {
  const pos = [],
    mats = [];
  for (const [mat, g] of Object.entries(visual)) {
    const P = g.attributes.position.array;
    for (const i of g.index.array) pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    mats.push([pos.length / 9, mat]);
  }
  const n = pos.length / 3,
    G = groups(n),
    seen = new Map();
  let m = 0;
  for (let i = 0; i < n; i++) {
    while (i / 3 >= mats[m][0]) m++;
    const k = `${m},${Math.round(pos[i * 3] * 2000)},${Math.round(pos[i * 3 + 1] * 2000)},${Math.round(pos[i * 3 + 2] * 2000)}`;
    if (i % 3) G.join(i, i - 1);
    if (seen.has(k)) G.join(i, seen.get(k));
    else seen.set(k, i);
  }
  const of = new Int32Array(n / 3),
    at = new Map(),
    L = [];
  m = 0;
  for (let t = 0; t < n / 3; t++) {
    while (t >= mats[m][0]) m++;
    const r = G.root(t * 3);
    if (!at.has(r)) (at.set(r, L.length), L.push({ mat: mats[m][1], tris: [], box: new THREE.Box3(), v: new Map() }));
    const s = L[(of[t] = at.get(r))];
    s.tris.push(t);
    for (let k = 0; k < 3; k++) {
      const v = V().fromArray(pos, t * 9 + k * 3);
      s.box.expandByPoint(v);
      s.v.set(v.toArray().map(x => Math.round(x * 1000)).join(), v); // prettier-ignore
    }
  }
  for (const s of L) s.v = [...s.v.values()];
  return { pos: new Float32Array(pos), L, of };
}
/** the corners of a surface and points on its edges, no further apart than this: a long board may lie on a wide one with its middle */
const along = (s, pos, step = 0.12) => {
  const out = [...s.v],
    done = new Set();
  for (const t of s.tris)
    for (let k = 0; k < 3; k++) {
      const a = V().fromArray(pos, t * 9 + k * 3),
        b = V().fromArray(pos, t * 9 + ((k + 1) % 3) * 3),
        n = Math.ceil(a.distanceTo(b) / step),
        m = V().addVectors(a, b).toArray().map(x => Math.round(x * 500)).join(); // prettier-ignore
      if (n < 2 || n > 60 || done.has(m)) continue;
      done.add(m);
      for (let i = 1; i < n; i++) out.push(V().lerpVectors(a, b, i / n));
    }
  return out;
};
const tree = pos => new MeshBVH(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), { indirect: true });
const ray = new THREE.Ray(),
  q = V(),
  ball = new THREE.Sphere();
/** is this point inside of something closed? by(hit): only these faces count */
const inside = (bvh, p, by = () => true) => {
  ray.origin.copy(p);
  return [1, -1].every(y => {
    ray.direction.set(0.0031, y, 0.0023).normalize();
    let n = 0;
    return bvh
      .raycast(ray, THREE.DoubleSide)
      .filter(by)
      .sort((a, b) => a.distance - b.distance)
      .some(h => (n += Math.sign(h.face.normal.dot(ray.direction))) > 0);
  });
};
for (const id of ids.length ? ids : await mapIds()) {
  const def = await loadMap(id),
    map = buildMap(def),
    T = themeOf(def),
    { pos, L, of } = surfaces(map.visual),
    all = tree(pos),
    { pieces } = piecesOf(id, await loadMap(id)),
    G = groups(L.length);
  for (const s of L) {
    const c = s.box.getCenter(V()),
      z = s.box.getSize(V()),
      far = p => p.c.distanceTo(c) + [0, 1, 2].reduce((n, k) => n + Math.abs(p.hi[k] - p.lo[k] - z.getComponent(k)), 0);
    let least = Infinity;
    for (const p of pieces) if (p.mat === s.mat && far(p) < least) ((least = far(p)), (s.piece = p));
  }
  // leaves carry nothing and nobody is stopped by them. A blob may also be a rock, and the snow on a fir is part of its branches
  const soft = L.map(({ mat, piece: p }) => {
    const m = MATERIALS[T.tex[mat]];
    return (
      m?.grows === 'leaves' ||
      (PLANTS.includes(p?.part) && (p.part === 'fir' ? mat !== 'wood' : p.rough && (p.part !== 'blob' || !['stone', 'wood'].includes(m?.sound))))
    );
  });
  // the leaves of one creeper belong together, a rope and what hangs from it as well
  const one = new Map();
  L.forEach(({ piece: p }, i) => {
    if (!p?.rough || !['creeper', 'bush', 'blob'].includes(p.part)) return;
    if (one.has(p)) G.join(i, one.get(p));
    else one.set(p, i);
  });
  // ---------- what touches what
  L.forEach((s, i) => {
    const meet = j => (soft[i] === soft[j] ? G.join(i, j) : (s.on ||= new Set()).add(j));
    for (const v of along(s, pos)) {
      ball.set(v, GAP);
      all.shapecast({
        intersectsBounds: b => b.intersectsSphere(ball),
        intersectsTriangle: (tri, t) => {
          if (of[t] !== i && G.root(of[t]) !== G.root(i) && tri.closestPointToPoint(v, q).distanceTo(v) < GAP) meet(of[t]);
        }
      });
    }
    for (const t of s.tris)
      for (let k = 0; k < 3; k++) {
        const a = V().fromArray(pos, t * 9 + k * 3),
          b = V().fromArray(pos, t * 9 + ((k + 1) % 3) * 3),
          l = a.distanceTo(b);
        if (l < 1e-5) continue;
        ray.origin.copy(a);
        ray.direction.copy(b).sub(a).divideScalar(l);
        for (const h of all.raycast(ray, THREE.DoubleSide, 0, l)) if (of[h.faceIndex] !== i) meet(of[h.faceIndex]);
      }
  });
  const size = new Map();
  L.forEach((s, i) => size.set(G.root(i), (size.get(G.root(i)) || 0) + s.tris.length));
  const most = [...size].sort((a, b) => b[1] - a[1])[0][0];
  // what goes down into the clouds stands on something nobody sees, and a balloon flies
  L.forEach((s, i) => (s.box.min.y < CLOUDS || s.mat === 'water' || s.piece?.meant === 'flies') && G.join(i, most));
  const ground = G.root(most);
  const name = ({ piece: p }) => `${p?.part || 'piece'} of line ${p?.call}`;
  const show = s => `${s.mat} at ${s.box.getCenter(V()).toArray().map(x => x.toFixed(1))}, ${s.box.getSize(V()).toArray().map(x => x.toFixed(2)).join(' x ')} m`; // prettier-ignore
  const said = new Map(),
    say = (kind, s, more = '') => {
      const k = `${kind} ${name(s)}`;
      said.has(k) ? said.get(k)[1]++ : said.set(k, [`${show(s)}${more}`, 1]);
    };
  const clusters = new Map();
  L.forEach((s, i) => {
    const r = G.root(i);
    if (r === ground) return;
    if (!clusters.has(r)) clusters.set(r, []);
    clusters.get(r).push(i);
  });
  // both ways round
  L.forEach((s, i) => s.on?.forEach(j => (L[j].on ||= new Set()).add(i)));
  const sizes = L.map(s => s.box.getSize(V()).toArray().sort((a, b) => a - b)), // prettier-ignore
    small = i => sizes[i][1] < 0.15 || sizes[i][2] < 0.5;
  // what lies within something else is not seen, leaves are held by what they grow on, and they hold a flower or a ribbon
  const held = I =>
    I.some(i => soft[i] && [...(L[i].on ?? [])].some(j => G.root(j) === ground)) ||
    (I.every(small) && I.some(i => [...(L[i].on ?? [])].some(j => soft[j]))) ||
    I.every(i => L[i].v.every((v, k) => k % Math.ceil(L[i].v.length / 12) || inside(all, v, h => !I.includes(of[h.faceIndex]))));
  const gapOf = I => {
    const own = new Set(I);
    let r = 4,
      next = null;
    for (const i of I) {
      const step = Math.ceil(L[i].v.length / 60);
      for (let k = 0; k < L[i].v.length; k += step) {
        const v = L[i].v[k];
        all.shapecast({
          intersectsBounds: b => b.distanceToPoint(v) < r,
          intersectsTriangle: (tri, t) => {
            const d = own.has(of[t]) ? r : tri.closestPointToPoint(v, q).distanceTo(v);
            if (d < r) ((r = d), (next = L[of[t]]));
          }
        });
      }
    }
    return next ? `${r.toFixed(3)} m to ${name(next)}` : 'nothing near';
  };
  for (const I of clusters.values())
    if (!held(I)) say('AIR', L[I.reduce((a, b) => (L[b].tris.length > L[a].tris.length ? b : a))], ` ${I.length} pieces, gap ${gapOf(I)}`);

  // ---------- what one walks through
  const C = tree(map.collide.attributes.position.array),
    near = {};
  L.forEach((s, i) => {
    const [thin, mid, most] = sizes[i],
      c = s.box.getCenter(V());
    // ropes and flags, wires, things as small as a bulb, and what is out of reach: the sides of a map that go down into the clouds and the country around
    if (soft[i] || s.mat === 'water' || s.piece?.meant || ['rope', 'bunting', 'root', 'rock', 'stem', 'crag'].includes(s.piece?.part)) return;
    if (mid < 0.08 || most < 0.5 || (mid < 0.15 && (thin < 0.05 || most < 0.8))) return;
    if (Math.abs(c.x) > map.bounds.x + REACH || Math.abs(c.z) > map.bounds.z + REACH || s.box.max.y < map.low) return;
    const step = Math.ceil(s.v.length / 150);
    let worst = 0,
      n = 0,
      m = 0;
    for (let k = 0; k < s.v.length; k += step) {
      const d = C.closestPointToPoint(s.v[k], near).distance;
      m++;
      if (d < OUT || inside(C, s.v[k])) continue;
      n++;
      worst = Math.max(worst, d);
    }
    if (n) say('THROUGH', s, ` ${worst.toFixed(2)} m out, ${Math.round((n / m) * 100)}%`);
  });
  for (const [k, [t, n]] of said) console.log(k, `x${n}`, t);
  bad += said.size;
  console.log(id, L.length, 'surfaces', said.size, 'found');
}
process.exit(bad ? 1 : 0);
