// Everything there is to work out about a map before one can walk on it: a second or two of pure arithmetic, without a page, a graphics card or
// anything of the running game. So it can be done on another thread (crew.js) while the picture goes on, or here bit by bit if there is none.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mapParts } from './mapkit.js';
import { LIGHT } from './maps/index.js';
import { groundsOf } from './game/ground.js';
import { Cells } from './cells.js';
import { Flora } from './flora.js';
import { Nav } from './nav.js';
import { Collider } from './physics.js';
import { plansOf } from './plans.js';
import { plinths } from './plinths.js';
import { Space } from './space.js';
import { bytesOf } from './store.js';
import { spots } from './spot.js';
import { MATERIALS, MATS, isClear, themeOf } from './theme.js';
import { boxUv } from './unwrap.js';
import { V } from './util.js';

/** baked light per vertex, three bytes each. The release stores it as differences, see build.mjs */
function lightOf(id) {
  const v = bytesOf(LIGHT[id]);
  if (!v || typeof LIGHT[id] === 'string') return v ?? new Uint8Array(0);
  const a = new Uint8Array(v.length),
    n = v.length / 3;
  for (let i = 0; i < a.length; i++) {
    const c = i % 3;
    a[i] = v[c * n + (i - c) / 3] + (i > 2 ? a[i - 3] : 0) + (c ? a[i - 1] - (i > 3 ? a[i - 4] : 0) : 0);
  }
  return a;
}
/** one geometry for each material, with texture coordinates and the baked light */
function* piecesOf(def, theme, { visual, laid }) {
  const bytes = lightOf(def.id),
    total = MATS.reduce((n, m) => n + (visual[m]?.attributes.position.count || 0), 0),
    baked = total * 3 === bytes.length,
    pieces = [];
  if (!baked) console.warn('Light bake missing or out of date, run: node bake.mjs ' + def.id);
  let off = 0;
  yield;
  for (const slot of MATS) {
    const geo = visual[slot];
    if (!geo) continue;
    const n = geo.attributes.position.count;
    geo.setAttribute('gi', new THREE.BufferAttribute(baked ? bytes.subarray(off * 3, (off + n) * 3) : new Uint8Array(n * 3).fill(120), 3, true));
    off += n;
    // after the light: it is stored for the corners as they come out of the map
    boxUv(
      geo,
      laid.filter(q => q.slot === slot),
      MATERIALS[theme.tex[slot]]
    );
    geo.computeBoundingBox();
    pieces.push({ slot, geo, first: null });
    yield;
  }
  return pieces;
}
/**
 * Everything solid once more, in a single piece and without colours, drawn first: afterwards each pixel is only worked out for the wall one sees
 * and not for the ones behind it. It lies a hair further back, so that it never hides the surface it belongs to.
 */
const outlineOf = solid =>
  mergeGeometries(solid.map(({ geo }) => new THREE.BufferGeometry().setAttribute('position', geo.attributes.position).setIndex(geo.index)));

/**
 * All about a map, bit by bit. how.at: how far it is, by what the parts take on an average map. Gives what World.enter() and Game.arrive() take.
 * Only data and the classes of parcel.js may be in it, no function and nothing of the page, or it cannot come from another thread.
 */
export function* survey(def, how = {}) {
  const theme = themeOf(def),
    sun = V(...theme.sun).normalize(),
    whole = yield* mapParts(def),
    { visual, laid: _laid, collide, bars: _bars, ...map } = whole;
  how.at = 0.15;
  yield;
  const col = new Collider(collide, whole);
  yield;
  yield* col.dress(visual);
  yield;
  const space = { ...(yield* Space.measure(col.geo, map.bounds)), ...(yield* Space.cover(col, map.bounds)) };
  how.at = 0.3;
  const pieces = yield* piecesOf(def, theme, whole),
    solid = pieces.filter(p => !isClear(theme, p.slot)),
    outline = { slot: null, geo: outlineOf(solid), first: null },
    low = Math.min(0, ...pieces.map(p => p.geo.boundingBox.min.y));
  how.at = 0.4;
  yield;
  const flora = yield* Flora.parts({ theme, map: whole, col });
  how.at = 0.6;
  // after everything that goes through the triangles in the order they were built in. What one can see through is drawn in that order too
  const cells = yield* Cells.parts([...solid, outline], map.bounds);
  how.at = 0.65;
  const nav = yield* Nav.parts(col, map),
    world = { def, theme, sun, map: whole, col, sunAt: p => (col.ray(p, sun, 90) ? 0 : 1) };
  how.at = 0.8;
  map.grounds = yield* groundsOf(col, map); // the ground of each of its zones
  nav.spots = yield* spots(world, nav);
  yield* plinths(world, nav.spots.winners);
  how.at = 0.9;
  nav.plans = yield* plansOf(nav, map.bounds);
  nav.col = null; // gets the one of the world
  how.at = 1;
  return { id: def.id, map, col, space, pieces, outline, low, flora, cells, nav };
}
