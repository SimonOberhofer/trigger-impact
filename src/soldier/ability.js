// What is on the ability key, see ABILITIES: the rope, and the dash of the Infected. A name in that
// table is the name of the method here that does it, and it says whether it happened: what did not costs nothing.
import { V } from '../util.js';
import { ABILITIES } from '../weapons/data.js';
import { r2, r3 } from '../game/player.js';

const { hook: HOOK, dash: DASH } = ABILITIES;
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
  /** the rope flies to the edge the body looks at, if there is one that holds. See onRope() for the rest of it */
  hook() {
    const hold = this.G.grip(this.eye(), this.dir(), this.ledge);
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
  /** once a frame: the hook bites, the rope pulls, and at its end the body climbs over the edge. A jump, the key again or ducking on the edge lets go */
  onRope(dt, I) {
    const r = this.rope,
      { mv } = this;
    if (!r) return;
    r.t += dt;
    if (r.t < 0) return;
    if (!r.on) {
      r.on = true;
      mv.tow = { at: r.at, n: r.n, floor: r.floor, pull: HOOK.pull, best: Infinity, t: 0 };
      this.feel('pulled');
      return;
    }
    const { tow, climb } = mv;
    if (climb && !r.up) {
      r.up = true;
      this.feel('climbs', climb);
      this.req({ k: 'hook', c: r3(climb.at), n: [r2(climb.n.x), r2(climb.n.z)] });
    }
    if (I.jump || I.abilityEdge || (climb ? I.crouchEdge : !tow || r.t > HOOK.most)) this.letGo();
  },
  /** a stun grenade: hardly any legs, no aim, and the ability has to come back from the start */
  stunned({ time, slow }) {
    this.letGo();
    this.mv.rush = null;
    this.mv.slow(slow, time);
    this.mv.halt = Math.max(this.mv.halt, time);
    this.stunT = this.t + time;
    this.recT[0] += 0.08;
    this.feel('stunned', time);
  },
  letGo() {
    if (!this.rope) return;
    const { up } = this.rope;
    this.rope = null;
    this.mv.untow();
    this.mv.drop();
    this.feel('released', up);
    this.req({ k: 'hook' });
  },
  /** where the rope begins, in the picture of whoever looks out of this body */
  winch() {
    return winchOf(this.eye(), this.yaw);
  }
};
