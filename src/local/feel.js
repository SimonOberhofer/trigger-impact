// What the one at this machine sees, hears and feels of what the own body does: sound, light, the camera and the controller. None of it
// changes what happens, see Soldier.feel. Every one is called with the local player as `this`.
import { V, clamp, lerp, rnd, smooth } from '../util.js';
import { ABILITIES, CORE, FLASHCOL, STREAKS, THROWS, WEAPONS, HEAVY } from '../weapons/data.js';
import { FEEL, ringing } from '../weapons/feel.js';
import { loudness, ownStep } from '../steps.js';

/** what the player reads when a streak has nowhere to go */
const NOWHERE = {
  strike: ['No target', 'Aim at the ground'],
  crate: ['No room', 'Aim at the ground under open sky'],
  sentry: ['No room', 'It needs level ground in front of you']
};

function knifeImpact(sound, heavy) {
  sound.play(heavy ? 'stab' : 'cut', { vol: heavy ? 1 : 0.8 });
}

export const Felt = {
  // ---------- the body
  jump() {
    this.sound.play('jump', { vol: 0.5 });
    this.dip.kick(0.35);
  },
  jump2(mv) {
    this.sound.play('jump', { vol: 0.5 });
    this.dip.kick(0.6);
    for (let i = 0; i < 10; i++)
      this.fx.spawn({
        p: mv.pos.clone().add(V(rnd(-0.3, 0.3), 0, rnd(-0.3, 0.3))),
        v: V(rnd(-1.5, 1.5), rnd(-3, -1), rnd(-1.5, 1.5)),
        life: 0.35,
        r: 2,
        g: 2.2,
        b: 2.4,
        s0: 0.05,
        s1: 0.01
      });
  },
  land(mv) {
    const q = clamp((mv.landV - 2) / 14, 0, 1.4);
    if (q <= 0.02) return;
    this.sound.step(this.world.ground(mv.pos), { vol: 0.7 + q * 0.5, wet: 0.12 });
    // from high up the body comes down behind the feet
    if (q > 0.7) this.sound.play('land', { vol: 0.7 * q });
    this.dip.kick(-1.9 * q - 0.3);
    this.vm.sPos.kick(0, -0.35 * q, 0);
    this.vm.sRot.kick(-60 * q, 0, rnd(-20, 20) * q);
    if (q > 0.5) this.input.rumble(0.4 * q, 0.2, 90);
  },
  /** the second jump, off a wall */
  offwall(mv) {
    this.feel('jump2', mv);
    this.sound.step(this.world.ground(mv.pos), { vol: 1, wet: 0.12 });
    this.rollK.kick(mv.wallX * Math.cos(this.yaw) - mv.wallZ * Math.sin(this.yaw) > 0 ? -0.5 : 0.5);
  },
  // ---------- what is on the ability key
  hooked(at) {
    this.G.ropeHeard(this.winch(), at, true);
    this.G.replay.note({ k: 'hook', id: this.me.id, p: at.toArray() }); // the host does not tell us what we do ourselves
    this.vm.sRot.kick(-50, 30, 40);
  },
  nogrip() {
    this.sound.play('all.dry', { vol: 0.6 });
    this.hud.tell(ABILITIES.hook.name, 'No edge in reach', 'hook');
  },
  pulled() {
    this.fovK.kick(12);
    this.dip.kick(-0.6);
    this.input.rumble(0.4, 0.3, 120);
  },
  /** both hands are on the edge c, and up it goes */
  climbs({ at, n }) {
    this.sound.play('cloth', { vol: 0.9 });
    this.dip.kick(-0.5);
    this.input.rumble(0.3, 0.3, 90);
    this.G.replay.note({ k: 'hook', id: this.me.id, c: at.toArray(), n: [n.x, n.z] });
  },
  /** up: after the climb, the rope has long been gone then */
  released(up) {
    if (up) this.sound.step(this.world.ground(this.mv.pos), { vol: 0.8 });
    else this.G.ropeHeard(this.winch(), null, true);
    this.G.replay.note({ k: 'hook', id: this.me.id });
  },
  dashed() {
    this.sound.play('leap', { vol: 0.45, rate: 1.4, wet: 0 });
    this.fovK.kick(15);
    this.G.gust(this.mv.pos, this.mv.rush.way);
  },
  stunned(s) {
    this.quake = Math.max(this.quake, 0.9);
    this.deaf = Math.max(this.deaf, s * 0.35);
    this.sound.play('tinnitus', { vol: 0.25, wet: 0, vary: 0.02, front: true });
    this.input.rumble(0.8, 0.8, 400);
  },
  pulsed(n) {
    this.sound.play('ping', { vol: 0.9, rate: 0.55, wet: 0.5 });
    this.hud.tell(STREAKS.pulse.name, n ? `${n} close` : 'Nobody close', 'pulse');
  },
  /** back on the map after a fall out of it */
  put() {
    this.flash = 0.5;
    this.sound.play('cloth', { vol: 0.8 });
  },
  splash(mv) {
    this.G.plunge(mv.pos);
  },
  slide() {
    this.slideS?.stop();
    this.slideS = this.sound.play('slide', { vol: 0.8 });
    this.fovK.kick(9);
    this.dip.kick(-0.5);
  },
  /** thrown off a launch pad */
  pad(pad) {
    this.sound.play('pad', { vol: 0.9 });
    this.fovK.kick(14);
    this.dip.kick(-1);
    for (let i = 0; i < 18; i++)
      this.fx.spawn({
        p: pad.a.clone().add(V(rnd(-0.8, 0.8), 0.2, rnd(-0.8, 0.8))),
        v: V(pad.v.x * 0.2, rnd(3, 9), pad.v.z * 0.2),
        life: 0.6,
        r: 2.4,
        g: 2.6,
        b: 2.8,
        s0: 0.04,
        s1: 0.01,
        len: 0.1,
        k: 1
      });
  },
  walk(dt) {
    const { mv } = this;
    if (this.slideS && !mv.sliding) {
      this.slideS.stop();
      this.slideS = null;
    }
    if (mv.sliding && Math.random() < dt * 40) this.fx.smoke(mv.pos.clone(), V(0, 1, 0), 1, 0.35, 0.5);
    const speed = Math.hypot(mv.vel.x, mv.vel.z);
    // a foot comes down whenever the weapon is at the lowest point of its bob
    const foot = Math.floor(this.vm.phase / Math.PI);
    if (foot !== this.foot && mv.grounded && !mv.sliding && speed > 1) {
      const ground = this.world.ground(mv.pos);
      this.sound.step(ground, ownStep(loudness(speed, mv.crouch, ground)));
    }
    this.foot = foot;
  },
  // ---------- what the hands get
  gift() {
    this.sound.play('pickup', { vol: 0.7 });
  },
  pickup(y) {
    this.sound.play(y === 'tag' ? 'tags' : THROWS[y]?.ready || 'pickup', { vol: 0.8 });
  },
  /** got: [weapon, rounds] for each one that had room */
  rounds(got) {
    this.hud.tell('Ammo', got.map(([id, n]) => `${WEAPONS[id].name} +${n}`).join(', '), 'ammo');
  },
  core() {
    this.hud.tell(CORE.name, 'Everything you do hits harder', 'core');
  },
  heavy() {
    this.hud.tell(WEAPONS[HEAVY].name, this.input.press('heavy'));
  },
  caught() {
    this.sound.play('cloth', { vol: 0.8 });
  },
  plated() {
    this.input.rumble(0.3, 0.3, 60);
  },
  // ---------- weapons
  /** another weapon: the picture glides back from the old zoom instead of jumping */
  equip() {
    this.zoomLag *= lerp(1, this.w.zoom, smooth(this.ads));
    this.ch?.stop();
  },
  sights(up) {
    const w = this.w;
    if (up && this.ads > 0 && this.ads < 0.15 && !this.adsS) {
      this.sound.play('cloth', { vol: 0.35, rate: 1.4 });
      if (w.scoped) this.sound.play('scopein', { vol: 0.6, delay: w.ads * 0.5, wet: 0 });
      this.adsS = true;
    }
    if (!up && this.scoped > 0.5 && this.adsS) this.sound.play('scopein', { vol: 0.35, rate: 0.75, wet: 0 });
    this.adsS &&= up;
  },
  dry() {
    this.sound.play('all.dry');
    this.vm.sRot.kick(20, 0, 10);
  },
  charging(first) {
    const w = this.w;
    if (first) this.ch = this.sound.play('charge', { vol: 0.8, vary: 0, rate: 0.72 / w.charge });
    this.shake = Math.max(this.shake, (0.22 * this.charge) / w.charge);
  },
  uncharged() {
    this.ch?.stop();
  },
  bolts() {
    this.sound.play(this.id, { vol: 0.85, wet: ringing(this.id, this.roof) });
  },
  launched(o, d) {
    this.sound.play(this.id, { wet: ringing(this.id, this.roof) });
    this.fx.smoke(o, d.clone().negate(), 6, 0.5, 0.9);
  },
  fired() {
    const { w, id } = this;
    if (w.mode === 'beam') {
      this.beamT = this.t;
      if (this.sound.hold('beam', id, { wet: 0.1, keep: 0.2 })) this.sound.play('beamstart', { wet: 0.1 });
    } else this.sound.play(id, { vol: 0.95, wet: ringing(id, this.roof), vary: 0.025 });
    // the magazine runs out: fast weapons sound more and more hollow over its last 40 percent, at most 15 shots, the others click with their last two shots
    if ((w.burstRpm || w.rpm) >= 500) {
      const empty = 1 - this.it.mag / Math.min(15, w.mag * 0.4);
      if (empty > 0) this.sound.play('low', { vol: 0.85 * empty ** 1.6, rate: 0.9 + 0.1 * empty, wet: 0, vary: 0.02 });
    } else if (this.it.mag <= 2 && w.mag > 5) this.sound.play('all.dry', { vol: 0.6, rate: 1.2 });
  },
  /** the beam is off */
  dark() {
    // between two of its ticks it is still on
    if (!(this.t - this.beamT > 0.12)) return;
    // not after a change of weapon
    if (this.t - this.beamT < 0.4) this.sound.play('beamstop', { wet: 0.1 });
    this.beamT = NaN;
  },
  kick(side) {
    const w = this.w;
    this.shake = Math.min(1, this.shake + 0.24 * w.shake);
    this.jolt(this.id, side);
    if (this.scoped > 0.3) {
      this.sw[1].kick(-1.5 * w.shake);
      this.sw[0].kick(rnd(-0.6, 0.6) * w.shake);
    }
    this.input.rumble(0.35 * w.shake, 0.5 * w.shake, 50 + 40 * w.shake);
  },
  /** everything a shot leaves in the world on its way from the eye o along d; r: whom and what it hit */
  ray(o, d, r) {
    const w = this.w;
    const through = this.scoped > 0.5,
      m = through
        ? o
            .clone()
            .add(V(0, -0.12, 0))
            .addScaledVector(d, 0.8)
        : this.vm.muzzleWorld(this.cam);
    const [r1, g1, b1] = FLASHCOL[w.tracer];
    // through a scope the muzzle is out of sight, only a hint of its light and smoke reaches the picture
    const k = through ? this.fx.near(m) : 1;
    this.fx.light(m, r1 / 4, g1 / 4, b1 / 4, (9 * w.shake + 5) * (through ? 0.3 : 1), 24, 9);
    this.fx.gunsmoke(m, d, FEEL[this.id].smoke * k, Math.min(1, this.vm.fumes / 1.4), this.vm.lit, 1 - 0.45 * this.ads);
    r.ends.forEach(({ s }, i) => {
      if (s.end.distanceTo(o) > 2.5) this.fx.tracer(m, s.end, w.tracer);
      if (!s.hit) this.G.struck(o, s.end, s.wall, w.pellets ? 0.6 : w.fullScope ? 1.6 : 1, i === 0 && [1, 50]);
    });
    for (const h of r.hits) this.predict(h.p, h.d, this.id, h.crit, h.pt, h.dir);
  },
  /** a hot barrel is opened */
  steam() {
    const m = this.vm.muzzleWorld(this.cam);
    m.addScaledVector(this.dir(), -0.35);
    this.fx.smoke(m, V(0, 1, 0), 5, 0.09, 0.9, [0.5, 0.52, 0.55], 0.22);
  },
  // ---------- the knife
  /** the own film needs to know about it as well (s: see BLADE_CLIPS) */
  swing(s) {
    this.G.replay.note({ k: 'slap', id: this.G.myId, s });
  },
  /** nobody was there, maybe a wall */
  missed(heavy) {
    const d = this.dir();
    this.shake = Math.min(1, this.shake + (heavy ? 0.2 : 0.1));
    const h = this.world.col.ray(this.cam.position, d, 1.9);
    if (!h) return;
    knifeImpact(this.sound, heavy);
    this.fx.impact(h.point, h.normal, h.mat, 0.7);
    this.vm.sRot.kick(40, rnd(-60, 60), rnd(-60, 60));
  },
  cut(heavy, t, hit, at) {
    knifeImpact(this.sound, heavy);
    this.shake = Math.min(1, this.shake + (heavy ? 0.55 : 0.3));
    this.input.rumble(heavy ? 0.8 : 0.4, 0.5, heavy ? 120 : 70);
    this.predict(t, hit.d, 'knife', hit.back, at);
  },
  // ---------- streaks
  drive() {
    this.heart = 0; // the needle and the first beat come together
    this.flash = 0.35;
    this.fovK.kick(16);
  },
  slam() {
    this.fovK.kick(20);
  },
  /** the Shockwave comes down at p */
  landed(p) {
    this.G.boomFx(p, 's', this.G.myId);
    this.shake = 1;
    this.flash = 0.8;
    this.input.rumble(1, 1, 400);
  },
  nowhere(u) {
    this.hud.tell(...NOWHERE[u], u);
  },
  occupied(u, left) {
    this.hud.tell('Airspace occupied', `${STREAKS[u].name} still up for ${Math.ceil(left)} s`, u);
  },
  uncalled() {
    this.sound.play('cloth', { vol: 0.5 });
  },
  called() {
    this.input.rumble(0.5, 0.8, 400);
  },
  /** the flare begins to burn */
  light() {
    this.G.ignite(this.vm.thingWorld(this.cam, 'torch', 0, 0.1, 0));
  },
  out(u, at) {
    if (u === 'ammo') this.sound.play('pickup', { vol: 1 });
    if (u === 'crate') this.G.throwFlare(this.vm.thingWorld(this.cam, 'torch'), at);
  }
};
