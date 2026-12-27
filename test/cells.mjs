// node test/cells.mjs [map,map]   the squares of a map that are out of view are not drawn, and the picture is the same to the pixel as with all of them
import { open, ok, solo } from './_page.mjs';
const maps = (process.argv[2] || 'mill,terminal,orbit').split(',');
const { b, p } = await open({ w: 480, h: 270, settings: { quality: 'low', bots: 1 } });
await solo(p);
for (const map of maps) {
  const r = await p.evaluate(map => {
    const { R, game, world } = NG,
      gl = R.gl.getContext(),
      cam = R.camera,
      [w, h] = [gl.drawingBufferWidth, gl.drawingBufferHeight],
      shot = () => {
        R.final.u.time.value = 0;
        R.render(0);
        const px = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return px;
      },
      out = { pics: 0, wrong: 0, worst: 0, drawn: 0, of: 0 };
    game.setMap(map);
    R.vmVisible = false;
    const { cells } = world,
      { boxes } = cells;
    R.render(0);
    const S = world.map.spawns;
    for (let i = 0; i < 24; i++) {
      const s = S[i % S.length],
        up = i % 5 === 4;
      cam.position.copy(s.p);
      cam.position.y += up ? 14 : 1.6;
      cam.rotation.set(up ? -0.8 : [-0.1, -0.5, 0.2][i % 3], i * 1.9, 0, 'YXZ');
      cam.updateMatrixWorld();
      R.setFov(i % 4 === 3 ? 4 : 1);
      shot();
      const a = shot();
      out.drawn += boxes.filter(([k]) => cells.on[k]).length;
      out.of += boxes.length;
      cells.all = true;
      const z = shot();
      cells.all = false;
      let n = 0;
      for (let k = 0; k < a.length; k++) if (a[k] !== z[k]) (n++, (out.worst = Math.max(out.worst, Math.abs(a[k] - z[k]))));
      out.pics++;
      if (n) out.wrong++;
    }
    R.setFov(1);
    return out;
  }, map);
  ok(!r.wrong, `${map}: ${r.pics} pictures, ${r.wrong} of them differ, by ${r.worst} at most`);
  ok(r.drawn < r.of * 0.6, `  ${Math.round((100 * r.drawn) / r.of)} % of the squares drawn`);
}
ok(!p.errors.length, 'no errors');
await b.close();
