// The soldier: everything fitted onto the bones of skeleton.js. Front is -z, limbs hang along -y from their joint.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { wearMat } from '../weapons/materials.js';
import { WRIST, plain } from '../weapons/handshape.js';
import { band, box, cable, detailed, fine, folds, loft, plate, sculpt, setDetail, strap, wrinkle } from './shape.js';
import { occlude } from './occlude.js';
import { BONES, FIT, FORE, SIDES, UPPER } from './skeleton.js';
import { weld } from '../weld.js';
import { clamp, lerp, smooth } from '../util.js';

/** gloves are a little larger than in the first person, to go with the thick sleeves */
export const HAND = 1.1;

/**
 * what the pieces are made of: colour, roughness, metalness, and what it is: 1 woven cloth, 0 moulded, CHINA the armour plates.
 * team... wears the colour of the player. Cloth and gear are dark and the plates bright, so a soldier stands out from dark walls and from light ones
 */
const CHINA = -1,
  STUFF = {
    trousers: [0x4b4a49, 0.95, 0, 1],
    shirt: [0x3d3f43, 0.95, 0, 1],
    shell: [0x26282b, 0.62, 0.05, 0.2],
    vest: [0x2e2f31, 0.86, 0, 0.8],
    gear: [0x18191b, 0.75, 0.05, 0.6],
    hard: [0x222427, 0.46, 0.15, 0],
    china: [0xaaa294, 0.4, 0, CHINA],
    scarf: [0x6a6250, 0.96, 0, 1],
    mask: [0x2b2c2f, 0.95, 0, 1],
    glove: [0x2b2c2f, 0.8, 0, 0.5],
    boot: [0x2a2622, 0.72, 0, 0.3],
    sole: [0x0e0f10, 0.9, 0, 0],
    lace: [0x17181a, 0.9, 0, 1],
    metal: [0x9a9fa6, 0.35, 0.9, 0],
    team: [0xffffff, 0.5, 0.05, 0],
    teamCloth: [0xb0b0b0, 0.92, 0, 1],
    teamLens: [0xffffff, 0.09, 0.85, 0]
  };

/** what somebody wears: the class of three perks of a colour (see colourOf() in game/perks.js) has an outline of its own, everybody else is `plain` */
export const OUTFITS = ['plain', 'red', 'blue', 'green'];

/** triangles without an area have no normal, and every piece brings along what it is made of */
function clean(g, mat) {
  if (g.index) g = g.toNonIndexed();
  const P = g.attributes.position.array,
    N = g.attributes.normal.array,
    C = g.attributes.color?.array,
    H = g.attributes.hold?.array,
    [hex, ...surf] = STUFF[mat],
    tint = new THREE.Color(hex).toArray(),
    out = { position: [], normal: [], color: [], surf: [], ...(H && { hold: [] }) },
    a = new THREE.Vector3(),
    b = new THREE.Vector3();
  for (let i = 0; i < P.length; i += 9) {
    a.set(P[i + 3] - P[i], P[i + 4] - P[i + 1], P[i + 5] - P[i + 2]);
    b.set(P[i + 6] - P[i], P[i + 7] - P[i + 1], P[i + 8] - P[i + 2]);
    if (a.cross(b).length() < 1e-9) continue;
    for (let k = i; k < i + 9; k++) (out.position.push(P[k]), out.normal.push(N[k]), out.color.push((C ? C[k] : 1) * tint[k % 3]));
    out.surf.push(...surf, ...surf, ...surf);
    if (H) out.hold.push(...H.slice((i / 3) * 4, (i / 3) * 4 + 12));
  }
  const o = new THREE.BufferGeometry();
  for (const n in out) o.setAttribute(n, new THREE.Float32BufferAttribute(out[n], n === 'hold' ? 4 : 3));
  return o;
}

/**
 * Hangs a piece on bones: hold(p) tells how much each of them moves the point p, [[bone, share], ...].
 * With `torn` every triangle belongs to a single bone, so that the soldier can fall apart.
 */
function attach(g, hold) {
  const P = g.attributes.position,
    p = new THREE.Vector3(),
    q = new THREE.Vector3(),
    index = [],
    weight = [],
    torn = [];
  for (let i = 0; i < P.count; i += 3) {
    q.set(0, 0, 0);
    for (let k = i; k < i + 3; k++) {
      p.fromBufferAttribute(P, k);
      q.addScaledVector(p, 1 / 3);
      const L = [...hold(p), [BONES[0], 0]].slice(0, 2);
      index.push(...L.map(l => BONES.indexOf(l[0])), 0, 0);
      weight.push(...L.map(l => l[1]), 0, 0);
    }
    const [most] = hold(q).sort((a, b) => b[1] - a[1])[0];
    for (let k = 0; k < 3; k++) torn.push(BONES.indexOf(most), 0, 0, 0);
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
  g.setAttribute('torn', new THREE.Uint16BufferAttribute(torn, 4));
  return g;
}
/** the same for a hand: its corners know which fingers hold them */
function attachHand(g, n) {
  const H = g.attributes.hold.array,
    bone = k => BONES.indexOf('hd' + n + (k || '')),
    index = [],
    weight = [],
    torn = [];
  for (let i = 0; i < H.length; i += 4) {
    index.push(bone(H[i]), bone(H[i + 2]), 0, 0);
    weight.push(H[i + 1], H[i + 3], 0, 0);
    torn.push(bone(H[i - (i % 12)]), 0, 0, 0);
  }
  g.deleteAttribute('hold');
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
  g.setAttribute('torn', new THREE.Uint16BufferAttribute(torn, 4));
  return g;
}
/** shares of two bones that meet: all of `a` from place `from` on, all of `b` from `to` on */
const blend = (x, from, to, a, b) => {
  const k = smooth((x - from) / (to - from));
  return [
    [a, 1 - k],
    [b, k]
  ];
};

const GEO = {},
  keyOf = (far, outfit) => outfit + (far ? 'Far' : '');
/** every set of arguments geos() is called with: the build works out the soft shadows for each of them */
export const VARIANTS = OUTFITS.flatMap(o => [[false, o], [true, o]]); // prettier-ignore
/** another thread has built them, see makeBodies() in crew.js */
export const bring = (far, outfit, pieces) => void (GEO[keyOf(far, outfit)] ||= pieces);
/** All pieces, built once and shared by every soldier in this outfit: `body`, and `team` in the colour of the player. far: the simple version */
export function geos(far = false, outfit = 'plain') {
  const key = keyOf(far, outfit);
  if (GEO[key]) return GEO[key];
  const B = { body: [], team: [] },
    group = mat => B[mat.startsWith('team') ? 'team' : 'body'],
    // stiff things sit on one bone, in its own coordinates; cloth lies over several and comes in place, with its own hold()
    add = (bone, mat, ...L) => {
      for (const g of L) group(mat).push(attach(clean(g, mat).applyMatrix4(FIT[bone].matrix), () => [[bone, 1]]));
    },
    cloth = (mat, g, hold) => group(mat).push(attach(clean(g, mat), hold));
  const hand = (n, left) => {
    const { skin, pads } = plain(left, far);
    for (const [mat, g] of [
      ['glove', skin],
      ['hard', pads]
    ])
      // prettier-ignore
      if (g) B.body.push(attachHand(clean(g.scale(HAND, HAND, HAND), mat).applyMatrix4(FIT['hd' + n].matrix), n));
  };
  setDetail(far ? 0.5 : 1);
  hips(add);
  torso(add, cloth);
  face(cloth);
  HEADS[outfit](add, cloth);
  PACKS[outfit]?.(add, cloth);
  for (const [n, s] of SIDES) {
    sleeve(cloth, n, s);
    arm(add, hand, n, s, outfit);
    trouser(cloth, n, s);
    leg(add, cloth, n, s);
  }
  setDetail(1);
  for (const m in B) B[m] = mergeGeometries(B[m]);
  occlude(Object.values(B), far ? 6 : 8, key);
  for (const m in B) {
    const whole = weld(B[m]),
      torn = new THREE.BufferGeometry();
    for (const n of ['position', 'normal', 'color', 'surf']) torn.setAttribute(n, whole.attributes[n]);
    torn.setIndex(whole.index);
    torn.setAttribute('skinIndex', whole.attributes.torn);
    torn.setAttribute(
      'skinWeight',
      new THREE.Float32BufferAttribute(
        Array.from({ length: whole.attributes.position.count * 4 }, (_, i) => +!(i % 4)),
        4
      )
    );
    whole.deleteAttribute('torn');
    B[m] = { whole, torn };
  }
  return (GEO[key] = B);
}

/** the two strokes of the logo, h high, each w wide and d thick: the mark of the game, always in the colour of the player */
const strokes = (w, h, d, x, y, z, r, flip = 1) =>
  [-0.62, 0.62].map(k => {
    const g = box(w, h * (k < 0 ? 1 : 0.8), d, Math.min(0.0015, d / 3));
    g.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, flip * 0.36, 0, 0, 0)).translate(k * w * 2, 0, 0);
    if (r) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r)));
    return g.translate(x, y, z);
  });

