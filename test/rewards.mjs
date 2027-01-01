// node test/rewards.mjs — the card below the reticle: what it says, counting up, expiry.
import { open, solo, run } from './_page.mjs';
import assert from 'node:assert/strict';
const { b, p } = await open({ settings: { map: 'depot', mode: 'ffa', bots: 3 } });
try {
  await solo(p);
  await run(p, 0.5, '', false);
  const motion = async reducedMotion => {
    await p.emulateMedia({ reducedMotion });
    return p.evaluate(() => {
      const { hud } = NG;
      hud.hush();
      hud.award('Assist', 'Jack', 40);
      const list = document.getElementById('points');
      const animations = list.getAnimations({ subtree: true }).map(a => [a.animationName, a.effect.getTiming().duration]);
      const transitions = getComputedStyle(list.firstElementChild).transitionDuration;
      hud.hush();
      return { animations, transitions };
    });
  };
  const plain = await motion('no-preference');
  assert.ok(plain.animations.some(([name, ms]) => name === 'doneSlam' && ms > 0));
  assert.notEqual(plain.transitions, '0s');
  assert.deepEqual(await motion('reduce'), plain);
  const result = await p.evaluate(() => {
    const { hud: H } = NG,
      list = document.getElementById('points'),
      read = () => list.firstElementChild.textContent,
      wait = s => {
        for (let i = 0; i < s * 60; i++) H.kills.update(1 / 60, false);
      };
    H.hush();
    H.kill({ c: true, w: 'm4' }, { name: '<img>' });
    const head = read();
    NG.ui.points('Assist', 'Jack', 40);
    const assist = read(),
      escaped = !list.querySelector('img');
    NG.ui.points('Held', 'the zone', 25);
    NG.ui.points('Held', 'the zone', 25);
    const held = read(),
      count = list.childElementCount;
    wait(1.8);
    NG.ui.points('Held', 'the zone', 25);
    const again = read();
    wait(2.5);
    return { head, assist, escaped, held, count, again, expired: !list.childElementCount };
  });
  assert.deepEqual(result, {
    head: 'Headshot Kill+150<img>',
    assist: 'Assist+40Jack',
    escaped: true,
    held: 'Held+50the zone',
    count: 2,
    again: 'Held+25the zone',
    expired: true
  });
  assert.deepEqual(p.errors, []);
  console.log('Reward HUD passed');
} finally {
  await b.close();
}
