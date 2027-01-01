// What the host announces. Everybody, the host included, changes the match only through these.
import { V } from '../util.js';
import { CORE, LATE, LAUNCHER, STREAKS, THROWS, UNMANNED, powerName } from '../weapons/data.js';
import { POINTS, extra } from './points.js';
import { Player, chestOf, spotOf } from './player.js';
import { cleanCard } from './cards.js';
import { cleanLoadout } from './loadout.js';
import { cleanCfg } from './custom.js';
import { GADGET_EVENTS } from './gadgets.js';
import { AREA_EVENTS } from './areas.js';
import { PING_EVENTS } from './pings.js';
import { IMPACT_EVENTS } from './impact.js';
import { RULE_EVENTS } from './rules.js';
import { ROLE_EVENTS } from './roles.js';
import { PERK_EVENTS, shieldOf } from './perks.js';
import { setAct } from './acts.js';
import { uuid } from './ledger.js';

/** what stands below the crosshair for it */
const DEEDS = {
  held: ['Held', 'the zone'],
  planted: ['Planted', 'the bomb'],
  defused: ['Defused', 'the bomb'],
  juggernaut: ['Brought down', 'the Juggernaut']
};

/** which match it is, see ledger.js; another one if the host says something strange */
const matchId = ({ match }) => (typeof match === 'string' ? match.slice(0, 36) : '');

