// node test/closeup.mjs <map id> <out.jpg> [views.json]   sheet of sixteen pictures at eye height: careless joints, both ends of stairs, corners. Notes the cameras in views.json; if it is there, it takes the same ones again, for a before and after
import fs from 'fs';
import { chromium } from 'playwright';
import { studio } from '../pictures.mjs';
import { V } from '../src/util.js';
import { jointsOf } from './_joints.mjs';
const [id, out, keep] = process.argv.slice(2);
let views = keep && fs.existsSync(keep) ? JSON.parse(fs.readFileSync(keep, 'utf8')) : null;
if (!views) {
  const { found, flights, nav } = await jointsOf(id),
    col = nav.col,
    eye = q => V(q.x, q.y + 1.65, q.z),
    /** from a place somebody can stand on, with a free view of the spot and about `far` metres away */
    look = (at, far = 2.6) => {
      const to = V(...at),
        up = to.clone().add(V(0, 0.12, 0));
      let best = [Infinity, null];
      for (const n of nav.N) {
        if (!nav.ok[n.id] || n.y < to.y - 1.5 || n.y > to.y + 2) continue;
        const e = eye(n),
          d = e.distanceTo(to),
          s = Math.abs(d - far) + Math.abs(n.y - to.y);
        if (s >= best[0] || d < 1.7 || d > 7) continue;
        const w = up.clone().sub(e),
          L = w.length(),
          h = col.ray(e, w.normalize(), L - 0.15);
        if (!h) best = [s, e];
      }
      return best[1] && [best[1].toArray(), to.toArray()];
    },
    list = [],
    put = v => v && !list.some(w => Math.hypot(...w[1].map((x, i) => x - v[1][i])) < 1.6) && list.push(v);
  const kinds = [...new Set(found.map(f => f.kind))];
  for (let i = 0; i < 4; i++) for (const k of kinds) list.length < 8 && put(look(found.filter(f => f.kind === k)[i]?.at || [1e3, 0, 0]));
  for (const f of flights.filter(f => !f.twin)) for (const e of [f.from, f.to]) list.length < 12 && put(look(e.toArray(), 3));
  // the rest: places far from each other, with a wall in the picture
  const G = nav.good;
  while (list.length < 16) {
    const far = n => Math.min(9, ...list.map(([, t]) => Math.hypot(t[0] - n.x, (t[1] - n.y) * 2, t[2] - n.z))) + ((n.id * 37) % 10) / 10,
      n = G.reduce((a, b) => (far(b) > far(a) ? b : a)),
      e = eye(n);
    let to = null;
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8 + n.id,
        h = col.ray(e, V(Math.cos(a), -0.25, Math.sin(a)).normalize(), 12),
        d = h ? h.point.distanceTo(e) : 0;
      if (h && d > 2.5 && (!to || Math.abs(d - 5) < Math.abs(to[1] - 5))) to = [h.point.toArray(), d];
    }
    list.push([e.toArray(), to?.[0] || [0, n.y, 0]]);
  }
  views = list.slice(0, 16).map(v => v.map(p => p.map(x => +x.toFixed(2))));
  if (keep) fs.writeFileSync(keep, JSON.stringify(views));
}
const s = await studio(),
  shots = [];
for (const v of views) shots.push((await s.shoot(id, v, 'image/jpeg', 0.86, 960)).toString('base64'));
await s.close();
const b = await chromium.launch(),
  p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.setContent(
  `<style>body{margin:0;display:grid;grid-template-columns:repeat(4,480px)}img{width:480px;height:270px;display:block}</style>` +
    shots.map(x => `<img src="data:image/jpeg;base64,${x}">`).join('')
);
await p.waitForFunction(() => [...document.images].every(i => i.complete));
await p.screenshot({ path: out, type: 'jpeg', quality: 88 });
await b.close();
