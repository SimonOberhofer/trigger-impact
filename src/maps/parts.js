// Building blocks shared by the maps. Everything is made from the kit, so light bake and collision work as usual.
import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { V, rng } from '../util.js';
/** a ball whose faces share their corners. Joining them takes long, and a wood has a hundred of these, so it is done once */
const balls = [],
  ball = fine => {
    if (!balls[fine]) {
      const g = new THREE.IcosahedronGeometry(1, fine);
      g.deleteAttribute('uv');
      g.deleteAttribute('normal');
      balls[fine] = mergeVertices(g);
    }
    return balls[fine].clone();
  };
/**
 * Gives an open surface a back, which would not be drawn otherwise: `t` metres of thickness behind it and a rim around its open edges.
 * Without thickness it is cloth with two sides. back: false for a rim only, where something else closes it
 */
export const shell = (g, t = 0, back = true) => {
  for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
  g = mergeVertices(g, 1e-4);
  g.computeVertexNormals();
  const P = g.attributes.position,
    N = g.attributes.normal,
    I = [...g.index.array],
    pos = [...P.array],
    nor = [...N.array],
    idx = [...I],
    at = (i, d) => V().fromBufferAttribute(P, i).addScaledVector(V().fromBufferAttribute(N, i), -d), // prettier-ignore
    put = (p, n) => (pos.push(p.x, p.y, p.z), nor.push(n.x, n.y, n.z), pos.length / 3 - 1),
    edges = new Map();
  if (back) {
    for (let i = 0; i < P.count; i++) put(at(i, t), V().fromBufferAttribute(N, i).negate());
    for (let i = 0; i < I.length; i += 3) idx.push(I[i] + P.count, I[i + 2] + P.count, I[i + 1] + P.count);
  }
  for (let i = 0; i < I.length; i++) {
    const a = I[i],
      b = I[i % 3 === 2 ? i - 2 : i + 1];
    if (!edges.delete(`${b},${a}`)) edges.set(`${a},${b}`, [a, b]);
  }
  if (t)
    for (const [a, b] of edges.values()) {
      const q = [at(a, 0), at(a, t), at(b, t), at(b, 0)],
        n = V().subVectors(q[1], q[0]).cross(V().subVectors(q[2], q[0])).normalize(),
        [i, j, k, l] = q.map(p => put(p, n));
      idx.push(i, j, k, i, k, l);
    }
  const s = new THREE.BufferGeometry();
  s.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  s.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return s.setIndex(idx);
};
/**
 * seed and facets only change the shape of rocks and leaves; slab: bevel, light grid and thickness of `flat` and `mass` on this map.
 * foot: material of the board or course every wall of this map stands on, or { mat, h, t, side }: height, how far it stands out, one side only;
 * or a list of two, one for each side
 */
