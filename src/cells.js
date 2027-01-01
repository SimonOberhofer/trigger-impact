// Of the map only what is in view gets drawn. It has one mesh for each material, and each of them reaches over the whole map, so three.js can never
// leave one out. Therefore the triangles of a mesh are sorted by squares of the map, and each picture draws those squares that can be seen. All of them
// go to the graphics card in one call, as before.
import * as THREE from 'three';

/** edge of a square, metres. Smaller ones leave out more but come in more pieces */
const SIZE = 7,
  /** squares along each side of the table, more than any map has */
  SIDE = 32,
  /** without multiDraw every piece is a call of its own, so gaps of this many corners are drawn along */
  GAP = 3000,
  frustum = new THREE.Frustum(),
  m4 = new THREE.Matrix4(),
  /** squares that lie together have numbers that lie together, so that what is in view comes in few pieces */
  spread = v => ((v = (v | (v << 4)) & 0x0f0f), (v = (v | (v << 2)) & 0x3333), (v | (v << 1)) & 0x5555);

/** what the next call has to draw: starts in bytes, numbers of corners, and how many of those there are. null: all of it */
let now = null;
const seen = { starts: new Int32Array(SIDE * SIDE), counts: new Int32Array(SIDE * SIDE), n: 0 },
  known = new WeakSet();

/** three.js has no way to draw several pieces of a plain mesh, so this one call is caught on its way */
function hook(gl) {
  if (known.has(gl)) return;
  known.add(gl);
  const draw = gl.drawElements,
    many = gl.getExtension('WEBGL_multi_draw');
  gl.many = !!many;
  gl.drawElements = function (mode, count, type, offset) {
    if (!now) return draw.call(gl, mode, count, type, offset);
    const { starts, counts, n } = now;
    if (n === 1) draw.call(gl, mode, counts[0], type, starts[0]);
    else if (many && n) many.multiDrawElementsWEBGL(mode, counts, 0, type, starts, 0, n);
    else for (let i = 0; i < n; i++) draw.call(gl, mode, counts[i], type, starts[i]);
  };
}

export class Cells {
  constructor() {
    this.boxes = []; // [number of the square, everything in it]
    this.on = new Uint8Array(SIDE * SIDE);
    this.frame = -1;
    this.camera = null;
    this.all = false; // leaves nothing out, for the test
  }
  /** Sorts the triangles of these pieces (`geo`), bit by bit, and gives each its `first`: the first triangle of each square. The corners stay where they
   *  are, because the baked light is stored in their order */
  static *parts(pieces, { x, z }) {
    const cells = new Cells(),
      boxes = new Map(),
      [mx, mz] = [x, z].map(v => Math.max(SIZE, (v * 2) / SIDE)),
      square = (v, m) => Math.min(SIDE - 1, Math.max(0, Math.floor(v / m + SIDE / 2)));
    for (const piece of pieces) {
      const { index, attributes } = piece.geo,
        I = index.array,
        P = attributes.position.array,
        n = I.length / 3,
        of = new Uint16Array(n),
        first = (piece.first = new Uint32Array(SIDE * SIDE + 1));
      for (let t = 0; t < n; t++) {
        const a = I[t * 3] * 3,
          b = I[t * 3 + 1] * 3,
          c = I[t * 3 + 2] * 3,
          k = spread(square((P[a] + P[b] + P[c]) / 3, mx)) | (spread(square((P[a + 2] + P[b + 2] + P[c + 2]) / 3, mz)) << 1);
        of[t] = k;
        first[k + 1]++;
        let q = boxes.get(k);
        if (!q) boxes.set(k, (q = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
        for (const i of [a, b, c])
          for (let j = 0; j < 3; j++) {
            const v = P[i + j];
            if (v < q[j]) q[j] = v;
            if (v > q[j + 3]) q[j + 3] = v;
          }
        if (t % 8192 === 8191) yield;
      }
      for (let k = 0; k < SIDE * SIDE; k++) first[k + 1] += first[k];
      const at = first.slice(),
        was = I.slice();
      for (let t = 0; t < n; t++) I.set(was.subarray(t * 3, t * 3 + 3), at[of[t]]++ * 3);
      yield;
    }
    cells.boxes = [...boxes].map(([k, q]) => [k, new THREE.Box3(new THREE.Vector3(...q.slice(0, 3)), new THREE.Vector3(...q.slice(3)))]);
    return cells;
  }
  /** from now on only those squares of this mesh are drawn that are in view. first: see parts() */
  watch(mesh, first) {
    const bytes = mesh.geometry.index.array.BYTES_PER_ELEMENT;
    mesh.onBeforeRender = (gl, scene, camera) => this.pick(gl, camera, first, bytes);
    mesh.onAfterRender = () => (now = null);
  }
  /** says what of a mesh is drawn next: first: the first triangle of each square, bytes: the size of an entry in its index */
  pick(renderer, camera, first, bytes) {
    const gl = renderer.getContext();
    hook(gl);
    const { frame } = renderer.info.render;
    if (frame !== this.frame || camera !== this.camera) {
      this.frame = frame;
      this.camera = camera;
      frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const [k, b] of this.boxes) this.on[k] = this.all || frustum.intersectsBox(b) ? 1 : 0;
    }
    const { on } = this,
      { starts, counts } = seen;
    let n = 0,
      end = -1;
    for (let k = 0; k < SIDE * SIDE; k++) {
      const a = first[k] * 3,
        b = first[k + 1] * 3;
      if (a === b || !on[k]) continue;
      if (n && a - end <= (gl.many ? 0 : GAP)) counts[n - 1] = b - starts[n - 1];
      else {
        starts[n] = a;
        counts[n++] = b - a;
      }
      end = b;
    }
    for (let i = 0; i < n; i++) starts[i] *= bytes;
    seen.n = n;
    now = seen;
  }
}