function hips(add) {
  // the belt; the trousers below it belong to the legs
  add('pelvis', 'gear', band(0.078, 0.044, 0.155, 0.115, 0.015, 0, 0.003, { n: 26, sq: 2.35 }));
  for (const s of [-1, 1]) add('pelvis', 'vest', box(0.019, 0.051, 0.013, 0.003, s * 0.072, 0.078, -0.117, [0, -s * 0.32, 0]));
  // pouches along the belt
  for (const [a, w, h] of [[-62, 0.05, 0.075], [-98, 0.06, 0.06], [62, 0.05, 0.06], [150, 0.07, 0.07], [-150, 0.07, 0.07]]) // prettier-ignore
    add('pelvis', 'vest', box(w, h, 0.036, 0.009, 0, 0, -0.016).rotateY((-a * Math.PI) / 180).translate(0.166 * Math.sin((a * Math.PI) / 180), 0.062, -0.126 * Math.cos((a * Math.PI) / 180) + 0.003)); // prettier-ignore
  add('pelvis', 'metal', box(0.05, 0.034, 0.012, 0.004, 0, 0.078, -0.129));
}

function torso(add, cloth) {
  // the shirt follows the hips at the bottom
  cloth(
    'shirt',
    loft(
      [
        [-0.06, 0.1, 0.082],
        [-0.045, 0.142, 0.103],
        [0.03, 0.146, 0.106],
        [0.1, 0.153, 0.109],
        [0.17, 0.169, 0.115],
        [0.24, 0.185, 0.12],
        [0.3, 0.197, 0.117],
        [0.345, 0.187, 0.109, 0, 0.004],
        [0.385, 0.151, 0.094, 0, 0.008],
        [0.415, 0.098, 0.078, 0, 0.01]
      ],
      { n: 28, m: 24, sq: 2.35, fold: folds(wrinkle(0.02, 0.1, 0.01, 75), wrinkle(0.3, 0.12, 0.008, 60, 1)) }
    ).translate(0, 1.01, 0.02),
    p => blend(p.y, 0.97, 1.08, 'pelvis', 'chest')
  );
  // the balaclava runs into the collar in loose turns; both bend with the neck, the collar below and the balaclava above
  cloth(
    'mask',
    loft(
      [
        [0.37, 0.08, 0.075],
        [0.375, 0.124, 0.108, 0, -0.002],
        [0.4, 0.125, 0.114, 0, -0.004],
        [0.428, 0.1, 0.098, 0, -0.002],
        [0.436, 0.106, 0.102, 0, -0.004],
        [0.462, 0.092, 0.09, 0, 0],
        [0.474, 0.06, 0.06]
      ],
      { n: 26, m: 18, fold: (a, y) => 0.006 * Math.sin(a * 2.2 + y * 130) + 0.003 * Math.sin(a * 5 - y * 90) }
    ).applyMatrix4(FIT.chest.matrix),
    p => blend(p.y, 1.385, 1.465, 'chest', 'neck')
  );
  // plate carrier: plates with cut corners, a wide belt that joins them, straps over the shoulders
  const front = [
      [0.035, 0.158, 0.114, 0, 0, -44, 44],
      [0.07, 0.161, 0.116, 0, 0, -52, 52],
      [0.21, 0.179, 0.121, 0, 0, -50, 50],
      [0.28, 0.187, 0.119, 0, 0, -41, 41],
      [0.345, 0.172, 0.107, 0, 0, -29, 29]
    ],
    back = front.map(q => [q[0], q[1], q[2], 0, 0, q[5] + 180, q[6] + 180]);
  add(
    'chest',
    'vest',
    plate(front, { t: 0.034, bevel: 0.016, n: 12, m: 12, sq: 2.6 }),
    plate(back, { t: 0.03, bevel: 0.015, n: 10, m: 8, sq: 2.6 }),
    band(0.115, 0.115, 0.164, 0.112, 0.014, 0, 0, { n: 26, sq: 2.5 })
  );
  add('chest', 'gear', ...[-0.034, 0, 0.034].map(d => band(0.115 + d, 0.013, 0.177, 0.125, 0.0035, 0, 0, { n: 26, m: 2, sq: 2.5 })));
  for (const s of [-1, 1]) {
    add(
      'chest',
      'vest',
      strap(
        [
          [0.093, 0.312, -0.142, 0, 0.1, -1],
          [0.098, 0.362, -0.112, 0.15, 0.6, -0.8],
          [0.106, 0.401, -0.056, 0.45, 1, -0.3],
          [0.108, 0.409, 0.012, 0.5, 1, 0.1],
          [0.102, 0.378, 0.078, 0.35, 0.8, 0.6],
          [0.095, 0.3, 0.138, 0, 0.05, 1]
        ],
        0.067,
        0.02,
        { side: s, n: 14 }
      )
    );
    add('chest', 'gear', box(0.072, 0.014, 0.013, 0.003, s * 0.094, 0.328, -0.147, [0.42, 0, 0]));
  }
  // three magazines in their pouches, webbing above
  for (const x of [-0.076, 0, 0.076]) {
    const z = -0.158 + x * x * 1.6,
      turn = [0.03, -x * 2.2, 0];
    add('chest', 'vest', box(0.069, 0.098, 0.036, 0.009, x, 0.105, z, turn));
    add('chest', 'hard', box(0.053, 0.06, 0.022, 0.005, x, 0.167, z + 0.002, turn), box(0.057, 0.012, 0.026, 0.004, x, 0.197, z + 0.002, turn));
    add('chest', 'gear', box(0.014, 0.075, 0.041, 0.003, x, 0.117, z, turn));
  }
  for (const [y, a] of [[0.222, 0], [0.246, 0], [0.1, 180], [0.14, 180], [0.18, 180]]) // prettier-ignore
    add('chest', 'gear', plate([y - 0.006, y + 0.006].map(h => [h, 0.18, 0.121, 0, 0, a - 36, a + 36]), { t: a ? 0.032 : 0.0385, bevel: 0.002, n: 10, m: 1, sq: 2.6 })); // prettier-ignore
  // the armour plates lie on the carrier where everybody sees them: one over the heart, a large one on the back, each with the mark
  add('chest', 'china',
    plate([[0.212, 0.179, 0.121, 0, 0, -30, 30], [0.226, 0.181, 0.122, 0, 0, -36, 36], [0.3, 0.184, 0.117, 0, 0, -31, 31], [0.33, 0.176, 0.109, 0, 0, -22, 22]], { t: 0.05, bevel: 0.007, n: 10, m: 6, sq: 2.6 }),
    plate([[0.075, 0.163, 0.117, 0, 0, 156, 204], [0.1, 0.166, 0.118, 0, 0, 148, 212], [0.27, 0.186, 0.12, 0, 0, 146, 214], [0.335, 0.175, 0.109, 0, 0, 158, 202]], { t: 0.043, bevel: 0.009, n: 12, m: 9, sq: 2.6 })); // prettier-ignore
  add('chest', 'team', ...strokes(0.017, 0.056, 0.008, 0.045, 0.271, -0.1625, [0.06, -0.12, 0]), ...strokes(0.032, 0.125, 0.009, 0, 0.2, 0.1605, [-0.06, Math.PI, 0])); // prettier-ignore
  add('chest', 'metal', ...[-1, 1].flatMap(k => [0.11, 0.3].map(y => new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 10).rotateX(Math.PI / 2).translate(k * 0.066, y, 0.158)))); // prettier-ignore
  // radio with its aerial
  add('chest', 'hard', box(0.046, 0.088, 0.034, 0.007, -0.16, 0.235, -0.088, [0, 0.95, 0]));
  add('chest', 'gear', new THREE.CylinderGeometry(0.004, 0.0055, 0.088, 8).translate(-0.153, 0.317, -0.113));
}

