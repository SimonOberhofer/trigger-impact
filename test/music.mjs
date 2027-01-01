// node test/music.mjs — real MP3 decoding, cue changes and muted or absent music without loading the 3D world.
import { chromium } from 'playwright';
import { build } from 'esbuild';
import fs from 'node:fs';
import { ok } from './_page.mjs';

const bundle = await build({
  stdin: { contents: `export { Sound } from './src/audio.js'; export { sounds } from './src/audio/bank.js';`, resolveDir: '.' },
  bundle: true,
  format: 'iife',
  globalName: 'Engine',
  write: false,
  define: { DEV: 'true' }
});
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage();
  const hits = {};
  await page.route('http://game.test/**', route => {
    const f = new URL(route.request().url()).pathname.slice(1);
    if (!f) return route.fulfill({ contentType: 'text/html', body: '<title>Audio</title>' });
    hits[f] = (hits[f] || 0) + 1;
    return /^sound\/[a-z]+\.mp3$/.test(f) && fs.existsSync(f) ? route.fulfill({ path: f }) : route.fulfill({ status: 404 });
  });
  await page.goto('http://game.test/');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const checks = await page.evaluate(async () => {
    const s = new Engine.Sound(),
      checks = [],
      check = (v, name) => checks.push([!!v, name]);
    s.init();
    for (const q of Engine.sounds()) s.add(q);
    s.ready();
    const t = s.tunes;
    const offsets = [],
      start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer === t.ready.menu) offsets.push(args[1]);
      return start.apply(this, args);
    };
    s.setScene(null);
    s.setScene('depot');
    await Promise.all([...Object.values(t.pending), ...Object.values(s.back.pending)]);
    await Promise.resolve();
    check(!t.now && s.back.name === 'depot', 'late menu load cannot restart over a match');
    for (const [name, seconds] of Object.entries({ menu: 43.6, replay: 20, point: 3, start: 3, final: 30, victory: 2.4, defeat: 2.4 }))
      check(Math.abs(t.ready[name]?.duration - seconds) < 0.04, name + ' decoded at the expected duration');
    const peak = (b, from, to) => {
      const x = b.getChannelData(0),
        sr = b.sampleRate;
      let best = 0,
        index = 0;
      for (let i = Math.round(from * sr); i < to * sr; i++)
        if (Math.abs(x[i]) > best) {
          best = Math.abs(x[i]);
          index = i;
        }
      return index / sr;
    };
    check(Math.abs(peak(t.ready.start, 0, 3) - 1.47) < 0.15, 'start impact near Go');
    check(Math.abs(peak(s.buf.hero[0], 1, 1.55) - 1.25) < 0.09, 'camera accent at slow motion');
    check(!s.buf['awm.casing'] && !s.buf['m4.boltback'] && s.buf['m16.boltback'] && s.buf['m79.casing'], 'shared cuts retained');
    for (const offset of [0.2, 5]) {
      s.setScene(null);
      await Promise.resolve();
      await Promise.resolve();
      check(offsets.at(-1) === offset, 'menu starts at ' + offset + ' seconds');
      s.setScene('depot');
    }
    s.tune('victory');
    s.setEnding(0, true);
    check(t.name === 'victory', 'result plays through the score screen');
    s.setEnding(0.85, true);
    const reveal = t.now;
    s.setEnding(0.5, true);
    s.setEnding(0.28, true);
    check(t.name === 'replay' && t.now === reveal && t.vol === 0.28, 'score continues through slow motion');
    s.setEnding(1, false);
    await Promise.resolve();
    await Promise.resolve();
    check(t.name === 'menu' && t.now?.loop && t.vol === 1, 'podium returns to menu theme');
    check(offsets.length === 3 && offsets.at(-1) === 5, 'podium skips the opening');
    const { loopStart, loopEnd, buffer } = t.now.s;
    check(loopStart === 5 && Math.abs(loopEnd - 43.4) < 0.001, 'Dead Air Signal plays all 16 bars between the MP3 handles');
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const samples = buffer.getChannelData(ch),
        first = Math.round(loopStart * buffer.sampleRate),
        end = Math.round(loopEnd * buffer.sampleRate);
      check(Math.abs(samples[first] - samples[end - 1]) < 0.01, 'menu loop has no abrupt jump on channel ' + ch);
    }
    s.setEnding(0, true);
    check(!t.now, 'next match is clear');
    s.setMusic(0);
    s.setEnding(0.85, true);
    check(!t.now && !s.tune('defeat') && s.buf.hero, 'with music off local cues remain');
    s.setEnding(0, true);
    s.setMusic(0.5);
    delete t.ready.replay;
    s.setEnding(0.85, true);
    await Promise.resolve();
    await Promise.resolve();
    check(t.name === 'menu', 'missing replay music falls back to the menu');
    s.setEnding(0, true);
    check(!t.now, 'skipping stops playback');
    check(!(await t.load('missing')) && !t.pending.missing, 'failed load leaves no pending request');
    await s.ctx.close();
    return checks;
  });
  for (const [v, name] of checks) ok(v, name);
  ok(hits['sound/menu.mp3'] === 1, 'only one download of the menu');
} finally {
  await browser.close();
}
