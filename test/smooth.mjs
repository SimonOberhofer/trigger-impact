// node test/smooth.mjs   other players over a bad line: running, dashes, knockback and ropes at 30 m/s stay smooth and close to where they really are
import { Player } from '../src/game/player.js';
import { Replication } from '../src/game/replication.js';
import { V, rng } from '../src/util.js';
import { ok } from './_page.mjs';
const G = 26, // about what pulls down in the game
  /** how somebody moves: seconds -> acceleration, or a sudden push */
  WAYS = {
    running: { v: V(7, 0, 0), turn: 2.5 },
    knockback: { v: V(6, 0, 0), push: [0.9, V(-16, 7, 4)] },
    dash: { v: V(0, 0, 7), push: [0.7, V(0, 1, 17)], drag: 5 },
    rope: { v: V(4, 5, 0), pull: V(28, 20, 0), most: 30 }
  },
  /** the line: milliseconds on the way, how much that varies, share of lost packets, and the longest gap in which nothing arrives */
  LINES = { good: [30, 4, 0, 0], usual: [45, 14, 0.02, 0], bad: [70, 30, 0.06, 130] };
function play(way, [lag, jitter, loss, gap], fps) {
  const dice = rng(11),
    real = [],
    sent = [],
    p = new Player(2, 'Guest', '#fff'),
    host = Object.assign(Object.create(Replication), { time: 0, now: () => host.time });
  p.alive = true;
  p.s.p.set(-20, 10, 0);
  // what really happens, a thousand times a second
  const s = { p: V(-20, 10, 0), v: way.v.clone() };
  for (let t = 0; t < 2400; t++) {
    const dt = 0.001,
      air = way.push && t / 1000 > way.push[0] && s.p.y > 0.001;
    if (way.turn) s.v.applyAxisAngle(V(0, 1, 0), way.turn * dt * Math.sign(Math.sin(t / 300)));
    if (way.push && t === way.push[0] * 1000) s.v.copy(way.push[1]);
    if (way.pull && t > 500) s.v.addScaledVector(way.pull, dt).clampLength(0, way.most);
    if (way.drag && t > 900) s.v.multiplyScalar(1 - way.drag * dt);
    if (air && way.push[1].y > 1) s.v.y -= G * dt;
    s.p.addScaledVector(s.v, dt);
    real.push({ p: s.p.clone(), v: s.v.clone(), grounded: !(air || way.pull) });
    if (t % 16 === 0) {
      const lost = dice() < loss || (gap && t % 900 > 900 - gap);
      if (!lost) sent.push({ at: t + lag + dice() * jitter, t, ...real[t] });
    }
  }
  sent.sort((a, b) => a.at - b.at);
  let last = null,
    jerk = 0,
    off = 0,
    n = 0;
  for (let k = 0; k < 2.3 * fps; k++) {
    host.time = (k * 1000) / fps;
    while (sent.length && sent[0].at <= host.time) {
      const q = sent.shift();
      host.push(p, { ...q, t: q.t & 65535, p: q.p.clone(), v: q.v.clone(), yaw: 0, pitch: 0, crouch: 0, weapon: 'm4', act: 0 });
    }
    host.interp(p, 1 / fps);
    if (host.time < 400) continue;
    const truth = real[Math.round(host.time)] ?? real.at(-1);
    if (last) {
      // a picture in which somebody moves much further, or much less, than their speed says
      const moved = p.s.p.clone().sub(last),
        seen = p.s.v.length() / fps;
      jerk = Math.max(jerk, Math.abs(moved.length() - seen), moved.dot(p.s.v) < 0 ? moved.length() : 0);
    }
    last = p.s.p.clone();
    off += p.s.p.distanceTo(truth.p) / Math.max(1, truth.v.length());
    n++;
  }
  return { jerk, late: (off / n) * 1000 };
}
for (const line in LINES)
  for (const way in WAYS) {
    const { jerk, late } = play(WAYS[way], LINES[line], 120),
      [most, slow] = { good: [0.07, 75], usual: [0.1, 110], bad: [0.16, 190] }[line];
    ok(
      jerk < most && late < slow,
      `${way} on a ${line} line: at most ${(jerk * 100).toFixed(1)} cm out of step in a picture, ${late.toFixed(0)} ms behind`
    );
  }
