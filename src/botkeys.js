// What a bot has under its fingers: the only way from its head to its body. It says for every frame which keys it wants down and how far
// it wants to turn, and gets the same keys a person presses, for Soldier.act(), as fast as fingers are and no faster.
/** seconds a key has to be up before it can go down again: about seven clicks a second */
const UP = 0.09;
/** those that stay down as long as they are wanted, and of those the ones whose first moment counts as well */
const HELD = ['sprint', 'crouch', 'fire', 'ads', 'plate', 'grenade', 'tactical', 'ability', 'use'],
  EDGES = {
    crouch: 'crouchEdge',
    fire: 'fireEdge',
    ads: 'adsEdge',
    grenade: 'grenadeEdge',
    tactical: 'tacticalEdge',
    ability: 'abilityEdge',
    use: 'useEdge'
  },
  /** those that are only ever tapped, and those that are one key of several */
  TAPPED = ['jump', 'reload', 'ping', 'inspect'],
  ROWS = ['slot', 'cast'];

export class Keypad {
  constructor() {
    this.t = 0;
    this.down = {};
    this.I = { swap: 0 }; // the same one for every frame, there are eleven bots in a match
    this.upAt = {}; // when each of them was let go
  }
  /** has key k been up for long enough to be pressed? */
  up(k) {
    return !this.down[k] && this.t - (this.upAt[k] ?? -9) >= UP;
  }
  /** a new frame: nothing is wanted yet */
  want() {
    return { x: 0, z: 0, yaw: 0, pitch: 0, slot: -1, cast: -1 };
  }
  /** what is wanted becomes keys */
  press(want, dt) {
    const { I } = this;
    this.t += dt;
    I.x = want.x;
    I.z = want.z;
    I.yaw = want.yaw;
    I.pitch = want.pitch;
    for (const k of HELD) {
      const was = !!this.down[k];
      I[k] = !!want[k] && (was || this.up(k));
      if (was && !I[k]) this.upAt[k] = this.t;
      this.down[k] = I[k];
      if (EDGES[k]) I[EDGES[k]] = I[k] && !was;
    }
    for (const k of TAPPED) if ((I[k] = !!want[k] && this.up(k))) this.upAt[k] = this.t;
    for (const k of ROWS) {
      I[k] = want[k] >= 0 && this.up(k) ? want[k] : -1;
      if (I[k] >= 0) this.upAt[k] = this.t;
    }
    return I;
  }
}
