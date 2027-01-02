// The ability of a loadout, see ABILITIES: a rope or a shield, and the dash of the Infected. A name in that
// table is the name of the method here that does it, and it says whether it happened: what did not costs nothing.
import { V } from '../util.js';
import { ABILITIES } from '../weapons/data.js';
import { r3 } from '../game/player.js';

const { hook: HOOK, dash: DASH, shield: SHIELD } = ABILITIES;
/** where the rope comes out of the vest: metres to the left, up and ahead of the eye */
const WINCH = [-0.28, -0.3, -0.35];
/** the same in the world, for an eye that looks that way */
export function winchOf(eye, yaw) {
  const [x, y, z] = WINCH,
    s = Math.sin(yaw),
    c = Math.cos(yaw);
  return eye.clone().add(V(x * c + z * s, y, -x * s + z * c));
}

export const Ability = {
  /** the rope flies to where the body looks, if there is something to hold on to. See rope() for the rest of it */
  hook() {
    const hold = this.G.grip(this.eye(), this.dir());
    if (!hold) return void this.feel('nogrip');
    const { at } = hold;
    this.rope = { ...hold, t: -at.distanceTo(this.eye()) / HOOK.fly };
    this.ads = 0;
    this.charge = this.burst = 0;
    this.feel('hooked', at);
    this.req({ k: 'hook', p: r3(at) });
    return true;
  },
  /** to where the keys say, or ahead */
  dash() {
    const { mv } = this,
      way = V(mv.wishX, 0, mv.wishZ);
    if (way.length() < 0.1) way.copy(this.dir()).setY(0);
    mv.dash(way.normalize(), DASH.speed, DASH.time);
    this.feel('dashed');
    this.req({ k: 'dash' });
    return true;
  },
  /** up it goes, whatever the hands were doing */
  shield() {
    this.handsFree();
    this.hands.stop();
    this.hands.play('ward');
    this.ads = 0;
    this.ward = { t: 0, left: 1 };
    this.feel('warded');
    this.req({ k: 'ward', on: 1 });
    return true;
  },
  /** once a frame behind the shield: its time, a second tap, the trigger, a grenade, a streak or another weapon puts it away */
  onWard(dt, I) {
    const w = this.ward;
    if (!w) return;
    w.t += dt;
    w.left = Math.max(0, 1 - w.t / SHIELD.most);
    const other = I.fireEdge || I.grenadeEdge || I.tacticalEdge || I.slot >= 0 || I.swap || I.cast >= 0;
    if (!w.left || this.t < this.stunT || this.deed || I.abilityEdge || other) this.unward();
    I.abilityEdge = I.ads = I.fire = I.reload = false;
  },
  /** down with it; the weapon needs a moment until it can fire */
  unward() {
    if (!this.ward) return;
    this.ward = null;
    if (this.hands.busy === 'ward') this.hands.stop();
    this.next = Math.max(this.next, this.t + SHIELD.lower);
    this.feel('unwarded');
    this.req({ k: 'ward' });
  },
  /** once a frame: the hook bites, the rope pulls, and it ends at its anchor, at a wall, with a jump or with a second tap */
  onRope(dt, I) {
    const r = this.rope;
    if (!r) return;
    r.t += dt;
    if (r.t < 0) return;
    if (!r.on) {
      r.on = true;
      this.mv.tow = { at: r.at, n: r.n, pull: HOOK.pull, best: Infinity, t: 0 };
      this.feel('pulled');
    } else if (!this.mv.tow || I.jump || I.abilityEdge || r.t > HOOK.most) this.letGo();
  },
  /** a stun grenade: hardly any legs, no aim, and the ability has to come back from the start */
  stunned({ time, slow }) {
    this.letGo();
    this.unward();
    this.mv.rush = null;
    this.mv.slow(slow, time);
    this.mv.halt = Math.max(this.mv.halt, time);
    this.stunT = this.t + time;
    this.recT[0] += 0.08;
    this.feel('stunned', time);
  },
  letGo() {
    if (!this.rope) return;
    this.rope = null;
    this.mv.untow();
    this.feel('released');
    this.req({ k: 'hook' });
  },
  /** where the rope begins, in the picture of whoever looks out of this body */
  winch() {
    return winchOf(this.eye(), this.yaw);
  }
};
