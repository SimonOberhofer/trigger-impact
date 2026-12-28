// node test/stability.mjs — offline, with delayed replies and two tabs sharing the same store.
import assert from 'node:assert/strict';
import { Progress } from '../src/progress.js';

const store = () =>
  Object.create({
    getItem(key) {
      return this[key] ?? null;
    },
    setItem(key, value) {
      this[key] = value;
    },
    removeItem(key) {
      delete this[key];
    }
  });
Object.assign(globalThis, {
  DEV: false,
  BUILD: 'test',
  location: { protocol: 'https:' },
  addEventListener() {},
  localStorage: store(),
  sessionStorage: store()
});
const { Room } = await import('../src/room.js');
const { Tracks } = await import('../src/audio/tracks.js');
const tab = ask => new Progress({ account: { on: true, link: { id: 'A' }, ask }, quiet: () => true, changed() {} });
const match = { id: 'round', mode: 'ffa', pts: 100, humans: true, at: 1 };
const copy = () => JSON.parse(localStorage['impact-progress']);
const totals = { xp: 100, matches: [match], modes: { ffa: { matches: 1 } }, looks: { title: 'rookie' } };

// Broken rows cannot prevent the others from counting or being sent.
{
  const p = tab();
  localStorage['impact-progress'] = JSON.stringify({
    id: 'A',
    t: { ...totals, matches: null, modes: null, weapons: { ak: null, m4: [3, 1] }, medals: { x: null, y: 2 } }
  });
  p.put('impact-match-', 'bad', { to: 'A', r: { ...match, id: 'bad', weapons: { ak: null } } });
  p.put('impact-match-', match.id, { to: 'A', r: match, hold: 'room', open: { score: null } });
  assert.equal(p.totals.xp, 200);
  assert.deepEqual(p.totals.weapons, { m4: [3, 1] });
  assert.deepEqual(p.totals.medals, { y: 2 });
  assert.equal(p.totals.modes.ffa.matches, 1);
  assert.equal(p.back(match.id, 'room'), null);
  assert.equal(p.waiting('A').length, 1);
  assert.ok(localStorage['impact-match-bad']);
}

// The first tab's refresh is overtaken by a report and a prestige in the other tab.
{
  globalThis.localStorage = store();
  const slow = Promise.withResolvers(),
    a = tab(() => slow.promise),
    b = tab();
  const pending = a.run(false);
  b.got('A', totals);
  slow.resolve({ xp: 0, modes: {} });
  await pending;
  assert.equal(copy().t.xp, 100);
  b.got('A', { ...totals, xp: 0, prestige: 1 });
  a.got('A', totals);
  assert.equal(copy().t.prestige, 1);
  assert.equal(copy().t.xp, 0);
}

// Exercise the fallback for browsers without cross-tab locks.
{
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} });
  const sent = Promise.withResolvers(),
    a = tab(() => sent.promise),
    b = tab(() => sent.promise);
  a.looked = b.looked = performance.now();
  a.wear({ title: 'first' });
  const both = [a.run(false), b.run(false)];
  sent.resolve();
  await Promise.all(both);
  assert.equal(copy().worn, 0);
  a.wear({ title: 'second' });
  assert.equal(copy().worn, 1);
  const old = Promise.withResolvers();
  a.account.ask = () => old.promise;
  const saving = a.run(false);
  b.wear({ title: 'third' });
  old.resolve();
  await saving;
  assert.equal(copy().worn, 1);
  assert.equal(copy().t.looks.title, 'third');
  clearTimeout(a.later);
  clearTimeout(b.later);
}

// Leaving during takeover must not overwrite the next room's seat.
for (const leave of [true, false]) {
  const host = Promise.withResolvers(),
    code = 'ABCDE2';
  let draws = 0;
  const room = Object.assign(Object.create(Room.prototype), {
    game: { myId: 1, kept: { heirs: [1] }, takeOver() {} },
    net: {
      code,
      host: () => host.promise,
      close() {
        this.code = '';
      }
    },
    lobby: {
      draw() {
        draws++;
      }
    },
    ui: { onHold() {} },
    clearAddress() {}
  });
  sessionStorage['impact-seat'] = '{}';
  assert.equal(room.seat(code), undefined);
  const pending = room.follow(true);
  if (leave) room.quit();
  host.resolve(code);
  await pending;
  assert.equal(draws, leave ? 0 : 1);
  assert.equal(room.seat(code), leave ? undefined : 1);
}

// Drive only the retry timer. No real network, music files or audio device.
{
  const timers = new Map();
  globalThis.setTimeout = (fn, ms) => {
    timers.set(fn, ms);
    return fn;
  };
  globalThis.clearTimeout = fn => timers.delete(fn);
  const next = async () => {
    const [fn] = timers.keys();
    timers.delete(fn);
    await fn();
  };
  let attempts = 0;
  globalThis.fetch = async () => ({ ok: ++attempts === 2, arrayBuffer: async () => new ArrayBuffer(1) });
  const tracks = new Tracks({ decodeAudioData: async () => ({}) }, {});
  const played = [];
  tracks.start = name => played.push(name);
  await tracks.loop('menu');
  assert.equal(timers.size, 1);
  await next();
  assert.deepEqual(played, ['menu']);
  assert.equal(timers.size, 0);
  await tracks.loop('gallery');
  tracks.stop();
  assert.equal(timers.size, 0);
  await tracks.loop('depot');
  for (let i = 0; i < 3; i++) await next();
  assert.equal(timers.size, 0);
  const loading = Promise.withResolvers();
  tracks.load = () => loading.promise;
  const pending = tracks.loop('mill');
  tracks.stop();
  loading.resolve({});
  await pending;
  assert.deepEqual(played, ['menu']);
}
console.log('Storage, delayed replies, card saves, host changes and track recovery passed');