const bell = (x, s) => Math.exp(-(x * x) / (2 * s * s));
/** the balaclava everybody wears: brow, nose and chin show through the cloth */
function face(cloth) {
  cloth(
    'mask',
    sculpt(
      loft(
        [
          [-0.19, 0.066, 0.068, 0, 0.02],
          [-0.16, 0.06, 0.063, 0, 0.018],
          [-0.135, 0.057, 0.064, 0, 0.008],
          [-0.12, 0.058, 0.08, 0, -0.012],
          [-0.1, 0.067, 0.092, 0, -0.014],
          [-0.055, 0.08, 0.103, 0, -0.005],
          [0.0, 0.087, 0.109, 0, 0.002],
          [0.05, 0.087, 0.109, 0, 0.004],
          [0.09, 0.05, 0.06, 0, 0.006]
        ],
        { n: 32, m: 34, sq: 2.1, fold: wrinkle(-0.13, 0.05, 0.004, 120) }
      ),
      p => {
        if (p.z > -0.03) return;
        const down = smooth((0.01 - p.y) / 0.055) * smooth((p.y + 0.068) / 0.014);
        p.z -=
          0.024 * down * bell(p.x, 0.0125) + 0.007 * bell(p.x, 0.022) * bell(p.y + 0.114, 0.011) + 0.004 * bell(p.x, 0.03) * bell(p.y + 0.082, 0.009);
      }
    ).applyMatrix4(FIT.head.matrix),
    onNeck
  );
}
const onNeck = p => blend(p.y, 1.435, 1.53, 'neck', 'head');
/** the bowl of a helmet: cut high over the ears, down to the neck at the back. d: how far it stands off */
const bowl = (d, keys, o) =>
    sculpt(loft(keys.map(([y, w, z]) => [y, w + d, z + d, 0, 0.01]), { n: 36, m: 20, sq: 2.15, ...o }), p => {
      const a = Math.atan2(Math.abs(p.x), -p.z),
        low = clamp((0.085 - p.y) / 0.045, 0, 1);
      p.y -= low * (0.05 * smooth((a - 1.85) / 0.5) - 0.012 * bell(a - 1.4, 0.35));
    }), // prettier-ignore
  CROWN = [[0.038, 0.09, 0.112], [0.04, 0.114, 0.137], [0.07, 0.1165, 0.14], [0.1, 0.11, 0.132], [0.135, 0.084, 0.102], [0.156, 0.045, 0.056], [0.163, 0.003, 0.004]], // prettier-ignore
  BRIM = [[0.036, 0.09, 0.112], [0.036, 0.1145, 0.1375], [0.046, 0.1165, 0.1395], [0.048, 0.1, 0.12]]; // prettier-ignore
