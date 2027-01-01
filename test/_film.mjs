// A page on a clock of its own: the frame loop of the game, its timers and every CSS animation move on together by exactly as much as the test says.
// So a change of screens can be looked at picture by picture, however long a machine without a graphics card takes to draw one.
import { open } from './_page.mjs';

export async function stage({ w = 1280, h = 720, settings = {}, rate = 60, patient = false, url } = {}) {
  const { b, p } = await open({
    url,
    w,
    h,
    settings,
    manual: false,
    arg: rate,
    init: rate => {
      window.Worker = undefined;
      const real = {
        now: performance.now.bind(performance),
        raf: requestAnimationFrame.bind(window),
        set: setTimeout.bind(window),
        clear: clearTimeout.bind(window)
      };
      let now = null, // null: the clock of the machine still runs
        next = [],
        timers = [],
        id = 1e6;
      // work that is measured out in milliseconds has to come to an end, so looking at the clock costs a little
      performance.now = () => (now === null ? real.now() : (now += 0.004));
      window.requestAnimationFrame = f => (now === null ? real.raf(t => (now === null ? f(t) : next.push(f))) : next.push(f));
      window.setTimeout = (f, ms = 0, ...a) => {
        if (now === null) return real.set(f, ms, ...a);
        timers.push({ id: ++id, at: now + ms, f: () => f(...a) });
        return id;
      };
      window.clearTimeout = i => ((timers = timers.filter(t => t.id !== i)), real.clear(i));
      window.__hold = () => ((now = real.now()), (NG.pace.set.fps = 0));
      const play = ms => {
        for (const a of document.getAnimations()) {
          if (a.playState === 'finished') continue;
          const end = a.effect.getComputedTiming().endTime;
          if (a.playState !== 'paused') a.pause();
          a.currentTime = (a.currentTime || 0) + ms;
          if (a.currentTime >= end) a.finish();
        }
      };
      let at = 0;
      /** one picture; draw: is anybody going to look at it */
      window.__tick = draw => {
        const ms = 1000 / rate;
        at = Math.max(at + ms, now);
        now = at;
        const R = NG.R,
          render = R.render;
        if (!draw) R.render = () => {};
        const due = timers.filter(t => t.at <= now);
        timers = timers.filter(t => t.at > now);
        for (const t of due) t.f();
        const L = next;
        next = [];
        for (const f of L) f(now);
        if (!draw) delete R.render;
        play(ms);
        return render;
      };
    }
  });
  await p.evaluate(patient => ((NG.game.patient = patient), (NG.input.lock = async () => true), __hold()), patient);
  await p.waitForTimeout(100);
  /** goes on by so many seconds; js: before every picture */
  const go = (sec, js = '') =>
    p.evaluate(
      async ([n, js]) => {
        const f = new Function('NG', 'G', js);
        for (let i = 0; i < n; i++) (f(NG, NG.game), __tick(false), i % 8 || (await null));
      },
      [Math.max(0, Math.round(sec * rate)), js]
    );
  /** until something is true, at most so many seconds; says whether it came */
  const until = (cond, sec = 20) =>
    p.evaluate(
      async ([n, c]) => {
        const f = new Function('NG', 'G', `return ${c}`);
        for (let i = 0; i < n; i++) {
          if (f(NG, NG.game)) return true;
          __tick(false);
          if (!(i % 8)) await null;
        }
        return false;
      },
      [Math.round(sec * rate), cond]
    );
  const shot = async path => {
    await p.evaluate(() => __tick(true));
    await p.screenshot({ path, type: 'jpeg', quality: 86, animations: 'allow' });
  };
  /** n pictures, every so many seconds apart */
  const strip = async (name, n, every) => {
    const L = [];
    for (let i = 0; i < n; i++) {
      const f = `${name}_${String(i).padStart(2, '0')}.jpg`;
      await shot(f);
      L.push(f);
      await go(every - 1 / rate);
    }
    return L;
  };
  return { b, p, go, until, shot, strip };
}
