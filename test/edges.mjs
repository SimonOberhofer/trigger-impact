// node test/edges.mjs [map id ...] [all=1]
// Every edge the grapple can hold on to, on every map: thrown from everywhere one can stand. Does the climb end where it should, can one go on from there,
// is there nowhere that enemies cannot answer, and how many places for a new life lie in front of it? all=1 lists every roof, with its corners.
import { buildMap } from '../src/mapkit.js';
import { Collider, Mover } from '../src/physics.js';
import { Nav, WIDE } from '../src/nav.js';
import { edgeAt } from '../src/game/edges.js';
import { ABILITIES } from '../src/weapons/data.js';
import { MAPS } from '../src/maps/index.js';
import { V, dirFrom, rng } from '../src/util.js';

const { range, pull, high } = ABILITIES.hook,
  args = process.argv.slice(2),
  all = args.includes('all=1'),
  ids = args.filter(a => !a.includes('='));
/** metres from where hooks are thrown, steps of the view, and how far beyond the bounds of a map still belongs to it */
const FROM = 260,
  TURNS = 30,
  PITCH = [-0.1, 0.06, 0.16, 0.27, 0.4, 0.55, 0.75, 1],
  BY = 0.5;
/** from so many places on the ground a spot has to be seen at least: fewer, and nobody finds who sits there. And no roof may see more than this share of
 *  the places for a new life: spawns.js takes one of the others */
const SEEN = 5,
  WATCH = 0.9;
const STEP = 1 / 120;
const say = p => [p.x, p.y, p.z].map(x => x.toFixed(1)).join(' ');
const idle = { x: 0, z: 0 };
let bad = 0;