/** ear protection with its arms, and the microphone on the left. up: whether the arms reach up to a helmet */
function headset(add, up = true) {
  for (const s of [-1, 1]) {
    const cup = (r0, r1, h, x) => new THREE.CylinderGeometry(r0, r1, h, 16).rotateZ((s * -Math.PI) / 2).scale(1, 1.18, 0.95).translate(s * x, -0.014, 0.016); // prettier-ignore
    add('head', 'gear', cup(0.037, 0.034, 0.022, 0.099));
    add('head', 'hard', cup(0.028, 0.036, 0.018, 0.118));
    if (up) {
      add('head', 'gear', box(0.009, 0.05, 0.014, 0.003, s * 0.112, 0.036, 0.016, [0, 0, s * 0.06]));
      add('head', 'hard', box(0.012, 0.022, 0.115, 0.004, s * 0.1185, 0.069, 0.012, [0.05, s * 0.03, s * 0.12]));
    }
  }
  add('head', 'gear', cable([[-0.111, -0.034, -0.01], [-0.095, -0.066, -0.055], [-0.069, -0.088, -0.105], [-0.036, -0.092, -0.124]], 0.003, 1, 10), box(0.024, 0.013, 0.013, 0.004, -0.032, -0.092, -0.126, [0, -0.3, 0])); // prettier-ignore
}
/** goggles: a soft frame and one mirrored lens from edge to edge. k: how high they are, a: how far they reach around, in degrees */
function goggles(add, k = 1, a = 62) {
  const rows = (d, a) => [
    [-0.043 * k + d, 0.085, 0.113, 0, 0, 24 - a, a - 24],
    [-0.031 * k + d, 0.0865, 0.1155, 0, 0, 2 - a, a - 2],
    [0.0, 0.088, 0.117, 0, 0, -a, a],
    [0.028 * k - d, 0.089, 0.1165, 0, 0, 2 - a, a - 2],
    [0.039 * k - d, 0.089, 0.115, 0, 0, 12 - a, a - 12]
  ];
  add('head', 'gear', plate(rows(0, a), { t: 0.019, bevel: 0.007, n: 20, m: 10, sq: 2.25 }));
  add('head', 'teamLens', plate(rows(0.0085 * k, a - 9), { t: 0.0245, bevel: 0.009, n: 20, m: 10, sq: 2.25, crease: 1 }));
}
/** what is on the head, by outfit. The outline of a class is mostly this, and the head is as large in all of them */
const HEADS = {
  /** a bright helmet with goggles */
  plain(add) {
    add('head', 'china', bowl(0, CROWN));
    add('head', 'gear', bowl(0.0015, BRIM, { m: 4 }));
    // mount for night vision in front, battery behind, rails at the sides
    add(
      'head',
      'hard',
      box(0.05, 0.05, 0.016, 0.006, 0, 0.09, -0.13, [-0.3, 0, 0]),
      box(0.03, 0.022, 0.026, 0.005, 0, 0.083, -0.141, [-0.3, 0, 0]),
      box(0.078, 0.04, 0.026, 0.008, 0, 0.05, 0.152, [0.1, 0, 0])
    );
    headset(add);
    for (const s of [-1, 1])
      add('head', 'gear', strap([[0.1, 0.045, -0.03, 1, 0, -0.3], [0.088, -0.045, -0.045, 1, 0, -0.5], [0.062, -0.1, -0.068, 0.8, -0.3, -0.6], [0.0, -0.137, -0.076, 0, -1, -0.3]], 0.014, 0.005, { side: s, n: 10 })); // prettier-ignore
    goggles(add);
    // the strap of the goggles follows the helmet, which already curves in here
    const belt = [[0.056, 0.1155, 0.1385], [0.07, 0.1155, 0.139], [0.084, 0.1135, 0.1365]].map(q => [...q, 0, 0.01, 66, 294]); // prettier-ignore
    add('head', 'team', plate(belt, { t: 0.005, bevel: 0.002, n: 26, m: 2, sq: 2.15 }));
    for (const s of [-1, 1]) add('head', 'team', strap([[0.094, 0.004, -0.068, 1, 0.1, -0.6], [0.105, 0.035, -0.058, 1, 0, -0.6], [0.113, 0.07, -0.044, 1, 0, -0.5]], 0.026, 0.006, { side: s, n: 8 })); // prettier-ignore
  },
  /** Striker: a closed face of two plates with a slit for the eyes, drawn down to the nose like the brow of a bull */
  red(add) {
    add('head', 'shell', bowl(0, CROWN));
    add('head', 'gear', bowl(0.0015, BRIM, { m: 4 }));
    const keel = k => p => {
      p.z -= k * bell(p.x, 0.02);
      p.y -= 0.016 * (1 - Math.min(1, Math.abs(p.x) / 0.085));
    };
    add(
      'head',
      'china',
      // jaw and brow
      plate([[-0.143, 0.05, 0.078, 0, -0.006, -42, 42], [-0.118, 0.068, 0.098, 0, -0.006, -66, 66], [-0.06, 0.086, 0.112, 0, 0, -78, 78], [-0.012, 0.0895, 0.1165, 0, 0, -76, 76]], { t: 0.02, bevel: 0.006, n: 22, m: 10, sq: 2.1, bend: keel(0.018) }), // prettier-ignore
      plate([[0.018, 0.0905, 0.1175, 0, 0, -78, 78], [0.045, 0.099, 0.126, 0, 0.003, -74, 74], [0.082, 0.108, 0.132, 0, 0.008, -50, 50], [0.112, 0.104, 0.126, 0, 0.01, -24, 24]], { t: 0.023, bevel: 0.006, n: 22, m: 8, sq: 2.1, bend: keel(0.012) }) // prettier-ignore
    );
    add('head', 'gear', plate([[-0.03, 0.089, 0.115, 0, 0, -74, 74], [0.03, 0.09, 0.117, 0, 0, -74, 74]], { t: 0.008, bevel: 0.002, n: 20, m: 4, sq: 2.1, bend: keel(0.014) })); // prettier-ignore
    add('head', 'teamLens', plate([[-0.0105, 0.0895, 0.116, 0, 0, -62, 62], [0.0165, 0.09, 0.117, 0, 0, -62, 62]], { t: 0.0145, bevel: 0.003, n: 20, m: 3, sq: 2.1, bend: keel(0.014), crease: 1 })); // prettier-ignore
    for (const s of [-1, 1]) {
      // air holes in the jaw, a filter at the cheek, and the two ridges that run back over the helmet
      add('head', 'gear', ...[0, 1, 2].map(i => box(0.0055, 0.03 - i * 0.005, 0.006, 0.0015, s * (0.02 + i * 0.0125), -0.088 + i * 0.004, -0.136 + i * 0.006, [0, -s * 0.35, s * 0.3]))); // prettier-ignore
      add('head', 'hard', new THREE.CylinderGeometry(0.026, 0.03, 0.03, 16).rotateZ((s * -Math.PI) / 2).rotateY(s * 0.5).translate(s * 0.094, -0.062, -0.05)); // prettier-ignore
      add('head', 'china', strap([[0.05, 0.086, -0.13, 0.3, 0.7, -0.9], [0.07, 0.122, -0.085, 0.5, 1, -0.4], [0.078, 0.143, 0.0, 0.5, 1, 0], [0.07, 0.118, 0.09, 0.4, 0.9, 0.5]], 0.03, 0.022, { side: s, n: 14 })); // prettier-ignore
      add('head', 'team', strap([[0.0835, 0.135, -0.05, 0.9, 0.7, -0.2], [0.0885, 0.1385, 0.005, 0.9, 0.7, 0], [0.084, 0.124, 0.06, 0.9, 0.7, 0.3]], 0.012, 0.016, { side: s, n: 8 })); // prettier-ignore
    }
    headset(add, false);
  },
  /** Watcher: a hood, and out of it look two large round lenses */
  blue(add, cloth) {
    cloth(
      'shirt',
      plate(
        [
          [-0.205, 0.118, 0.118, 0, 0.03, 44, 316],
          [-0.17, 0.092, 0.1, 0, 0.022, 52, 308],
          [-0.11, 0.097, 0.116, 0, 0.018, 52, 308],
          [-0.03, 0.108, 0.13, 0, 0.012, 48, 312],
          [0.04, 0.109, 0.137, 0, 0.01, 42, 318],
          [0.07, 0.104, 0.132, 0, 0.01, 31, 329],
          [0.1, 0.092, 0.121, 0, 0.013, 12, 348],
          [0.125, 0.07, 0.1, 0, 0.02, 0.5, 359.5],
          [0.15, 0.03, 0.05, 0, 0.032, 0.5, 359.5],
          [0.154, 0.014, 0.026, 0, 0.036, 0.5, 359.5]
        ],
        { t: 0.013, bevel: 0.008, n: 34, m: 30, sq: 2.05, back: true, bend: p => { p.z -= 0.022 * smooth((p.y - 0.03) / 0.08) * smooth(-p.z / 0.1); const f = smooth((p.z + 0.02) / 0.1), a = Math.atan2(p.x, p.z); p.multiplyScalar(1 + f * 0.022 * Math.sin(p.y * 62 - Math.abs(a) * 3.2) * smooth((0.06 - p.y) / 0.12)); } } // prettier-ignore
      ).applyMatrix4(FIT.head.matrix),
      onNeck
    );
    // the seam over the top
    add('head', 'gear', strap([[0, 0.095, -0.135, 0, 0.4, -1], [0, 0.129, -0.094, 0, 0.9, -0.8], [0, 0.15, -0.032, 0, 1, -0.2], [0, 0.156, 0.035, 0, 1, 0.1], [0, 0.15, 0.082, 0, 1, 0.5], [0, 0.129, 0.117, 0, 0.6, 0.9], [0, 0.086, 0.139, 0, 0.2, 1]], 0.03, 0.01, { n: 20 })); // prettier-ignore
    add(
      'head',
      'mask',
      loft(
        CROWN.slice(1).map(([y, w, z]) => [y - 0.006, w - 0.022, z - 0.026, 0, 0.008]),
        { n: 24, m: 10, sq: 2.1 }
      )
    );
    // what carries the lenses: a plate across the brow and a clip over the bridge of the nose
    add('head', 'china', plate([[0.03, 0.089, 0.116, 0, 0, -60, 60], [0.05, 0.09, 0.117, 0, 0, -56, 56], [0.078, 0.086, 0.112, 0, 0, -34, 34]], { t: 0.02, bevel: 0.006, n: 16, m: 5, sq: 2.2 })); // prettier-ignore
    add('head', 'hard', box(0.03, 0.03, 0.03, 0.006, 0, 0.005, -0.128), box(0.05, 0.022, 0.024, 0.006, 0, 0.052, -0.142, [-0.1, 0, 0]));
    for (const s of [-1, 1]) {
      const ring = (r0, r1, h, z) => new THREE.CylinderGeometry(r0, r1, h, 24).rotateX(-Math.PI / 2).translate(0, 0, z).rotateY(-s * 0.2).translate(s * 0.041, 0.002, -0.118); // prettier-ignore
      add('head', 'hard', ring(0.036, 0.038, 0.03, 0.0));
      add('head', 'china', ring(0.0345, 0.0375, 0.01, -0.02));
      add('head', 'teamLens', ring(0.0275, 0.03, 0.006, -0.0265));
      add('head', 'gear', strap([[0.078, 0.004, -0.085, 1, 0.1, -0.6], [0.096, 0.008, -0.05, 1, 0, -0.5], [0.105, 0.012, -0.02, 1, 0, -0.1]], 0.022, 0.006, { side: s, n: 8 })); // prettier-ignore
    }
    // a breathing mask below
    add('head', 'hard', plate([[-0.13, 0.055, 0.083, 0, -0.006, -40, 40], [-0.095, 0.072, 0.1, 0, -0.008, -50, 50], [-0.055, 0.082, 0.111, 0, 0, -34, 34]], { t: 0.017, bevel: 0.007, n: 14, m: 7, sq: 2.1, bend: p => (p.z -= 0.014 * bell(p.x, 0.022)) })); // prettier-ignore
    for (const s of [-1, 1]) add('head', 'gear', new THREE.CylinderGeometry(0.019, 0.021, 0.022, 16).rotateX(-Math.PI / 2).rotateY(-s * 0.75).translate(s * 0.056, -0.096, -0.106)); // prettier-ignore
  },
  /** Ranger: a cap with a brim, a scarf up to the nose and narrow glasses */
  green(add, cloth) {
    add('head', 'scarf', loft([[0.028, 0.09, 0.114], [0.03, 0.1, 0.1245], [0.07, 0.102, 0.126], [0.11, 0.096, 0.117], [0.138, 0.07, 0.086], [0.15, 0.03, 0.036], [0.151, 0.003, 0.004]].map(([y, w, z]) => [y, w, z, 0, 0.008]), { n: 32, m: 16, sq: 2.1 })); // prettier-ignore
    add('head', 'scarf', sculpt(loft([[0.036, 0.07, 0.1], [0.0365, 0.083, 0.117], [0.045, 0.084, 0.118], [0.0455, 0.07, 0.1]].map(q => [...q, 0, -0.088]), { n: 32, m: 6 }), p => (p.y -= p.x * p.x * 2.6 - 0.1 * Math.max(0, -p.z - 0.1)))); // prettier-ignore
    add('head', 'china', box(0.062, 0.034, 0.01, 0.003, 0, 0.083, -0.119, [-0.13, 0, 0]));
    add('head', 'team', ...strokes(0.0085, 0.024, 0.005, 0, 0.083, -0.1255, [-0.13, 0, 0]));
    headset(add, false);
    add('head', 'hard', ...[0, 1].map(i => band(0, 0.016, 0.113 + i * 0.001, 0.151, 0.006, 0, 0, { n: 28 }).rotateX(Math.PI / 2).translate(0, 0.0 - i * 0.0005, 0.016 + i * 0.0))); // prettier-ignore
    goggles(add, 0.66, 60);
    for (const s of [-1, 1]) add('head', 'team', strap([[0.09, 0.0, -0.066, 1, 0.1, -0.6], [0.099, 0.004, -0.03, 1, 0, -0.2], [0.101, 0.002, 0.0, 1, 0, 0]], 0.02, 0.006, { side: s, n: 8 })); // prettier-ignore
    cloth(
      'scarf',
      sculpt(
        loft(
          [
            [-0.235, 0.07, 0.07, 0, 0.02],
            [-0.228, 0.128, 0.13, 0, 0.012],
            [-0.18, 0.126, 0.132, 0, 0.008],
            [-0.155, 0.1, 0.108, 0, 0.004],
            [-0.14, 0.104, 0.116, 0, -0.002],
            [-0.1, 0.095, 0.117, 0, -0.006],
            [-0.06, 0.092, 0.117, 0, -0.002],
            [-0.05, 0.08, 0.1, 0, 0]
          ],
          { n: 30, m: 26, sq: 2.05, fold: (a, y) => 0.0055 * Math.sin(a * 2 + y * 110) + 0.003 * Math.sin(a * 5 - y * 80) }
        ),
        p => {
          // it is pulled up over the nose and hangs lower at the back
          p.y -= 0.05 * smooth((p.z + 0.01) / 0.09) * smooth((p.y + 0.15) / 0.08);
          p.z -= 0.012 * bell(p.x, 0.02) * smooth((p.y + 0.12) / 0.04) * smooth(-p.z / 0.06);
        }
      ).applyMatrix4(FIT.head.matrix),
      p => blend(p.y, 1.37, 1.5, p.y < 1.4 ? 'chest' : 'neck', p.y < 1.4 ? 'neck' : 'head')
    );
    // one end hangs down over the chest
    add('chest', 'scarf', strap([[-0.05, 0.385, -0.128, 0, 0.5, -1], [-0.068, 0.335, -0.176, 0, 0.1, -1], [-0.075, 0.27, -0.178, 0, 0, -1], [-0.07, 0.205, -0.182, 0, 0, -1]], 0.06, 0.009, { n: 12 })); // prettier-ignore
  }
};
/** what hangs on back and hips, by outfit */
const PACKS = {
  /** a high collar that guards the neck */
  red(add) {
    add('chest', 'shell', plate([[0.35, 0.118, 0.105, 0, 0.012, 62, 298], [0.395, 0.126, 0.114, 0, 0.012, 58, 302], [0.45, 0.13, 0.122, 0, 0.014, 66, 294]], { t: 0.014, bevel: 0.006, n: 24, m: 6, sq: 2.1, back: true })); // prettier-ignore
    add('chest', 'china', plate([[0.4, 0.128, 0.118, 0, 0.013, 128, 232], [0.44, 0.13, 0.121, 0, 0.014, 132, 228]], { t: 0.021, bevel: 0.005, n: 14, m: 3, sq: 2.1, back: true })); // prettier-ignore
  },
  /** a radio on the back with a long aerial and a folded one */
  blue(add) {
    add('chest', 'vest', box(0.2, 0.17, 0.075, 0.014, 0, 0.13, 0.195, [-0.03, 0, 0]));
    add('chest', 'hard', box(0.17, 0.05, 0.06, 0.006, 0, 0.232, 0.19, [-0.03, 0, 0]), ...[-0.05, -0.015, 0.02].map(x => new THREE.CylinderGeometry(0.009, 0.01, 0.014, 12).translate(x, 0.262, 0.19))); // prettier-ignore
    add('chest', 'gear', cable([[0.07, 0.255, 0.19], [0.074, 0.36, 0.2], [0.082, 0.5, 0.225], [0.098, 0.64, 0.265]], 0.0036, 1, 12), new THREE.CylinderGeometry(0.008, 0.009, 0.03, 10).translate(0.07, 0.268, 0.19), box(0.03, 0.175, 0.082, 0.004, -0.06, 0.13, 0.196, [-0.03, 0, 0]), box(0.03, 0.175, 0.082, 0.004, 0.06, 0.13, 0.196, [-0.03, 0, 0])); // prettier-ignore
    add('chest', 'team', ...strokes(0.018, 0.07, 0.006, 0, 0.13, 0.2355, [-0.03, Math.PI, 0]));
  },
  /** a coil of rope across the back, a roll below it */
  green(add) {
    const ring = (r, z, k) => new THREE.TorusGeometry(r, 0.0095, detailed() ? 8 : 5, detailed() ? 30 : 14).scale(1, 1.25, 1).rotateZ(k).translate(0.01, 0.2, z); // prettier-ignore
    add('chest', 'scarf', ring(0.092, 0.175, 0.2), ring(0.1, 0.186, 0.32), ring(0.088, 0.196, 0.1), ring(0.097, 0.204, 0.25));
    add('chest', 'gear', box(0.05, 0.034, 0.058, 0.006, -0.02, 0.322, 0.184, [0, 0, 0.25]), box(0.034, 0.05, 0.05, 0.006, 0.035, 0.082, 0.188, [0, 0, 0.25])); // prettier-ignore
    add('pelvis', 'vest', new THREE.CylinderGeometry(0.058, 0.058, 0.3, 18).rotateZ(Math.PI / 2).translate(0, 0.06, 0.185));
    for (const x of [-0.09, 0.09]) add('pelvis', 'gear', new THREE.CylinderGeometry(0.0605, 0.0605, 0.022, 18).rotateZ(Math.PI / 2).translate(x, 0.06, 0.185)); // prettier-ignore
  }
};

