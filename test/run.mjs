// node test/run.mjs              the quick ones, before a push: about two minutes
// node test/run.mjs gate         the quick ones without a browser, in front of every update of the website (.github/workflows/pages.yml)
// node test/run.mjs all|online   every test that can fail by itself; only those with real connections between several browsers
// node test/run.mjs kill scope   only these. --jobs=4: how many at the same time
// Prints one line per test and what the failed ones said; the rest stands in dist/tests/<name>.log
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
const ROOT = path.resolve(import.meta.dirname, '..'),
  LOGS = ROOT + '/dist/tests/',
  words = s => s.trim().split(/\s+/),
  /** these find what breaks most often, never depend on how fast the machine is, and need no browser: the machines of GitHub take minutes to start the
   *  game without a graphics card. test/release.mjs does that once for all */
  GATE = words(`
    format lint arena botaim effort stability cards parcel smooth timing geometry floating avatar hands motion carry stairs flights spawns ground grass hanging touch nav`),
  QUICK = [...GATE, ...words('rules same streaks')],
  ALL = words(`
    sounds music materials solid spot overlap joints water scope kill loading menu account ammo arrival arsenal artifacts botcam cells
    colours cost custom finish goals gunplay hits hud impact keys knife layout ledger live loadout lobby looks marks medals modes monkey moving
    nametag pace perks pings plants podium progress range release reload replay rewards rise shade shots stalls steps still throws tree
    unlock browse`),
  ONLINE = words('mp mpfull mpmodes mpgoals mpknife mpkick mpstreaks mpcustom mpmaps mpload invite dropin latecomer handover'),
  /** what is no script of its own */
  OTHER = {
    format: [
      'node_modules/prettier/bin/prettier.cjs',
      '--check',
      '--log-level=warn',
      'src',
      'test',
      ...fs.globSync('*.mjs', { cwd: ROOT }),
      'eslint.config.js'
    ],
    lint: ['node_modules/eslint/bin/eslint.js', '.']
  },
  /** seconds after which a test hangs */
  LIMIT = 480,
  asked = process.argv.slice(2).filter(a => !a.startsWith('--')),
  option = (name, or) => +(process.argv.find(a => a.startsWith(`--${name}=`))?.split('=')[1] ?? or),
  jobs = option('jobs', Math.max(1, Math.min(4, os.availableParallelism()))),
  GROUPS = { gate: GATE, quick: QUICK, all: [...QUICK, ...ALL], online: ONLINE },
  list = [...new Set((asked.length ? asked : ['quick']).flatMap(a => GROUPS[a] ?? [a]))],
  failed = [];
const unknown = list.filter(n => !OTHER[n] && !fs.existsSync(`${ROOT}/test/${n}.mjs`));
if (unknown.length) throw Error('no such test: ' + unknown.join(' '));

/** runs a script of node, says how it ended */
const node = (args, log) =>
  new Promise(done => {
    const t = Date.now(),
      out = fs.createWriteStream(log),
      p = spawn(process.execPath, args, { cwd: ROOT, detached: true }), // with the browsers it starts, so that none stays behind
      end = setTimeout(() => process.kill(-p.pid, 'SIGKILL'), LIMIT * 1000);
    p.stdout.pipe(out, { end: false });
    p.stderr.pipe(out, { end: false });
    p.on('close', (code, signal) => {
      clearTimeout(end);
      out.end(signal ? `\nstopped after ${LIMIT} s` : '', () => done({ good: code === 0, sec: (Date.now() - t) / 1000 }));
    });
  });
fs.mkdirSync(LOGS, { recursive: true });
const began = Date.now();
if (list.some(n => !OTHER[n] && !GATE.includes(n))) {
  const { good } = await node(['build.mjs', '--dev'], LOGS + 'build.log');
  if (!good) (console.log(fs.readFileSync(LOGS + 'build.log', 'utf8')), process.exit(1));
}
if (list.includes('release')) await node(['build.mjs', '--site'], LOGS + 'release-build.log');
const online = list.filter(n => ONLINE.includes(n)),
  work = list.filter(n => !ONLINE.includes(n));
const worker = async queue => {
  for (let n; (n = queue.shift());) {
    const log = `${LOGS}${n}.log`,
      { good, sec } = await node(OTHER[n] ?? [`test/${n}.mjs`], log);
    console.log(good ? 'ok  ' : 'FAIL', n.padEnd(12), sec.toFixed(0).padStart(4), 's');
    if (good) continue;
    failed.push(n);
    const text = fs.readFileSync(log, 'utf8').split('\n');
    const lines = text.filter(l => /^(FAIL|ERR|CONSOLE)|Error/.test(l));
    for (const l of (lines.length ? lines : text.slice(-15)).slice(0, 15)) console.log('       ', l.slice(0, 300));
  }
};
await Promise.all(Array.from({ length: jobs }, () => worker(work)));
if (online.length) {
  const { servers } = await import('./_servers.mjs'),
    stop = await servers();
  await worker(online); // one after the other: each opens several browsers
  stop();
}
console.log(
  `${list.length - failed.length} of ${list.length} passed in ${((Date.now() - began) / 1000).toFixed(0)} s` +
    (failed.length ? ', failed: ' + failed.join(' ') : '')
);
process.exit(failed.length ? 1 : 0);
