// What goes from one thread to the other. The browser copies plain data, tables and everything that refers to something else by itself, but it
// forgets of what class a thing was. So it is written down here on one side and made again on the other. Large tables are not copied but handed over:
// whoever sends them no longer has them.
import * as THREE from 'three';
import { Cells } from './cells.js';
import { Flora } from './flora.js';
import { Nav } from './nav.js';
import { Collider } from './physics.js';
import { Tree } from './tree.js';

/** the game's own things: as they are, without going through their constructor, which would work everything out once more */
const plain = Class => [Class, o => ({ ...o }), o => Object.assign(Object.create(Class.prototype), o)],
  numbers = Class => [Class, o => ({ at: o.toArray() }), ({ at }) => new Class().fromArray(at)],
  attribute = Class => [
    Class,
    ({ array, itemSize, normalized }) => ({ array, itemSize, normalized }),
    o => new Class(o.array, o.itemSize, o.normalized)
  ],
  geometry = Class => [
    Class,
    ({ attributes, index, boundingBox, boundingSphere }) => ({ attributes, index, boundingBox, boundingSphere }),
    ({ attributes, index, ...bounds }) => {
      const g = Object.assign(new Class(), bounds);
      for (const name in attributes) g.setAttribute(name, attributes[name]);
      return g.setIndex(index);
    }
  ],
  /** [class, what of it is sent, how it is made again]; the first one that fits counts */
  KINDS = [
    numbers(THREE.Vector3),
    numbers(THREE.Vector4),
    numbers(THREE.Matrix4),
    [THREE.Box3, ({ min, max }) => ({ min, max }), ({ min, max }) => new THREE.Box3(min, max)],
    [THREE.Sphere, ({ center, radius }) => ({ center, radius }), o => new THREE.Sphere(o.center, o.radius)],
    attribute(THREE.InstancedBufferAttribute),
    attribute(THREE.BufferAttribute),
    geometry(THREE.InstancedBufferGeometry),
    geometry(THREE.BufferGeometry),
    [Nav, o => o.pack(), o => Nav.unpack(o)],
    plain(Tree),
    plain(Collider),
    plain(Flora),
    plain(Cells)
  ],
  /** goes through everything once, what turns up twice stays one thing. one: what becomes of something that is neither a list nor a table */
  through = one => {
    const known = new Map(),
      go = v => {
        if (v === null || typeof v !== 'object') {
          if (typeof v === 'function') throw new Error('a function cannot go to another thread');
          return v;
        }
        if (known.has(v)) return known.get(v);
        if (ArrayBuffer.isView(v)) return one(v, go);
        let w;
        if (Array.isArray(v)) {
          known.set(v, (w = []));
          for (const x of v) w.push(go(x));
        } else if (v instanceof Map) {
          known.set(v, (w = new Map()));
          for (const [k, x] of v) w.set(go(k), go(x));
        } else known.set(v, (w = one(v, go)));
        return w;
      };
    return go;
  },
  each = (o, go) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, go(v)]));

/** [what to send, the tables that are handed over]. keep: memory that stays here */
export function pack(v, keep) {
  const tables = new Set(),
    data = through((o, go) => {
      if (ArrayBuffer.isView(o)) {
        if (o.buffer !== keep) tables.add(o.buffer);
        return o;
      }
      const proto = Object.getPrototypeOf(o);
      if (proto === Object.prototype || proto === null) return each(o, go);
      const kind = KINDS.findIndex(([Class]) => o instanceof Class);
      if (kind < 0) throw new Error(`${o.constructor.name} is not in the list of parcel.js`);
      return { kind, of: each(KINDS[kind][1](o), go) };
    })(v);
  return [data, [...tables]];
}
const open = (o, go) => {
  if (ArrayBuffer.isView(o)) return o;
  if (!('kind' in o && 'of' in o)) return each(o, go);
  return KINDS[o.kind][2](each(o.of, go));
};
export const unpack = v => through(open)(v);