/** one sleeve from the neck over the shoulder and the elbow to the wrist, so that no joint shows a seam */
function sleeve(cloth, n, s) {
  const A = FIT['ua' + n],
    B = FIT['fa' + n],
    ALL = UPPER + FORE,
    // three straight stretches with their directions, bent softly into each other. x counts from the shoulder down the arm
    neck = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(new THREE.Vector3(0.32, s * 0.95, 0), new THREE.Vector3(s * -0.95, 0.32, 0), new THREE.Vector3(0, 0, 1))
    ),
    q = new THREE.Quaternion(),
    c = new THREE.Vector3(),
    v = new THREE.Vector3(),
    // the way along the middle of the arm, as a sum of small steps in the direction it has there
    turn = (x, out) => {
      if (x < 0.1) return out.copy(neck).slerp(A.quaternion, smooth((x + 0.075) / 0.15));
      return out.copy(A.quaternion).slerp(B.quaternion, smooth((x - UPPER + 0.06) / 0.12));
    },
    STEP = 0.004,
    line = [];
  const walk = (from, to, x0, start) => {
    c.copy(start);
    const d = Math.sign(to - from) * STEP;
    for (let x = from; d > 0 ? x <= to : x >= to; x += d) {
      line[Math.round((x - x0) / STEP)] = c.clone();
      c.addScaledVector(v.set(0, -d, 0).applyQuaternion(turn(x + d / 2, q)), 1);
    }
  };
  const x0 = -0.2;
  walk(0.12, ALL + 0.02, x0, v.set(0, -0.12, 0).applyQuaternion(A.quaternion).add(A.position).clone());
  walk(0.12, x0, x0, v.set(0, -0.12, 0).applyQuaternion(A.quaternion).add(A.position).clone());
  const g = loft(
    [
      [-0.24, 0.036, 0.04],
      [-0.205, 0.039, 0.043],
      [-0.15, 0.044, 0.048],
      [-0.08, 0.052, 0.057],
      [-0.02, 0.055, 0.06],
      [0.03, 0.054, 0.059],
      [0.09, 0.056, 0.062],
      [0.16, 0.061, 0.067],
      [0.22, 0.067, 0.074],
      [0.265, 0.069, 0.081],
      [0.31, 0.067, 0.086, 0.002],
      [0.36, 0.062, 0.085, 0.004],
      [0.42, 0.048, 0.074, 0.004],
      [0.47, 0.02, 0.04, 0.002]
    ].map(([y, ...o]) => [y - UPPER, ...o]),
    {
      side: s,
      n: 22,
      m: 64,
      fold: folds(wrinkle(-UPPER - 0.01, 0.12, 0.011, 90), wrinkle(-0.1, 0.09, 0.007, 75), wrinkle(-UPPER - 0.19, 0.07, 0.009, 105))
    }
  );
  // from a straight sleeve to the bent one
  const onArm = p => {
    const x = clamp(-p.y, x0 + 0.001, ALL + 0.015),
      k = (x - x0) / STEP,
      i = Math.min(Math.floor(k), line.length - 2);
    v.set(p.x, 0, p.z).applyQuaternion(turn(x, q));
    p.copy(line[i])
      .lerp(line[i + 1], k - i)
      .add(v);
  };
  sculpt(g, onArm);
  // how far down the arm a point sits decides who moves it
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0).applyQuaternion(A.quaternion),
    low = new THREE.Vector3(0, 1, 0).applyQuaternion(B.quaternion),
    mid = up.clone().add(low).normalize();
  const hold = p => {
    const elbow = b.copy(p).sub(B.position).dot(mid);
    if (elbow < 0.075) return blend(elbow, -0.05, 0.05, 'fa' + n, 'ua' + n);
    const along = -a.copy(p).sub(A.position).dot(up);
    const arm = smooth((p.x * s - 0.11) / 0.11);
    return blend(along, lerp(0.035, -0.045, arm), 0.1, 'chest', 'ua' + n);
  };
  cloth('shirt', g, hold);
  // the elbow pad bends with the cloth; it is mirrored after bending, so it is bent on the other side
  const pad = [
    [-0.35, 0.0535, 0.0585, 0, 0, 148, 212],
    [-0.305, 0.055, 0.06, 0, 0, 128, 232],
    [-0.25, 0.055, 0.0605, 0, 0, 144, 216]
  ];
  cloth(
    'hard',
    plate(pad, { t: 0.013, bevel: 0.008, n: 8, m: 8, sq: 2.1, side: s, bend: p => (s < 0 && (p.x *= -1), onArm(p), s < 0 && (p.x *= -1)) }),
    hold
  );
}
/** the plates over the shoulder, by outfit: [height, radius x, z, from, to in degrees] each, the lowest first. The Striker carries the most of it */
const SHOULDER = {
  plain: [[[-0.1, 0.071, 0.078, 52, 128], [-0.06, 0.073, 0.083, 30, 150], [-0.005, 0.07, 0.085, 22, 158], [0.03, 0.054, 0.07, 30, 150]]],
  red: [
    [[-0.118, 0.073, 0.08, 62, 118], [-0.085, 0.076, 0.084, 30, 150], [-0.05, 0.077, 0.087, 30, 150]],
    [[-0.07, 0.084, 0.093, 30, 150], [-0.03, 0.084, 0.097, 14, 166], [0.015, 0.073, 0.091, 14, 166], [0.045, 0.052, 0.07, 30, 150]]
  ],
  blue: [[[-0.085, 0.071, 0.079, 66, 114], [-0.05, 0.073, 0.084, 34, 146], [0.0, 0.069, 0.084, 34, 146], [0.028, 0.055, 0.071, 62, 118]]],
  green: [[[-0.095, 0.071, 0.079, 76, 104], [-0.055, 0.073, 0.084, 36, 144], [-0.005, 0.07, 0.085, 28, 152], [0.026, 0.056, 0.072, 34, 146]]]
}; // prettier-ignore
function arm(add, hand, n, s, outfit) {
  const o = { side: s };
  // right only for who climbs: the other shoulder stays free
  if (outfit !== 'green' || s > 0)
    for (const L of SHOULDER[outfit])
      add('ua' + n, 'china', plate(L.map(([y, x, z, a, b]) => [y, x, z, 0.001, 0, a, b]), { ...o, t: 0.014, bevel: 0.007, n: 14, m: 8, sq: 2.1, back: true })); // prettier-ignore
  // the guard of the forearm, over the sleeve between elbow and glove
  add('fa' + n, 'china', plate([[-0.19, 0.0475, 0.0495, 0, 0, 122, 208], [-0.17, 0.05, 0.0525, 0, 0, 112, 218], [-0.1, 0.056, 0.0605, 0, 0, 116, 214], [-0.07, 0.057, 0.062, 0, 0, 136, 196]], { ...o, t: 0.0125, bevel: 0.006, n: 10, m: 7, sq: 2.1 })); // prettier-ignore
  add('fa' + n, 'gear', band(-0.155, 0.016, 0.0525, 0.055, 0.006, 0, 0), band(-0.095, 0.016, 0.0575, 0.0625, 0.006, 0, 0));
  // a band around the upper arm in the colour of the player
  const y = -0.168;
  add('ua' + n, 'teamCloth', loft([[y - 0.034, 0.05, 0.055], [y - 0.033, 0.066, 0.072], [y, 0.0685, 0.075], [y + 0.033, 0.069, 0.076], [y + 0.034, 0.055, 0.06]], { ...o, n: 20, m: 8 })); // prettier-ignore
  // the glove goes over the joint and its lining reaches into the sleeve, so that no bend of the wrist opens a gap
  const wrist = loft([[0.05, 0.01, 0.02, 0.0205, 0.002], [0.07, 0.0148, 0.0255, 0.0205, 0.002], [0.088, 0.0162, 0.0268, 0.0205, 0.002], [0.107, 0.012, 0.013, WRIST.x, 0.004]], { ...o, n: 16, m: 8 }).rotateX(Math.PI / 2); // prettier-ignore
  add('hd' + n, 'glove', wrist.scale(HAND, HAND, HAND));
  hand(n, s < 0);
  add('fa' + n, 'gear', loft([[-0.279, 0.012, 0.013], [-0.275, 0.0345, 0.0365], [-0.263, 0.0385, 0.0405], [-0.24, 0.042, 0.044], [-0.21, 0.048, 0.05], [-0.202, 0.047, 0.049], [-0.199, 0.038, 0.04]], { ...o, n: 18, m: 9 })); // prettier-ignore
}

