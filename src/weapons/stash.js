// Models nothing uses at the moment, kept for later. Nobody imports this file, so they are not in the built game. Whoever needs one moves it to the others
// of its kind and gives it a line in props.js.
import { Build } from './builder.js';

/** the Impact Core, about half a metre high. A cell in a cage: two heads on four rods with something between them that wants out, and a handle to carry it */
export function coreMesh(lamp) {
  const b = new Build(lamp),
    /** a round piece around the axis or beside it, y: its middle */
    disc = (mat, y, r, l, bevel, x = 0, z = 0) => b.cyl(mat, x, y - l / 2, z, r, l, { axis: 'y', b: bevel, seg: r > 0.03 ? 40 : 20 });
  for (const s of [-1, 1]) {
    disc('black', s * 0.152, 0.098, 0.05, 0.009);
    disc('dark', s * 0.122, 0.088, 0.016, 0.004);
    disc('steel', s * 0.109, 0.05, 0.018, 0.004);
    disc('dark', s * 0.18, 0.06, 0.016, 0.005);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.5;
      disc('steel', s * 0.179, 0.0075, 0.01, 0.002, Math.sin(a) * 0.08, Math.cos(a) * 0.08);
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4,
      at = [Math.sin(a) * 0.073, Math.cos(a) * 0.073];
    disc('steel', 0, 0.0085, 0.25, 0.002, ...at);
    for (const y of [-0.05, 0.05]) disc('rubber', y, 0.0125, 0.022, 0.003, ...at);
  }
  // what is in it, held by three rings
  disc('glow', 0, 0.05, 0.21, 0.01);
  for (const y of [-0.045, 0, 0.045]) disc('dark', y, 0.056, 0.009, 0.003);
  b.tube('black', [[-0.066, 0.17, 0], [-0.066, 0.226, 0], [-0.04, 0.246, 0], [0.04, 0.246, 0], [0.066, 0.226, 0], [0.066, 0.17, 0]], 0.0095, 26); // prettier-ignore
  return b.done({}).group;
}
