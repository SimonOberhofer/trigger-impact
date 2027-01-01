// The other thread: works out maps and makes the sounds while the game runs on. Started by crew.js, with the same code as the page.
import { VARIANTS, geos } from './avatar/body.js';
import { bringSounds, sounds } from './audio/bank.js';
import { LIGHT, mapOf } from './maps/index.js';
import { pack } from './parcel.js';
import { bring, drop } from './store.js';
import { survey } from './survey.js';

/** milliseconds of work until it is asked whether something else has become more important */
const SLICE = 25,
  mine = globalThis.IMPACT_DATA?.buffer,
  pause = () =>
    new Promise(go => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => (port1.close(), go());
      port2.postMessage(0);
    }),
  send = v => postMessage(...pack(v, mine));
let job = 0;
/** only the latest map counts: whoever looks through them leaves the others behind */
async function map(id) {
  const now = ++job;
  await bring(LIGHT[id]);
  if (now !== job) return;
  const how = { at: 0 },
    work = survey(mapOf(id), how);
  let till = performance.now() + SLICE;
  for (;;) {
    const { done, value } = work.next();
    if (done) {
      drop(LIGHT[id]);
      return send({ map: id, found: value });
    }
    if (performance.now() < till) continue;
    postMessage({ map: id, at: how.at });
    await pause();
    if (now !== job) return;
    till = performance.now() + SLICE;
  }
}
export const WORK = {
  map: id => map(id).catch(e => postMessage({ map: id, failed: e.stack || String(e) })),
  /** the soldiers in all their clothes, first those that are needed first */
  bodies(outfit) {
    const first = v => +(v[1] !== outfit);
    for (const v of VARIANTS.toSorted((a, b) => first(a) - first(b))) send({ body: v, pieces: geos(...v) });
    send({ bodies: true });
  },
  async sounds() {
    await bringSounds();
    for (const s of sounds()) send({ sound: s });
    send({ sounds: true });
  }
};
