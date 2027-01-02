// The one at this machine: what they press, the camera, and what they notice of their own body. What that body can do is in soldier.js.
import { V, clamp, lerp, damp, smooth, rnd, dirFrom, Spring } from './util.js';
import { CLIMB, STEP } from './physics.js';
import { gaze } from './climb.js';
import { DEFAULT_LOADOUT, PUNCH, UNMANNED } from './weapons/data.js';
import { chestOf, headOf } from './game/player.js';
import { CAM_DELAY } from './replay.js';
import { Soldier } from './soldier.js';
import { ARRIVE } from './ui/flow.js';
import { Approach } from './local/approach.js';
import { Aim } from './local/aim.js';
import { Felt } from './local/feel.js';
import { Hits } from './local/hits.js';
import { LocalStreaks } from './local/streaks.js';
const UP = V(0, 1, 0),
  /** the flight into the match is over that many seconds before it starts, just after the 3 has appeared */
  COUNT = 2.75,
  /** seconds between two looks for the edge under the crosshair: the point follows the eye, and costs next to nothing */
  SIGHT_EDGE = 0.04;
/** hands and weapon while you are dead */
const UNSEEN = { ads: 0, speed: 0, vx: 0, vy: 0, vz: 0, grounded: true, dx: 0, dy: 0, sun: 1, mag: 1, hidden: true };
/** how far the edges of the picture swell, t seconds after a heartbeat: the two strokes of the sound `heart` */
const throb = t => Math.exp(-t * 9) + (t > 0.24 ? Math.exp((0.24 - t) * 7) : 0) * 0.8;
/** the soldier of the one at this machine: turns what they press into keys for act(), and shows them what comes of it */
export class Local extends Soldier {
  constructor(ctx) {
    super(ctx.world.col, ctx.vm);
    Object.assign(this, ctx); // game, world, vm, cam, R, input, set, hud, sound, fx
    this.id = DEFAULT_LOADOUT.pri;
    this.shake = 0;
    this.dip = new Spring(3.6, 0.5);
    this.roll = 0;
    this.fovK = new Spring(5, 0.7);
    this.quake = 0; // the ground trembles after a blast, slower and longer than the jolt of a shot
    this.deaf = 0;
    this.rollK = new Spring(4.4, 0.42);
    this.watched = new Map(); // who aims at us from out of view: seconds since then, and until when it is shown
    this.glare = this.glareN = 0;
    this.grip = null; // see sightEdge()
    this.gripT = 0;
    this.pick = 0; // tier of the streak the controller uses, as long as that one is ready
    this.dead = null;
    this.approach = new Approach(this);
    this.vm.onCase = c => this.fx.dropCase(c.case, c.m.position.clone().add(this.cam.position), c.v.clone().add(this.mv.vel), c.m.quaternion);
    this.vm.onScreen = (name, t, touch) => this.watch(name, t, touch);
    this.seenT = -9; // the last picture from the drone
    this.killV = 0;
    this.camR = 0;
    this.gaze = [0, 0]; // how far the view has turned by itself: yaw and pitch
    this.sw = [new Spring(2.2, 0.5), new Spring(2.2, 0.5)];
    this.range = 0;
    this.hurtV = 0;
    this.lowV = 0;
    this.flash = 0;
    this.sunT = 0;
    this.sun = 1;
    this.roof = 0; // 1 inside a building
    this.walls = 12; // metres to them, on average all around
    this.turn = 0;
    this.zoomLag = 1; // left-over zoom of the weapon just put away
    this.serum = 0; // how much of the Overdrive is in the blood
    this.beatT = 9; // seconds since the last heartbeat
    this.heart = this.foot = this.sprF = this.scoped = 0;
  }
  get G() {
    return this.game;
  }
  get me() {
    return this.G.me;
  }
  /** what happens to the own body can be seen, heard and felt */
  feel(what, ...of) {
    Felt[what]?.apply(this, of);
  }
  req(m) {
    this.G.req(m);
  }
  eye() {
    return this.cam.position.clone();
  }
  reset() {
    this.dead = null;
    this.stock();
  }
  spawn(p, yaw, e) {
    this.G.replay.stop();
    this.dead = null;
    this.quake = this.deaf = this.glare = 0;
    this.watched.clear();
    super.spawn(p, yaw, e);
    this.hud.spawned();
    this.approach.end();
    const time = this.G.wait - COUNT;
    if (time > 0.5 && this.G.phase === 'play') this.approach.begin(Math.min(ARRIVE.time, time), super.eye(), yaw);
  }
  arm(e) {
    this.zoomLag = 1;
    this.adsOn = this.ducked = false;
    super.arm(e);
  }
  // ---------- frame
  update(dt, I) {
    this.t += dt;
    const { me, G } = this;
    this.pain(dt, me);
    const watching = !!G.replay.clip;
    if (G.replay.step(dt, I.jump || I.fireEdge)) return;
    if (!G.replay.busy && G.winners.step(dt)) return;
    if (!me?.alive) {
      this.comeBack(!watching && I.jump);
      this.R.final.u.scope.value = this.scoped = 0;
      this.deathCam(dt);
      this.vm.update(dt, { ...UNSEEN, sunDir: this.world.sun });
      return;
    }
    this.act(dt, I);
    this.sightEdge(dt);
    this.feelAim(dt);
    if (this.approach.on) this.approach.step(dt);
    if (G.shines(me)) G.point(me, this.cam.position, this.dir(), this.vm.thingWorld(this.cam, 'pointer', 0, 0.056, -0.085));
    this.lockOn();
  }
  /** the edge the grapple would hold on to right now, for overlay.js: what hook() does with the same numbers. Only while there is a hook to throw */
  sightEdge(dt) {
    const can = this.kit.ab === 'hook' && this.bag.ab >= 1 && !this.rope && this.t > this.stunT && !this.G.wait;
    if (!can) return void (this.grip = null);
    if ((this.gripT -= dt) > 0) return;
    this.gripT = SIGHT_EDGE;
    const eye = this.eye(),
      e = this.G.grip(eye, this.dir());
    this.grip = e && { p: e.at, far: e.at.distanceTo(eye) };
  }
  /** the settings decide what a key does: held or tapped, always sprinting, which streak the controller uses */
  plain(I, dt) {
    const S = this.set;
    if (I.adsEdge && S.adsToggle && this.w.mode !== 'blade') this.adsOn = !this.adsOn;
    if (I.streak && !this.tied) this.nextStreak();
    return {
      ...I,
      ...this.look(dt, I),
      ads: S.adsToggle && !I.pad ? this.adsOn : I.ads,
      sprint: I.sprint || (S.autoSprint && I.z < -0.5),
      crouch: S.crouchToggle ? this.duck(I) : I.crouch,
      cast: I.super ? this.readyTier() : I.cast
    };
  }
  /** camera and hands; turned: how far the view has just turned */
  show(dt, I, turned) {
    const { mv, me } = this,
      sinY = Math.sin(this.yaw),
      cosY = Math.cos(this.yaw),
      side = mv.vel.x * cosY - mv.vel.z * sinY,
      perSec = 1.1 / Math.max(dt, 0.004);
    this.smoulder(dt);
    this.camera(dt, side);
    this.scope(dt, turned);
    this.glints();
    this.vm.update(dt, {
      ads: this.ads,
      speed: Math.hypot(mv.vel.x, mv.vel.z),
      vx: side,
      vy: mv.vel.y,
      vz: mv.vel.x * sinY + mv.vel.z * cosY,
      grounded: mv.grounded,
      sprint: mv.sprinting || !!this.rope,
      rope: !!this.rope,
      climb: this.onEdge(),
      raise: me.traits.raise,
      sliding: mv.sliding,
      dx: clamp(turned.yaw * perSec, -8, 8),
      dy: clamp(turned.pitch * perSec, -8, 8),
      sun: this.sun,
      sunDir: this.world.sun,
      over: Math.max(this.quickT, this.driveT) > this.t ? 1 : 0,
      mag: this.it.mag,
      trigger: I.fire,
      charge: this.charge / (this.w.charge || 1),
      hidden: this.scoped > 0.3
    });
  }
  /** the edge it is getting over and how far it is, see climb.js, or null */
  onEdge() {
    const c = this.mv.climb;
    return c ? { at: c.at, n: c.n, u: Math.min(1, c.t / CLIMB.time) } : null;
  }
  /** colour at the edges, muffled sound and heartbeat when hurt; the short flash after a kill */
  pain(dt, me) {
    const u = this.R.final.u;
    this.hurtV = damp(this.hurtV, 0, 3.5, dt);
    this.killV = damp(this.killV, 0, 5.5, dt);
    this.flash = damp(this.flash, 0, 9, dt);
    this.lowV = damp(this.lowV, me?.alive && me.sh <= 0 && me.hp < me.traits.health * 0.6 ? 1 - me.hp / (me.traits.health * 0.75) : 0, 5, dt);
    u.kill.value = this.killV;
    u.hurt.value = this.hurtV;
    u.low.value = this.lowV;
    u.flash.value = this.flash;
    this.glare = Math.max(0, this.glare - dt);
    u.white.value = this.glare && me?.alive ? smooth(clamp(this.glare / Math.min(1.6, this.glareN * 0.7), 0, 1)) : 0;
    if (this.driveT && this.t >= this.driveT) {
      this.driveT = 0;
      this.sound.play('driveend', { vol: 0.8, wet: 0.1 });
    }
    this.deaf = Math.max(0, this.deaf - dt * 0.42);
    this.sound.setLow(this.dead ? 0.55 : Math.max(this.lowV * 0.35, smooth(this.deaf * 1.4) * 0.72));
    const dose = me?.alive ? this.dose() : 0;
    this.serum = damp(this.serum, dose, 14, dt);
    u.serum.value = this.serum < 0.004 ? 0 : this.serum;
    // there is one heart: badly hurt or on the serum, sound and picture share the beat. The serum drives it, and it calms down as that wears off
    this.beatT += dt;
    const loud = Math.max(this.lowV > 0.2 ? this.lowV : 0, dose > 0.03 ? 0.25 + dose * 0.6 : 0);
    if (loud && (this.heart -= dt) < 0) {
      this.heart = dose > 0.03 ? lerp(0.95, 0.6, dose) : 0.75;
      this.beatT = 0;
      this.sound.play('heart', { vol: loud, wet: 0 });
    }
    u.beat.value = throb(this.beatT);
  }
  /** by how much mouse and stick turn the view, less so through a sight */
  look(dt, I) {
    const S = this.set,
      up = S.invert ? -1 : 1,
      aimed = this.w.scoped ? S.scopeSens : S.adsSens,
      zs = lerp(1, aimed / Math.pow(this.w.zoom, 0.92), smooth(this.ads));
    let yaw = -I.lx * S.sens * 0.00115 * zs,
      pitch = -I.ly * S.sens * 0.00115 * zs * up;
    if (I.pad) {
      const a = this.assist(I),
        curve = x => Math.sign(x) * Math.pow(Math.abs(x), 1.7),
        q = (S.padSens ?? 5) * 0.62 * zs * a.slow;
      yaw += -curve(I.px) * q * dt + a.yaw;
      pitch += -curve(I.py) * q * 0.72 * dt * up + a.pitch;
    }
    return { yaw, pitch };
  }
  /** crouching with a key that is tapped: until the next tap, a jump, a sprint or the end of a slide */
  duck(I) {
    const { mv } = this,
      slid = this.slid && !mv.sliding;
    this.slid = mv.sliding;
    if (I.crouchEdge) this.ducked = !this.ducked;
    else if (I.jump || slid || (I.sprint && mv.crouch >= 1 && !mv.sliding)) this.ducked = false;
    return this.ducked;
  }
  /** a flash right in front of the eyes: nothing but white for most of s seconds */
  blinded(s) {
    this.glare = this.glareN = Math.max(this.glare, s);
    if (s > this.deaf * 2) this.sound.play('tinnitus', { vol: 0.3 * Math.min(1, s / 2), wet: 0, vary: 0.02, front: true });
    this.deaf = Math.max(this.deaf, Math.min(1.1, s / 2));
  }
  /** something sticks to us */
  glued() {
    this.sound.play('sticky', { vol: 1, wet: 0 });
    this.vm.sRot.kick(60, rnd(-40, 40), rnd(-60, 60));
  }
  camera(dt, side) {
    const { cam, mv, vm, t } = this;
    this.dip.step(dt);
    this.fovK.step(dt);
    this.rollK.step(dt);
    this.camR = damp(this.camR, clamp(vm.camRoll || 0, -0.05, 0.05), 12, dt);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    this.quake = Math.max(0, this.quake - dt * 1.15);
    this.roll = damp(this.roll, clamp(-side * 0.0022, -0.02, 0.02) + (mv.sliding ? 0.045 : 0), 9, dt);
    this.sprF = damp(this.sprF, mv.sprinting ? 1 : mv.sliding || mv.tow ? 1.4 : 0, 8, dt);
    this.eyeH = damp(this.eyeH || mv.eye, mv.eye, 30, dt);
    cam.position.lerpVectors(mv.prev, mv.pos, mv.acc / STEP);
    cam.position.y += this.eyeH * (this.me.s.big || 1) + this.dip.x * 0.09 * (1 - 0.5 * this.ads);
    const sh = this.shake * this.shake * (this.set.shake ?? 1),
      n = f => Math.sin(t * f) * 0.6 + Math.sin(t * f * 1.7 + 2) * 0.4,
      calm = 1 / Math.max(1, this.R.zoom), // a scope would magnify the jolts and pull the picture off the aim
      deep = this.quake * this.quake * (this.set.shake ?? 1),
      sway = (f, o) => Math.sin(t * f + o) * 0.65 + Math.sin(t * f * 1.63 + o * 2) * 0.35,
      bob = vm.bobA * (1 - this.ads) * 0.0035;
    cam.position.y += sway(23, 1) * 0.035 * deep;
    const over = this.onEdge(),
      to = over ? gaze(over, this.yaw, this.pitch) : [0, 0];
    this.gaze.forEach((v, i) => (this.gaze[i] = damp(v, to[i], 22, dt)));
    cam.rotation.set(
      clamp(this.pitch + this.rec[0] + this.gaze[1], -1.55, 1.55) +
        (n(71) * 0.02 * sh + sway(19, 0) * 0.011 * deep + this.dip.v * 0.0016) * calm +
        Math.cos(vm.phase * 2) * bob * 0.5,
      this.yaw + this.rec[1] + this.gaze[0] + (n(63) * 0.02 * sh + sway(16, 2) * 0.008 * deep) * calm,
      this.roll + this.camR + this.rollK.x * calm + n(55) * 0.03 * sh + sway(13, 4) * 0.028 * deep + Math.sin(vm.phase) * bob,
      'YXZ'
    );
    this.zoomLag = damp(this.zoomLag, 1, 20, dt);
    const wide = this.sprF * 0.07 * (1 - this.ads) + this.fovK.x * PUNCH * (1 - 0.5 * this.ads);
    this.R.setFov((lerp(1, this.w.zoom, smooth(this.ads)) * this.zoomLag) / (1 + wide));
    cam.updateMatrixWorld();
    this.sound.listener(cam.position, dirFrom(this.yaw, 0));
    this.sunT -= dt;
    if (this.sunT < 0) {
      this.sunT = 0.08;
      this.sun = this.world.sunAt(cam.position);
      this.roof += ((this.world.col.ray(cam.position, UP, 14) ? 1 : 0) - this.roof) * 0.3;
      // one look at a time, each in another direction
      this.turn += 2.4;
      this.walls += ((this.world.col.ray(cam.position, V(Math.sin(this.turn), 0.08, Math.cos(this.turn)), 40)?.dist ?? 40) - this.walls) * 0.12;
      this.sound.stand(this.roof, clamp((this.walls - 4) / 20, 0, 1));
    }
  }
  /** the round view through a scope, with its shadow and range finder */
  scope(dt, turned) {
    const w = this.w,
      u = this.R.final.u,
      [sx, sy] = this.sw;
    this.scoped = w.scoped ? smooth((this.ads - 0.72) / 0.22) : 0;
    u.scope.value = this.scoped;
    u.dark.value = w.fullScope ? 1 : 0.9; // around a combat scope you still see something move
    // the lens shadow follows fast turns a little, never enough to hide what you aim at
    const lag = v => clamp((v / Math.max(dt, 0.004)) * 0.012, -0.035, 0.035);
    sx.t = lag(turned.yaw) + Math.sin(this.t * 0.9) * 0.003;
    sy.t = lag(-turned.pitch) + Math.sin(this.t * 1.7) * 0.003;
    sx.step(dt);
    sy.step(dt);
    u.sw.value.set(clamp(sx.x, -0.06, 0.06), clamp(sy.x, -0.06, 0.06));
    if (this.scoped <= 0.5) return;
    const p = this.cam.position,
      h = this.world.col.ray(p, this.dir(), 400);
    this.range = Math.min(h ? h.dist : 999, this.aim?.p ? this.aim.p.s.p.distanceTo(p) : 999);
  }
  shakeAt(p, r) {
    const d = this.cam.position.distanceTo(p),
      open = this.world.col.los(p.clone().setY(p.y + 0.3), this.cam.position) ? 1 : 0.55,
      near = clamp(1.1 - d / (r * 1.5), 0, 1) * open;
    this.shake = Math.min(1, this.shake + clamp(1.1 - d / (r * 3.2), 0, 0.9) * open);
    this.quake = Math.max(this.quake, clamp(1.15 - d / (r * 4.5), 0, 1) * (0.5 + 0.5 * open));
    // right beside it the ears ring and everything else sounds dull for a while
    if (near > 0.25 && !this.dead) {
      if (near > this.deaf) this.sound.play('tinnitus', { vol: 0.3 * near, wet: 0, vary: 0.02, front: true });
      this.deaf = Math.max(this.deaf, near);
    }
    if (d < r) this.flash = Math.max(this.flash, 0.5 * (1 - d / r));
  }
  /** taking damage has to be felt at once: sound, a jolt of the view, colour at the edges, splinters from that side */
  hurt(e, b) {
    const shield = e.sh > 0,
      k = this.flinch(e);
    this.hurtV = Math.min(1, Math.max(this.hurtV, 0.35) + e.d / 100);
    this.shake = Math.min(1, this.shake + (0.1 + e.d / 200) * Math.min(1, k * 2));
    this.sound.play(shield ? 'hurtshield' : 'hurt', { vol: clamp(0.8 + e.d / 120, 0, 1.3), wet: 0, vary: 0.06 });
    if (e.br) this.sound.play('platebreak', { vol: e.br > 1 ? 1 : 0.7, wet: 0.1 });
    if (e.br > 1) this.sound.play('shieldbreak', { vol: 1, wet: 0.1 });
    this.hud.hurt(e.d, b && b !== this.me ? b.s.p : null);
    this.input.rumble(0.4 + 0.5 * k, 0.5, 110);
    this.vm.sRot.kick(rnd(-90, 90) * k, rnd(-60, 60) * k, rnd(-120, 120) * k);
  }
  die(e, b) {
    for (const s of [this.ch, this.slideS]) s?.stop();
    super.die();
    const p = this.cam.position.clone(),
      dir = this.dir();
    this.dead = { t: 0, e, at: this.G.time, by: b && b.id !== this.G.myId ? b : null, p, dir, look: p.clone().addScaledVector(dir, 6) };
    this.sound.play(e.c ? 'critkill' : 'kill', { vol: 0.5, rate: 0.6 });
    if (!this.dead.by || !this.set.killcam || !this.G.custom('killcam') || UNMANNED.includes(e.w)) this.dead.cam = 'over';
    this.hud.died(e, b);
    this.input.rumble(1, 1, 250);
  }
  /** Rejoining a seat after a reload has no recorded death or killcam. */
  waitToReturn(seconds) {
    const p = this.me.s.p.clone(),
      dir = this.dir();
    this.dead = { t: 0, at: this.G.time, cam: 'over', p, dir, look: p.clone().addScaledVector(dir, 6) };
    this.hud.died({ rs: seconds });
  }
  /** A skip consumes the press. The next jump after the cooldown requests a life. */
  comeBack(press) {
    const d = this.dead;
    if (!d || d.went || this.G.phase !== 'play') return;
    if (press && !d.cam && d.t > 0.3) {
      d.cam = 'over';
      return;
    }
    if (!d.cam && d.t > CAM_DELAY) d.cam = this.G.replay.killcam(d.e, d.at) ? 'on' : 'over';
    if (d.cam !== 'over') return;
    if (this.G.mode.rounds) return void this.follow(press);
    if (!press || this.me.readyAt > this.G.time) return;
    d.went = true;
    this.req({ k: 'go' });
  }
  /** no way back in this round: the camera goes to somebody of the own team, a jump or a click changes to the next one */
  follow(next) {
    const d = this.dead,
      L = this.G.roster.filter(p => p.alive && p.team === this.me.team);
    if (d.t < 1.4) return;
    if (!d.mate?.alive || (next && this.t - d.since > 0.3)) {
      d.mate = L[(L.indexOf(d.mate) + 1) % L.length];
      d.since = this.t;
    }
  }
  /** a replay has given the camera back */
  unwatch() {
    if (this.dead?.cam === 'on') this.dead.cam = 'over';
    this.vm.kit = this.kit;
    this.vm.set(this.id, true);
  }
  deathCam(dt) {
    const c = this.cam,
      d = this.dead;
    if (!d) {
      const t = this.t * 0.05;
      c.position.set(Math.sin(t) * 26, 12, Math.cos(t) * 26);
      c.lookAt(0, 3, 0);
      this.R.setFov(1);
      c.updateMatrixWorld();
      return;
    }
    d.t += dt;
    if (d.mate?.alive) {
      // over the shoulder
      const s = d.mate.s,
        head = headOf(s),
        way = dirFrom(s.yaw, clamp(s.pitch, -0.6, 0.5)),
        eye = head
          .clone()
          .addScaledVector(way, -2.6)
          .add(V(way.z * -0.5, 0.35, way.x * 0.5)),
        from = eye.clone().sub(head),
        L = from.length(),
        wall = this.world.col.ray(head, from.normalize(), L + 0.2);
      if (wall) eye.copy(head).addScaledVector(from, Math.max(0.1, wall.dist - 0.25));
      const cut = d.since === this.t || !d.eye;
      d.eye = cut ? eye : d.eye.lerp(eye, 1 - Math.exp(-14 * dt));
      c.position.copy(d.eye);
      c.up.set(0, 1, 0);
      c.lookAt(d.look.copy(head).addScaledVector(way, 12));
      this.R.setFov(1);
      c.updateMatrixWorld();
      return this.sound.listener(c.position, way);
    }
    const k = smooth(d.t / 1.2),
      back = V(d.dir.x, 0, d.dir.z)
        .normalize()
        .multiplyScalar(-3.2 * k);
    const base = d.p.clone();
    if (base.y < -8) base.y = -8;
    const to = base
        .clone()
        .add(back)
        .add(V(0, 0.9 * k, 0)),
      v = to.clone().sub(base),
      L = v.length();
    if (L > 0.05) {
      const h = this.world.col.ray(base, v.normalize(), L + 0.2);
      if (h) to.copy(base).addScaledVector(v, Math.max(0, h.dist - 0.25));
    }
    c.position.copy(to);
    const target =
      d.by?.alive && d.t > 0.5 && d.t < 2
        ? chestOf(d.by.s)
        : base
            .clone()
            .addScaledVector(d.dir, 4)
            .add(V(0, -0.8 * k, 0));
    d.look.lerp(target, 1 - Math.exp(-4 * dt));
    c.up.set(0, 1, 0);
    c.lookAt(d.look);
    this.R.setFov(1.05);
    c.updateMatrixWorld();
    this.sound.listener(c.position, d.look.clone().sub(c.position).normalize());
  }
}
Object.assign(Local.prototype, Aim, Hits, LocalStreaks);
