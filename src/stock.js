// Everything that can turn up in a match, made ready before one begins: models are built, shaders compiled and all of it is drawn once,
// so that it lies on the graphics card. Whatever is missing here is made in the middle of a fight, when somebody first pulls it out, and
// costs a visible hitch. `test/stalls.mjs` plays with everything there is and says what was forgotten.
// The menu only waits for what it shows itself. The rest follows behind it in small steps, and behind the cover of the first match in large ones.
import * as THREE from 'three';
import { Avatar } from './avatar.js';
import { OUTFITS, geos } from './avatar/body.js';
import { Rope } from './game/rope.js';
import { MAPS, RANGE } from './maps/index.js';
import { isClear, themeOf } from './theme.js';
import { silhouettes } from './ui/silhouettes.js';
import { FEEL } from './weapons/feel.js';
import { MAT } from './weapons/materials.js';
import { WEAPONS } from './weapons/data.js';
import { MODELS } from './weapons/models.js';
import { PROPS, prop } from './weapons/props.js';
import { flashOf } from './weapons/viewmodel.js';
import { V } from './util.js';

/** a lost graphics context would never answer: after so many milliseconds the first picture waits for the driver instead */
const PATIENCE = 15000,
  /** so many things get their shaders in one step */
  BUNCH = 6,
  /** there is nothing to do until somebody else has done their part */
  WAIT = {};

