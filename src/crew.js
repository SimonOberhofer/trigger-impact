// Work for other threads: maps and sounds take seconds, and in the meantime the page should draw pictures and get everything else ready.
// Without a worker (an odd browser, or a test that wants to hold the clock) the same work is done here, see travel() in game.js and sounds() below.
import { bring as bringBody } from './avatar/body.js';
import { bringSounds, sounds } from './audio/bank.js';
import { CODE } from './code.js';
import { LIGHT } from './maps/index.js';
import { unpack } from './parcel.js';
import { addressOf, bring, bytesOf } from './store.js';

let address = null;
function hire() {
  if (!window.Worker || !(CODE.url || CODE.text)) return null;
  try {
    address ??= CODE.url || URL.createObjectURL(new Blob([CODE.text], { type: 'text/javascript' }));
    const w = new Worker(address);
    w.postMessage({ base: CODE.base, data: globalThis.IMPACT_DATA });
    return w;
  } catch {
    return null;
  }
}

/** works out maps, one at a time */
export class Surveyor {
  constructor() {
    this.job = null; // { id, at: how far it is, found, failed }
    this.worker = hire();
    if (!this.worker) return;
    this.worker.onmessage = ({ data }) => {
      const { job } = this;
      if (job?.id !== data.map) return;
      if (data.at !== undefined) job.at = data.at;
      if (data.found) job.found = data.found;
      if (data.failed) this.fail(data.failed);
    };
    this.worker.onerror = e => this.fail(e.message);
  }
  fail(why) {
    console.warn('The map is worked out without a worker. ' + why);
    if (this.job) this.job.failed = true;
  }
  /** begins with a map, or goes on with it if it is in the making. null: there is no other thread. What one gets for it says when it is done */
  ask(id) {
    if (!this.worker) return null;
    if (this.job?.id !== id) {
      this.job = { id, at: 0, found: null, failed: false };
      this.worker.postMessage(['map', id]);
    }
    return this.job;
  }
  /** takes what has been found out. It can only be had once: it belongs to the running match then, which changes it */
  take(job) {
    if (this.job === job) this.job = null;
    return unpack(job.found);
  }
}

/**
 * Builds the soldiers in all their clothes beside the page. { first, all }: resolve once those in `outfit` are there, and once all of them are. If nobody
 * can do that they are there just the same: then geos() builds them when they are asked for.
 */
export function makeBodies(outfit) {
  const w = hire(),
    first = Promise.withResolvers(),
    all = Promise.withResolvers(),
    end = () => (w?.terminate(), first.resolve(), all.resolve());
  if (!w) end();
  else {
    let left = 2; // near and far
    w.onerror = end;
    w.onmessage = ({ data }) => {
      if (!data.body) return end();
      bringBody(...data.body, unpack(data.pieces));
      if (!--left) first.resolve();
    };
    w.postMessage(['bodies', outfit]);
  }
  return { first: first.promise, all: all.promise };
}

/** makes all sounds for `sound`, beside the page if that is possible. pause: lets the page draw, in case it is not */
export async function makeSounds(sound, pause) {
  const w = hire(),
    left = await new Promise(done => {
      if (!w) return done(true);
      w.onmessage = ({ data }) => (data.sound ? sound.add(data.sound) : done(false));
      w.onerror = () => done(true);
      w.postMessage(['sounds']);
    });
  w?.terminate();
  if (left) {
    try {
      await bringSounds();
    } catch (e) {
      console.warn('No sounds: ' + e.message); // better a silent game than none
      return void (sound.loaded = true);
    }
    let t = performance.now();
    for (const s of sounds()) {
      if (!sound.buf[s.name]) sound.add(s);
      if (performance.now() - t < 50) continue;
      await pause();
      t = performance.now();
    }
  }
  sound.ready();
}

/** On the website the light of a map comes when the map is needed. Once nothing else is to do the rest follows, one after the other: the browser keeps it,
 *  and the next map is there at once */
export async function fetchAhead() {
  for (const d of Object.values(LIGHT))
    if (d?.file)
      await fetch(addressOf(d), { cache: 'force-cache', priority: 'low' }).then(
        r => r.arrayBuffer(),
        () => {}
      );
}
/** the light of a map for this thread, in case it has to do the work */
export const bringLight = id => bring(LIGHT[id]);
export const hasLight = id => !!bytesOf(LIGHT[id]);
