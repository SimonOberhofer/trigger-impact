// The own streaks: which one the controller uses, what the screen in the hand shows, and the serum of the Overdrive. How they are called
// is in soldier/calling.js.
import { V, clamp, dirFrom, smooth } from '../util.js';
import { CASTS } from '../keys.js';
import { STREAKS } from '../weapons/data.js';
import { tagged } from '../game/perks.js';
import { COMMON } from '../weapons/clips.js';
import { VIEW, paint, planOf } from '../weapons/screens.js';

/** seconds from the key until the needle of the Overdrive is in, see the clip, and how long before its end the serum ebbs away */
const NEEDLE = COMMON.boost.ev.find(e => e[1] === 'k')[0] * COMMON.boost.dur,
  EBB = 3.5;

export const LocalStreaks = {
  /** how strongly the serum of the Overdrive works, 0 to 1: a surge as the needle goes in, then steady, and it ebbs away over the last seconds */
  dose() {
    const left = this.driveT - this.t,
      t = STREAKS.drive.dur - left - NEEDLE;
    return left > 0 && t > 0 ? (0.55 + 0.45 * Math.exp(-t * 1.5)) * smooth(clamp(left / EBB, 0, 1)) : 0;
  },
  /** the tier the controller uses: the one picked last, else the best one that is ready; -1 without any */
  readyTier() {
    const { got } = this.me;
    return got[this.pick] ? this.pick : got.findLastIndex(Boolean);
  },
  /** the host has counted enough kills for a streak. No signal, like everywhere with streaks: Simon wants to hear only what they do */
  earned(tier) {
    const S = STREAKS[this.me.got[tier]];
    this.pick = tier;
    this.hud.tell(`${S.name} ready`, this.input.press(this.input.usingPad ? 'super' : CASTS[tier]), this.me.got[tier]);
  },
  /** the one the other button goes to, -1 unless several are ready */
  otherTier() {
    const { got } = this.me,
      now = this.readyTier();
    for (let i = 1; i < got.length; i++) if (got[(now + i) % got.length]) return now < 0 ? -1 : (now + i) % got.length;
    return -1;
  },
  /** the controller chooses another one of those that are ready */
  nextStreak() {
    const i = this.otherTier();
    if (i < 0) return;
    this.pick = i;
    this.sound.play('cloth', { vol: 0.5 });
  },
  /** what the screen in the hand shows, t: seconds since the call, touch: what the thumb did, see touches() */
  watch(name, t, touch) {
    const { G, mv, yaw } = this,
      shown = { uav: p => !G.unseen(p), pulse: p => tagged(G, this.me, p) }[name],
      foes = shown && t > 0 ? [...G.players.values()].filter(p => p.alive && G.enemy(this.me, p) && shown(p)).map(p => p.s.p) : [];
    paint(name, t, { plan: planOf(G.nav, this.world.map.bounds), me: { p: mv.pos, yaw }, foes, touch });
    if (name === 'drone') this.flyAlong(t);
  },
  /** the picture of the drone: from above the own head at first, then from wherever it is. A camera like this sends 15 a second */
  flyAlong(t) {
    if (t > -0.1 && this.t - this.seenT < 1 / 15) return;
    if (this.t - this.seenT < 0.15 && t <= -0.1) return; // nothing moves yet
    this.seenT = this.t;
    const g = [...this.G.gadgets.values()].find(g => g.y === 'drone' && g.owner === this.me),
      yaw = g ? g.s.yaw : this.yaw,
      p = g ? g.m.position.clone() : this.mv.pos.clone().add(V(0, 2 + 0.6 * Math.max(0, t + 0.4), 0));
    p.addScaledVector(dirFrom(yaw, 0), 0.35);
    this.R.inset(VIEW, p, yaw, -0.22);
  }
};
