// Infection: one or two turn, and whoever goes down turns as well. Knives against guns. Whoever is left when the time is up has won.
import { pick } from '../../util.js';

/** seconds everybody has to find a good place, and seconds a bot stays in one */
const HEAD_START = 6,
  STAY = [12, 24];
const starters = n => (n >= 11 ? 3 : n >= 7 ? 2 : 1);
const heads = G => [0, 1].map(t => G.roster.filter(p => p.team === t).length);

export const INFECTION = {
  begin() {
    this.say({ at: HEAD_START });
  },
  step(dt) {
    if (this.ms?.at > 0 && !this.wait) this.ms.at = Math.max(0, this.ms.at - dt);
  },
  side: () => 1,
  tick() {
    const n = heads(this);
    if (!n[1] && !(this.ms?.at > 0)) {
      const pool = this.roster.filter(p => p.alive);
      const count = Math.min(starters(this.players.size), pool.length);
      for (let i = 0; i < count; i++) {
        const p = pick(pool);
        pool.splice(pool.indexOf(p), 1);
        this.emit({ k: 'team', id: p.id, t: 1 });
        this.turn(p, 'infected');
        this.emit({ k: 'news', id: p.id, w: 'infected' });
      }
      return;
    }
    if (n.join() === this.teamScore.join()) return;
    this.rule.count.call(this);
    this.scores();
    this.checkEnd();
  },
  killed(v) {
    if (v.team === 0 && this.roster.some(p => p.team === 1)) this.emit({ k: 'team', id: v.id, t: 1 });
    this.rule.count.call(this);
  },
  count() {
    const was = this.teamScore[0],
      n = (this.teamScore = heads(this));
    if (n[0] === 1 && was > 1) this.emit({ k: 'news', id: this.roster.find(p => !p.team).id, w: 'last' });
  },
  role: p => (p.team ? 'infected' : ''),
  over() {
    const n = heads(this);
    if (!n[0]) return 1;
    return this.left <= 0 ? 0 : undefined;
  },
  aim(p, brain) {
    if (p.team) return undefined; // hunts like in any other match
    if (!brain.post || this.time > brain.postTill) {
      // somewhere far from all of them
      const foes = this.roster.filter(q => q.team && q.alive),
        far = at => Math.min(60, ...foes.map(q => q.s.p.distanceTo(at)));
      brain.post = Array.from({ length: 10 }, () => brain.somewhere()).reduce((a, b) => (far(b) > far(a) ? b : a));
      brain.postTill = this.time + STAY[0] + Math.random() * (STAY[1] - STAY[0]);
    }
    return brain.around(brain.post, 2.5);
  },
  line() {
    const { ms, me } = this;
    if (ms?.at > 0)
      return `<span>${['Somebody turns', 'Two players turn', 'Three players turn'][starters(this.players.size) - 1] + ' in'}</span><b>${Math.ceil(ms.at)}</b>`;
    return me?.team ? '<b>Infected</b><span>Get them all</span>' : '<b>Survive</b><span>until the time is up</span>';
  }
};