/** one leg of the trousers: half of the hips from the belt to the crotch, then a tube down to the boot */
function trouser(cloth, n, s) {
  const segments = 28,
    g = loft(
      [
        [0.152, 0.04, 0.044, 0.1, 0.006],
        [0.158, 0.06, 0.067, 0.1, 0.008],
        [0.186, 0.068, 0.076, 0.1, 0.011],
        [0.245, 0.064, 0.074, 0.1, 0.015],
        [0.33, 0.065, 0.077, 0.1, 0.014],
        [0.4, 0.064, 0.072, 0.1, 0.004],
        [0.44, 0.065, 0.071, 0.1, 0],
        [0.5, 0.068, 0.075, 0.1, -0.003],
        [0.58, 0.077, 0.086, 0.102, -0.003],
        [0.67, 0.088, 0.099, 0.101, 0.001],
        [0.735, 0.093, 0.106, 0.098, 0.005],
        [0.78, 0.096, 0.109, 0.096, 0.007],
        [0.825, 0.105, 0.113, 0.082, 0.009],
        [0.87, 0.13, 0.117, 0.047, 0.01],
        [0.92, 0.152, 0.116, 0.012, 0.007],
        [0.965, 0.157, 0.116, 0, 0.004],
        [1.0, 0.15, 0.11, 0, 0.002],
        [1.02, 0.13, 0.095, 0, 0]
      ],
      {
        side: s,
        n: segments,
        m: 85,
        sq: 2.15,
        fold: folds(
          wrinkle(0.22, 0.08, 0.0125, 90),
          wrinkle(0.43, 0.11, 0.0105, 85),
          wrinkle(0.64, 0.13, 0.005, 42, 1),
          wrinkle(0.795, 0.088, 0.004, 68, 1)
        )
      }
    );
  // The inside of each leg meets its mirror along one seam. Above the
  // saddle only the outward arc continues, flattening into the waistband.
  const P = g.attributes.position,
    C = g.attributes.color,
    count = fine(segments, 7),
    edge = Math.round(count / 7),
    end = count / 2 + 2 * edge,
    saddle = Math.fround(0.78);
  for (let i = 0; i < P.count; i++) {
    const y = P.getY(i);
    if (y < 0.69) continue;
    const j = (i + edge) % count,
      inner = j >= end || !j,
      join = smooth((y - 0.69) / (saddle - 0.69)),
      waist = smooth((y - 0.78) / 0.175),
      a = Math.PI * Math.min(j / end, 1),
      x = P.getX(i) * s,
      z = P.getZ(i),
      spread = Math.sin(a),
      taper = smooth((y - 0.965) / 0.055),
      width = lerp(0.192, 0.157, waist) - taper * 0.027,
      depth = lerp(0.067, 0.116, smooth((y - 0.78) / 0.13)) - taper * 0.021,
      centre = lerp(0.008, 0.004, waist);
    const side = inner ? 0 : width * spread,
      front =
        j >= end
          ? centre + depth * Math.cos((Math.PI * (j - end)) / (count - end))
          : centre - Math.cos(a) * (depth + (0.116 - depth) * Math.sin(a * 2) ** 2);
    // A soft diagonal pull from each thigh, fading out at the centre.
    const pull = y - 0.806 - side * 0.19,
      crease = Math.sin(pull * 80) * Math.exp(-((pull / 0.047) ** 2)) * spread * Math.max(0, Math.cos(a));
    P.setX(i, y >= saddle ? s * side : s * lerp(x, side, join));
    P.setZ(i, lerp(z, front - 0.005 * crease, join));
    const shade = lerp(C.getX(i), 1 + 0.27 * crease, join);
    C.setXYZ(i, shade, shade, shade);
  }
  const index = g.index.array,
    faces = [],
    onSeam = i => P.getX(i) === 0 && P.getY(i) >= saddle;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2];
    if (!onSeam(a) || !onSeam(b) || !onSeam(c)) faces.push(a, b, c);
  }
  g.setIndex(faces);
  g.computeVertexNormals();
  const N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) if (onSeam(i)) N.setX(i, 0);
  g.normalizeNormals();
  g.translate(0, 0, 0.02);
  // the crotch stays with the hips while the thighs swing, otherwise a gap opens between the legs
  const hip = p => {
    const k = smooth((p.x * s) / 0.075);
    return blend(p.y, lerp(0.69, 0.735, k), lerp(0.775, 0.935, k), 'th' + n, 'pelvis');
  };
  cloth('trousers', g, p => (p.y > 0.6 ? hip(p) : blend(p.y, 0.37, 0.48, 'sh' + n, 'th' + n)));
}
function leg(add, cloth, n, s) {
  const o = { side: s };
  // knee pad: cup and cap stay in front of the knee, halfway between both bones, on a strap below
  for (const g of [
    plate(
      [
        [-0.075, 0.066, 0.073, 0, 0, -36, 36],
        [-0.035, 0.068, 0.076, 0, 0, -58, 58],
        [0.03, 0.065, 0.072, 0, 0, -58, 58],
        [0.07, 0.058, 0.065, 0, 0, -36, 36]
      ],
      { t: 0.016, bevel: 0.01, n: 10, m: 7, sq: 2.3 }
    ),
    plate(
      [
        [-0.045, 0.081, 0.089, 0, 0, -18, 18],
        [-0.01, 0.082, 0.091, 0, 0, -32, 32],
        [0.035, 0.078, 0.086, 0, 0, -20, 20]
      ],
      { t: 0.009, bevel: 0.008, n: 6, m: 5, sq: 2.3 }
    )
  ])
    cloth('hard', g.applyMatrix4(FIT['sh' + n].matrix), () => [
      ['sh' + n, 0.62],
      ['th' + n, 0.38]
    ]);
  add('sh' + n, 'gear', band(-0.055, 0.02, 0.066, 0.076, 0.012, 0, 0.012));
  // the plate over the shin
  add('sh' + n, 'china', plate([[-0.222, 0.071, 0.077, 0, 0.012, -24, 24], [-0.2, 0.072, 0.08, 0, 0.012, -38, 38], [-0.13, 0.072, 0.082, 0, 0.013, -42, 42], [-0.095, 0.071, 0.082, 0, 0.013, -30, 30]], { ...o, t: 0.014, bevel: 0.007, n: 10, m: 7, sq: 2.15, back: true })); // prettier-ignore
  add('sh' + n, 'gear', band(-0.165, 0.018, 0.0715, 0.0805, 0.008, 0, 0.0125));
  boot(add, n, o);
  if (s < 0) {
    // a pouch on the other thigh, on two bands in the colour of the player
    add('th' + n, 'teamCloth', band(-0.1, 0.022, 0.0965, 0.109, 0.0065, -0.002, 0.005), band(-0.185, 0.022, 0.0905, 0.1015, 0.0065, 0, 0));
    add('th' + n, 'vest', plate([[-0.215, 0.09, 0.1, 0, 0, 62, 116], [-0.195, 0.091, 0.101, 0, 0, 56, 122], [-0.085, 0.099, 0.11, 0, 0.003, 56, 122], [-0.07, 0.1, 0.111, 0, 0.003, 62, 116]], { ...o, t: 0.036, bevel: 0.009, n: 8, m: 6 })); // prettier-ignore
    add('th' + n, 'gear', plate([[-0.125, 0.096, 0.106, 0, 0.002, 54, 124], [-0.08, 0.099, 0.11, 0, 0.003, 54, 124]], { ...o, t: 0.041, bevel: 0.004, n: 8, m: 3 })); // prettier-ignore
  }
  if (s > 0) {
    // pistol in a holster on its plate
    add(
      'th' + n,
      'gear',
      plate(
        [
          [-0.25, 0.08, 0.088, 0, -0.004, 62, 118],
          [-0.19, 0.088, 0.096, 0, -0.004, 48, 132],
          [-0.05, 0.092, 0.07, 0, 0.008, 62, 118]
        ],
        { t: 0.011, bevel: 0.006, n: 6, m: 5 }
      ),
      band(-0.205, 0.022, 0.087, 0.098, 0.01, 0, 0),
      band(-0.115, 0.022, 0.094, 0.107, 0.01, -0.002, 0.004)
    );
    add(
      'th' + n,
      'hard',
      box(0.034, 0.145, 0.06, 0.01, 0.119, -0.158, 0, [0.08, 0, 0.05]),
      box(0.026, 0.066, 0.034, 0.008, 0.122, -0.06, 0.026, [0.38, 0, 0.05])
    );
  }
}
/** laced boot on a sole with a heel */
function boot(add, n, o) {
  add(
    'sh' + n,
    'boot',
    loft(
      [
        [-0.43, 0.02, 0.02, 0, 0.006],
        [-0.415, 0.041, 0.05, 0, 0.002],
        [-0.36, 0.044, 0.051, 0, 0.004],
        [-0.29, 0.05, 0.057, 0, 0.007],
        [-0.245, 0.054, 0.061, 0, 0.008],
        [-0.235, 0.046, 0.05, 0, 0.008]
      ],
      { ...o, n: 16, m: 11, fold: wrinkle(-0.37, 0.05, 0.0061, 110) }
    )
  );
  // [z, half width, half height, middle unless it stands on the ground]
  const foot = (keys, m, sq) => loft(keys.map(([z, w, h, y = h - 0.06]) => [-z, w, h, 0, y]), { n: 16, m, sq }).rotateX(-Math.PI / 2); // prettier-ignore
  add('ft' + n, 'boot', foot([[0.082, 0.012, 0.014, -0.03], [0.074, 0.034, 0.038], [0.03, 0.042, 0.056], [-0.03, 0.041, 0.047], [-0.085, 0.046, 0.033], [-0.135, 0.047, 0.027], [-0.168, 0.035, 0.022], [-0.177, 0.01, 0.01, -0.042]], 16, 2.6)); // prettier-ignore
  add('ft' + n, 'sole', foot([[0.087, 0.024, 0.015, -0.062], [0.081, 0.039, 0.0155, -0.0605], [0.02, 0.044, 0.0155, -0.0605], [0.012, 0.041, 0.012, -0.058], [-0.02, 0.043, 0.012, -0.058], [-0.03, 0.046, 0.0155, -0.0605], [-0.12, 0.052, 0.0155, -0.0605], [-0.165, 0.043, 0.014, -0.059], [-0.186, 0.018, 0.011, -0.056]], 16, 3)); // prettier-ignore
  add(
    'ft' + n,
    'lace',
    ...[0, 1, 2, 3].map(i => box(0.05 - i * 0.002, 0.0065, 0.009, 0.0025, 0, 0.038 - i * 0.0128, -0.046 - i * 0.02, [-0.62, 0, 0]))
  );
  add(
    'sh' + n,
    'lace',
    ...[0, 1, 2, 3, 4].map(i => box(0.048, 0.0065, 0.009, 0.0025, 0, -0.39 + i * 0.03, -0.05 - i * 0.0012, [0, 0, i % 2 ? 0.16 : -0.16]))
  );
}

