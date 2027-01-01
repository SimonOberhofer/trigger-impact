// Weapons in the hands of a soldier: changing and loading them, the trigger, the blade, spread and recoil.
import { V, clamp, lerp, smooth, rnd } from '../util.js';
import { BLADE_CLIPS, HIP_MAGNET, hipSpread, swapIn } from '../weapons/data.js';
import { chestOf } from '../game/player.js';
const D = Math.PI / 180;
/** what the hands can be interrupted in */
const LOADING = ['reload', 'reloadE', 'rin', 'rshell', 'rout', 'routp', 'inspect', 'plate', 'plate2'];

export const Gunplay = {
  equip(id) {
    if (!id || id === this.id || !this.inv[id] || this.hands.busy === 'super') return;
    this.keepMag();
    this.lastId = this.id;
    this.calling = null;
    this.dropCaught();
    this.feel('equip');
    this.ads = 0; // the new weapon starts at the hip
    this.id = id;
    const { raise } = this.me.traits;
    this.hands.set(id, false, raise);
    this.charge = this.burst = this.bolts = 0;
    this.loose = 1;
    this.wantR = false;
    this.next = Math.max(this.next, this.t + swapIn(id, raise));
  },
  cancelReload() {
    if (!LOADING.includes(this.hands.busy)) return;
    this.keepMag();
    this.hands.stop();
    this.hands.rest();
    return true;
  },
  /** the magazine is full, or gets a share of what is missing */
  load(share = 1) {
    const i = this.it,
      n = Math.min(i.res, Math.ceil((this.w.mag - i.mag) * share));
    i.mag += n;
    i.res -= n;
  },
  /** a reload is broken off: a magazine that is already in stays in */
  keepMag() {
    if (this.hands.passed('ammo')) this.load();
  },
  reload() {
    const w = this.w,
      i = this.it,
      { busy, fireC } = this.hands;
    if ((busy && busy !== 'inspect') || i.mag >= w.mag || i.res <= 0 || this.burst) return;
    if (fireC && (w.bolt || w.pump) && fireC.t < fireC.dur * 0.8) return void (this.wantR = true);
    this.wantR = false;
    this.charge = 0;
    if (w.shell) {
      this.empty = i.mag === 0;
      this.stopShell = false;
      this.hands.play('rin', this.quick, () => this.shellIn());
    } else this.hands.play(i.mag ? 'reload' : 'reloadE', this.quick);
  },
  shellIn() {
    const w = this.w,
      i = this.it;
    if (i.mag >= w.mag || i.res <= 0 || this.stopShell) {
      this.stopShell = false;
      this.hands.play(this.empty ? 'routp' : 'rout');
      this.empty = false;
    } else this.hands.play('rshell', this.quick, () => this.shellIn());
  },
  /** something is done in the middle of a clip or at its end, see `ev` in weapons/clips.js */
  happened(e) {
    const i = this.it;
    if (!i) return;
    if (/^done:reload/.test(e)) this.load();
    else if (e === 'ammo1') {
      i.mag++;
      i.res--;
    } else if (e === 'plate') this.plated();
    else if (e === 'cut') this.cut();
    else if (e === 'release' && !/^throw/.test(this.hands.busy)) this.calling && this.callIn();
    else if (e === 'release') this.toss(this.hand?.[0]);
    else this.feel(e);
  },
  /** for the accuracy after the match: a shot counts as one hit, however many pellets, bolts or people it takes */
  shot() {
    this.me.shots++;
    this.landed = false;
  },
  hitOnce() {
    if (!this.landed) this.me.hits++;
    this.landed = true;
  },
  shootLogic(dt, I, act, busy) {
    const w = this.w,
      it = this.it,
      { hands } = this;
    if (I.fireEdge) this.trig = this.t + 0.14;
    const held = I.fire,
      press = this.trig > this.t;
    if (act) return;
    if (w.mode === 'blade') return this.blade(I);
    if (press && (hands.passed('ammo') || hands.sprint))
      this.trig = this.t + 0.14; // the magazine is in or the weapon is on its way up: the shot waits for the hands
    else if (it.mag > 0 && press && busy && busy !== 'draw') {
      if (w.shell && ['rin', 'rshell'].includes(busy)) {
        if (!this.empty) this.cancelReload();
        else this.stopShell = true;
      } else if (busy !== 'routp') this.cancelReload();
    }
    const { ready } = this;
    if (held || press) this.sprintLock = this.t + 0.18;
    if (press && it.mag <= 0 && ready && !this.burst) {
      this.trig = 0;
      this.feel('dry');
      if (it.res > 0) this.reload();
      return;
    }
    if (w.mode === 'charge') return this.charging(dt, held && it.mag > 0 && ready);
    if (w.mode === 'beam') return this.beam(dt, held && this.canFire && it.mag > 0);
    if (this.burst > 0) {
      while (this.burst > 0 && this.t >= this.bNext) {
        this.bNext = Math.max(this.bNext + 60 / w.burstRpm, this.t - dt);
        this.burst--;
        if (it.mag > 0) {
          it.mag--;
          this.fire();
        } else this.burst = 0;
      }
      return;
    }
    const go = w.mode === 'auto' ? held || press : press || (w.mode === 'burst' && held);
    if (!go || !ready || it.mag <= 0) return;
    if (w.mode === 'auto') {
      let n = 0;
      while (this.t >= this.next && it.mag > 0 && n++ < 3) {
        this.next = Math.max(this.next, this.t - dt) + 60 / w.rpm;
        it.mag--;
        this.fire();
      }
      this.trig = 0;
      return;
    }
    this.trig = 0;
    this.next = this.t + 60 / w.rpm;
    if (w.mode === 'burst') {
      this.burst = w.burst;
      this.bNext = this.t;
      return this.shootLogic(0, { fire: held }, act, null);
    }
    it.mag--;
    this.fire();
  },
  /** the trigger has to stay down until the weapon is charged, then all its bolts leave one after the other */
  charging(dt, on) {
    const w = this.w;
    if (on) {
      this.feel('charging', !this.charge);
      this.charge += dt;
      if (this.charge >= w.charge) {
        this.charge = 0;
        this.next = this.t + 60 / w.rpm;
        this.it.mag--;
        this.bolts = w.pellets;
        this.boltT = 0;
        this.shot();
        this.kick(1);
        this.pushBack();
        this.feel('bolts');
        this.hands.fire();
      }
    } else if (this.charge > 0) {
      this.charge = 0;
      this.feel('uncharged');
    }
    if (this.bolts > 0) {
      this.boltT -= dt;
      while (this.bolts > 0 && this.boltT <= 0) {
        this.boltT += w.boltGap;
        this.bolts--;
        this.ray(1, w.pellets - this.bolts);
      }
    }
  },
  /** the knife: slashes that take turns, held or tapped, and a slow stab on the aim button */
  blade(I) {
    // a stab carries the last step
    if (this.leap && this.t < this.leapT) {
      const way = this.leap.s.p.clone().sub(this.mv.pos).setY(0),
        L = way.length();
      if (L > 1.5) {
        this.mv.vel.x = (way.x / L) * 6.5;
        this.mv.vel.z = (way.z / L) * 6.5;
      }
    }
    if (I.adsEdge) this.stabT = this.t + 0.2;
    const w = this.w,
      heavy = this.stabT > this.t,
      busy = this.hands.busy;
    if (!heavy && !I.fire && this.trig <= this.t) return;
    this.sprintLock = this.t + 0.3;
    if (this.t < this.next || (busy && !['draw', 'inspect', ...BLADE_CLIPS].includes(busy))) return;
    this.trig = this.stabT = 0;
    this.side = heavy ? 0 : this.t - this.next < 0.5 && this.side === 1 ? 2 : 1;
    this.next = this.t + (heavy ? w.stab.every : 60 / w.rpm);
    const s = heavy ? 3 : this.side;
    this.heavy = heavy;
    this.hands.play(BLADE_CLIPS[s]);
    // tells everybody about the swing
    this.req({ k: 'slap', s });
    this.feel('swing', s);
    this.shot();
    // a stab carries you the last step
    this.leap = heavy && this.near(3.8, 24);
    this.leapT = this.t + 0.32;
  },
  /** who is in reach of the blade, `deg` degrees around where it points */
  near(range, deg) {
    let b = null,
      bs = 1e9;
    const { G, me } = this,
      o = this.eye(),
      d = this.dir();
    for (const p of G.targets()) {
      if (!p.alive || p === me || !G.enemy(me, p)) continue;
      const c = chestOf(p.s),
        v = c.clone().sub(o),
        L = v.length();
      if (L > range) continue;
      const a = Math.acos(clamp(v.dot(d) / L, -1, 1)) / D;
      if (a > deg + 30 / L) continue;
      if (!G.inSight(o, c)) continue;
      if (a + L * 3 < bs) {
        bs = a + L * 3;
        b = p;
      }
    }
    return b;
  },
  /** the moment the blade arrives */
  cut() {
    const { w, heavy, G, me } = this,
      t = this.near(heavy ? w.stab.reach : w.r0, heavy ? 24 : 34),
      d = this.dir();
    if (!t) return this.feel('missed', heavy);
    const c = chestOf(t.s),
      hit = G.cut(me, t, heavy);
    this.hitOnce();
    this.hands.impact();
    this.feel('cut', heavy, t, hit, c);
    this.req({ k: 'hit', t: t.id, d: hit.d, c: hit.back ? 1 : 0, w: 'knife', q: [d.x, 0.2, d.z], ...G.style(me) });
  },
  /** steady beam: damage climbs while it stays on somebody and drops off quickly when it slips */
  beam(dt, on) {
    const w = this.w,
      it = this.it;
    if (!on) {
      this.feel('dark');
      this.heat = Math.max(0, this.heat - dt * 2.5);
      return;
    }
    // The trigger stays down between damage ticks. Only the shot depends on the cooldown.
    while (this.t >= this.next && it.mag > 0) {
      this.next = Math.max(this.next, this.t - dt) + 60 / w.rpm;
      it.mag--;
      this.fire();
      this.heat = clamp(this.heat + (this.onTarget ? 1 : -1.6) * (60 / w.rpm / w.rampTime), 0, 1);
    }
  },
  /** in automatic fire the weapon climbs and then sways from side to side, the same way every time, so it can be learned */
  kick(k) {
    const w = this.w,
      auto = w.mode === 'auto',
      row = (this.row = this.t - (this.kickT ?? -9) > 0.25 ? 0 : this.row + 1),
      side = auto ? 0.6 * Math.sin(row * 0.5) + rnd(-0.35, 0.35) : rnd(-1, 1),
      a = lerp(1, 0.82, this.ads) * this.loose * k;
    this.kickT = this.t;
    // a machine gun settles into its own fire: what is left of its spread and recoil. After a short pause it starts over
    if (w.steady) this.loose = lerp(1, w.steadyTo, Math.min(1, row / w.steady));
    this.recT[0] += w.kick[0] * D * a * rnd(0.92, 1.08);
    this.recT[1] += w.kick[1] * D * a * side;
    this.recHold = this.t + 0.045;
    this.feel('kick', side);
  },
  fire() {
    const w = this.w;
    this.shot();
    this.pushBack();
    if (w.mode === 'launch') {
      const d = this.dir(),
        o = this.eye()
          .addScaledVector(d, 0.7)
          .add(V(0, -0.1, 0));
      this.G.launch(this.me, w.shot, o, d.clone().multiplyScalar(w.speed));
      this.hands.fire();
      this.kick(1);
      this.feel('launched', o, d);
      return;
    }
    this.ray(0);
    this.feel('fired');
    this.hands.fire();
    this.kick(1);
    this.bloom = Math.min(w.bloomMax, this.bloom + w.bloom);
  },
  /** the recoil of a heavy weapon moves the body: little on two feet, all of it in the air */
  pushBack() {
    const { back } = this.w.hit || {};
    if (back) this.mv.shove(this.dir().multiplyScalar(-back * (this.mv.grounded ? 0.3 : 1)));
  },
  /** times the usual magnet of a weapon */
  bend: 1,
  ray(single) {
    const w = this.w,
      { G, me, mv } = this,
      a = smooth(this.ads),
      o = this.eye(),
      d = this.dir(),
      sight = (w.adsSpread + this.bloom * 0.16 + (mv.grounded || w.agile ? 0 : 0.175)) * 0.55 * this.loose,
      r = G.shoot(me, o, d, this.id, {
        spread: lerp(hipSpread(w, this), sight, a),
        cone: w.cone ? lerp(w.cone, w.adsCone, a) : 0,
        magnet: w.magnet * lerp(HIP_MAGNET, 1, a) * this.bend * (w.aimOnly && a < 0.9 ? 0 : 1),
        n: single ? 1 : 0,
        mult: w.ramp ? 1 + w.ramp * Math.min(1, this.heat) : 1
      });
    this.onTarget = r.hits.length > 0;
    if (this.onTarget) this.hitOnce();
    this.feel('ray', o, d, r);
    G.sendShot(me, this.id, r);
  }
};
