// What a ray hits and what a body touches, among the triangles of a map. The tree itself is made by three-mesh-bvh; it is searched here, because
// this happens hundreds of times in every picture and the library makes new objects for every triangle on the way, which the browser has to clear
// away in the middle of a match. The results are the same to the last digit, `test/tree.mjs` compares them.
import { MeshBVH, ExtendedTriangle } from 'three-mesh-bvh';

/** numbers of one node: its box, then [first triangle or right child, axis it is split along]; its left child comes right after it */
const NODE = 8,
  /** the second half of the last number says that a node is a leaf, the first half how many triangles it has */
  LEAF = 0xffff,
  face = new ExtendedTriangle();
let stack = new Int32Array(128);

export class Tree {
  constructor(geometry) {
    const { roots } = MeshBVH.serialize(new MeshBVH(geometry, { maxLeafSize: 6 }), { cloneBuffers: false }),
      P = geometry.attributes.position.array,
      I = (this.index = geometry.index.array); // the tree has sorted it
    this.roots = roots.map(b => ({ box: new Float32Array(b), n32: new Uint32Array(b), n16: new Uint16Array(b) }));
    this.pos = new Float32Array(I.length * 3);
    for (let i = 0; i < I.length; i++) for (let k = 0; k < 3; k++) this.pos[i * 3 + k] = P[I[i] * 3 + k];
    this.t = 0;
  }
  /**
   * The next triangle along a ray, seen from either side, at most `max` times the length of d away: its number, or -1. How far it is stands in `t` then.
   * any: the first one that turns up is enough.
   */
  hit(ox, oy, oz, dx, dy, dz, max, any) {
    const { pos } = this,
      ix = 1 / dx,
      iy = 1 / dy,
      iz = 1 / dz;
    let best = -1,
      far = max;
    for (const { box, n32, n16 } of this.roots) {
      let top = 0,
        n = 0;
      for (;;) {
        // does the ray go through the box? Where it runs along a side a or b is no number, and every comparison lets it pass
        let swap,
          near = 0,
          end = far,
          a = (box[n] - ox) * ix,
          b = (box[n + 3] - ox) * ix;
        if (ix < 0) ((swap = a), (a = b), (b = swap));
        if (a > near) near = a;
        if (b < end) end = b;
        a = (box[n + 1] - oy) * iy;
        b = (box[n + 4] - oy) * iy;
        if (iy < 0) ((swap = a), (a = b), (b = swap));
        if (a > near) near = a;
        if (b < end) end = b;
        a = (box[n + 2] - oz) * iz;
        b = (box[n + 5] - oz) * iz;
        if (iz < 0) ((swap = a), (a = b), (b = swap));
        if (a > near) near = a;
        if (b < end) end = b;
        if (near <= end) {
          if (n16[n * 2 + 15] !== LEAF) {
            // the closer half first
            const left = n + NODE,
              right = n32[n + 6],
              axis = n32[n + 7],
              ahead = (axis === 0 ? dx : axis === 1 ? dy : dz) >= 0;
            if (top === stack.length) grow();
            stack[top++] = ahead ? right : left;
            n = ahead ? left : right;
            continue;
          }
          const first = n32[n + 6];
          for (let i = first, e = first + n16[n * 2 + 14]; i < e; i++) {
            const p = i * 9,
              ax = pos[p],
              ay = pos[p + 1],
              az = pos[p + 2],
              ux = pos[p + 3] - ax,
              uy = pos[p + 4] - ay,
              uz = pos[p + 5] - az,
              vx = pos[p + 6] - ax,
              vy = pos[p + 7] - ay,
              vz = pos[p + 8] - az,
              nx = uy * vz - uz * vy,
              ny = uz * vx - ux * vz,
              nz = ux * vy - uy * vx;
            let dn = dx * nx + dy * ny + dz * nz,
              s = 1;
            if (dn < 0) ((dn = -dn), (s = -1));
            else if (!(dn > 0)) continue; // along the triangle
            const qx = ox - ax,
              qy = oy - ay,
              qz = oz - az,
              u = s * (dx * (qy * vz - qz * vy) + dy * (qz * vx - qx * vz) + dz * (qx * vy - qy * vx));
            if (u < 0) continue;
            const v = s * (dx * (uy * qz - uz * qy) + dy * (uz * qx - ux * qz) + dz * (ux * qy - uy * qx));
            if (v < 0 || u + v > dn) continue;
            const q = -s * (qx * nx + qy * ny + qz * nz);
            if (q < 0) continue;
            const t = q / dn;
            if (t > far || (t === far && best >= 0)) continue;
            far = t;
            best = i;
            if (any) return ((this.t = t), best);
          }
        }
        if (!top) break;
        n = stack[--top];
      }
    }
    this.t = far;
    return best;
  }
  /** the direction in which a triangle faces */
  normal(i, out) {
    const { pos } = this,
      p = i * 9,
      bx = pos[p + 3],
      by = pos[p + 4],
      bz = pos[p + 5],
      ux = pos[p + 6] - bx,
      uy = pos[p + 7] - by,
      uz = pos[p + 8] - bz,
      vx = pos[p] - bx,
      vy = pos[p + 1] - by,
      vz = pos[p + 2] - bz,
      x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx,
      l = x * x + y * y + z * z,
      k = l > 0 ? 1 / Math.sqrt(l) : 0;
    return out.set(x * k, y * k, z * k);
  }
  /**
   * Calls touch(triangle) for everything in the box `within` that may be closer than r to the upright line `seg`, in the order of the tree. touch() may
   * move the line. It gets the same object every time.
   */
  around(within, seg, r, touch) {
    const { pos } = this,
      { min, max } = within,
      { a, b, c } = face;
    for (const { box, n32, n16 } of this.roots) {
      let top = 0,
        n = 0;
      for (;;) {
        if (box[n] <= max.x && box[n + 3] >= min.x && box[n + 1] <= max.y && box[n + 4] >= min.y && box[n + 2] <= max.z && box[n + 5] >= min.z) {
          if (n16[n * 2 + 15] !== LEAF) {
            if (top === stack.length) grow();
            stack[top++] = n32[n + 6];
            n += NODE;
            continue;
          }
          const first = n32[n + 6];
          for (let i = first, e = first + n16[n * 2 + 14]; i < e; i++) {
            if (clear(pos, i * 9, seg, r)) continue;
            a.fromArray(pos, i * 9);
            b.fromArray(pos, i * 9 + 3);
            c.fromArray(pos, i * 9 + 6);
            face.needsUpdate = true;
            touch(face);
          }
        }
        if (!top) break;
        n = stack[--top];
      }
    }
  }
}
function grow() {
  const more = new Int32Array(stack.length * 2);
  more.set(stack);
  stack = more;
}
/** whether a triangle is surely further than r from an upright line: beside it, or all of the line on one side of its plane. Most are, and the exact distance is work */
function clear(p, i, { start: { x, y, z }, end }, r) {
  r += 1e-6;
  const ax = p[i],
    ay = p[i + 1],
    az = p[i + 2],
    bx = p[i + 3],
    by = p[i + 4],
    bz = p[i + 5],
    cx = p[i + 6],
    cy = p[i + 7],
    cz = p[i + 8];
  if ((ax > x + r && bx > x + r && cx > x + r) || (ax < x - r && bx < x - r && cx < x - r)) return true;
  if ((az > z + r && bz > z + r && cz > z + r) || (az < z - r && bz < z - r && cz < z - r)) return true;
  if ((ay > end.y + r && by > end.y + r && cy > end.y + r) || (ay < y - r && by < y - r && cy < y - r)) return true;
  const ux = bx - ax,
    uy = by - ay,
    uz = bz - az,
    wx = cx - ax,
    wy = cy - ay,
    wz = cz - az,
    nx = uy * wz - uz * wy,
    ny = uz * wx - ux * wz,
    nz = ux * wy - uy * wx,
    low = nx * (x - ax) + ny * (y - ay) + nz * (z - az),
    high = low + ny * (end.y - y);
  return low * high > 0 && Math.min(low * low, high * high) > r * r * (nx * nx + ny * ny + nz * nz);
}