export class Stock {
  /** bodies: see makeBodies() in crew.js. onIcons() is called when the pictures of all weapons are in `icons` */
  constructor({ R, world, fx, vm, cam, game, bodies, icons, onIcons }) {
    Object.assign(this, { R, world, fx, vm, cam, game, bodies, icons, onIcons });
    this.pinned = new Set();
    this.done = this.drawn = false;
    this.job = this.rest();
  }
  /** what the menu shows: the pictures of these weapons, and the shaders of all that is in the world. Resolves when it can be drawn */
  async first(ids) {
    const { R, fx, cam } = this;
    fx.sparks(V(0, 4, 0), V(0, 1, 0), 3, [1, 1, 1]);
    fx.ball(V(0, 4, 0), 1, [1, 1, 1], 0.05);
    fx.update(0.001);
    await Promise.all([this.compile([R.scene], cam, R.scene), this.picture(ids)]);
  }
  /** works on the rest for about so many milliseconds */
  work(ms) {
    const till = performance.now() + ms;
    while (!this.done && performance.now() < till) {
      const { value, done } = this.job.next();
      this.done = !!done;
      if (value === WAIT) return;
    }
  }
  picture(ids) {
    const work = silhouettes(this.R.gl, ids, this.icons);
    let step;
    do step = work.next();
    while (!step.done);
    return step.value;
  }
  *until(promise) {
    let there = false;
    promise.then(() => (there = true));
    while (!there) yield WAIT;
  }
  *rest() {
    const { R, world, vm, cam, icons } = this,
      things = [];
    yield* this.until(this.bodies);
    for (const o of OUTFITS) for (const far of [false, true]) yield geos(far, o);
    const soldier = (this.soldier = new Avatar(new THREE.Group(), '#fff'));
    yield;
    for (const id in WEAPONS) {
      vm.model(id);
      yield;
      if (FEEL[id]?.flash) yield flashOf(FEEL[id].flash);
      soldier.setGun(id);
      soldier.through(true);
      yield;
    }
    const shots = yield* silhouettes(
      R.gl,
      Object.keys(MODELS).filter(id => !icons[id]?.startsWith('data:image/png')),
      icons
    );
    for (const id of PROPS)
      for (const foe of [false, true]) {
        things.push(prop(id, foe));
        yield;
      }
    // a small piece of every material. They stay for good: three.js forgets a shader with the last material that wears it
    const chip = new THREE.BoxGeometry(0.01, 0.01, 0.01),
      piece = m => new THREE.Mesh(chip, m);
    this.shelf = new THREE.Group();
    this.shelf.add(...things, ...world.samples().map(piece), this.game.sampleZone(), new Rope(new THREE.Group()).all);
    this.rack = new THREE.Group(); // what a hand holds has other lamps than the world, so it is another shader
    this.rack.add(...things.map(t => t.clone()), ...Object.values(MAT).map(piece));
    yield;
    // The driver works on all shaders at once and beside this thread
    const jobs = [],
      bunches = L => Array.from({ length: Math.ceil(L.length / BUNCH) }, (_, i) => L.slice(i * BUNCH, (i + 1) * BUNCH));
    for (const L of bunches([soldier.g, ...this.shelf.children])) yield void jobs.push(this.compile(L, cam, R.scene));
    yield void jobs.push(this.compile([R.vmScene], R.vmCamera, R.vmScene)); // in one, or its own lamps would count twice
    for (const L of bunches(this.rack.children)) yield void jobs.push(this.compile(L, R.vmCamera, R.vmScene));
    yield void jobs.push(this.otherwise());
    yield* this.until(Promise.all([...jobs, shots]));
    this.pin();
    this.onIcons();
  }
  /** some slots of a map are glass on one and stone on another, which are two shaders: the one that the map in the world does not have */
  otherwise() {
    const { mats } = this.world,
      both = Object.values(mats).filter((_, i) => [...MAPS, RANGE].some(def => isClear(themeOf(def), Object.keys(mats)[i]))),
      turn = () => both.forEach(m => (m.transparent = !m.transparent));
    turn();
    const job = this.compile([this.R.scene], this.cam, this.R.scene);
    turn();
    return job;
  }
  /** the shaders of `things`, in the light of `scene` */
  compile(things, cam, scene) {
    const { gl } = this.R,
      all = gl.extensions.has('KHR_parallel_shader_compile') ? 'compileAsync' : 'compile';
    return Promise.race([Promise.all(things.map(o => gl[all](o, cam, scene))), new Promise(r => setTimeout(r, PATIENCE))]);
  }
  /** draws all of it once, wherever the camera looks: behind the cover of the first match, because it takes a moment */
  draw() {
    if (this.drawn) return;
    this.drawn = true;
    const { R, soldier, shelf, rack } = this,
      at = V(0, -50, 0),
      hidden = [],
      culled = [];
    R.scene.add(shelf, soldier.g);
    R.vmScene.add(rack);
    shelf.position.copy(at);
    soldier.g.position.copy(at);
    // of the hands all there is: every weapon, the flash and the cases that fly out
    for (const o of [soldier.g, shelf, R.vmScene])
      o.traverse(k => {
        if (k.isLight) return; // another number of lamps would be another shader
        if (!k.visible) hidden.push(k);
        if (k.frustumCulled) culled.push(k);
        k.visible = true;
        k.frustumCulled = false;
      });
    // smoke, fire, burn marks and the like lie in the scene from the start, but empty: a single one of each, somewhere, is enough
    const empty = [];
    for (const o of R.scene.children) {
      if (!o.isMesh) continue;
      const [q, k] = o.isInstancedMesh ? [o, 'count'] : [o.geometry, 'instanceCount'];
      empty.push([o, 'visible', o.visible], [o, 'frustumCulled', o.frustumCulled]);
      o.visible = true;
      o.frustumCulled = false;
      if (q[k] !== 0) continue;
      empty.push([q, k, 0]);
      q[k] = 1;
    }
    // A stamp of a picture will do: what counts is that everything has been on the graphics card. As many samples as in a match, because some
    // drivers finish a shader anew for another number of them
    const { samples } = R.comp.renderTarget1,
      stamp = new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType, samples });
    this.world.shade.all = true; // the shadows too
    R.gl.setRenderTarget(stamp);
    R.gl.render(R.vmScene, R.vmCamera);
    // the soldier in all clothes, up close, from afar, and in pieces
    soldier.distance = () => {};
    for (const outfit of OUTFITS)
      for (const far of [false, true])
        for (const broken of [false, true]) {
          Object.assign(soldier, { outfit, far, broken });
          soldier.dress();
          R.gl.setRenderTarget(stamp);
          R.gl.render(R.scene, this.cam);
        }
    R.gl.setRenderTarget(null);
    stamp.dispose();
    for (const [o, k, was] of empty) o[k] = was;
    for (const k of hidden) k.visible = false;
    for (const k of culled) k.frustumCulled = true;
    R.scene.remove(shelf, soldier.g);
    R.vmScene.remove(rack);
    this.pin();
  }
  /** three.js throws a shader away with the last thing that uses it, and has to compile it again for the next one */
  pin() {
    for (const p of this.R.gl.info.programs)
      if (!this.pinned.has(p)) {
        this.pinned.add(p);
        p.usedTimes++;
      }
  }
}
