// node test/rewards.mjs — the two lines below the reticle and their share of match XP.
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
  assert.ok(plain.animations.some(([name, ms]) => name === 'rewardXP' && ms > 0));
  assert.notEqual(plain.transitions, '0s');
  assert.deepEqual(await motion('reduce'), plain);
  const result = await p.evaluate(() => {
    const { game: G, hud: H } = NG,
      list = document.getElementById('points');
    const read = () => list.firstElementChild.querySelector('strong')?.textContent;
    H.hush();
    G.me.earn('kill', 100);
    G.me.earn('medal', 50);
    H.kill({ c: true, w: 'm4' }, { name: '<img>' });
    const head = list.textContent;
    G.me.earn('assist', 40);
    NG.ui.points('Assist', 'Jack', 40);
    const assist = read(),
      escaped = !list.querySelector('img');
    const held = [];
    for (let i = 0; i < 2; i++) {
      G.me.earn('capture', 25);
      NG.ui.points('Held', 'the zone', 25);
      held.push(read());
    }
    const count = list.childElementCount;
    G.ledger.open.humans = true;
    G.me.earn('capture', 100);
    NG.ui.points('Captured', 'Zone B', 100);
    const team = read();
    H.t += 2.5;
    H.rewards();
    const expired = !list.childElementCount;
    H.hush();
    G.ledger.open = null;
    H.award('Killed', 'Target', 100);
    const range = read();
    H.hush();
    return { head, assist, escaped, held, count, team, expired, range, clear: !list.childElementCount };
  });
  assert.deepEqual(result, {
    head: 'Headshot<img>+150 PTS+75XP',
    assist: '+20XP',
    escaped: true,
    held: ['+13XP', '+12XP'],
    count: 2,
    team: '+100XP',
    expired: true,
    range: undefined,
    clear: true
  });
  assert.deepEqual(p.errors, []);
  console.log('Reward HUD passed');
} finally {
  await b.close();
}