for (const id of ids.length ? ids : Object.keys(MAPS).filter(id => id !== 'range')) {
  const t0 = Date.now(),
    map = buildMap((await import(`../src/maps/${id}.js`)).default),
    col = new Collider(map.collide, map),
    nav = new Nav(col, map),
    r = rng(5),
    out = p => Math.abs(p.x) > map.bounds.x + BY || Math.abs(p.z) > map.bounds.z + BY || p.y > (map.bounds.y ?? Infinity),
    footing = p => {
      const n = nav.near(p);
      return n && Math.hypot(n.x - p.x, n.z - p.z) < 3 && Math.abs(n.y - p.y) < 2.6;
    },
    fine = e => {
      const n = !out(e.stand) && nav.near(e.stand, WIDE);
      return n && e.stand.y - n.y < high;
    },
    edges = new Map(),
    good = nav.good.filter((n, i, L) => !(i % Math.ceil(L.length / FROM)));
  for (const n of good)
    for (let i = 0; i < TURNS; i++)
      for (const p of PITCH) {
        const eye = V(n.x, n.y + 1.64, n.z),
          e = edgeAt(col, eye, dirFrom((i + r()) * (6.283 / TURNS), p), range, fine);
        if (!e) continue;
        const key = [Math.round(e.stand.x / 1.5), Math.round(e.stand.y), Math.round(e.stand.z / 1.5)].join();
        if (!edges.has(key)) edges.set(key, { ...e, eye });
      }
  /** whether somebody who runs and jumps about from there gets down to where everybody walks, or out of the map, which ends it */
  const wayBack = from => {
    const been = [from];
    for (let i = 0; i < been.length && i < 40; i++)
      for (let k = 0; k < 8; k++) {
        const w = new Mover(col);
        w.reset(been[i].clone().setY(been[i].y + 0.05), (k * Math.PI) / 4);
        for (let j = 0; j < 360; j++) w.step({ x: 0, z: -1, sprint: true, jump: j % 80 === 20 || j % 80 === 50 }, STEP);
        for (let j = 0; j < 600 && !w.grounded && w.pos.y > map.killY; j++) w.step(idle, STEP);
        if (out(w.pos) || w.pos.y <= map.killY || footing(w.pos)) return true;
        if (!been.some(q => q.distanceTo(w.pos) < 1.5)) been.push(w.pos.clone());
      }
    return false;
  };
  const found = { missed: [], stuck: [], unseen: [], lost: [] },
    heads = map.spawns.map(s => V(s.p.x, s.p.y + 1.5, s.p.z));
  for (const e of edges.values()) {
    const m = new Mover(col);
    m.reset(V(e.eye.x, e.eye.y - 1.6, e.eye.z), 0);
    m.tow = { at: e.at, n: e.n, floor: e.floor, pull, best: Infinity, t: 0 };
    let hung = false;
    for (let i = 0; i < 420 && !(hung && !m.climb && m.grounded); i++) {
      m.step(idle, STEP);
      hung ||= !!m.climb;
    }
    // the rope may be in the way of something for whoever throws it from a bad place, only the climb itself has to work
    if (!hung) {
      e.rope = false;
      m.reset(e.stand.clone().setY(e.stand.y + 0.05), 0);
      for (let i = 0; i < 60; i++) m.step(idle, STEP);
    } else if (Math.min(m.pos.distanceTo(e.stand), m.pos.distanceTo(e.at)) > 0.9)
      // on the rail is fine, too
      found.missed.push(`${say(e.at)} ends at ${say(m.pos)}`);
    const top = m.pos.clone(),
      eye = V(top.x, top.y + 1.6, top.z);
    e.top = top;
    let most = 0;
    for (let k = 0; k < 8; k++) {
      const w = new Mover(col);
      w.reset(top, (k * Math.PI) / 4);
      for (let i = 0; i < 300; i++) w.step({ x: 0, z: -1, sprint: true, jump: i % 90 === 20 }, STEP);
      most = Math.max(most, w.pos.distanceTo(top));
      // down there and no way back: between the houses, behind a wall
      for (let i = 0; i < 240 && !w.grounded; i++) w.step(idle, STEP);
      if (w.grounded && !out(w.pos) && top.y - w.pos.y > 1.5 && !footing(w.pos)) found.lost.push(w.pos.clone());
    }
    if (most < 2) found.stuck.push(say(top));
    const seen = nav.good.reduce((k, n) => k + (Math.hypot(n.x - top.x, n.z - top.z) < 50 && col.los(eye, V(n.x, n.y + 1.5, n.z))), 0);
    e.sees = heads.filter(h => h.distanceTo(eye) < 50 && col.los(eye, h)).length;
    if (seen < SEEN) found.unseen.push(`${say(top)} (${seen})`);
  }
  const L = [...edges.values()],
    roofs = L.filter(e => !footing(e.top));
  found.watch = roofs.filter(e => e.sees > heads.length * WATCH).map(e => `${say(e.top)} sees ${e.sees} of ${heads.length}`);
  // places nobody comes back from, a few metres apart
  const lost = [];
  for (const p of found.lost) if (!lost.some(q => q.distanceTo(p) < 5) && !wayBack(p)) lost.push(p);
  found.lost = lost.map(say);
  const wrong = Object.values(found).flat().length;
  bad += wrong;
  console.log(
    `${wrong ? 'X' : 'ok'} ${id}: ${L.length} edges, ${roofs.length} on roofs, rope blocked ${L.filter(e => e.rope === false).length}, ${heads.length} spawns, ${((Date.now() - t0) / 1000) | 0} s`
  );
  for (const [k, v] of Object.entries(found)) if (v.length) console.log(`   ${k} ${v.length}: ${v.slice(0, 6).join(' | ')}`);
  if (!all) continue;
  const groups = [];
  for (const { top: p } of roofs) {
    const near = groups.filter(g => g.some(q => q.distanceTo(p) < 4.5));
    for (const g of near) groups.splice(groups.indexOf(g), 1);
    groups.push([p, ...near.flat()]);
  }
  for (const g of groups.sort((a, b) => b.length - a.length)) {
    const [lo, hi] = [Math.min, Math.max].map(f => ['x', 'y', 'z'].map(k => f(...g.map(p => p[k])).toFixed(0)));
    console.log(`     x ${lo[0]}..${hi[0]}  z ${lo[2]}..${hi[2]}  y ${lo[1]}..${hi[1]}`);
  }
}
process.exit(bad ? 1 : 0);
