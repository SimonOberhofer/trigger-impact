// node test/colours.mjs — crossing the narrow gaps must not start a hover loop.
import { open } from './_page.mjs';
import assert from 'node:assert/strict';
const { b, p } = await open();
try {
  await p.evaluate(() => {
    window.__raf = false;
    document
      .getAnimations()
      .filter(a => a.effect.getComputedTiming().iterations !== Infinity)
      .forEach(a => a.finish());
  });
  const strip = p.locator('#cols');
  const colours = strip.locator('button');
  const count = await colours.count();
  assert.ok(count > 1);
  for (const i of [1, 2, count - 2, 0]) {
    const box = await colours.nth(i).boundingBox();
    const x = Math.round(box.x + box.width / 2),
      y = Math.round(box.y + box.height / 2);
    await p.mouse.move(x, y);
    await p.waitForTimeout(300);
    assert.ok(await colours.nth(i).evaluate(el => el.classList.contains('hot')));
    const stable = await strip.evaluate(async el => {
      let changes = 0;
      const observer = new MutationObserver(records => (changes += records.length));
      observer.observe(el, { subtree: true, attributes: true, attributeFilter: ['class'] });
      await new Promise(r => setTimeout(r, 200));
      observer.disconnect();
      return changes === 0 && el.getAnimations({ subtree: true }).length === 0;
    });
    assert.ok(stable);
    await p.mouse.click(x, y);
    assert.equal(await colours.nth(i).getAttribute('aria-pressed'), 'true');
  }
  await p.mouse.move(0, 0);
  assert.equal(await strip.locator('.hot').count(), 0);
  assert.deepEqual(p.errors, []);
  console.log('Colour hover and selection passed');
} finally {
  await b.close();
}