/** the surface of a soldier: colour, roughness and weave come with the geometry; u holds the light around the outline and the flash of a hit */
export function rimMat(o, u) {
  const m = wearMat({ vertexColors: true, ...o }, 0.8, 1),
    f = m.onBeforeCompile,
    put = (s, from, to) => {
      if (!s.includes(from)) console.warn('soldier shader: missing ' + from);
      return s.replace(from, to);
    };
  m.onBeforeCompile = (s, r) => {
    f(s, r);
    s.uniforms.rim = u.rim;
    s.uniforms.fl = u.fl;
    s.uniforms.at = u.at;
    s.uniforms.gone = u.gone;
    s.uniforms.burn = u.burn;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 surf;varying vec3 vSurf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf=surf;');
    let q = s.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nuniform vec3 rim,fl;uniform vec4 at;uniform float gone;uniform vec3 burn;varying vec3 vSurf;'
    );
    q = put(q, 'vOp*wearK.x', 'vOp*mix(18.,84.,max(vSurf.z,0.))');
    q = put(q, 'clamp(roughness+', 'clamp(vSurf.x+');
    // stiff things are rubbed at their edges, which is where the normal turns quickly; the plates show their dark core there and are crazed with fine cracks
    q = put(
      q,
      '#include <color_fragment>',
      `#include <color_fragment>
      {float stiff=step(vSurf.z,.25)*(1.-vSurf.y),turn=length(fwidth(vNormal))/max(length(fwidth(vViewPosition)),1e-5),china=step(vSurf.z,-.5);
       float chip=smoothstep(60.,170.,turn)*smoothstep(.42,.62,n3(vOp*95.)*.6+n3(vOp*240.)*.4)*stiff;
       float soil=n3(vOp*16.)*.6+n3(vOp*48.)*.4,line=smoothstep(.014,.0,abs(n3(vOp*vec3(19.,13.,19.)+n3(vOp*70.)*.35)-.5))*smoothstep(.56,.7,n3(vOp*9.+5.));
       diffuseColor.rgb*=1.-china*(.34*smoothstep(.42,.8,soil)+.30*line);
       diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.20,.205,.21),vec3(.085,.08,.075),china),chip*.85);}`
    );
    q = put(q, '#include <metalnessmap_fragment>', 'float metalnessFactor=vSurf.y;');
    // a little light of its own, so that nobody is a black hole in the shade
    q = put(
      q,
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vColor;totalEmissiveRadiance+=diffuseColor.rgb*.17;{vec3 sp=(viewMatrix*vec4(at.xyz,1.)).xyz+vViewPosition;float e=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),q=pow(e,2.6);totalEmissiveRadiance+=rim*pow(e,3.2)*mix(.5,1.,smoothstep(4.,14.,length(vViewPosition)))+fl*(.45+1.3*q)*mix(1.,.3+2.4*exp(-14.*dot(sp,sp)),at.w);if(gone>0.){float e=n3(vOp*26.)*.7+n3(vOp*75.)*.3-gone*1.05;if(e<0.)discard;totalEmissiveRadiance+=burn*smoothstep(.09,0.,e);}}'
    );
    s.fragmentShader = q;
  };
  m.customProgramCacheKey = () => 'rim';
  return m;
}
