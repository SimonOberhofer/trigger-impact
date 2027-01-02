// What the own shots and hits feel like: the jolt and the smoke, the instant answer to a hit, what the host says about it later, and a kill.
import { clamp, rnd } from '../util.js';
import { LIFE, UNMANNED } from '../weapons/data.js';
import { FEEL } from '../weapons/feel.js';
import { chestOf, spotOf } from '../game/player.js';
const D = Math.PI / 180;

export const Hits = {
  /** what the view does with a shot besides the recoil: it opens up and tilts, both without moving the aim */
  jolt(id, side) {
    const { punch, twist } = FEEL[id];
    this.fovK.kick(-punch);
    this.rollK.bump(twist * D * rnd(0.7, 1.2) * (side < 0 ? 1 : -1));
  },
  /** a barrel that has fired for a while smokes on once the trigger is released, the more the longer it was held */
  smoulder(dt) {
    const hot = clamp((this.vm.fumes - 0.2) / 1.1, 0, 1),
      m = this.vm.muzzleWorld(this.cam);
    if (hot && this.t > this.recHold + 0.16 && this.scoped < 0.3 && this.w.mode !== 'blade' && !this.vm.busy)
      this.fx.wisp(m, this.smokeAt || m, hot * (1 - 0.7 * this.ads), this.vm.lit, dt);
    this.smokeAt = m;
  },
  /** instant feedback on the shooter's side; the hit tone climbs as the target gets closer to going down and reaches the pitch of the kill */
  predict(p, d, w, crit, pt, dir) {
    const G = this.G,
      n = G.now();
    if (G.time < p.safe) d *= 0.2;
    if (!this.awaits(p)) p.pend = 0;
    const due = p.pend || 0;
    if (!p.gadget && G.wards(p, w, dir || this.dir())) {
      this.blockT = n;
      return G.struckWard(p, pt || chestOf(p.s), dir || this.dir(), false);
    }
    // what is on its way to the host has come off already
    d = p.gadget ? Math.round(d) : G.worn(p, d, w, crit, { hp: p.hp - Math.max(0, due - p.sh), sh: Math.max(0, p.sh - due) }).d;
    if (d <= 0) return;
    const hp = p.hp + p.sh - due - d;
    if (!G.isHost) {
      p.pend = (p.pend || 0) + d;
      p.pendT = n;
    }
    const sh = p.sh > (G.isHost ? 0 : p.pend - d),
      at = pt || chestOf(p.s),
      v = dir || this.dir();
    this.showHit(p, d, crit, at, sh, hp);
    p.av?.hit(sh, crit, v, d, at);
    this.fx.blood(at, v, crit, sh);
    // on a client the kill is certain once the damage adds up, so react now instead of one round trip later
    if (hp <= 0 && !p.gadget && G.enemy(this.me, p) && !G.isHost && !(n - (p.preK || 0) < 900)) {
      p.preK = n;
      this.killFeel(crit, this.G.time - (this.lastK ?? -9) < 4.2 ? (this.runK || 0) + 1 : 0);
    }
  },
  /** marker, number and tone of an own hit, the same wherever it came from: weapon, fire, sentry or drone. sh: it met a shield, hp: health and shield it left */
  showHit(p, d, crit, at, sh, hp) {
    this.hud.hit(p, Math.round(d), crit, at, sh);
    if (sh && crit) this.sound.play('shieldhit', { vol: 0.4, wet: 0, vary: 0.02 }); // the head, but the shield still held
    this.sound.play(crit ? 'crit' : sh ? 'shieldhit' : 'hit', {
      vol: crit ? 0.9 : 0.62,
      rate: 1 - 0.23 * clamp(hp / LIFE, 0, 1),
      wet: 0,
      vary: hp > 0 ? 0.015 : 0
    });
    this.input.rumble(0, crit ? 0.5 : 0.25, 40);
  },
  /** has the last shot into a shield been seen already, before the host said so? */
  sawBlock() {
    return this.G.now() - (this.blockT ?? -9e9) < 900;
  },
  /** damage dealt to p that the host has not confirmed yet */
  awaits(p) {
    return p.pend > 0 && this.G.now() - p.pendT <= 600;
  },
  /** the host says that p, a player or a gadget, was hit */
  confirm(e, p) {
    const { sh = 0 } = e,
      { replay, winners } = this.G;
    if (!UNMANNED.includes(e.w)) p.pend = Math.max(0, (p.pend || 0) - e.d);
    // nobody could foretell this one. Not into a film, there it would look like a hit of the one who is shown
    else if (!replay.clip && !winners.on) this.showHit(p, e.d, !!e.c, spotOf(p.s, e.p), sh > 0 || !!e.br, e.hp + sh);
    if (e.br) {
      this.hud.mark('break', e.br > 1 ? 1 : 0.55);
      this.input.rumble(0.2, 0.4, 60);
    }
  },
  /** run: kills just before this one, every one of them adds to it */
  killFeel(c, run) {
    const S = this.sound,
      more = 1 + 0.1 * clamp(run, 0, 5);
    // the shot keeps its crack, then steps back for a moment so that the kill is what you hear
    S.duck();
    S.play(c ? 'critkill' : 'kill', { vol: 0.9, wet: 0.1, vary: 0, front: true });
    S.play('confirm', {
      vol: c ? 0.4 : 0.6,
      rate: Math.pow(2, [0, 2, 4, 5, 7, 9][clamp(run, 0, 5)] / 12),
      wet: 0.12,
      vary: 0,
      delay: 0.05,
      front: true
    });
    this.hud.mark(c ? 'killc' : 'kill', more);
    this.shake = Math.min(1, this.shake + (c ? 0.24 : 0.12) * more);
    this.fovK.kick((c ? -11 : -5) * more);
    this.R.final.u.kill.value = this.killV = c ? 1 : 0.6;
    this.input.rumble(0.6, c ? 0.8 : 0.4, 110);
  },
  killed(e, v) {
    if (e.tk) return this.hud.tell('Friendly fire', `${v.name} was on your side`);
    this.runK = (e.m || 1) - 1;
    this.lastK = this.G.time;
    if (!(this.G.now() - (v.preK || 0) < 900)) this.killFeel(e.c, this.runK);
    v.preK = 0;
    this.hud.kill(e, v);
    this.rewarded(e);
    if (e.fe) this.fovK.kick(12);
    if (e.fe && this.w.mode !== 'blade') this.sound.play('all.dry', { vol: 0.5, rate: 0.8 });
  }
};
