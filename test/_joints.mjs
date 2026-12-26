// Where two things on a map meet without anybody having thought about it, for joints.mjs and closeup.mjs. The rules are in docs/guide.md under "Joints".
import { buildMap, themeOf } from '../src/mapkit.js';
import { MATERIALS } from '../src/theme.js';
import { Collider } from '../src/physics.js';
import { Nav } from '../src/nav.js';
import { V } from '../src/util.js';
import { inside, loadMap, piecesOf } from './_pieces.mjs';

const line = p => p.call.split('<').pop(),
  say = p => `${p.part || 'block'} in ${p.mat}, line ${line(p)}`,
  size = p => [0, 1, 2].map(i => p.hi[i] - p.lo[i]),
  straight = p => !p.rough && !p.round && p.ax.every(a => Math.max(Math.abs(a.x), Math.abs(a.y), Math.abs(a.z)) > 0.999);

/** [{ kind, at, text }] of one map, the worst of a kind first. Only one half is looked at, the other one is the same */
export async function jointsOf(id) {
  const def = await loadMap(id),
    { pieces, flights } = piecesOf(id, def),
    m = buildMap(def),
    nav = new Nav(new Collider(m.collide, m), m),
    T = themeOf(def),
    found = [],
    cells = new Map();
  for (const q of nav.N)
    if (nav.ok[q.id]) {
      const k = `${q.x},${q.z}`;
      cells.set(k, [...(cells.get(k) || []), q.y]);
    }
  /** does somebody walk past here at that height? */
  const walked = (q, tol = 0.35) => {
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          for (const h of cells.get(`${Math.round(q.x) + i},${Math.round(q.z) + j}`) || []) if (Math.abs(h - q.y) < tol) return true;
      return false;
    },
    seen = pieces.filter(p => p.shown && p.mat !== 'water' && p.mat !== 'leaf'),
    hidden = (q, but) => seen.some(p => !but.includes(p) && !p.rough && inside(p, q)),
    note = (kind, q, much, text) => found.push({ kind, at: q.toArray().map(x => +x.toFixed(2)), much, text }),
    blocks = seen.filter(straight),
    floors = blocks.filter(p => p.solid && Math.min(size(p)[0], size(p)[2]) > 0.5),
    done = new Set();

  // floors side by side: a groove between two bevels, a difference of millimetres, two materials without a border
  for (const a of floors)
    for (const b of floors) {
      if (a.n >= b.n || (a.part === 'deck' && a.call === b.call) || (a.twin && b.twin) || a.meant || b.meant || Math.abs(a.hi[1] - b.hi[1]) > 0.03)
        continue;
      for (const [u, v] of [
        [0, 2],
        [2, 0]
      ])
        for (const [p, q] of [
          [a, b],
          [b, a]
        ]) {
          const gap = q.lo[u] - p.hi[u];
          if (gap > 0.03 || gap < -0.6 || q.hi[u] <= p.hi[u] + 0.05 || p.lo[u] >= q.lo[u] - 0.05) continue;
          const v0 = Math.max(p.lo[v], q.lo[v]),
            v1 = Math.min(p.hi[v], q.hi[v]),
            lap = gap < -0.02,
            dy = Math.abs(p.hi[1] - q.hi[1]),
            top = Math.max(p.hi[1], q.hi[1]),
            at = lap ? (p.hi[1] >= q.hi[1] ? p.hi[u] : q.lo[u]) : (p.hi[u] + q.lo[u]) / 2,
            n = Math.ceil((v1 - v0) / 0.2);
          let long = 0,
            mid = null;
          for (let i = 0; i < n; i++) {
            const w = v0 + ((i + 0.5) * (v1 - v0)) / n,
              s = u ? V(w, top, at) : V(at, top, w),
              // a border lies on one side of the seam, a threshold on both
              over = d => [0, 0.03, -0.03].some(k => (!k || d < 0.1) && hidden(V(s.x + (u ? 0 : k), s.y + d, s.z + (u ? k : 0)), [p, q]));
            if (!walked(s) || over(0.004) || over(0.3) || over(-0.012)) continue;
            long += (v1 - v0) / n;
            mid = s;
          }
          const two = p.mat !== q.mat,
            bevel = !lap && Math.max(p.b, q.b) > 0.01;
          if (long < 0.4 || (!two && !bevel && dy < 0.0005)) continue;
          // the turned half has the same seam again
          const key = [line(p), line(q)].sort().join() + Math.abs(Math.round(mid.x)) + Math.abs(Math.round(mid.z));
          if (done.has(key)) continue;
          done.add(key);
          note(
            two ? 'border' : bevel ? 'groove' : 'step',
            mid,
            long,
            `${long.toFixed(1)} m between ${say(p)} and ${say(q)}${dy > 0.0005 ? `, ${(dy * 1000).toFixed(0)} mm apart in height` : ''}`
          );
        }
    }

  // a strip whose end lies in the open on a floor it has not been on so far
  for (const p of blocks) {
    if (p.twin || p.meant) continue;
    const s = size(p),
      u = s[0] > s[2] ? 0 : 2;
    if (s[u] < 1.2 || s[2 - u] > 0.35 || (s[1] < 0.03 && p.hi[1] < 0.05)) continue;
    for (const e of [-1, 1]) {
      const end = e > 0 ? p.hi[u] : p.lo[u],
        at = d => p.c.clone().setComponent(u, end + e * d);
      for (const f of floors) {
        const up = p.hi[1] - f.hi[1],
          on = q => q.x > f.lo[0] && q.x < f.hi[0] && q.z > f.lo[2] && q.z < f.hi[2];
        if (f === p || f.mat === p.mat || up < 0.004 || up > 0.12 || p.lo[1] > f.hi[1] + 0.01 || !on(at(-0.05)) || !on(at(0.08)) || on(at(-0.8)))
          continue;
        const tip = at(-0.05).setY(f.hi[1]);
        if (!walked(tip) || hidden(at(0.08).setY(f.hi[1] + Math.min(0.02, up / 2)), [p, f])) continue;
        note('end', tip, 1, `${say(p)} runs on over ${say(f)}`);
        break;
      }
    }
  }

  // two posts beside each other where one would do
  const posts = blocks.filter(
    p => !p.twin && !p.meant && size(p)[1] > 0.7 && size(p)[1] < 1.3 && Math.max(size(p)[0], size(p)[2]) < 0.2 && p.part?.startsWith('rail')
  );
  for (const a of posts)
    for (const b of posts) {
      const d = Math.hypot(a.c.x - b.c.x, a.c.z - b.c.z);
      if (a.n < b.n && Math.abs(a.lo[1] - b.lo[1]) < 0.05 && d > 0.02 && d < 0.4)
        note('posts', a.c.clone().setY(a.lo[1]), 1, `${say(a)} and line ${line(b)}, ${d.toFixed(2)} m from each other`);
    }

  // boards that run across the thing they are made into
  for (const p of blocks) {
    if (p.twin || p.meant || p.part === 'deck' || !MATERIALS[T.tex[p.mat]]?.grain || !p.run) continue;
    const s = size(p),
      [a, b] = [...s].sort((x, y) => y - x),
      k = 'xyz'.indexOf(p.run);
    if (a > 3 * b && a > 0.4 && b < 0.5 && s[k] !== a)
      note('boards', p.c.clone(), 1, `${say(p)}: boards along ${p.run}, but it is long the other way`);
  }
  return { found: found.sort((a, b) => b.much - a.much), pieces, flights, nav, map: m };
}
