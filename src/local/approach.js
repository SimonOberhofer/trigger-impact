// The first picture of a match: the camera comes down from above the map, finds one's own soldier among the others and ends in their eyes. It fits into the
// countdown in front of 3, 2, 1, when nobody can move yet.
import { ARRIVE } from '../ui/flow.js';
import { V, clamp, dirFrom, lerp, smooth } from '../util.js';
import * as THREE from 'three';

/** directions it may come from, the one from behind first: then the map lies in front of it as it will lie in front of the player */
const SIDES = [0, 0.45, -0.45, 0.9, -0.9, 1.5, -1.5, 2.2, -2.2, Math.PI],
  STEEP = [0.75, 1, 0.5, 1.25, 0.25],
  /** metres beyond the edge of the map, where its underside would come into view */
  OUT = 3,
  /** the own soldier is gone once the camera is that close (metres) */
  GONE = 1.5;

export class Approach {
  constructor(ctx) {
    Object.assign(this, ctx); // game, world, cam, R, vm
    this.on = false;
    this.q = [new THREE.Quaternion(), new THREE.Quaternion()];
  }
  /** s: seconds it may take; eye, yaw: where it ends and the way that one looks */
  begin(s, eye, yaw) {
    const { bounds } = this.world.map,
      edge = (at, way, size) => (way ? (Math.sign(way) * (size + OUT) - at) / way : Infinity);
    let best = null;
    for (const up of STEEP)
      for (const side of SIDES) {
        const way = dirFrom(yaw + Math.PI + side, up),
          inside = Math.min(edge(eye.x, way.x, bounds.x), edge(eye.z, way.z, bounds.z)),
          free = Math.min(ARRIVE.far, inside, (this.world.col.ray(eye, way, ARRIVE.far + 1)?.dist ?? 99) - 0.6),
          worth = free / ARRIVE.far - 0.12 * Math.abs(side) - 0.2 * Math.abs(up - STEEP[0]);
        if (!best || worth > best.worth) best = { worth, free, way };
      }
    if (best.free < ARRIVE.near) return; // under a low roof there is no way down
    this.on = true;
    this.t = 0;
    this.time = s;
    this.from = eye.clone().addScaledVector(best.way, best.free);
    this.cam.position.copy(this.from);
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(eye.clone().addScaledVector(dirFrom(yaw, 0), best.free * 0.3));
    this.q[0].copy(this.cam.quaternion);
  }
  /** after the camera has been put into the eyes: takes it back to where it is on its way there */
  step(dt) {
    const { cam, game: G } = this,
      me = G.me;
    this.t += dt;
    const k = clamp(this.t / this.time, 0, 1),
      go = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2,
      av = G.avatar(me);
    this.q[1].copy(cam.quaternion);
    const eye = cam.position.clone();
    cam.position.lerpVectors(this.from, eye, go);
    cam.quaternion.slerpQuaternions(this.q[0], this.q[1], smooth((go - 0.25) / 0.75));
    this.R.setFov(lerp(0.86, 1, go));
    cam.updateMatrixWorld();
    av.g.visible = k < 1 && cam.position.distanceTo(eye) > GONE;
    av.action.kit = me.kit;
    av.update(dt, me.s, av.g.visible);
    if (k === 1) this.end();
  }
  end() {
    if (!this.on) return;
    this.on = false;
    if (this.game.me?.av) this.game.me.av.g.visible = false;
    this.vm.set(this.game.local.id); // and only now the weapon comes up
  }
}
