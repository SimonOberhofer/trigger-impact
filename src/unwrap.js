// How the patterns of the materials lie on the things of a map: texture coordinates for geometry that has none.
import * as THREE from 'three';
import { V } from './util.js';

/** the side a surface with this normal faces: 0 is x, 1 is y, 2 is z */
const sideOf = (x, y, z) => {
  const [ax, ay, az] = [Math.abs(x), Math.abs(y), Math.abs(z)];
  return ay > 0.6 * Math.hypot(x, y, z) && ay >= Math.max(ax, az) * 0.9 ? 1 : ax > az ? 0 : 2;
};
const h21 = (x, y) => {
    const f = v => v - Math.floor(v),
      [a, b] = [f(x * 123.34), f(y * 456.21)],
      d = a * (a + 45.32) + b * (b + 45.32);
    return f((a + d) * (b + d));
  },
  /** how far a row of the pattern is shifted, in slabs or boards: the same numbers as in surfaces.js */
  bondOf = r => (r % 2) * 0.5 + Math.floor(h21(r, 7) * 2) * 0.25,
  boardOf = r => h21(r, 3);
/** Whole boards or slabs on a side that is `len` long: [scale, beginning]. What is narrower than one lies in the middle of it */
const whole = (len, block) => {
  const n = Math.max(1, Math.round(len / block)),
    k = (n * block) / len;
  return k < 1.5 ? [k, 0] : [1, (block - len) / 2];
};
/**
 * Texture coordinates by the side a surface faces, four metres to a tile. laid: how boards and slabs lie on the pieces of this slot, see layOf()
 * in mapkit.js; without it, or on something large, the pattern lies on the whole map without a break. how: the entry in MATERIALS.
 * On something round the corners of one triangle can face different sides, and the texture would be smeared across it. Such a triangle takes
 * one side for all three, and corners that its neighbours need for another side are doubled.
 */
export function boxUv(g, laid = [], { grain, block, bond } = {}) {
  const N = g.attributes.normal,
    count = N.count,
    own = new Array(count).fill(null),
    n = V();
  for (const q of laid) if ((grain && q.run >= 0) || (block && q.fit)) own.fill(q, q.first, q.first + q.n);
  const facing = (i, v) => (own[i] ? sideOf(...own[i].ax.map(a => a.dot(v))) : sideOf(v.x, v.y, v.z)),
    side = Array.from({ length: count }, (_, i) => facing(i, n.fromBufferAttribute(N, i))),
    index = g.index?.array,
    twins = new Map(),
    from = [];
  for (let t = 0; index && t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
    if (side[a] === side[b] && side[b] === side[c]) continue;
    const s = facing(a, n.set(N.getX(a) + N.getX(b) + N.getX(c), N.getY(a) + N.getY(b) + N.getY(c), N.getZ(a) + N.getZ(b) + N.getZ(c)));
    for (let k = t; k < t + 3; k++) {
      const i = index[k],
        key = i * 3 + s;
      if (side[i] === s) continue;
      if (!twins.has(key)) (twins.set(key, count + from.length), from.push(i), side.push(s), own.push(own[i]));
      index[k] = twins.get(key);
    }
  }
  if (from.length)
    for (const [name, a] of Object.entries(g.attributes)) {
      const w = a.itemSize,
        L = new a.array.constructor((count + from.length) * w);
      L.set(a.array);
      from.forEach((i, k) => L.set(a.array.subarray(i * w, (i + 1) * w), (count + k) * w));
      g.setAttribute(name, new THREE.BufferAttribute(L, w, a.normalized));
    }
  const P = g.attributes.position,
    uv = new Float32Array(P.count * 2),
    ways = new Map(),
    /** for one side of a piece: the axis of u and v, and [scale, beginning] on each */
    wayOf = (q, s) => {
      let w = ways.get(q);
      if (!w) ways.set(q, (w = []));
      if (w[s]) return w[s];
      let [u, v] = [
        [2, 1],
        [0, 2],
        [0, 1]
      ][s];
      const along = grain && q.run >= 0 && q.run !== s;
      if (along) {
        const other = 3 - s - q.run;
        [u, v] = grain === 'u' ? [q.run, other] : [other, q.run];
      }
      if (!block || (!q.fit && grain !== 'u')) return (w[s] = [q.ax[u], q.ax[v], 1, 0, 1, 0]);
      const rows = Math.round(4 / block[1]),
        row = bond || grain ? q.row % rows : 0,
        [kv, bv] = whole(q.len[v], block[1]);
      let [ku, bu] = grain ? [1, 0] : whole(q.len[u], block[0]);
      // something of a single slab or board begins with it, whatever the shift of its row is
      if (grain) bu = -boardOf(row) * block[0];
      else if (bond && Math.round(q.len[u] / block[0]) < 2 && q.len[v] <= block[1]) bu -= bondOf(row) * block[0];
      return (w[s] = [q.ax[u], q.ax[v], ku, bu - q.lo[u] * ku, kv, bv - q.lo[v] * kv + row * block[1]]);
    };
  for (let i = 0; i < P.count; i++) {
    const q = own[i],
      s = side[i];
    n.fromBufferAttribute(P, i);
    if (q) {
      const [u, v, ku, bu, kv, bv] = wayOf(q, s);
      uv[i * 2] = (u.dot(n) * ku + bu) / 4;
      uv[i * 2 + 1] = (v.dot(n) * kv + bv) / 4;
    } else {
      uv[i * 2] = (s ? n.x : n.z) / 4;
      uv[i * 2 + 1] = (s === 1 ? n.z : n.y) / 4;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
