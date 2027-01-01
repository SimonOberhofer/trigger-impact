// node test/ground.mjs [map id ...] [show]   the ground of every zone: enough of it, enough places for bots on it, and nobody counts through a wall,
// from below or above a drop. show: draws them in letters. Without a browser
import { groundsOf, floorAt, onGround } from '../src/game/ground.js';
import { MAPS } from '../src/maps/index.js';
import { buildMap } from '../src/mapkit.js';
import { Nav } from '../src/nav.js';
import { Collider } from '../src/physics.js';
import { V, finish } from '../src/util.js';
const args = process.argv.slice(2),
  only = args.filter(a => a !== 'show');
/** the least share of the circle, and places of the grid that bots walk on */
const LEAST = 0.4,
  PLACES = 6;
let bad = 0;
for (const def of MAPS.filter(m => !only.length || only.includes(m.id))) {
  const map = buildMap(def),
    col = new Collider(map.collide, map),
    nav = new Nav(col, map),
    all = finish(groundsOf(col, map)),
    wrong = [],
    parts = map.zones.map((c, i) => {
      const floor = all[i];
      // the parts at the rim are larger than the ones in the middle
      let has = 0,
        sum = 0;
      floor.forEach((y, n) => {
        const k = Math.floor(n / 96) + 0.5;
        sum += k;
        if (!Number.isNaN(y)) has += k;
      });
      const places = nav.N.filter(n => nav.ok[n.id] && onGround(floor, c, n)).length,
        name = 'ABC'[i];
      if (has / sum < LEAST) wrong.push(`${name} is too small`);
      if (places < PLACES) wrong.push(`${name} has room for ${places}`);
      if (args.includes('show'))
        for (let z = -3.2; z <= 3.2; z += 0.4)
          console.log(
            Array.from({ length: 33 }, (_, j) => {
              const y = floorAt(floor, c, c.x - 3.2 + j * 0.2, c.z + z);
              return Number.isNaN(y) ? '.' : y > 0.3 ? '^' : y < -0.15 ? '_' : 'o';
            }).join('')
          );
      return `${name} ${Math.round((has / sum) * 100)} % (${places})`;
    });
  // the tunnel in the middle of the depot: inside counts, right behind its wall does not
  if (def.id === 'depot' && (!onGround(all[1], map.zones[1], V(0, 0, 0)) || onGround(all[1], map.zones[1], V(0, 0, 3))))
    wrong.push('B counts through the wall');
  console.log(wrong.length ? 'FAIL' : 'ok  ', def.name.padEnd(12), parts.join(', '), wrong.join(', '));
  bad += wrong.length;
}
process.exit(bad ? 1 : 0);
