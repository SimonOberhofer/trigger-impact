// The long sounds: the background of every map and the music. They would make the file of the game four times as big, so they are
// MP3 files beside it on the website (sound/, made by recordings.mjs) and come when they are needed. Without them the game has
// its wind and local cues. The music is made with the sound generation of ChatGPT. The backgrounds mix Sound details with recordings of
// wind, water, a city, a hall and machines: npm package sounds-for-focus, the sounds of Moodist, Pixabay Content License or CC0.
const LOOPS = { menu: 38.4 }, // seconds until it starts over; the backgrounds take 30
  MENU_INTRO = 4.8, // two bars before the loop, only on the first visit to the menu
  AROUND = 0.2, // the file goes on for so long before and after the loop, because every browser cuts MP3 files a little differently
  LEVEL = { menu: 1.65, final: 1.38, start: 1.65, point: 1.4, victory: 1.55, defeat: 1.55, replay: 1.65 },
  // Room tone should leave footsteps clear on every map. Values relative to BACKGROUND.
  ROOM = { gallery: 0.62, terminal: 0.86, mill: 1.17, suburb: 1.2, overgrowth: 1.5 },
  BACKGROUND = 0.7;
// Delays in ms for the current loop only. A one-shot cue must never arrive late.
const RETRY = [1500, 5000, 15000];
const HOME = location.protocol.startsWith('http') ? '' : DEV ? null : SITE || null;

/** one after the other: whatever begins fades out what was there */
export class Tracks {
  constructor(ctx, out) {
    this.ctx = ctx;
    this.out = out;
    this.ready = {};
    this.pending = {};
    this.name = null;
    this.vol = 1; // of what goes on and on, see swell
  }
  async load(name) {
    if ((HOME === null && !globalThis.IMPACT_TRACKS) || this.ready[name]) return this.ready[name];
    return (this.pending[name] ??= this.fetchTrack(name));
  }
  async fetchTrack(name) {
    try {
      const local = globalThis.IMPACT_TRACKS?.[name];
      const r = await fetch(local ? 'data:audio/mpeg;base64,' + local : `${HOME}sound/${name}.mp3`, {
        signal: globalThis.AbortSignal?.timeout?.(15000)
      });
      if (r.ok) this.ready[name] = await this.ctx.decodeAudioData(await r.arrayBuffer());
    } catch {
      // offline
    } finally {
      delete this.pending[name];
    }
    return this.ready[name];
  }
  /** goes on until something else comes; null for silence. Tells when it is really there */
  async loop(name, begun, intro = false) {
    if (!name) return this.stop();
    if (name === this.name && (this.now || this.pending[name])) return;
    this.stop(name);
    const request = this.request;
    const tryPlay = async attempt => {
      const buffer = await this.load(name);
      if (this.request !== request) return;
      if (buffer) {
        this.start(name, true, 0, intro);
        begun?.();
      } else if (HOME !== null && !globalThis.IMPACT_TRACKS?.[name] && attempt < RETRY.length) {
        this.retry = setTimeout(() => tryPlay(attempt + 1), RETRY[attempt]);
      }
    };
    await tryPlay(0);
  }
  /** louder or softer, 0 to 1 */
  swell(vol) {
    if (Math.abs(vol - this.vol) < 0.03) return;
    this.vol = vol;
    if (this.now?.loop || (this.name === 'replay' && this.now)) this.now.g.gain.setTargetAtTime(this.now.level * vol, this.ctx.currentTime, 0.25);
  }
  /** once, if it has been loaded; returns whether it has */
  once(name, delay = 0) {
    if (!this.ready[name]) return false;
    this.stop(name);
    this.start(name, false, delay);
    return true;
  }
  stop(next = null) {
    clearTimeout(this.retry);
    this.request = (this.request || 0) + 1;
    this.name = next;
    if (!this.now) return;
    const { s, g } = this.now,
      t = this.ctx.currentTime;
    g.gain.setTargetAtTime(0, t, 0.35);
    s.stop(t + 2);
    this.now = null;
  }
  start(name, loop, delay = 0, intro = false) {
    const s = this.ctx.createBufferSource(),
      g = this.ctx.createGain(),
      t = this.ctx.currentTime + Math.max(0, delay),
      level = LEVEL[name] ?? BACKGROUND * (ROOM[name] || 1);
    s.buffer = this.ready[name];
    s.connect(g).connect(this.out);
    if (loop) {
      s.loop = true;
      s.loopStart = AROUND + (name === 'menu' ? MENU_INTRO : 0);
      s.loopEnd = s.loopStart + (LOOPS[name] || 30);
      g.gain.value = 0;
      g.gain.setTargetAtTime(level * this.vol, t, 0.5);
      const opening = intro && name === 'menu' && !this.opened;
      s.start(t, opening ? AROUND : s.loopStart);
      if (opening) this.opened = true;
    } else {
      g.gain.value = name === 'replay' ? level * this.vol : level;
      s.start(t);
    }
    const now = (this.now = { s, g, loop, level });
    s.onended = () => {
      g.disconnect();
      if (this.now === now) this.now = this.name = null;
    };
  }
}
