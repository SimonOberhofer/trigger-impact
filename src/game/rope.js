// The rope of the grapple as it is seen: it flies out in waves behind its hook, snaps tight when that bites, trembles, and comes back into the vest
// when it is let go. Only looks: where it pulls and when it ends is in soldier/ability.js and physics.js.
import * as THREE from 'three';
import { V, clamp } from '../util.js';
import { ABILITIES } from '../weapons/data.js';
import { prop } from '../weapons/props.js';

const { hook: HOOK } = ABILITIES;
/** seconds for the way back into the vest */
export const BACK = 0.24;
/** how thick it is: metres, and the share of the distance to the eye below which it never gets, or nobody would see it across a room */
const THICK = { near: 0.013, far: 0.0019 },
  /** metres of rope in one turn of its strands */
  LAY = 0.09,
  /** waves while it flies and comes back: how many, how far they swing out (metres), turns a second */
  WAVE = { n: 2.6, wide: 0.3, spin: 3.2 },
  /** the trembling once it is tight: metres, how fast it dies away, swings a second */
  HUM = { wide: 0.13, calm: 8, beat: 11 },
  PARTS = 40,
  SIDES = 7;
const UP = V(0, 1, 0);

/** three strands, light and dark, and in one of them a thread in the colour of whose rope it is */
let cloth;
function weave() {
  const draw = f => {
    const c = document.createElement('canvas'),
      N = (c.width = c.height = 48),
      x = c.getContext('2d'),
      I = x.createImageData(N, N);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const at = (((i + j) / N) * 3) % 3, // slanted: the strands wind around it
          k = at % 1;
        I.data.set([...f(Math.floor(at), Math.sin(k * Math.PI), i, j), 255], (j * N + i) * 4);
      }
    x.putImageData(I, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return (cloth ||= {
    map: draw((n, k, i, j) => [222, 204, 168].map(v => v * (0.35 + 0.65 * Math.sqrt(k)) * ((i * 7 + j * 13) % 5 ? 1 : 0.86))),
    emissiveMap: draw((n, k) => (n === 0 && k > 0.55 ? [255, 255, 255] : [26, 24, 20])) // it is never quite black in a dark hall
  });
}

export class Rope {
  constructor(scene) {
    this.scene = scene;
    const n = (PARTS + 1) * (SIDES + 1),
      geo = new THREE.BufferGeometry(),
      index = [];
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage)); // prettier-ignore
    for (let i = 0; i < PARTS; i++)
      for (let j = 0; j < SIDES; j++) {
        const a = i * (SIDES + 1) + j,
          b = a + SIDES + 1;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    geo.setIndex(index);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ ...weave(), roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffffff }));
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.claw = prop('claw');
    this.all = new THREE.Group().add(this.mesh, this.claw);
    this.all.visible = false;
    scene.add(this.all);
  }
  hide() {
    this.all.visible = false;
  }
  /**
   * from: where it leaves the body, at: where its hook bites, t: seconds since that, less than 0 while it flies. off: seconds since it was let go,
   * -1 as long as it holds. eye: whoever looks at it. Returns whether there is something to see
   */
  show({ from, at, t, off = -1, color }, eye) {
    const way = at.clone().sub(from),
      whole = way.length(),
      left = off < 0 ? 0 : off / BACK;
    this.all.visible = whole > 0.3 && left < 1;
    if (!this.all.visible) return false;
    way.divideScalar(whole);
    const out = off >= 0 ? 1 - left * left : t < 0 ? clamp(1 + (t * HOOK.fly) / whole, 0.04, 1) : 1,
      L = whole * out,
      side = V()
        .crossVectors(way, Math.abs(way.y) > 0.9 ? V(1, 0, 0) : UP)
        .normalize(),
      over = V().crossVectors(side, way),
      // loose it swings around itself, tight it only trembles in its middle
      loose = off >= 0 ? 0.4 + left : t < 0 ? 1.15 - out * 0.65 : 0,
      hum = off < 0 && t >= 0 ? HUM.wide * Math.exp(-t * HUM.calm) * Math.cos(t * HUM.beat * 2 * Math.PI) : 0,
      wide = WAVE.wide * loose * Math.min(1, L / 5),
      time = off >= 0 ? off : t,
      { position: P, normal: N, uv: U } = this.mesh.geometry.attributes,
      c = V(),
      r = V();
    for (let i = 0; i <= PARTS; i++) {
      const k = i / PARTS,
        free = Math.sin(Math.PI * k) ** 0.7, // both ends are held
        a = (k * WAVE.n - time * WAVE.spin) * 2 * Math.PI;
      c.copy(from)
        .addScaledVector(way, L * k)
        .addScaledVector(side, Math.cos(a) * wide * free)
        .addScaledVector(over, Math.sin(a) * wide * free + hum * free);
      const thick = Math.max(THICK.near, c.distanceTo(eye) * THICK.far);
      for (let j = 0; j <= SIDES; j++) {
        const n = i * (SIDES + 1) + j,
          b = (j / SIDES) * 2 * Math.PI;
        r.copy(side).multiplyScalar(Math.cos(b)).addScaledVector(over, Math.sin(b)); // prettier-ignore
        N.setXYZ(n, r.x, r.y, r.z);
        P.setXYZ(n, c.x + r.x * thick, c.y + r.y * thick, c.z + r.z * thick);
        U.setXY(n, j / SIDES, (whole - L * (1 - k)) / (LAY * (thick / THICK.near)));
      }
    }
    for (const q of [P, N, U]) q.needsUpdate = true;
    this.mesh.material.emissive.set(color);
    this.claw.position.copy(from).addScaledVector(way, L);
    this.claw.quaternion.setFromUnitVectors(UP, way);
    this.claw.scale.setScalar(Math.max(1.5, this.claw.position.distanceTo(eye) * 0.16)); // as the rope: never too small to see
    return true;
  }
}
