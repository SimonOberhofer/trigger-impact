// Streaks as a soldier calls them: what it takes, where they go and when the call goes out. Numbers live in weapons/data.js, the count
// and everything the others see in game/streaks.js.
import { V, dirFrom } from '../util.js';
import { BLAST, STREAKS } from '../weapons/data.js';

/**
 * Most streaks are called with a device: the hand has it for about a second, and the call goes out in the middle of that, see
 * callIn(). Until then a change of weapon puts it away and nothing is lost. These act at once instead
 */
const CAST = {
  drive() {
    this.driveT = this.t + STREAKS.drive.dur;
    this.hands.play('boost');
    this.feel('drive');
    this.use('drive');
  },
  slam() {
    this.superT = 0.72;
    this.hands.play('super');
    const f = dirFrom(this.yaw, 0),
      mv = this.mv;
    mv.impulse(V(f.x * 4, 10.5, f.z * 4));
    mv.launched = 0;
    mv.jumps = 2;
    this.feel('slam');
    this.use('slam');
  },
  /** the host says whom it shows */
  pulse() {
    this.use('pulse');
  }
};
/** where it goes, for those that need a place; null if there is none */
const PLACE = {
    strike() {
      return this.G.strikeSpot(this.eye(), this.dir());
    },
    crate() {
      const at = this.G.groundAt(this.eye(), this.dir(), STREAKS.crate.range); // also when looking at a wall
      return at && this.G.skySpot(at);
    },
    sentry() {
      return this.G.standAt(this.mv.pos, this.yaw);
    },
    drone() {
      return this.mv.pos.clone().add(V(0, 1.1, 0));
    }
  },
  /** what the call does for the one who makes it */
  OUT = {
    ammo() {
      for (const id in this.inv) this.refill(id);
      this.stock(this.bag.spare);
    },
    strike(at) {
      this.G.strike(this.me, at);
    }
  };

export const Calling = {
  castStreak(tier) {
    const u = this.me.got[tier];
    this.handsFree();
    if (CAST[u]) return CAST[u].call(this);
    if (this.skyFull(u)) return;
    const at = PLACE[u]?.call(this);
    // the pointer can still look for its target
    if (PLACE[u] && !at && u !== 'strike') return this.feel('nowhere', u);
    this.calling = { u, at };
    this.hands.play(u);
  },
  /** one of a kind for each side: the streak is kept if the sky is taken */
  skyFull(u) {
    const left = this.G.airspace(this.me, u);
    if (left) this.feel('occupied', u, left);
    return left > 0;
  },
  /** the laser pointer is out: the trigger picks the place, the key of any streak puts it away again */
  point(charge, I) {
    const c = this.calling,
      { hands } = this;
    if (hands.busy !== 'strike') return;
    if (I.cast >= 0 && hands.waiting) {
      this.calling = null;
      this.feel('uncalled');
      return hands.stop();
    }
    c.go ||= I.fireEdge; // also while it is still on its way up
    if (!c.go || !charge || !hands.waiting) return;
    c.go = false;
    c.at = PLACE.strike.call(this);
    if (c.at) hands.play('mark');
    else this.feel('nowhere', 'strike');
  },
  /** tells the host and takes it off the belt at once; what comes back a moment later says the same */
  use(u, at) {
    const { got } = this.me,
      i = got.indexOf(u);
    this.req({ k: 'sup', u, ...(at && { p: at.toArray(), y: this.yaw }) });
    if (i >= 0) got[i] = null;
    this.feel('called');
  },
  /** the button is pressed, or it has left the hand: to where the soldier looks by now, if that is a place */
  callIn() {
    const { u, at: first } = this.calling,
      at = PLACE[u] ? (u !== 'strike' && PLACE[u].call(this)) || first : undefined; // that place is picked already
    this.calling = null;
    if (this.G.phase !== 'play') return;
    if (this.skyFull(u)) return; // somebody else of the team was faster
    if (PLACE[u] && !at) return this.feel('nowhere', u);
    OUT[u]?.call(this, at);
    this.feel('out', u, at);
    this.use(u, at);
  },
  landSlam() {
    const p = this.mv.pos.clone().add(V(0, 0.2, 0)),
      h = this.G.world.col.ray(p, V(0, -1, 0), 12);
    if (h) p.copy(h.point).add(V(0, 0.2, 0));
    this.feel('landed', p);
    this.req({ k: 'boom', ty: 's', n: -1, p: p.toArray() });
    this.G.area(this.me, p, BLAST.s);
  }
};
