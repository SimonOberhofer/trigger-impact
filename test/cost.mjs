// node test/cost.mjs [plants|smoke|inside|fire]   what plants, smoke and fire add to the time of a picture, held against LIMIT: as many clouds and fires as there may be at once
// right in front of the eye. The same picture is drawn with and without them in turn, so another program on the machine does not matter. The software renderer pays more
// for every pixel than a graphics card does, so this finds what has become dearer and says nothing about the frame rate of a player
import { open, ok } from './_page.mjs';
const [, , only] = process.argv,
  /** most that it may add, as a share of the picture without it: a quarter to a third above what it takes */
  LIMIT = { plants: 1.2, smoke: 1.4, inside: 0.4, fire: 0.3 },
  PLACES = 4,
  PAIRS = 5;
const { b, p } = await open({ w: 640, h: 360, settings: { bots: 1, quality: 'high' } });
for (const [what, map] of Object.entries({ plants: 'mill', smoke: 'depot', inside: 'depot', fire: 'depot' })) {
  if (only && only !== what) continue;
  const L = await p.evaluate(
    ([what, map, places, pairs]) => {
      window.__raf = false;
      const { game: G, R, world, fx, rules } = NG,
        cam = R.camera,
        gl = R.gl.getContext(),
        dot = new Uint8Array(4),
        out = [];
      G.sound.play = () => null;
      if (G.phase !== 'menu') G.clear();
      G.cfg = { ...G.cfg, mode: 'ffa', anyMode: false, bots: 1, map, rot: 0 };
      G.openLobby({ name: 'Me', color: NG.S.color });
      G.start();
      NG.show(null);
      R.vmVisible = false;
      for (let i = 0; i < places; i++) {
        const S = world.map.spawns,
          s = S[Math.floor((i * S.length) / places)],
          way = G.nav.outlook(s),
          at = s.p.clone(),
          ahead = (k, side) => at.clone().add({ x: -Math.sin(way) * k + Math.cos(way) * side, y: 0, z: -Math.cos(way) * k - Math.sin(way) * side });
        G.clearAreas();
        fx.clear();
        cam.position.copy(at).y += 1.64;
        cam.rotation.set(0, way, 0, 'YXZ');
        cam.updateMatrixWorld();
        const kind = what === 'fire' ? 'fire' : 'smoke',
          most = rules.AREAS[kind].most;
        if (what !== 'plants')
          for (let n = 0; n < (what === 'inside' ? 1 : most); n++)
            G.addArea(kind, what === 'inside' ? at.clone() : ahead(6 + 1.5 * Math.floor(n / 2), n % 2 ? 2 : -2), 0, 3);
        const plants = what === 'plants' ? world.flora.plots.map(q => q.mesh) : [],
          draw = on => {
            world.update(1 / 60);
            G.showAreas(1 / 60, on ? G.areas : [], []);
            for (const m of plants) m.layers.set(on ? 0 : 5);
            const t = performance.now();
            R.render(1 / 60);
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); // waits until it is really there
            return performance.now() - t;
          },
          pairsOf = [];
        draw(true);
        draw(false);
        for (let k = 0; k < pairs; k++) pairsOf.push([draw(true), draw(false)]);
        const mid = j => pairsOf.map(q => q[j]).sort((x, y) => x - y)[pairs >> 1];
        out.push([mid(0), mid(1), G.areas.length]);
        for (const m of plants) m.layers.set(0);
      }
      return out;
    },
    [what, map, PLACES, PAIRS]
  );
  const share = L.reduce((n, [a, b]) => n + a / b - 1, 0) / L.length,
    worst = Math.max(...L.map(([a, b]) => a / b - 1));
  ok(
    share < LIMIT[what],
    `${what} on ${map}: ${(share * 100).toFixed(0)} % more (at most ${LIMIT[what] * 100}), at the worst place ${(worst * 100).toFixed(0)} %; ms with and without: ${L.map(q => `${q[0].toFixed(0)}/${q[1].toFixed(0)}${what === 'plants' ? '' : ` (${q[2]})`}`).join(', ')}`
  );
}
ok(!p.errors.length, 'no errors');
await b.close();
process.exit(process.exitCode);
