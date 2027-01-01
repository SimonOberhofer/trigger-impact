// The other thread: works out maps and makes the sounds while the game runs on. Started by crew.js, with the same code as the page.
import { sounds } from './audio/bank.js';
import { mapOf } from './maps/index.js';
import { pack } from './parcel.js';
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
  const now = ++job,
    how = { at: 0 },
    work = survey(mapOf(id), how);
  let till = performance.now() + SLICE;
  for (;;) {
    const { done, value } = work.next();
    if (done) return send({ map: id, found: value });
    if (performance.now() < till) continue;
    postMessage({ map: id, at: how.at });
    await pause();
    if (now !== job) return;
    till = performance.now() + SLICE;
  }
}
export const WORK = {
  map: id => map(id).catch(e => postMessage({ map: id, failed: e.stack || String(e) })),
  sounds() {
    for (const s of sounds()) send({ sound: s });
    send({ sounds: true });
  }
};