export const parts = (kit, { seed = 11, facets = false, slab, foot } = {}) => {
  const { box, ramp, cyl, water, add, xf } = kit,
    deco = { solid: false };
  const { th: THICK, ...SLAB } = { b: 0.05, seg: 1.1, th: 0.4, ...slab };
  /** solid block between two corners */
  const mass = (x0, x1, z0, z1, y0, y1, mat = 'stone', o = {}) =>
    box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, mat, { ...SLAB, ...o });
  /** floor, deck or roof whose upper side is at `top` */
  const flat = (x0, x1, z0, z1, top, th = THICK, mat = 'stone', o = {}) =>
    box((x0 + x1) / 2, top - th, (z0 + z1) / 2, x1 - x0, th, z1 - z0, mat, { ...SLAB, ...o });
  /**
   * Board flat against a wall or the edge of a floor that runs along `axis` at `at`: from a to b, y0 to y1, `out` how far it stands out and to which side.
   * Without the back that nobody sees, except for the `lip` metres it stands higher than what it lies against, and without its underside unless `low`: how much
   * deeper it goes
   */
  const board = (axis, at, a, b, y0, y1, out, mat, { seg = 2.6, low = -1, lip = 0, ...o } = {}) => {
    const n = Math.max(1, Math.round((b - a) / (seg * kit.detail))),
      pos = [],
      nor = [],
      idx = [],
      put = (u, y, w) => pos.push(...(axis === 'x' ? [u, y, at + w] : [at + w, y, u])),
      // corners in pairs along the face, wound so that it looks towards its normal
      face = (list, [u, v, w]) => {
        const i0 = pos.length / 3,
          n = V(...(axis === 'x' ? [u, v, w] : [w, v, u])),
          at = q => V(...(axis === 'x' ? q : [q[2], q[1], q[0]]));
        for (const q of list) (put(...q), nor.push(n.x, n.y, n.z));
        const away =
          at(list[1])
            .sub(at(list[0]))
            .cross(at(list[2]).sub(at(list[0])))
            .dot(n) < 0;
        for (let i = 0; i < list.length - 2; i += 2)
          idx.push(...(away ? [i, i + 2, i + 1, i + 1, i + 2, i + 3] : [i, i + 1, i + 2, i + 1, i + 3, i + 2]).map(k => k + i0));
      },
      along = f => [...Array(n + 1).keys()].flatMap(i => f(a + ((b - a) * i) / n));
    face(along(u => [[u, y0, out], [u, y1, out]]), [0, 0, Math.sign(out)]); // prettier-ignore
    face(along(u => [[u, y1, out], [u, y1, 0]]), [0, 1, 0]); // prettier-ignore
    if (lip) face(along(u => [[u, y1 - lip, 0], [u, y1, 0]]), [0, 0, -Math.sign(out)]); // prettier-ignore
    if (low > 0.03) face(along(u => [[u, y0, 0], [u, y0 + low, 0]]), [0, 0, -Math.sign(out)]); // prettier-ignore
    if (low >= 0) face(along(u => [[u, y0, 0], [u, y0, out]]), [0, -1, 0]); // prettier-ignore
    face([[a, y0, 0], [a, y1, 0], [a, y0, out], [a, y1, out]], [-1, 0, 0]); // prettier-ignore
    face([[b, y0, out], [b, y1, out], [b, y0, 0], [b, y1, 0]], [1, 0, 0]); // prettier-ignore
    const g = new THREE.BufferGeometry(),
      mid = (u, v) => (axis === 'x' ? [u, v, at + out / 2] : [at + out / 2, v, u]),
      half = (u, v, w) => (axis === 'x' ? [u, v, w] : [w, v, u]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    add(g, mat, { ...o, ...deco, run: axis, blocks: [[mid((a + b) / 2, (y0 + y1) / 2), half((b - a) / 2, (y1 - y0) / 2, Math.abs(out) / 2)]] });
  };
  /**
   * One floor in one piece out of several rectangles [x0, x1, z0, z1] that touch or overlap, its upper side at `top`. Only its outer edge has a bevel,
   * and boards or slabs run over all of it in whole ones.
   * holes: rectangles left out. open: rectangles where something joins it (another floor, stairs, a wall), so that its edge is plain there.
   * run: which way boards lie, 'x' or 'z'. border: { mat, w } a board or kerb let into its edge all around, and `inner`, the same around open edges.
   * side: material of its sides, ceiling: of what is seen from below. under: false for ground, nobody sees it from below.
   * Returns its edges for edging() and rails().
   */
  const deck = (
    rects,
    top,
    { th = THICK, mat = 'stone', holes = [], open = [], run, border, side, ceiling, under = true, b = SLAB.b, seg = SLAB.seg, ...o } = {}
  ) => {
    const E = 1e-4,
      sorted = L => [...L].sort((p, q) => p - q).filter((v, i, A) => !i || v - A[i - 1] > E),
      within = (R, x, z) => R.some(r => x > r[0] && x < r[1] && z > r[2] && z < r[3]),
      here = (x, z) => within(rects, x, z) && !within(holes, x, z),
      cutsOf = (k, more = []) => sorted([...rects, ...holes, ...open].flatMap(r => [r[k], r[k + 1]]).concat(more)),
      [X, Z] = [cutsOf(0), cutsOf(2)],
      [lo, hi] = [
        [Math.min(...rects.map(r => r[0])), Math.min(...rects.map(r => r[2]))],
        [Math.max(...rects.map(r => r[1])), Math.max(...rects.map(r => r[3]))]
      ],
      edges = [];
    // the outline, in straight pieces: `s` is the side the floor lies on
    for (const axis of ['x', 'z']) {
      const [along, across] = axis === 'x' ? [X, Z] : [Z, X],
        at = (u, w) => (axis === 'x' ? [u, w] : [w, u]);
      for (const w of across)
        for (let i = 1; i < along.length; i++) {
          const u = (along[i - 1] + along[i]) / 2,
            [p, q] = [here(...at(u, w - 2 * E)), here(...at(u, w + 2 * E))];
          if (p === q) continue;
          const s = q ? 1 : -1,
            free = !within(open, ...at(u, w + 2 * E)) && !within(open, ...at(u, w - 2 * E)),
            last = edges[edges.length - 1];
          if (last && last.axis === axis && last.at === w && last.s === s && last.free === free && Math.abs(last.b - along[i - 1]) < E)
            last.b = along[i];
          else edges.push({ axis, at: w, a: along[i - 1], b: along[i], s, free });
        }
    }
    // how each end goes on: 1 around an outer corner, -1 around an inner one, 0 where an open edge begins
    for (const e of edges)
      for (const k of ['a', 'b']) {
        const u = e[k],
          next = edges.find(
            f => f !== e && f.free && f.axis !== e.axis && Math.abs(f.at - u) < E && (Math.abs(f.a - e.at) < E || Math.abs(f.b - e.at) < E)
          );
        e[k + 'End'] = !next ? 0 : next.s === (k === 'a' ? 1 : -1) ? 1 : -1;
      }
    const free = edges.filter(e => e.free),
      // boards of the border: those along x keep the corners
      strips = !border
        ? []
        : (border.inner ? edges : free).map(e => {
            const w = border.w ?? 0.22,
              grow = q => (e.axis === 'x' ? (q < 0 ? w : 0) : q > 0 ? -w : 0),
              [a0, b0] = [e.a - grow(e.aEnd), e.b + grow(e.bEnd)],
              [p, q] = [Math.min(e.at, e.at + e.s * w), Math.max(e.at, e.at + e.s * w)];
            return { r: e.axis === 'x' ? [a0, b0, p, q] : [p, q, a0, b0], mat: border.mat || mat, run: e.axis };
          }),
      bodies = [...strips, { r: [lo[0], hi[0], lo[1], hi[1]], mat, run, main: true }],
      grid = k => {
        const L = [...(k ? Z : X), ...strips.flatMap(({ r }) => [r[k * 2], r[k * 2 + 1]])];
        if (b > 0.004)
          for (const e of free) {
            if ((e.axis === 'x') === !!k) L.push(e.at + e.s * b);
            else for (const q of ['a', 'b']) if (e[q + 'End'] < 0) L.push(e[q] + (q === 'a' ? -b : b));
          }
        const C = sorted(L.filter(v => v > lo[k] - E && v < hi[k] + E));
        return C.flatMap((v, i) => {
          if (!i) return [v];
          const L = v - C[i - 1],
            n = Math.max(1, Math.round(L / (seg * kit.detail)));
          return [...Array(n).keys()].map(j => C[i - 1] + (L * (j + 1)) / n);
        });
      },
      [U, W] = [grid(0), grid(1)],
      onEdge = (x, z) =>
        b > 0.004 &&
        free.some(e => {
          const [u, w] = e.axis === 'x' ? [x, z] : [z, x];
          return Math.abs(w - e.at) < E && u > e.a - E && u < e.b + E;
        }),
      high = (x, z) => (onEdge(x, z) ? top - b : top),
      out = bodies.map(() => []),
      sides = [],
      tri = (into, ...q) => q.forEach(v => into.push(v.x, v.y, v.z)),
      /** two triangles that look towards n */
      quad = (into, n, p, q, r, s) => {
        for (const t of [
          [p, q, r],
          [p, r, s]
        ]) {
          const way = V().subVectors(t[1], t[0]).cross(V().subVectors(t[2], t[0]));
          if (way.lengthSq() < 1e-14) continue;
          tri(into, ...(way.dot(n) < 0 ? [t[0], t[2], t[1]] : t));
        }
      };
    for (let i = 1; i < U.length; i++)
      for (let j = 1; j < W.length; j++) {
        const [x0, x1, z0, z1] = [U[i - 1], U[i], W[j - 1], W[j]],
          [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
        if (!here(cx, cz)) continue;
        const k = bodies.findIndex(({ r }) => cx > r[0] && cx < r[1] && cz > r[2] && cz < r[3]),
          P = [
            [x0, z0],
            [x1, z0],
            [x1, z1],
            [x0, z1]
          ].map(([x, z]) => V(x, high(x, z), z)),
          low = P.map(p => p.y < top - E),
          n = low.filter(Boolean).length,
          // a corner is folded along the line that leads to it
          turn = n === 1 ? low.indexOf(true) : n === 3 ? low.indexOf(false) : 0;
        quad(out[k], V(0, 1), ...P.slice(turn), ...P.slice(0, turn));
      }
    const foot = top - th,
      rows = Math.max(1, Math.round(th / (seg * kit.detail)));
    for (const e of edges) {
      const L = (e.axis === 'x' ? U : W).filter(u => u > e.a - E && u < e.b + E),
        at = (u, y) => (e.axis === 'x' ? V(u, y, e.at) : V(e.at, y, u)),
        n = e.axis === 'x' ? V(0, 0, -e.s) : V(-e.s);
      for (let i = 1; i < L.length; i++) {
        const [h0, h1] = [L[i - 1], L[i]].map(u => high(...(e.axis === 'x' ? [u, e.at] : [e.at, u])));
        for (let r = 0; r < rows; r++) {
          const y = (h, q) => foot + ((h - foot) * q) / rows;
          quad(sides, n, at(L[i - 1], y(h0, r)), at(L[i], y(h1, r)), at(L[i], y(h1, r + 1)), at(L[i - 1], y(h0, r + 1)));
        }
      }
    }
    const blocks = [],
      hard = [],
      below = [];
    const [BX, BZ] = [0, 2].map(k => sorted([...rects, ...holes].flatMap(r => [r[k], r[k + 1]])));
    for (let i = 1; i < BX.length; i++)
      for (let j = 1; j < BZ.length; j++) {
        const [x0, x1, z0, z1] = [BX[i - 1], BX[i], BZ[j - 1], BZ[j]];
        if (!here((x0 + x1) / 2, (z0 + z1) / 2)) continue;
        blocks.push([
          [(x0 + x1) / 2, top - th / 2, (z0 + z1) / 2],
          [(x1 - x0) / 2, th / 2, (z1 - z0) / 2]
        ]);
        const c = y => [V(x0, y, z0), V(x1, y, z0), V(x1, y, z1), V(x0, y, z1)];
        quad(hard, V(0, 1), ...c(top));
        quad(hard, V(0, -1), ...c(foot));
        if (!under) continue;
        const [n, m] = [x1 - x0, z1 - z0].map(l => Math.max(1, Math.round(l / (seg * 1.4 * kit.detail))));
        for (let p = 0; p < n; p++)
          for (let q = 0; q < m; q++) {
            const [a, c0] = [x0 + ((x1 - x0) * p) / n, x0 + ((x1 - x0) * (p + 1)) / n],
              [d, f] = [z0 + ((z1 - z0) * q) / m, z0 + ((z1 - z0) * (q + 1)) / m];
            quad(below, V(0, -1), V(a, foot, d), V(c0, foot, d), V(c0, foot, f), V(a, foot, f));
          }
      }
    for (const e of edges) {
      const at = (u, y) => (e.axis === 'x' ? V(u, y, e.at) : V(e.at, y, u));
      quad(hard, e.axis === 'x' ? V(0, 0, -e.s) : V(-e.s), at(e.a, foot), at(e.b, foot), at(e.b, top), at(e.a, top));
    }
    const shape = list => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
        return g;
      },
      put = (list, m, e) => {
        if (!list.length) return;
        const g = shape(list);
        g.computeVertexNormals();
        add(mergeVertices(g), m, { fit: true, row: 0, ...o, ...e });
      };
    put([...out[bodies.length - 1], ...(ceiling ? [] : below), ...(side ? [] : sides)], mat, {
      run: run || (hi[0] - lo[0] > hi[1] - lo[1] ? 'x' : 'z'),
      blocks,
      collide: shape(hard)
    });
    if (side) put(sides, side, { ...deco, fit: false });
    if (ceiling) put(below, ceiling, { ...deco, fit: false, blocks: [] });
    strips.forEach(({ r: [x0, x1, z0, z1], ...s }, i) =>
      put(out[i], s.mat, {
        ...deco,
        run: s.run,
        row: i,
        blocks: [
          [
            [(x0 + x1) / 2, top - 0.02, (z0 + z1) / 2],
            [(x1 - x0) / 2, 0.02, (z1 - z0) / 2]
          ]
        ]
      })
    );
    return { edges, free, top, th, b, rects, o };
  };
  /**
   * What closes the edge of a deck all around, corners included: a strip outside of it from `up` above the floor to `down` below, `t` thick.
   * Where the deck is open it stays away, and also within the rectangles of `gaps`.
   */
  const edging = (d, { mat = 'trim', up = 0.015, down = d.th + 0.02, t = 0.06, gaps = [], ...o } = {}) => {
    for (const e of d.free)
      for (const [a, b, A, B] of cutOut(e, gaps)) {
        const over = q => (e.axis === 'x' ? (q > 0 ? t : 0) : q < 0 ? -t : 0),
          [p, q] = [a - (A ? over(e.aEnd) : 0), b + (B ? over(e.bEnd) : 0)],
          w = -e.s * t;
        board(e.axis, e.at, p, q, d.top - down, d.top + up, w, mat, { ...d.o, ...o, low: Math.max(0, down - d.th), lip: Math.max(0, up + d.b) });
      }
  };
  /** the parts of an edge outside of all gaps: [from, to, does it reach its first end, its last] */
  const cutOut = (e, gaps) => {
    let L = [[e.a, e.b]];
    for (const [x0, x1, z0, z1] of gaps) {
      const [p, q, r, s] = e.axis === 'x' ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
      if (e.at > r - 0.01 && e.at < s + 0.01)
        L = L.flatMap(([a, b]) =>
          q <= a || p >= b
            ? [[a, b]]
            : [
                [a, p],
                [q, b]
              ].filter(([c, f]) => f - c > 0.05)
        );
    }
    return L.map(([a, b]) => [a, b, a === e.a, b === e.b]);
  };
  /** railing around a deck, `inset` metres from its edge. It goes around the corners with one post in each and leaves out the rectangles of `gaps` */
  const rails = (d, { gaps = [], inset = 0.09, make = rail, ...o } = {}) => {
    const runs = d.free.flatMap(e =>
        cutOut(e, gaps).map(([a, b, A, B]) => {
          // an outer corner lies further in, an inner one further out; a free end stands clear of what is there
          const p = a + (A && e.aEnd ? e.aEnd * inset : 0.05),
            q = b - (B && e.bEnd ? e.bEnd * inset : 0.05),
            w = e.at + e.s * inset;
          return { p: e.axis === 'x' ? [p, w] : [w, p], q: e.axis === 'x' ? [q, w] : [w, q] };
        })
      ),
      same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02;
    while (runs.length) {
      const r = runs.pop(),
        line = [r.p, r.q];
      for (let more = true; more;) {
        more = false;
        for (let i = 0; i < runs.length; i++) {
          const { p, q } = runs[i],
            [first, last] = [line[0], line[line.length - 1]];
          if (same(p, last)) line.push(q);
          else if (same(q, last)) line.push(p);
          else if (same(p, first)) line.unshift(q);
          else if (same(q, first)) line.unshift(p);
          else continue;
          runs.splice(i, 1);
          more = true;
          break;
        }
      }
      if (line.length > 3 && same(line[0], line[line.length - 1])) line[line.length - 1] = line[0];
      if (Math.hypot(line[0][0] - line[1][0], line[0][1] - line[1][1]) > 0.3 || line.length > 2) make(line, d.top, { ...d.o, ...o });
    }
  };
  /** waist-high cover with a metal cap, h is the total height. It reaches a little into the floor, which hides the bevel at its foot */
  const cover = (x, z, w, d, h = 1.15, y = 0, o = {}) => {
    box(x, y - 0.08, z, w, h - 0.02, d, o.mat || 'stone', { b: 0.07, seg: 0.6, fit: true, ...o });
    box(x, y + h - 0.12, z, w + 0.1, 0.12, d + 0.1, o.cap || 'copper', { b: 0.03, seg: 0.8, ...o });
  };
  /** square pillar with foot and head */
  const pillar = (x, z, y, h, w = 0.9, o = {}) => {
    box(x, y, z, w, h, w, o.mat || 'stone', { b: 0.09, seg: 0.7, fit: true, run: 'y', ...o });
    box(x, y - 0.06, z, w + 0.35, 0.36, w + 0.35, 'dark', { b: 0.05, seg: 1, ...o, ...deco });
    box(x, y + h - 0.34, z, w + 0.3, 0.26, w + 0.3, 'copper', { b: 0.05, seg: 1, ...o, ...deco });
  };
  /**
   * Flat wall in one piece: a grid with cuts at every edge of every hole, so that light runs across it without a seam.
   * holes = [[from, to, bottom, top]], heights above y. lining = [material, side] covers the face towards that side (1 or -1).
   */
  const panel = (axis, at, a, b, y, h, t, holes, { mat = 'stone', lining, seg = 1.1, foot: own = foot, ...o }) => {
    const cuts = (from, to, edges) => {
        const E = [...new Set([from, to, ...edges.filter(e => e > from + 0.02 && e < to - 0.02)])].sort((p, q) => p - q);
        return E.flatMap((e, i) => {
          if (!i) return [e];
          const L = e - E[i - 1],
            n = Math.max(1, Math.round(L / (seg * kit.detail)));
          return [...Array(n).keys()].map(k => E[i - 1] + (L * (k + 1)) / n);
        });
      },
      U = cuts(
        a,
        b,
        holes.flatMap(q => [q[0], q[1]])
      ),
      W = cuts(
        0,
        h,
        holes.flatMap(q => [q[2], q[3]])
      ),
      open = (i, j) => {
        if (i < 0 || j < 0 || i > U.length - 2 || j > W.length - 2) return true;
        const u = (U[i] + U[i + 1]) / 2,
          w = (W[j] + W[j + 1]) / 2;
        return holes.some(q => u > q[0] && u < q[1] && w > q[2] && w < q[3]);
      },
      faces = { shell: [], cover: [] },
      p = (u, v, w) => (axis === 'x' ? V(u, y + v, at + w) : V(at + w, y + v, u)),
      quad = (into, n, ...q) => {
        const turned = V().subVectors(q[1], q[0]).cross(V().subVectors(q[2], q[0])).dot(n) < 0,
          [c, d, e, f] = turned ? q.reverse() : q;
        for (const k of [c, d, e, c, e, f]) into.push(k.x, k.y, k.z);
      },
      way = (u, v, w) => (axis === 'x' ? V(u, v, w) : V(w, v, u));
    for (let i = 0; i < U.length - 1; i++)
      for (let j = 0; j < W.length - 1; j++) {
        if (open(i, j)) continue;
        const [u0, u1, v0, v1, r] = [U[i], U[i + 1], W[j], W[j + 1], t / 2];
        for (const s of [-1, 1]) {
          const into = lining?.[1] === s ? faces.cover : faces.shell;
          quad(into, way(0, 0, s), p(u0, v0, s * r), p(u1, v0, s * r), p(u1, v1, s * r), p(u0, v1, s * r));
        }
        for (const [di, dj, u, v] of [
          [-1, 0, u0],
          [1, 0, u1],
          [0, -1, 0, v0],
          [0, 1, 0, v1]
        ])
          if (open(i + di, j + dj))
            di
              ? quad(faces.shell, way(di, 0, 0), p(u, v0, -r), p(u, v1, -r), p(u, v1, r), p(u, v0, r))
              : quad(faces.shell, way(0, dj, 0), p(u0, v, -r), p(u1, v, -r), p(u1, v, r), p(u0, v, r));
      }
    const shape = list => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
      return g;
    };
    for (const [list, m, e] of [
      [faces.shell, mat, { collide: shape([...faces.shell, ...faces.cover]) }],
      [faces.cover, lining?.[0], deco]
    ]) {
      if (!list.length) continue;
      const g = shape(list);
      g.computeVertexNormals();
      add(mergeVertices(g), m, { fit: true, ...o, ...e });
    }
    if (!own) return;
    for (const f of [own].flat()) course(axis, at, a, b, y, t, holes, typeof f === 'string' ? { mat: f } : f, o);
  };
  /** the foot of a wall: strips along both sides, open where a door goes down to the floor, and around the ends of the wall unless `ends` is false: for a wall whose ends stand over the outside of a storey below */
  const course = (axis, at, a, b, y, t, holes, { mat, h = 0.2, t: out = 0.03, side, ends = true }, o) => {
    const r = t / 2,
      cross = axis === 'x' ? 'z' : 'x',
      put = (u0, u1, w, d) => board(axis, at + w, u0, u1, y, y + h, d, mat, o),
      cap = (u, d) => board(cross, u, at - r, at + r, y, y + h, d, mat, o),
      // a hair less around the corner than the foot of the wall that joins there, so that the two never lie in one plane
      e = out - 0.002;
    let from = a;
    for (const [p, q] of [...holes.filter(q => q[2] < h).sort((p, q) => p[0] - q[0]), [b, b]]) {
      if (p - from > 0.1) {
        const [u0, u1] = [from === a ? a - e : from, p === b ? b + e : p];
        for (const s of [-1, 1]) if (!side || side === s) put(u0, u1, s * r, s * out);
        if (ends && from === a) cap(a, -e);
        if (ends && p === b) cap(b, e);
      }
      from = Math.max(from, q);
    }
  };
  /** straight wall along x or z with openings: doors = [[from, to, height]] in world coordinates of the running axis */
  const wall = (axis, at, a, b, y, h, t, doors = [], o = {}) => {
    panel(
      axis,
      at,
      a,
      b,
      y,
      h,
      t,
      doors.map(([p, q, top]) => [p, q, 0, top]),
      o
    );
    const trim = (c, y0, l, hh, th) =>
      axis === 'x'
        ? box(c, y0, at, l, hh, th, 'copper', { b: 0.03, seg: 1, ...o, ...deco })
        : box(at, y0, c, th, hh, l, 'copper', { b: 0.03, seg: 1, ...o, ...deco });
    for (const [d0, d1, dh] of doors) {
      for (const e of [d0 - 0.07, d1 + 0.07]) trim(e, y, 0.22, dh + 0.12, t + 0.14);
      trim((d0 + d1) / 2, y + dh - 0.05, d1 - d0 + 0.44, 0.24, t + 0.18);
    }
  };
  /** wall with doors and windows, see `panel`. Frames in the `frame` material. sill: { y, mat } threshold in every door, y: how far the higher floor lies above the wall's foot */
  const facade = (axis, at, a, b, y, h, t, holes = [], { frame = 'trim', sill: low, ...o } = {}) => {
    panel(axis, at, a, b, y, h, t, holes, o);
    const { lining: _lining, mat: _mat, ...rest } = o,
      put = (p, q, y0, y1, th) =>
        axis === 'x'
          ? box((p + q) / 2, y + y0, at, q - p, y1 - y0, th, frame, { ...rest, ...deco, b: 0.01, seg: 3 })
          : box(at, y + y0, (p + q) / 2, th, y1 - y0, q - p, frame, { ...rest, ...deco, b: 0.01, seg: 3 });
    for (const [l, r, lo, hi] of holes) {
      for (const s of [l + 0.03, r - 0.03]) put(s - 0.07, s + 0.07, lo, hi, t + 0.1);
      put(l - 0.08, r + 0.08, hi - 0.05, hi + 0.1, t + 0.14);
      if (lo) put(l - 0.08, r + 0.08, lo - 0.08, lo + 0.04, t + 0.2);
      else if (low) sill(axis, at, l + 0.08, r - 0.08, y + (low.y || 0), { mat: low.mat || frame, w: t + 0.04, ...rest });
    }
  };
  /** bars of a window with its middle at u and its sill at y: light, shots and grenades go through between them, people do not */
  const bars = (axis, at, u, y, w, h, mat, o = {}) => {
    const n = Math.round(w / 0.5),
      f = (p, yy, l, hh, t, e) =>
        axis === 'x' ? box(p, yy, at, l, hh, t, mat, { b: 0, ...o, ...e }) : box(at, yy, p, t, hh, l, mat, { b: 0, ...o, ...e });
    for (let i = 1; i < n; i++) f(u - w / 2 + (i * w) / n, y, 0.09, h, 0.12, { open: true, seg: 9 });
    for (let k = 1; k < 4; k++) f(u, y + (k * h) / 4, w, 0.09, 0.1, { ...deco, seg: 9 });
  };
  /** wooden crate on its underside at y: boards in a frame that stands proud of them, with a brace across every side. Solid as one plain block. `plain`: posts without a bevel, for a map that is short of points */
  const crate = (x, y, z, w, h = w, d = w, { ry = 0, mat = 'wood', plain = false, ...o } = {}) => {
    const POST = 0.13,
      OUT = 0.045, // how far the frame stands out, not more than bake.mjs looks for the way out of the solid block
      f = (u, v, y0, l, hh, t, e) =>
        box(x + u * Math.cos(ry) + v * Math.sin(ry), y + y0, z - u * Math.sin(ry) + v * Math.cos(ry), l, hh, t, mat, {
          b: 0,
          seg: 9,
          ...o,
          ...deco,
          ry,
          ...e
        });
    box(x, y, z, w, h, d, mat, { ...o, ry, b: 0, seg: 9, show: false });
    f(0, 0, 0.02, w - OUT * 2, h - 0.035, d - OUT * 2, { seg: 1 });
    for (const s of [-1, 1]) {
      for (const e of [-1, 1]) f((s * (w - POST)) / 2, (e * (d - POST)) / 2, 0, POST, h, POST, { b: plain ? 0 : 0.015 });
      for (const y0 of [0.006, h - POST - 0.006]) {
        f(0, s * (d / 2 - 0.036), y0, w - POST * 2 + 0.02, POST, 0.06);
        f(s * (w / 2 - 0.036), 0, y0, 0.06, POST, d - POST * 2 + 0.02);
      }
      // the brace runs from corner to corner of the frame
      const H = h - POST * 2,
        brace = L => ({ l: Math.hypot(L - POST * 2, H) - 0.1, a: Math.atan2(H, L - POST * 2) }),
        p = brace(w),
        q = brace(d);
      f(0, s * (d / 2 - 0.034), h / 2 - 0.055, p.l, 0.11, 0.03, { rz: s * p.a });
      f(s * (w / 2 - 0.034), 0, h / 2 - 0.055, 0.03, 0.11, q.l, { rx: s * q.a });
    }
  };
  /** wheel of a car, bus or cart, its hub at y. `axis`: where the vehicle points, `out`: the side the rim is seen from, 1 or -1 */
  const wheel = (x, y, z, axis, out, r = 0.34, w = 0.2, o = {}) => {
    const turn = axis === 'x' ? 0 : -Math.PI / 2,
      e = { ...o, ...deco };
    add(xf(new THREE.CylinderGeometry(r, r, w, 20).rotateX(Math.PI / 2), x, y, z, turn), 'dark', e);
    // the rim is a shallow cone, so that light picks it out of the tyre
    const rim = new THREE.CylinderGeometry(r * 0.24, r * 0.68, 0.03, 20, 1, true).rotateX((out * Math.PI) / 2).translate(0, 0, out * (w / 2 + 0.015));
    add(xf(rim, x, y, z, turn), 'copper', e);
    const hub = new THREE.CircleGeometry(r * 0.24, 20).rotateY(out > 0 ? 0 : Math.PI).translate(0, 0, out * (w / 2 + 0.03));
    add(xf(hub, x, y, z, turn), 'dark', e);
  };
  /**
   * Body of a vehicle, w wide: its side view as an outline [forward, up] from the front end of its lower edge over the roof to the rear end,
   * with an arch over each wheel at `at`, and the wheels. Only drawn.
   */
  const hull = (x, y, z, axis, w, at, r, outline, mat, o = {}) => {
    const s = new THREE.Shape(),
      low = outline[0][1],
      arch = r + 0.08,
      // where the arch meets the lower edge
      a = Math.asin((low - r) / arch);
    s.moveTo(...outline[outline.length - 1]);
    for (const u of at) s.absarc(u, r, arch, Math.PI - a, a, true);
    for (const p of outline.slice(0, -1)) s.lineTo(...p);
    const g = new THREE.ExtrudeGeometry(s, { depth: w - 0.1, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 10 });
    g.translate(0, 0, 0.05 - w / 2);
    g.deleteAttribute('uv');
    add(xf(mergeVertices(toCreasedNormals(g, 0.5)), x, y, z, axis === 'x' ? 0 : -Math.PI / 2), mat, { ...o, ...deco });
    for (const u of at)
      for (const e of [-1, 1]) {
        const v = e * (w / 2 - 0.13);
        wheel(...(axis === 'x' ? [x + u, y + r, z + v] : [x - v, y + r, z + u]), axis, e, r, 0.2, o);
      }
  };
  /** parked car, 4.3 m long, as cover. Rises to 1.45 m. It is solid as two boxes and the slanted cabin between them */
  const car = (x, z, axis, mat, y = 0, o = {}) => {
    const turn = axis === 'x' ? 0 : -Math.PI / 2,
      hidden = { ...o, solid: true, show: false },
      drawn = { ...o, ...deco },
      f = (u, v, y0, l, w, h, m, e) =>
        axis === 'x'
          ? box(x + u, y + y0, z + v, l, h, w, m, { b: 0.08, seg: 1.6, ...drawn, ...e })
          : box(x - v, y + y0, z + u, w, h, l, m, { b: 0.08, seg: 1.6, ...drawn, ...e }),
      put = (g, m, e = drawn) => add(xf(g, x, y, z, turn), m, e),
      BACK = -0.25; // the cabin sits behind the middle
    f(0, 0, 0.28, 4.3, 1.8, 0.6, mat, hidden);
    f(BACK, 0, 1.33, 1.9, 1.28, 0.1, mat, hidden);
    hull(
      x,
      y,
      z,
      axis,
      1.8,
      [-1.35, 1.35],
      0.34,
      [
        [2.04, 0.34],
        [2.1, 0.5],
        [2.08, 0.68],
        [1.98, 0.75],
        [0.95, 0.83],
        [-1.45, 0.83],
        [-2.02, 0.8],
        [-2.1, 0.7],
        [-2.1, 0.45],
        [-2.06, 0.34]
      ],
      mat,
      drawn
    );
    f(0, 0, 0.26, 4, 1.4, 0.45, 'dark', { b: 0, seg: 9 });
    // cabin: windows all around that lean inwards between pillars, under a flat roof
    const c = new THREE.CylinderGeometry(0.5, Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4).toNonIndexed();
    c.deleteAttribute('uv');
    c.scale(2.5, 0.48, 1.64).translate(BACK, 1.1, 0);
    c.computeVertexNormals();
    put(c, 'dark', o);
    const pillar = (u0, u1, w) => {
      for (const e of [-1, 1]) {
        const p = V(BACK + u0, 0.84, e * 0.8),
          q = V(BACK + u1, 1.36, e * 0.57),
          n = V().subVectors(q, p),
          k = new THREE.BoxGeometry(w, n.length(), 0.07);
        k.deleteAttribute('uv');
        k.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n.clone().normalize())).translate(...p.addScaledVector(n, 0.5));
        put(k, mat);
      }
    };
    pillar(1.22, 0.84, 0.08);
    pillar(-0.12, -0.08, 0.1);
    pillar(-1.2, -0.82, 0.16);
    f(BACK, 0, 1.33, 1.82, 1.24, 0.09, mat, { b: 0.035 });
    for (const e of [-1, 1]) {
      // doors, their handles and the mirrors
      for (const u of [0.86, -0.36, -1.12]) f(u, e * 0.898, u < -1 ? 0.7 : 0.36, 0.014, 0.012, u < -1 ? 0.13 : 0.46, 'dark', { b: 0, seg: 9 });
      for (const u of [-0.2, -0.98]) f(u, e * 0.905, 0.69, 0.16, 0.03, 0.03, 'copper', { b: 0, seg: 9 });
      f(0.78, e * 0.93, 0.86, 0.12, 0.2, 0.13, mat, { b: 0.03, seg: 9 });
      // bumper, grille or number plate, lamps
      f(e * 2.1, 0, 0.33, 0.14, 1.78, 0.17, 'dark', { b: 0.04, seg: 4 });
      f(e * 2.12, 0, 0.56, 0.05, e > 0 ? 0.86 : 0.5, 0.12, e > 0 ? 'dark' : 'trim', { b: 0.015, seg: 9 });
      for (const w of [-0.65, 0.65]) f(e > 0 ? 2.115 : -2.14, w, 0.545, 0.07, 0.36, 0.14, e > 0 ? 'trim' : 'accent', { b: 0.025, seg: 9 });
    }
  };
  /** solid with straight sides over any outline [[x, z], ...] */
  const prism = (pts, y0, y1, mat, o = {}) => {
    const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))),
      g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false });
    add(xf(g, 0, y0, 0, 0, -Math.PI / 2), mat, o);
  };
  /** half ring on two posts, scenery with collision */
  const arch = (x, z, r, ry, y = 0, post = 5.5, th = 0.42, o = {}) => {
    const g = new THREE.TorusGeometry(r, th, 6, 22, Math.PI);
    g.scale(1, 1, 1.4);
    add(xf(g, x, y + post, z, ry), o.mat || 'stone', o);
    for (const s of [-1, 1])
      box(x + Math.cos(ry) * r * s, y, z - Math.sin(ry) * r * s, th * 2.3, post + 0.1, th * 2.9, o.mat || 'stone', { b: 0.1, ...o, ry });
    const k = new THREE.TorusGeometry(r - th - 0.05, 0.05, 5, 30, Math.PI);
    add(xf(k, x, y + post, z, ry), 'glow', { ...o, ...deco });
  };
  const dome = (x, y, z, r, mat = 'copper', o = {}) => {
    const g = new THREE.SphereGeometry(r, 24, 9, 0, Math.PI * 2, 0, Math.PI / 2);
    g.deleteAttribute('uv');
    add(xf(g, x, y, z), mat, o);
    cyl(x, y + r - 0.1, z, 0.09, 0.03, r * 0.55, 12, 'trim', o);
  };
  /** irregular floating rock with a flat top */
  const rk = rng(seed);
  const rock = (x, y, z, sx, sy, sz) => {
    let g = new THREE.IcosahedronGeometry(1, 3);
    const p = g.attributes.position,
      o = [rk() * 9, rk() * 9, rk() * 9];
    for (let i = 0; i < p.count; i++) {
      const v = V().fromBufferAttribute(p, i),
        n =
          Math.sin(v.x * 5 + o[0]) * Math.sin(v.y * 4 + o[1]) * Math.sin(v.z * 5 + o[2]) * 0.24 +
          Math.sin(v.x * 11 + o[1]) * Math.sin(v.z * 12 + o[0]) * 0.1,
        low = v.y < 0 ? 1 + 0.45 * v.y : 1;
      v.multiplyScalar(1 + n);
      if (v.y > 0.25) v.y = 0.25;
      p.setXYZ(i, x + v.x * sx * low, y + v.y * sy, z + v.z * sz * low);
    }
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    if (facets) g.computeVertexNormals();
    g = mergeVertices(g);
    g.computeVertexNormals();
    add(g, 'rock', { sym: false, solid: false });
  };
  /** water to wade through: a bed `deep` metres below the ground, which has to be left out there, with banks to walk out on every side in `banks` */
  const pool = (x0, x1, z0, z1, { mat = 'rock', deep = 0.55, bank = 1.2, banks = ['x0', 'x1', 'z0', 'z1'], ...o } = {}) => {
    const x = (x0 + x1) / 2,
      z = (z0 + z1) / 2,
      up = (...a) => ramp(...a, mat, { smooth: true, ...o });
    box(x, -deep - 1, z, x1 - x0, 1, z1 - z0, mat, { b: 0.005, seg: 1.3, ...o });
    if (banks.includes('x0')) up(x0 + bank, z, -deep, x0, z, 0, z1 - z0);
    if (banks.includes('x1')) up(x1 - bank, z, -deep, x1, z, 0, z1 - z0);
    if (banks.includes('z0')) up(x, z0 + bank, -deep, x, z0, 0, x1 - x0);
    if (banks.includes('z1')) up(x, z1 - bank, -deep, x, z1, 0, x1 - x0);
    water(x0, x1, z0, z1, -0.08, o);
  };
  /** shipping container, 7 x 3 x 2.9 m. open: hollow with both ends open, so it works as a tunnel */
  const container = (x, z, axis, { y = 0, mat = 'paint', open = false, len = 7, ...o } = {}) => {
    const W = 3,
      H = 2.9,
      along = (a, b, y0, l, w, h, m, e) =>
        axis === 'x' ? box(x + a, y0, z + b, l, h, w, m, { ...o, ...e }) : box(x + b, y0, z + a, w, h, l, m, { ...o, ...e });
    if (open) {
      for (const s of [-1, 1]) along(0, s * (W / 2 - 0.07), y, len, 0.14, H - 0.1, mat, { b: 0.02, seg: 1 });
      along(0, 0, y + H - 0.16, len, W, 0.16, mat, { b: 0.02, seg: 1 });
    } else along(0, 0, y, len, W, H, mat, { b: 0.04, seg: 1.2 });
    for (const s of [-1, 1]) {
      for (const e of [-1, 1]) along(e * (len / 2 - 0.08), s * (W / 2 - 0.06), y - 0.01, 0.26, 0.22, H + 0.03, 'dark', { b: 0.02, seg: 3, ...deco });
      // castings on all eight corners, which take the hooks
      for (const e of [-1, 1])
        for (const h of [-0.03, H - 0.19])
          along(e * (len / 2 - 0.13), s * (W / 2 - 0.11), y + h, 0.36, 0.32, 0.24, 'dark', { b: 0.03, seg: 3, ...deco });
      for (const h of [-0.02, H - 0.15]) along(0, s * (W / 2 - 0.04), y + h, len + 0.02, 0.16, 0.17, 'dark', { b: 0.02, seg: 3, ...deco });
    }
    if (!open)
      for (const e of [-1, 1])
        for (const s of [-0.5, 0.5]) along(e * (len / 2 + 0.03), s, y + 0.2, 0.05, 0.06, H - 0.4, 'dark', { b: 0.01, seg: 3, ...deco });
  };
  /** low concrete barrier */
  const barrier = (x, z, axis, len = 2.6, h = 1.05, y = 0, o = {}) => {
    const f = (l, w, y0, hh) =>
      axis === 'x' ? box(x, y0, z, l, hh, w, 'stone', { b: 0.06, seg: 0.8, ...o }) : box(x, y0, z, w, hh, l, 'stone', { b: 0.06, seg: 0.8, ...o });
    f(len, 0.7, y, 0.4);
    f(len - 0.04, 0.4, y + 0.34, h - 0.34);
  };
  /**
   * Railing from point to point [[x, z], ...] at right angles, one post in each corner and about every two metres between them, solid as thin panels.
   * cap: material of the handrail, mat: of the rest
   */
  const rail = (points, y, { cap = 'copper', mat = 'copper', ...o } = {}) => {
    const e = { b: 0.02, seg: 3, ...o },
      closed = points.length > 3 && points[0].every((v, i) => v === points[points.length - 1][i]);
    points.forEach(([x, z], i) => {
      if (!i || !closed || i < points.length - 1) box(x, y, z, 0.1, 0.98, 0.1, mat, { ...e, ...deco, run: 'y' });
      if (!i) return;
      const [px, pz] = points[i - 1],
        ax = Math.abs(x - px) > Math.abs(z - pz),
        L = ax ? Math.abs(x - px) : Math.abs(z - pz),
        n = Math.max(1, Math.round(L / 2)),
        // the handrail closes the corner: the one along x runs on over the post
        over = 0.06,
        f = (y0, l, hh, t, m) => (ax ? box((x + px) / 2, y0, z, l, hh, t, m, e) : box(x, y0, (z + pz) / 2, t, hh, l, m, e));
      f(y + 0.95, L + (ax ? over : -over) * 2, 0.09, 0.12, cap);
      f(y + 0.12, L - 0.08, 0.62, 0.05, mat);
      for (let k = 1; k < n; k++) box(px + ((x - px) * k) / n, y, pz + ((z - pz) * k) / n, 0.09, 0.98, 0.09, mat, { ...e, ...deco, run: 'y' });
    });
  };
  /** one straight railing */
  const railing = (axis, at, a, b, y, o) =>
    rail(
      axis === 'x'
        ? [
            [a, at],
            [b, at]
          ]
        : [
            [at, a],
            [at, b]
          ],
      y,
      o
    );
  /** threshold in a doorway of a wall that runs along `axis` at `at`: a board over the joint of two floors, 1.5 cm high. y: of the higher floor, down: how far it reaches below that */
  const sill = (axis, at, a, b, y, { w = 0.34, mat = 'wood', up = 0.015, down = 0.02, ...o } = {}) => {
    const f = { b: 0.008, seg: 2.4, ...o, ...deco };
    axis === 'x' ? box((a + b) / 2, y - down, at, b - a, down + up, w, mat, f) : box(at, y - down, (a + b) / 2, w, down + up, b - a, mat, f);
  };
  /** painted on a floor or a wall: a thin block between two corners that nobody bumps into */
  const paint = (x0, x1, y0, y1, z0, z1, mat = 'accent', o = {}) => mass(x0, x1, z0, z1, y0, y1, mat, { b: 0.005, seg: 2.4, ...o, ...deco });
  /** slanted stripe on a wall that runs along `axis` at `at`: from u at the bottom to u + lean at the top */
  const slash = (axis, at, u, w, lean, y0, y1, mat = 'accent', o = {}) => {
    const h = y1 - y0,
      k = w / 2,
      flip = axis === 'x' ? 1 : -1,
      s = new THREE.Shape(
        [
          [-k, 0],
          [k, 0],
          [lean + k, h],
          [lean - k, h]
        ].map(([p, q]) => new THREE.Vector2(p * flip, q))
      ),
      g = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false }).translate(0, 0, -0.02);
    add(axis === 'x' ? xf(g, u, y0, at) : xf(g, at, y0, u, Math.PI / 2), mat, { ...o, ...deco });
  };
  /** flat lamp on a wall that runs along `axis`; `out` is the side it hangs on, 1 or -1 */
  const sconce = (axis, at, u, y, out, w = 1.2, o = {}) => {
    const f = (d, y0, l, h, t, mat) =>
      axis === 'x'
        ? box(u, y0, at + out * d, l, h, t, mat, { b: 0.02, seg: 3, ...o, ...deco })
        : box(at + out * d, y0, u, t, h, l, mat, { b: 0.02, seg: 3, ...o, ...deco });
    f(0.13, y + 0.08, w + 0.12, 0.1, 0.3, 'dark');
    f(0.14, y, w, 0.09, 0.2, 'lamp');
  };
  /** `fine`: how round it is; small ones look the same with 1 as with 3 and take a tenth of the light data */
  const blob = (x, y, z, sx, sy, sz, mat, amp = 0.3, { fine = 3, ...o } = {}) => {
    const g = ball(fine),
      p = g.attributes.position,
      q = [rk() * 9, rk() * 9, rk() * 9];
    for (let i = 0; i < p.count; i++) {
      const v = V().fromBufferAttribute(p, i),
        n =
          Math.sin(v.x * 6 + q[0]) * Math.sin(v.y * 6 + q[1]) * Math.sin(v.z * 6 + q[2]) * amp +
          Math.sin(v.x * 10 + q[1]) * Math.sin(v.y * 9 + q[2]) * Math.sin(v.z * 9 + q[0]) * amp * 0.35;
      v.multiplyScalar(1 + n);
      p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz);
    }
    g.computeVertexNormals();
    add(xf(g, x, y, z), mat, { ...deco, ...o });
  };
  /** tree with a solid trunk and root flare, its crown stays above head height and lets shots through. mat: of the crown, y: of the ground */
  const tree = (x, z, h = 10, r = 1.1, crown = 4.6, { mat = 'leaf', y = 0, ...o } = {}) => {
    cyl(x, y - 0.3, z, r * 1.15, r * 0.75, h, 9, o.trunk || 'wood', o);
    cyl(x, y - 0.3, z, r * 1.75, r * 0.95, 1.5, 9, o.trunk || 'wood', o);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + x,
        d = crown * 0.55;
      blob(x + Math.cos(a) * d, y + h + (i % 2) * 1.3, z + Math.sin(a) * d, crown * 0.72, crown * 0.42, crown * 0.72, mat, 0.3, o);
    }
    blob(x, y + h + 2.4, z, crown * 0.8, crown * 0.5, crown * 0.8, mat, 0.3, o);
  };
  /** `mat` for maps where `leaf` is something else */
  const bush = (x, y, z, r, { mat = 'leaf', ...o } = {}) => blob(x, y + r * 0.35, z, r, r * 0.75, r, mat, 0.35, o);
  /** palm with a slim, slightly bent trunk and a crown of fronds */
  const palm = (x, y, z, h, { mat = 'leaf', trunk = 'wood', ...o } = {}) => {
    const lean = rk() * 6.28,
      at = t => [x + Math.cos(lean) * t * t * h * 0.12, y + t * h, z + Math.sin(lean) * t * t * h * 0.12],
      n = 5;
    for (let i = 0; i < n; i++) {
      const [a, b] = [V(...at(i / n)), V(...at((i + 1) / n))],
        g = new THREE.CylinderGeometry(0.17 - i * 0.015, 0.24 - i * 0.02, a.distanceTo(b) + 0.08, 8);
      g.deleteAttribute('uv');
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()));
      add(g.translate(...a.lerp(b, 0.5).toArray()), trunk, o);
    }
    const [cx, cy, cz] = at(1),
      pos = [],
      idx = [];
    for (let k = 0; k < 13; k++) {
      const a = k * 2.4 + rk() * 0.4,
        L = h * (0.32 + rk() * 0.1),
        up = k % 3 ? 0.5 : 0.95,
        first = pos.length / 3;
      for (let i = 0; i <= 6; i++) {
        const t = i / 6,
          w = 0.36 * Math.sin(Math.PI * Math.min(0.97, 0.12 + t * 0.88)),
          r = L * t * (1 - 0.18 * t);
        // two halves that hang down from the rib
        for (const s of [-1, 0, 1])
          pos.push(
            cx + Math.cos(a) * r - Math.sin(a) * s * w,
            cy + L * (up * t - 1.15 * t * t) - Math.abs(s) * w * 0.5,
            cz + Math.sin(a) * r + Math.cos(a) * s * w
          );
        if (i)
          for (const s of [0, 1]) {
            const q = first + i * 3 + s;
            idx.push(q - 3, q, q + 1, q - 3, q + 1, q - 2, q - 3, q + 1, q, q - 3, q - 2, q + 1);
          }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    // every face looks up, or the undersides would be black
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        pos.map((_, i) => [0, 1, 0][i % 3]),
        3
      )
    );
    g.setIndex(idx);
    add(g, mat, { ...o, ...deco });
  };
  /** fir with snow on its branches and a solid trunk */
  const fir = (x, y, z, h, { mat = 'leaf', snow = 'rock', ...o } = {}) => {
    const e = { ...o, ...deco };
    cyl(x, y, z, h * 0.035, h * 0.02, h * 0.4, 7, 'wood', o);
    for (let i = 0; i < 5; i++) {
      const r = h * (0.23 - i * 0.042),
        at = y + h * (0.16 + i * 0.165),
        ry = i * 1.3 + x;
      cyl(x, at, z, r, r * 0.12, h * 0.27, 9, mat, { ...e, ry });
      cyl(x, at + h * 0.05, z, r * 0.84, r * 0.1, h * 0.225, 7, snow, { ...e, ry });
    }
  };
  /** spruce without snow: rings of branches in one light piece, for whole woods of them. Its solid trunk carries all of them, the lowest begin above the head. rings, teeth: fewer for trees far away */
  const spruce = (x, y, z, h, { mat = 'leaf', trunk = 'wood', foot = 0.22, rings = 5, teeth = 9, ...o } = {}) => {
    const pos = [],
      idx = [],
      turn = rk() * 6.28,
      n = teeth;
    {
      const H = h * 0.84 + 0.3,
        r = h * 0.035;
      add(new THREE.CylinderGeometry(r * 0.25, r, H, 7, 2).translate(x, y - 0.3 + H / 2, z), trunk, {
        ...o,
        run: 'y',
        blocks: [
          [
            [x, y - 0.3 + H / 2, z],
            [r, H / 2, r]
          ]
        ]
      });
    }
    for (let i = 0; i < rings; i++) {
      const t = i / rings,
        r = h * 0.26 * (1 - t * 0.82),
        at = y + h * (foot + t * (0.92 - foot)),
        first = pos.length / 3;
      pos.push(x, at + h * 0.2 * (1 - t * 0.35), z);
      for (let k = 0; k < n * 2; k++) {
        const a = turn + i * 0.6 + (k * Math.PI) / n,
          q = r * (k % 2 ? 0.62 : 0.94 + rk() * 0.2);
        pos.push(x + Math.cos(a) * q, at - (k % 2 ? 0 : h * 0.035), z + Math.sin(a) * q);
      }
      for (let k = 0; k < n * 2; k++) {
        const [a, b] = [first + 1 + k, first + 1 + ((k + 1) % (n * 2))];
        idx.push(first, b, a);
      }
      // seen from below as well, with corners of its own: shared ones would catch the sun and draw a bright line around every ring
      const low = pos.length / 3;
      pos.push(x, at + h * 0.03, z, ...pos.slice((first + 1) * 3));
      for (let k = 0; k < n * 2; k++) idx.push(low, low + 1 + k, low + 1 + ((k + 1) % (n * 2)));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    add(g, mat, { ...o, ...deco });
  };
  /** pitched roof on the walls between two corners, the ridge along `axis` and `rise` above y. over: how far it reaches past the walls at the sides, ends: past the gables */
  const gable = (
    x0,
    x1,
    z0,
    z1,
    y,
    rise,
    { axis = 'x', over = 0.7, ends = over, th = 0.22, mat = 'facade', end = 'wood', cap = 'copper', ...o } = {}
  ) => {
    const ax = axis === 'x',
      [s0, s1, l0, l1] = ax ? [z0, z1, x0, x1] : [x0, x1, z0, z1],
      [half, mid, L, c] = [(s1 - s0) / 2, (s0 + s1) / 2, l1 - l0 + ends * 2, (l0 + l1) / 2],
      a = Math.atan(rise / half),
      wide = (half + over) / Math.cos(a),
      top = y + rise + th / Math.cos(a);
    for (const s of [-1, 1]) {
      const u = mid + (s * (half + over)) / 2,
        h = y + rise - ((half + over) / 2) * Math.tan(a) + (th / 2) * (1 / Math.cos(a) - 1);
      if (ax) box(c, h, u, L, th, wide, mat, { b: 0.03, seg: 1.3, ...o, rx: s * a });
      else box(u, h, c, wide, th, L, mat, { b: 0.03, seg: 1.3, ...o, rz: -s * a });
    }
    // on a steep roof the two sides meet lower than `top`
    if (ax) box(c, top - 0.22, mid, L + 0.04, 0.3, 0.34, cap, { ...o, ...deco, b: 0.04, seg: 2 });
    else box(mid, top - 0.22, c, 0.34, 0.3, L + 0.04, cap, { ...o, ...deco, b: 0.04, seg: 2 });
    if (!end) return;
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]), {
      depth: 0.24,
      bevelEnabled: false
    }).translate(0, 0, -0.12);
    for (const l of [l0 + 0.12, l1 - 0.12]) add(ax ? xf(g.clone(), l, y, mid, Math.PI / 2) : xf(g.clone(), mid, y, l), end, o);
  };
  /**
   * What carries a map: four plain walls that go down into the clouds around its ground, so that it does not hang in the sky as a thin slab. Seen only
   * from outside, by somebody who fell off the map. w, d: the outline of the ground, top: its underside
   */
  const root = (w, d, top, mat = 'stone') => {
    const o = { ...deco, sym: false, b: 0, seg: 6 },
      H = 26;
    for (const s of [-1, 1]) {
      box(0, top - H, s * (d / 2 - 0.5), w - 0.2, H, 0.6, mat, o);
      box(s * (w / 2 - 0.5), top - H, 0, 0.6, H, d - 1.6, mat, o);
    }
  };
  /**
   * Steep rock all around a map, whose foot follows a rectangle with round corners: nobody gets up there. profile: [metres outwards, height] from
   * the foot to the top, no part of it may be flatter than 55 degrees as far as somebody can jump. Behind the top it falls into the clouds.
   * Returns on(t, out): the place [x, y, z] on the rock `out` metres outwards from its foot, t from 0 to 1 all around. t + 0.5 is the place opposite,
   * which is not as high. y is the lowest around a trunk, so that what grows there does not hang in the air
   */
  const bluff = (X, Z, r, profile, { step = 1.7, rough = 0.45, mat = 'rock', gaps } = {}) => {
    const path = [],
      side = (x0, z0, x1, z1, nx, nz) => {
        const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step));
        for (let i = 0; i < n; i++) path.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, nx, nz]);
      },
      corner = (x, z, from) => {
        const n = Math.max(2, Math.round((r * Math.PI) / 2 / step));
        for (let i = 0; i < n; i++) {
          const a = from + ((Math.PI / 2) * i) / n;
          path.push([x + Math.cos(a) * r, z + Math.sin(a) * r, Math.cos(a), Math.sin(a)]);
        }
      };
    side(X, -Z + r, X, Z - r, 1, 0);
    corner(X - r, Z - r, 0);
    side(X - r, Z, -X + r, Z, 0, 1);
    corner(-X + r, Z - r, Math.PI / 2);
    side(-X, Z - r, -X, -Z + r, -1, 0);
    corner(-X + r, -Z + r, Math.PI);
    side(-X + r, -Z, X - r, -Z, 0, -1);
    corner(X - r, -Z + r, Math.PI * 1.5);
    const [[far, high]] = profile.slice(-1),
      P = [...profile, [far + 2, high - 1.5], [far + 7, high * 0.4], [far + 9, -26]],
      pos = [],
      idx = [],
      n = path.length,
      m = P.length;
    path.forEach(([x, z, nx, nz], i) => {
      const wave = (k, f) => Math.sin(i * f + k * 2.1 + seed) * 0.6 + Math.sin(i * f * 2.7 + k * 4.3) * 0.4;
      P.forEach(([out, y], k) => {
        const d = out + (k ? (0.5 + 0.5 * wave(k, 0.9)) * rough + (0.5 + 0.5 * wave(0, 0.31)) * rough * 1.6 : 0),
          h = y * (gaps?.(x, z) ?? 1) + (k > 1 ? wave(k + 3, 0.55) * Math.min(0.5, y * 0.05) * (k === profile.length - 1 ? 3 : 1) : 0);
        pos.push(x + nx * d, h, z + nz * d);
      });
    });
    for (let i = 0; i < n; i++)
      for (let k = 0; k < m - 1; k++) {
        const [a, b] = [i * m + k, ((i + 1) % n) * m + k];
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    add(g, mat, { sym: false });
    const rises = (x, z) => {
      let y = -Infinity;
      for (let i = 0; i < idx.length; i += 3) {
        const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3],
          side = (p, q) => (pos[q] - pos[p]) * (z - pos[p + 2]) - (pos[q + 2] - pos[p + 2]) * (x - pos[p]),
          [u, v, w] = [side(b, c), side(c, a), side(a, b)],
          sum = u + v + w;
        if (Math.abs(sum) > 1e-9 && u / sum >= 0 && v / sum >= 0 && w / sum >= 0)
          y = Math.max(y, (u * pos[a + 1] + v * pos[b + 1] + w * pos[c + 1]) / sum);
      }
      return y;
    };
    return (t, out) => {
      const [x0, z0, nx, nz] = path[Math.floor(t * n) % n],
        [x, z] = [x0 + nx * out, z0 + nz * out];
      return [x, Math.min(...[0, 1, 2, 3].map(i => rises(x + Math.cos(i * 1.57) * 0.5, z + Math.sin(i * 1.57) * 0.5))), z];
    };
  };
  /**
   * What holds up a tower, a mast or a tree beside the map: a plain round stem from `top` down into the clouds, where nobody sees what it stands on.
   * Only to look at, like all that is below a map
   */
  const stem = (x, z, r, top, mat, { sides = 14, ...o } = {}) => {
    const g = new THREE.CylinderGeometry(r, r, top + 26, sides, 1, true).translate(x, (top - 26) / 2, z);
    g.deleteAttribute('uv');
    add(g, mat, { ...o, ...deco });
  };
  /** the same for a tree: a crag with a flat top at y, r wide, that gets broader on its way down */
  const crag = (x, y, z, r, { mat = 'rock', ...o } = {}) => {
    const g = new THREE.CylinderGeometry(r, r * 1.9, y + 26, 9, 6),
      p = g.attributes.position;
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      const [u, v, w] = [p.getX(i), p.getY(i), p.getZ(i)],
        // by place and not by number, so that corners that lie together stay together
        k = 1 + 0.16 * Math.sin(Math.round(Math.atan2(w, u) * 1.433) * 2.3 + v * 0.9 + x);
      p.setXYZ(i, x + u * k, v + (y - 26) / 2, z + w * k);
    }
    const whole = mergeVertices(g, 1e-3);
    whole.computeVertexNormals();
    add(whole, mat, { ...o, ...deco });
  };
  /** rope between two points that hangs through by `sag`; hang(x, y, z, i, yaw) is called for `n` things along it */
  const rope = (a, b, sag, { n = 0, hang, mat = 'dark', r = 0.02, ...o } = {}) => {
    const mid = V((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag * 2, (a[2] + b[2]) / 2),
      line = new THREE.QuadraticBezierCurve3(V(...a), mid, V(...b)),
      g = new THREE.TubeGeometry(line, 10, r, 4);
    g.deleteAttribute('uv');
    add(g, mat, { ...o, ...deco });
    for (let i = 0; i < n; i++) {
      const p = line.getPoint((i + 0.5) / n);
      hang(p.x, p.y, p.z, i, -Math.atan2(b[2] - a[2], b[0] - a[0]));
    }
  };
  /** rope with little flags in turn in the materials `mats` */
  const bunting = (a, b, sag, n, mats, o = {}) =>
    rope(a, b, sag, {
      ...o,
      n,
      hang: (x, y, z, i, ry) => box(x, y - 0.42, z, 0.34, 0.42, 0.02, mats[i % mats.length], { ...o, ...deco, b: 0, seg: 2, ry })
    });
  /** creeper that hangs `drop` metres down a wall from x, y, z; nx, nz point away from that wall */
  const creeper = (x, y, z, nx, nz, drop, { mat = 'leaf', ...o } = {}) => {
    const pos = [],
      nor = [],
      out = V(nx, 0, nz),
      side = V(nz, 0, -nx),
      r = (a, b) => a + (b - a) * rk();
    for (let i = 0, n = Math.round(70 + drop * 70); i < n; i++) {
      // a third lies in a mound on top, the rest gets sparser towards the tip
      const top = i % 3 === 0,
        d = top ? 0 : rk() ** 1.5 * drop,
        wide = 0.75 * (1 - (0.75 * d) / drop),
        c = V(x, y - d + (top ? r(0, 0.3) : 0), z)
          .addScaledVector(side, r(-wide, wide) + Math.sin(d * 2.3 + x) * 0.15)
          .addScaledVector(out, top ? r(-0.6, 0.2) : r(0.02, 0.22)),
        n1 = V(r(-1, 1), r(-0.2, 1), r(-1, 1)).addScaledVector(out, 1).normalize(),
        u = V(r(-0.7, 0.7), -1, r(-0.7, 0.7)).cross(n1).normalize(),
        v = V().crossVectors(n1, u),
        l = r(0.12, 0.2),
        at = (p, q) =>
          c
            .clone()
            .addScaledVector(u, p * l)
            .addScaledVector(v, q * l),
        [a, b, e, f] = [at(0, -1), at(0.62, 0), at(0, 1), at(-0.62, 0)];
      for (const k of [a, b, e, a, e, f, a, e, b, a, f, e]) {
        pos.push(k.x, k.y, k.z);
        nor.push(n1.x, n1.y, n1.z);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    add(mergeVertices(g), mat, { ...o, ...deco });
  };
  return {
    flat,
    deck,
    board,
    sill,
    edging,
    rails,
    rail,
    mass,
    cover,
    crate,
    pillar,
    panel,
    wall,
    facade,
    bars,
    car,
    hull,
    wheel,
    prism,
    arch,
    dome,
    rock,
    pool,
    container,
    barrier,
    railing,
    paint,
    slash,
    sconce,
    blob,
    tree,
    bush,
    creeper,
    palm,
    fir,
    spruce,
    gable,
    bluff,
    root,
    stem,
    crag,
    rope,
    bunting
  };
};
/** [x, y, z, yaw, team] -> spawn entries; mirrored copies go to the other team */
export const spawns = (list, mirror) =>
  (mirror ? list.flatMap(s => [s, [-s[0], s[1], -s[2], s[3] + Math.PI, 1 - (s[4] ?? 0)]]) : list).map(s => ({
    p: V(s[0], s[1] + 0.05, s[2]),
    yaw: s[3],
    team: s[4] ?? 0
  }));
/** yaw that looks from x/z towards tx/tz (yaw 0 looks down -z) */
export const face = (x, z, tx = 0, tz = 0) => Math.atan2(-(tx - x), -(tz - z));
