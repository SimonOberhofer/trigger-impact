// node test/parcel.mjs [map id]   a map that comes from the other thread is the same as one that is worked out here, to the last number
import assert from 'assert';
import esbuild from 'esbuild';
import fs from 'fs';
import { ROOT, ok } from './_page.mjs';
// built like the game: as plain modules the library for the tree brings a three.js of its own, and with it other classes
const file = ROOT + '/dist/parcel-test.mjs';
await esbuild.build({
  stdin: {
    contents: `export { mapOf } from './src/maps/index.js'; export { pack, unpack } from './src/parcel.js'; export { survey } from './src/survey.js'; export { finish } from './src/util.js';`,
    resolveDir: ROOT
  },
  bundle: true,
  format: 'esm',
  outfile: file,
  logLevel: 'error'
});
const { mapOf, pack, unpack, survey, finish } = await import(file);
fs.rmSync(file);
const def = mapOf(process.argv[2] || 'depot'),
  here = finish(survey(def)),
  [data, tables] = pack(finish(survey(def))),
  there = unpack(structuredClone(data, { transfer: tables })),
  known = new Map();
let things = 0;
/** the same values, the same classes, and what is one thing here is one thing there */
function same(a, b, path) {
  if (a === null || typeof a !== 'object') return assert.ok(Object.is(a, b), `${path}: ${a} became ${b}`);
  if (known.has(a)) return assert.equal(known.get(a), b, path + ' is no longer the same thing');
  known.set(a, b);
  things++;
  assert.ok(a instanceof b.constructor, path + ' is of another class');
  if (ArrayBuffer.isView(a))
    return assert.ok(Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(Buffer.from(b.buffer, b.byteOffset, b.byteLength)), path);
  if (a instanceof Map) return same([...a], [...b], path);
  for (const k of Object.keys(a)) if (!['uuid', 'name', 'version'].includes(k)) same(a[k], b[k], `${path}.${k}`);
}
try {
  for (const k in here) same(here[k], there[k], k);
  ok(things > 1000, `${def.name}: ${things} things, all of them the same`);
} catch (e) {
  ok(false, e.message);
}
ok(tables.length > 20 && tables.every(t => t.byteLength === 0), `${tables.length} tables handed over, none copied`);