/** called with the game as `this` */
export const EVENTS = {
  ...GADGET_EVENTS,
  ...AREA_EVENTS,
  ...PING_EVENTS,
  ...RULE_EVENTS,
  ...ROLE_EVENTS,
  ...PERK_EVENTS,
  ...IMPACT_EVENTS,
  /** everybody gets ready for the next match, see arrival.js */
  load(e) {
    this.expect(cleanCfg(e.cfg));
  },
  init(e) {
    this.arrived();
    // the same seat in the same match: a change of host or a lost connection, so what is on screen may stay
    const same = this.hold && e.you === this.myId && e.ph === this.phase && e.cfg.map === this.world.id;
    if (same) for (const p of this.roster) e.pl.some(q => q.id === p.id) || EVENTS.leave.call(this, { id: p.id });
    else this.clear();
    this.cfg = cleanCfg(e.cfg);
    this.setMap(e.cfg.map, e.ph === 'lobby');
    this.phase = e.ph;
    this.left = e.left;
    this.wait = e.wait;
    this.nextIn = e.next;
    this.teamScore = e.ts;
    this.myId = e.you;
    this.hostId = e.host;
    this.hold = e.hold;
    if (!same || e.match) this.match = matchId(e);
    this.vote = e.vote;
    this.upNext = e.nx;
    for (const { p: at, uav, jam, core, ...o } of e.pl) {
      const q = this.players.get(o.id) || new Player(o.id, o);
      Object.assign(q, o, { brain: null, coreT: core, uavT: this.time + uav, jamT: this.time + jam });
      this.become(q, q.role);
      this.outfit(q, q.kit);
      q.resync();
      if (o.id !== this.myId || !same) q.s.p.set(...at);
      if (!q.alive && q.av) q.av.g.visible = false;
      this.players.set(o.id, q);
    }
    for (const k of this.picks.values()) this.world.scene.remove(k.m);
    this.picks.clear();
    for (const k of e.pk) this.mkPick(k);
    this.clearGadgets();
    for (const g of e.gd) this.mkGadget(g);
    this.clearAreas();
    for (const z of e.ar) this.addArea(z.a, V(...z.p), z.b, z.t);
    this.setZones();
    this.setModeState(e.md);
    this.recolor();
    if (same) this.ui.onResume();
    else {
      if (e.fin) this.winners.show(e.fin);
      this.ui.onInit();
    }
    if (e.back != null) {
      this.me.readyAt = this.time + e.back;
      if (!this.local.dead) this.local.waitToReturn(e.back);
      else this.local.dead.went = false;
    }
    this.ahead(this.vote ? this.elected : this.upNext?.map);
    this.req({ k: 'ready', m: e.cfg.map });
  },
  /** goes to guests only, see handover.js */
  keep(e) {
    this.kept = { ...e, at: this.now() };
    this.match = matchId(e);
  },
  /** the match goes on under its new host */
  moved(e) {
    this.hold = false;
    this.hostId = e.host;
    this.ui.onResume();
  },
  join(e) {
    if (!this.players.has(e.p.id)) this.players.set(e.p.id, new Player(e.p.id, e.p));
    this.ui.lobby();
    if (!e.p.bot) this.ui.note(`${e.p.name} joined`);
  },
  leave(e) {
    const p = this.players.get(e.id);
    if (!p) return;
    p.av?.dispose();
    for (const g of [...this.gadgets.values()]) if (g.owner === p) this.rmGadget(g);
    this.players.delete(e.id);
    if (e.kicked && this.vote) delete this.vote.by[e.id];
    for (const q of this.players.values()) q.vs.delete(e.id);
    this.ui.lobby();
    if (!p.bot) this.ui.note(`${p.name} ${e.kicked ? 'was kicked' : 'left'}`);
  },
  cfg(e) {
    this.cfg = cleanCfg(e.cfg);
    if (e.cfg.rot !== 2) this.setMap(e.cfg.map, this.phase === 'lobby'); // the lobby stands on the map that will be played
    if (e.cfg.rot !== 2) this.vote = null;
    else if (this.isHost && !this.vote) this.openVote();
    this.ui.lobby();
  },
  /** p has chosen another loadout, which counts from the next life on */
  choice(e) {
    const p = this.players.get(e.id);
    if (p) Object.assign(p, cleanLoadout(e));
  },
  card(e) {
    const p = this.players.get(e.id);
    if (p) p.card = cleanCard(e.card);
    this.ui.lobby();
  },
  team(e) {
    const p = this.players.get(e.id);
    if (p) p.team = e.t;
    this.recolor();
    this.ui.lobby();
  },
  /** m: maps to choose from, by: who wants which */
  vote(e) {
    this.vote = { m: e.m, by: e.by };
    this.ahead(this.elected);
    this.ui.lobby();
  },
  /** what is played after this match; no map as long as it is voted for */
  next(e) {
    this.upNext = { mode: e.mode, map: e.map };
    this.ahead(e.map);
  },
  lobby() {
    this.arrived();
    this.phase = 'lobby';
    this.cfg = { ...this.cfg, heads: 0 };
    this.vote = this.upNext = null;
    this.clearMatch();
    for (const p of this.players.values()) {
      p.alive = false;
      if (p.av) p.av.g.visible = false;
    }
    this.ui.toLobby();
    if (this.isHost) this.setRules(this.draw());
  },
  start(e) {
    this.setMap(e.cfg.map);
    this.arrived();
    this.cfg = cleanCfg(e.cfg);
    this.left = e.left;
    this.match = this.isHost ? uuid() : '';
    this.vote = this.upNext = null;
    this.phase = 'play';
    this.teamScore = [0, 0];
    this.clearMatch();
    this.setZones();
    for (const p of this.players.values()) {
      Object.assign(p, {
        k: 0,
        d: 0,
        a: 0,
        score: 0,
        pts: 0,
        from: {},
        dmg: 0,
        readyNext: false,
        readyAt: 0,
        shots: 0,
        hits: 0,
        alive: false,
        role: '',
        using: false,
        run: 0,
        got: [null, null, null],
        uavT: 0,
        jamT: 0
      });
      p.vs.clear();
      if (p.av) p.av.g.visible = false;
    }
    this.recolor();
    this.ui.onStart();
    this.req({ k: 'ready', m: e.cfg.map }); // whoever took too long is only waited for until here
  },
  wait(e) {
    this.wait = e.s;
  },
  sc(e) {
    this.teamScore = e.ts;
    for (const [id, k, d, a, s, ping, pts] of e.pl) {
      const p = this.players.get(id);
      if (p) Object.assign(p, { k, d, a, score: s, ping, pts });
    }
    this.ui.score();
  },
  sp(e) {
    const p = this.players.get(e.id);
    if (!p) return;
    p.alive = true;
    p.readyAt = p.respawnAt = 0;
    this.become(p, e.r);
    p.pend = p.slamT = p.driveT = p.preK = p.glowT = 0;
    p.blindT = p.rushT = p.pulseT = p.stunT = p.astray = p.coreT = 0;
    p.rope = null;
    p.tags.clear();
    this.equipped(p, e);
    p.hp = p.traits.health;
    p.sh = shieldOf(p);
    p.run = 0;
    p.s.p.set(...e.p);
    p.s.v.set(0, 0, 0);
    p.s.yaw = e.y;
    p.s.pitch = 0;
    p.s.crouch = 0;
    p.s.sliding = false;
    setAct(p.s, ''); // whoever died with a grenade in the hand comes back without it
    p.buf = [];
    p.raw = p.guessed = null;
    p.slip.set(0, 0, 0);
    p.spAt = this.now();
    p.safe = this.time + this.wait + 1.2;
    if (p.bot && this.isHost) p.brain.spawn(p.s.p, e.y, e);
    if (p.id === this.myId) this.local.spawn(p.s.p, e.y, e);
    else {
      this.avatar(p).revive();
      p.av.setGun(e.pri);
      this.fx.spawnIn(p.s.p, this.rgb(p));
    }
  },
  /** p has done something for the goal of the match; w: what, see POINTS */
  held(e) {
    const p = this.players.get(e.id),
      n = POINTS[e.w] || POINTS.held;
    p?.earn('capture', n);
    if (e.id === this.myId) this.ui.points(...(DEEDS[e.w] || DEEDS.held), n);
  },
  /** something everybody has to know about somebody */
  news(e) {
    const p = this.players.get(e.id);
    if (p) this.ui.tell(e.w, p);
  },
  /** another loadout before the match has begun */
  kit(e) {
    const p = this.players.get(e.id);
    if (!p) return;
    this.equipped(p, e);
    this.bodyOf(p)?.arm(p.kit);
  },
  gun(e) {
    const p = this.players.get(e.id);
    this.bodyOf(p)?.give(e.w);
  },
  zn(e) {
    this.setModeState({ z: e.z, t: this.zoneT });
    this.teamScore = e.ts;
  },
  cap(e) {
    for (const id of e.by) this.players.get(id)?.earn('capture', POINTS.capture);
    this.ui.captured(e);
  },
  dmg(e) {
    const p = this.players.get(e.t),
      b = this.players.get(e.b);
    if (!p) return;
    if (b && b !== p) b.dmg += e.n;
    p.hp = e.hp;
    p.sh = e.sh;
    this.felt(p, b, e);
    if (b !== p && THROWS[e.w]) this.supplied(b, true);
    const dir = V(...e.q);
    this.moved(p, b, e, dir);
    if (p.id === this.myId) this.local.hurt(e, b);
    else this.bodyOf(p)?.flinch(e);
    if (p.av && p.id !== this.myId) {
      if (e.b !== this.myId || LATE.includes(e.w)) p.av.hit(e.sh > 0 || e.br, e.c, dir, e.d, spotOf(p.s, e.p));
      if (e.b !== this.myId || UNMANNED.includes(e.w)) this.fx.blood(spotOf(p.s, e.p), dir, e.c, e.sh > 0);
    }
    if (e.br && e.hp > 0 && p.id !== this.myId) {
      // whoever broke it hears it as clearly as the own hits, wherever that was
      const how = k => (e.b === this.myId ? { vol: 0.8 * k, wet: 0.1 } : { pos: p.s.p, vol: 0.5 * k }),
        last = e.br > 1;
      this.sound.play('platebreak', how(last ? 1 : 0.7));
      if (last) this.sound.play('shieldbreak', how(1));
      this.fx.plateBreak(chestOf(p.s), spotOf(p.s, e.p), dir, last);
    }
    if (e.b === this.myId && p.id !== this.myId) this.local.confirm(e, p);
  },
  kill(e) {
    const v = this.players.get(e.v),
      b = this.players.get(e.b);
    if (!v) return;
    v.alive = false;
    v.hp = 0;
    // Only bots schedule a new life on death. People confirm after the delay.
    v.readyAt = this.time + e.rs;
    v.respawnAt = v.bot ? v.readyAt : 0;
    const help = this.mode.assist || POINTS.assist;
    if (b && b !== v && !e.tk) {
      // everybody keeps the same tally of who owes whom
      const mine = b.against(v.id),
        his = v.against(b.id);
      mine.k++;
      e.run = ++mine.run;
      e.rv = his.run;
      his.run = 0;
      if (e.fe) this.thrilled(b);
      if (e.b !== this.myId) this.bodyOf(b)?.rewarded(e);
      b.earn('kill', POINTS.kill);
      b.earn('medal', extra(e));
      for (const id of e.as || []) this.players.get(id)?.earn('assist', help);
    }
    this.fallApart(v.id === this.myId ? null : v.av, v.s, e);
    if (v.id === this.myId) this.local.die(e, b);
    else {
      this.bodyOf(v)?.die();
      if (e.b === this.myId) this.local.killed(e, v);
      else this.sound.play(e.c ? 'critkill' : 'kill', { pos: chestOf(v.s), vol: e.c ? 0.25 : 0.4 });
    }
    for (const id of e.as || []) this.supplied(this.players.get(id));
    if (e.as?.includes(this.myId)) this.ui.points('Assist', v.name, help);
    this.ui.feed(e, v, b);
  },
  fire(e) {
    const p = this.players.get(e.id);
    if (!p || p.id === this.myId) return;
    p.safe = 0;
    this.remoteFire(p, e);
  },
  proj(e) {
    if (e.id === this.myId) return;
    const p = this.players.get(e.id);
    this.addProj(e.ty, e.id, e.n, V(...e.p), V(...e.v), this.isHost && !!p?.bot, !!e.bk);
    if (p) p.safe = 0;
    if (p && LAUNCHER[e.ty]) {
      this.sound.play(LAUNCHER[e.ty], { pos: p.s.p, vol: 1, ref: 9, who: e.id });
      p.av?.shoot();
    }
  },
  /** it sticks to somebody, as whoever threw it has seen */
  stick(e) {
    const q = this.projs.find(q => q.id === e.id && q.n === e.n),
      p = this.players.get(e.t);
    if (q && p) this.stick(q, p, V(...e.p));
  },
  /** a grenade is caught on its way and is in the hand of p now, see throwBack() */
  grab(e) {
    const q = this.projs.find(q => q.id === e.o && q.n === e.n),
      p = this.players.get(e.id);
    if (q) this.rmProj(q);
    this.voided.set(`${e.o}:${e.n}`, this.time);
    this.bodyOf(p)?.caught(e.ty);
    if (p && e.id !== this.myId) this.sound.play('cloth', { pos: p.s.p, vol: 0.8 });
    if (e.o === this.myId && p) this.ui.note(`${p.name} throws your grenade back`);
  },
  boom(e) {
    const pr = this.projs.find(q => q.id === e.id && q.n === e.n);
    if (pr) this.rmProj(pr);
    // the own ones have been seen already, only the bomb goes off by itself
    if (e.id !== this.myId || e.n < 0) this.boomFx(V(...e.p), e.ty, e.id);
  },
  slap(e) {
    const p = this.players.get(e.id);
    if (p) p.safe = 0;
    if (p?.av) {
      p.av.slash(e.s);
      this.sound.play('slash', { pos: p.s.p, vol: 0.8 });
    }
  },
  /** another kill towards the next streak; with u it has earned the one of tier i */
  run(e) {
    const p = this.players.get(e.id);
    if (!p) return;
    p.run = e.n;
    if (!e.u) return;
    p.got[e.i] = e.u;
    if (p.id === this.myId) this.local.earned(e.i);
  },
  /** a streak is used */
  sup(e) {
    const p = this.players.get(e.id),
      S = STREAKS[e.u],
      until = this.time + S.dur;
    if (!p) return;
    const i = p.got.indexOf(e.u);
    if (i >= 0) p.got[i] = null;
    if (e.u === 'drive') p.driveT = until;
    if (e.u === 'slam') p.slamT = until;
    if (S.air) p[S.air] = until;
    if (p.id === this.myId) return;
    if (e.u === 'strike') this.mark(V(...e.p));
    if (e.u === 'crate') this.throwFlare(this.handOf(p), V(...e.p));
    if (e.u === 'slam') this.sound.play('leap', { pos: p.s.p, vol: 1, ref: 10 });
    p.glowT = S.resist ? S.dur : 0.6;
    if (S.call) this.ui.called(p, S.call);
  },
  pk(e) {
    this.mkPick(e);
    if (e.y !== 'heavy' && e.y !== 'core') return;
    this.soon = null;
    this.sound.play('heavy', { vol: 0.7 });
    this.ui.note(`${powerName(e.y)} is there`);
  },
  /** y comes to its place on the map in s seconds */
  soon(e) {
    this.soon = { y: e.y, t: e.s };
    this.ui.news(powerName(e.y), `In ${Math.round(e.s)} seconds`);
  },
  'pk-'(e) {
    const k = this.picks.get(e.i);
    if (!k) return;
    this.world.scene.remove(k.m);
    this.picks.delete(e.i);
    const b = this.players.get(e.b);
    this.bodyOf(b)?.pickup(k);
    if (b && b !== this.me && k.y === 'crate' && k.by === this.myId && this.enemy(this.me, b))
      this.ui.note(`${b.name} stole your ${STREAKS.crate.name}`);
    else if (b && b !== this.me && ['heavy', 'crate', 'core'].includes(k.y)) this.ui.note(`${b.name} has the ${powerName(k.y)}`);
    if (b && k.y === 'core') b.coreT = b.glowT = CORE.dur;
    if (b && k.y === 'tag') {
      b.earn('capture', POINTS.tag);
      if (e.b === this.myId) this.ui.points(k.team === b.team ? 'Denied' : 'Confirmed', `${this.players.get(k.by)?.name || 'a'}'s tag`, POINTS.tag);
    }
    if (b) this.fx.spawnIn(k.p, k.y === 'brick' ? [0.3, 0.9, 0.4] : [0.8, 0.9, 1]);
  },
  readyNext(e) {
    const p = this.players.get(e.id);
    if (p && this.phase === 'end') p.readyNext = true;
  },
  end(e) {
    for (const p of this.players.values()) p.readyNext = false;
    this.phase = 'end';
    this.nextIn = e.s;
    this.wait = 0;
    this.replay.finale(e.fk);
    this.winners.gather(e.win, e.top, e.aw);
    if (!this.teamWin && this.players.has(e.win)) this.players.get(e.win).w++;
    this.ui.onEnd(e.win);
  },
  chat(e) {
    const p = this.players.get(e.id);
    if (p) this.ui.chat(p, e.t);
  }
};
