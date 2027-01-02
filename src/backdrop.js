// Everything beyond the map: sky, sea of clouds and the land on the horizon. Colours come from the theme of the map.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BRUSH, PAINT } from './paint.js';
import { NOISE } from './surfaces.js';
import { V, lerp, rng, smooth } from './util.js';

const SKYFRAG = `precision highp float; varying vec3 vD; uniform float time; uniform vec3 sun; uniform float env,planet,stars,puffs; uniform vec3 kH,kM,kZ,kG,kS,kA,kL,kU; ${NOISE}
// each finer layer is turned against the one before, or the grid of the noise shows as squares in the clouds
const mat2 TURN=mat2(1.6,1.2,-1.2,1.6);
float cu(vec2 p,int n){float s=0.,a=.5;for(int i=0;i<n;i++){s+=a*vn(p,512.);p=TURN*p+7.;a*=.5;}return s;}
// round heads, as a cloud has them wherever it grows
float heads(vec2 p){float s=0.,a=.5;for(int i=0;i<3;i++){float v=vn(p,512.)*2.-1.;s+=a*v*v;p=TURN*p+5.;a*=.5;}return s;}
void main(){ vec3 d=normalize(vD);
 float y=d.y,t=max(y,0.); float s=max(dot(d,sun),0.);
 vec3 c=mix(mix(kH,kM,smoothstep(0.,.3,t)),kZ,smoothstep(.15,.95,t));
 c=mix(c,kS,.55*exp(-t*9.)*(0.4+.6*pow(s,2.)));
 if(y<0.) c=mix(c,kG,smoothstep(0.,.45,-y));
 // stars
 if(env<.5&&y>.15){vec3 a=abs(d);vec2 q=(a.x>a.z?d.zy/a.x:d.xy/a.z)*90.;vec2 i=floor(q),f=fract(q)-.5;float r=h21(i+17.);if(r>.93){vec2 o=vec2(h21(i+3.),h21(i+5.))-.5;float b=smoothstep(.09,.0,length(f-o*.7));c+=b*(r-.93)*9.*smoothstep(.25,.9,y)*vec3(.9,.95,1.)*stars;}}
 // ringed giant
 vec3 P=normalize(vec3(-.74,.36,-.57));vec3 R=normalize(cross(vec3(0,1,0),P)),U=cross(P,R);float dz=dot(d,P);
 if(dz>0.&&planet>0.){vec3 c0=c;vec2 q=vec2(dot(d,R),dot(d,U))/dz/.33;float r=length(q);float ca=cos(.42),sa=sin(.42);vec2 k=vec2(q.x*ca+q.y*sa,-q.x*sa+q.y*ca);
  float body=smoothstep(1.,.985,r);vec3 pc=vec3(0.);
  if(r<1.){vec3 n=vec3(q,sqrt(max(0.,1.-r*r)));vec3 L=normalize(vec3(dot(sun,R),dot(sun,U),-dot(sun,P)+.55));float nl=smoothstep(-.12,.9,dot(n,L));
   float b=vn(vec2(k.y*9.+.35*fbm(k*3.,64.),1.),64.)*.6+vn(vec2(k.y*27.+fbm(k*5.,64.),4.),64.)*.4;pc=mix(vec3(.80,.47,.33),vec3(.96,.80,.62),b)*nl*1.1;pc+=vec3(.9,.45,.28)*pow(1.-n.z,3.)*.35*(nl+.15);}
  float haze=smoothstep(-.02,.42,y);float w=body*mix(.42,.94,haze);c=mix(c,pc+c*.22,w);
  vec2 e=vec2(k.x,k.y/.24);float rr=length(e);float ring=smoothstep(1.28,1.32,rr)*smoothstep(2.15,2.05,rr);ring*=.35+.65*vn(vec2(rr*34.,2.),256.);ring*=1.-.8*smoothstep(.03,.0,abs(rr-1.72));
  if(k.y>0.)ring*=1.-body;c=mix(c,vec3(1.,.80,.60)*(.5+.5*haze),ring*.62*mix(.35,1.,haze));c=mix(c0,c,planet); }
 // thin veils high up
 if(y>.01){vec2 u=d.xz/(y+.3);float n=cu(vec2(u.x*.8+u.y*.5,u.y*2.-u.x*1.2)*.9+vec2(time*.004,40.),5);c=mix(c,mix(kM,kU,.55+.3*s*s),smoothstep(.46,.8,n)*smoothstep(.02,.3,y)*.4);}
 // heaps of cloud, cut into slices from their flat foot upwards: so they have sides, a shade below and a bright crown
 if(y>.01&&puffs>0.){vec2 out_=d.xz/max(length(d.xz),1e-3),at=d.xz/(y+.24)*1.15+vec2(time*.006,9.)+sun.xz*9.,to=normalize(sun.xz)*.22;
  float lean=min(length(d.xz)/(y+.24),2.2)*.11,from=.655-.25*puffs,left=1.; vec3 sum=vec3(0.);
  for(int i=0;i<7;i++){ float h=float(i)/6.; vec2 q=at+out_*lean*h;
   float big=cu(q,4),knob=heads(q*2.3+h*.35),n=big-knob*.34-h*h*.15,a=smoothstep(from-.12,from+.03,n)*.62;
   // what stands between here and the sun takes the light away
   float l=1./(1.+exp(-4.6*(-.16+.5*h+(big-cu(q+to,3)*1.07)*3.-(big-from)*1.2-(knob-.16)*1.6)));
   sum+=left*a*mix(kL*.58,kU*.92,l); left*=1.-a; }
  float m=(1.-left),low=smoothstep(.01,.12,y); vec3 cc=sum/max(m,1e-3);
  cc+=kA*pow(s,8.)*left*.9; cc=mix(cc,kH,.6*exp(-y*8.)); c=mix(c,cc,smoothstep(0.,.95,m)*low);}
 // sun
 c+=kA*1.12*pow(s,40.)*.55+kA*pow(s,7.)*.32; if(env<.5)c+=kA*6.5*smoothstep(.99935,.9997,max(dot(d,sun),0.)); else c+=kA*7.*smoothstep(.985,.995,s);
 gl_FragColor=vec4(c,1.); }`;
const SKYVERT = 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}';

const colour = () => ({ value: new THREE.Color() });
/** uniform of the sky shader for each colour of a theme's sky */
const SKY = { kH: 'horizon', kM: 'mid', kZ: 'zenith', kG: 'ground', kS: 'glow', kA: 'halo', kL: 'cloudLo', kU: 'cloudHi' };

/** soft noise over the ground, 0 to 1 */
const noise = (x, z) => {
  const X = Math.floor(x),
    Z = Math.floor(z),
    at = (i, k) => {
      const q = Math.sin((X + i) * 127.1 + (Z + k) * 311.7) * 43758.5453;
      return q - Math.floor(q);
    },
    u = smooth(x - X),
    v = smooth(z - Z);
  return lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), v);
};
/** ridges with gullies between them, -1 to 1: every finer layer shows most on what is high already, as if water had run down there */
const ridges = (x, z) => {
  let sum = 0,
    all = 0,
    a = 1,
    w = 1;
  for (let i = 0, f = 1 / 128; i < 5; i++, f *= 2.13, a *= 0.44) {
    const n = (1 - Math.abs(noise(x * f + i * 19.3, z * f - i * 7.7) * 2 - 1)) ** 1.5;
    sum += n * a * w;
    all += a;
    w = Math.min(1, n * 1.7);
  }
  return (sum / all) * 2.1 - 1;
};
/** a ring of land around the map: `rise(distance 0..1, ridges, soft waves)` is its height above a foot that is hidden below the clouds */
const range = (near, far, rise) => {
  const n = 320,
    rows = 26,
    g = new THREE.PlaneGeometry(1, 1, n, rows),
    p = g.attributes.position,
    // whole multiples of the angle, so that both ends of the ring meet
    waves = (a, k) => Math.sin(a * 5 + k * 3) * 0.4 + Math.sin(a * 11 + k * 7 + 2) * 0.35 + Math.sin(a * 23 - k * 9 + 1) * 0.25;
  g.deleteAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const a = ((i % (n + 1)) / n) * Math.PI * 2,
      b = i % (n + 1) === n ? 0 : a, // both ends of the ring are the same place to the last bit
      k = Math.floor(i / (n + 1)) / rows,
      R = near + (far - near) * k + Math.sin(b * 7) * 14,
      [x, z] = [Math.cos(b) * R, Math.sin(b) * R];
    p.setXYZ(i, x, rise(k, ridges(x, z), waves(b, k)) - 50, z);
  }
  // triangles face up
  const x = g.index;
  for (let i = 0; i < x.count; i += 3) {
    const a = x.getX(i);
    x.setX(i, x.getX(i + 1));
    x.setX(i + 1, a);
  }
  g.computeVertexNormals();
  const N = g.attributes.normal;
  for (let j = 0, m = n + 1; j <= rows; j++) {
    const [a, b] = [j * m, j * m + n],
      v = V(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize();
    for (const i of [a, b]) N.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
};
/** colours the ground by paint(height, how level it is 0..1, x, z) */
const painted = (g, paint) => {
  const p = g.attributes.position,
    N = g.attributes.normal,
    c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.set(paint(p.getY(i), N.getY(i), p.getX(i), p.getZ(i)), i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
};
/** `n` places around the map, each handed to `put` with x, z, a random number generator and its distance */
const around = (n, near, far, seed, put) => {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = ((i + r() * 0.7) / n) * Math.PI * 2,
      R = near + (far - near) * r();
    put(Math.cos(a) * R, Math.sin(a) * R, r, R);
  }
};
/** upright block with its foot below the clouds. face: what its walls are like, see `FACES`, tint: times the colour of the land */
const block = (geos, x, z, w, d, top, face = 0, rgb) => {
  const g = dressed(new THREE.BoxGeometry(w, top + 60, d).translate(x, top / 2 - 30, z), face);
  geos.push(rgb ? tint(g, rgb) : g);
};
/** what a wall of a building in the distance is like, drawn by `LANDFRAG`: nothing, single windows, bands of windows, or all of glass */
const FACES = { plain: 0, holes: 1, bands: 2, glass: 3 };
const dressed = (g, face) => g.setAttribute('face', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(face), 1));
const pyramid = (geos, x, z, w, y, h) => {
  const g = new THREE.ConeGeometry(w * Math.SQRT1_2, h, 4, 1, true, Math.PI / 4).toNonIndexed();
  g.computeVertexNormals();
  geos.push(g.translate(x, y + h / 2, z));
};
/** one mesh from many. Pieces may be tinted, which multiplies the colour the theme gives to the land; the rest stays as it is */
const merged = geos => {
  const list = geos.map(g => (g.deleteAttribute('uv'), g.index ? g.toNonIndexed() : g)),
    some = list.some(g => g.attributes.color);
  for (const g of list) {
    if (some && !g.attributes.color) tint(g, [1, 1, 1]);
    if (!g.attributes.face) dressed(g, 0);
  }
  return mergeGeometries(list);
};
const tint = (g, rgb) => {
  const n = g.attributes.position.count;
  g.setAttribute(
    'color',
    new THREE.BufferAttribute(
      new Float32Array(n * 3).map((_, i) => rgb[i % 3]),
      3
    )
  );
  return g;
};
/** ball with dents: v is a point on the unit sphere before `shape` puts it in its place */
const lump = (n, shape) => {
  const g = new THREE.IcosahedronGeometry(1, n),
    p = g.attributes.position;
  for (let j = 0; j < p.count; j++) p.setXYZ(j, ...shape(V().fromBufferAttribute(p, j)));
  g.computeVertexNormals();
  g.deleteAttribute('uv');
  return g;
};
/** rocks that hang in the air all around, `dress(geos, x, y, z, size, random)` puts something on each */
const floating = dress => {
  const r = rng(21),
    geos = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * 6.28 + r() * 0.2,
      R = 95 + r() * 190,
      s = 6 + r() * 17,
      y = -22 + r() * 40 - s * 0.2,
      cx = Math.cos(a) * R,
      cz = Math.sin(a) * R,
      o = r() * 9;
    geos.push(
      lump(3, v => {
        v.multiplyScalar(1 + Math.sin(v.x * 6 + o) * Math.sin(v.y * 5) * Math.sin(v.z * 6 + o) * 0.28);
        if (v.y > 0.18) v.y = 0.18 + (v.y - 0.18) * 0.12;
        const w = v.y < 0 ? 1 + v.y * 0.55 : 1;
        return [cx + v.x * s * w, y + v.y * s * 1.7, cz + v.z * s * w];
      })
    );
    dress(geos, cx, y, cz, s, r);
  }
  return geos;
};
const ruins = (geos, cx, y, cz, s, r) => {
  const nT = 1 + Math.floor(r() * 4);
  for (let q = 0; q < nT; q++) {
    const h = s * (0.5 + r() * 1.6),
      w = s * (0.06 + r() * 0.12),
      c = new THREE.CylinderGeometry(w * 0.62, w, h, 6).toNonIndexed();
    c.computeVertexNormals();
    geos.push(c.translate(cx + (r() - 0.5) * s, y + s * 0.2 + h / 2, cz + (r() - 0.5) * s));
  }
  if (r() > 0.55) {
    const c = new THREE.TorusGeometry(s * 0.5, s * 0.05, 5, 20, Math.PI * (1 + r()));
    geos.push(c.rotateY(r() * 6).translate(cx, y + s * 0.35, cz));
  }
};
const garden = (geos, cx, y, cz, s, r) => {
  const top = y + s * 0.32,
    // everything on the island faces the map
    turn = Math.atan2(-cx, -cz),
    put = (g, x, h, z, rgb) =>
      geos.push(
        tint(
          g
            .translate(x * s, h * s, z * s)
            .rotateY(turn)
            .translate(cx, top, cz),
          rgb
        )
      ),
    white = [2.1, 2, 1.85],
    red = [1.9, 0.28, 0.3],
    x = 0.3 * (r() < 0.5 ? 1 : -1),
    k = r();
  // tree with a flat, wide crown
  put(new THREE.CylinderGeometry(0.025 * s, 0.05 * s, 0.5 * s, 6), x, 0.2, 0, [0.7, 0.5, 0.45]);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4,
      d = i ? 0.2 + 0.05 * (i % 3) : 0,
      w = (0.24 - 0.02 * i) * s;
    put(
      lump(2, q => {
        q.multiplyScalar(1 + Math.sin(q.x * 7 + i) * Math.sin(q.y * 8) * Math.sin(q.z * 7 + k * 9) * 0.45);
        return [q.x * w, q.y * w * 0.6, q.z * w];
      }),
      x + Math.cos(a) * d,
      0.56 - d * 0.5 + 0.03 * (i % 2),
      Math.sin(a) * d,
      red
    );
  }
  // a gate, and a tower on every other island
  for (const e of [-0.16, 0, 0.16]) put(new THREE.BoxGeometry(0.05 * s, 0.3 * s, 0.07 * s), -x + e, 0.1, 0.1, white);
  put(new THREE.BoxGeometry(0.42 * s, 0.06 * s, 0.09 * s), -x, 0.27, 0.1, white);
  if (k > 0.5) put(new THREE.BoxGeometry(0.1 * s, 0.8 * s, 0.1 * s), -x * 1.5, 0.3, -0.2, white);
  // water that falls over the edge towards the map, down into the clouds
  const h = top + 45,
    w = (0.1 + 0.08 * k) * s,
    fall = new THREE.PlaneGeometry(w, h, 1, 6),
    p = fall.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const d = Math.max(0, h / 2 - p.getY(i)) / h; // rounding may put the top edge a hair above h / 2
    p.setX(i, p.getX(i) * (1 + d * 0.5));
    p.setZ(i, Math.sqrt(d) * s * 0.12);
  }
  put(fall.translate(0, -h / 2, 0), x * 0.2, -0.06, 0.9, [2.2, 2.5, 2.8]);
};
/** a city: slabs, towers that step back, and a few of glass, the taller the further away. Every roof has something on it */
const towers = () => {
  const geos = [],
    { holes, bands, glass } = FACES;
  around(104, 92, 340, 5, (x, z, r, R) => {
    const w = 13 + r() * 15,
      d = 13 + r() * 15,
      top = 2 + (R / 5) * (0.3 + r() * r() * 1.25),
      face = r() < 0.24 ? glass : r() < 0.45 ? bands : holes,
      k = 0.78 + r() * 0.42,
      warm = (r() - 0.5) * 0.16,
      rgb = face === glass ? [k * 0.72, k * 0.84, k * 0.96] : [k * (1 + warm), k, k * (1 - warm)],
      roof = rgb.map(v => v * 0.8);
    block(geos, x, z, w, d, top, face, rgb);
    let [a, b, y] = [w, d, top];
    for (let n = r() < 0.6 ? 1 + Math.floor(r() * 2) : 0; n > 0; n--) {
      a *= 0.6 + r() * 0.2;
      b *= 0.6 + r() * 0.2;
      block(geos, x, z, a, b, (y += 6 + r() * 16), face, rgb);
    }
    // the edge of the roof, the house of the lift, and a cooler or two
    block(geos, x, z, a + 0.7, b + 0.7, y + 0.5, 0, roof);
    block(geos, x + a * 0.15, z - b * 0.1, a * 0.34, b * 0.3, y + 3.6, 0, roof);
    for (let n = Math.floor(r() * 3); n > 0; n--) block(geos, x + (r() - 0.5) * a * 0.7, z + (r() - 0.5) * b * 0.7, 2.2, 2.8, y + 2, 0, roof);
    if (r() < 0.22) {
      block(geos, x + a * 0.15, z - b * 0.1, 1.1, 1.1, y + 12, 0, roof);
      block(geos, x + a * 0.15, z - b * 0.1, 0.4, 0.4, y + 22, 0, roof);
    }
  });
  return geos;
};
/** ship-to-shore crane: four legs, a long boom over the quay and a container on the hook. Its foot is far below the clouds */
const crane = (geos, x, z, turn, s) => {
  const orange = [3.1, 1.05, 0.3],
    put = (w, h, d, u, y, v, rgb = orange, rx = 0) =>
      geos.push(
        tint(
          new THREE.BoxGeometry(w * s, h * s, d * s)
            .rotateX(rx)
            .translate(u * s, y * s, v * s)
            .rotateY(turn)
            .translate(x, 0, z),
          rgb
        )
      );
  for (const u of [-7, 7]) {
    for (const v of [-7, 7]) put(1.6, 74, 1.6, u, -3, v);
    put(1.2, 1.6, 15, u, 18, 0);
    put(1, 1, 15, u, 30, 0);
    put(1, 1, 18.6, u, 24, 0, orange, 0.7);
    put(1.1, 15, 1.1, u * 0.45, 41, 2);
    // the boom and the stays that hold it
    put(1.3, 2.2, 66, u * 0.45, 34.5, 14);
    put(0.5, 0.5, 31, u * 0.45, 41.8, 16.5, orange, 0.46);
    put(0.5, 0.5, 22, u * 0.45, 41.6, -8, orange, -0.62);
  }
  for (const v of [-7, 7]) put(15, 1.6, 1.4, 0, 33, v);
  put(8, 1, 1, 0, 48.4, 2);
  for (const v of [-18, 0, 18, 30, 46]) put(7, 0.8, 0.8, 0, 35.2, v);
  put(6, 4, 7, 0, 38, -9, [2.2, 2.2, 2.2]);
  for (const u of [-1.6, 1.6]) put(0.22, 11, 0.22, u, 28.6, 33, [0.5, 0.5, 0.5]);
  put(3, 3, 8, 0, 21.6, 33, [0.3, 1.1, 2.1]);
};
export const LANDS = {
  /** rocks that float above the clouds, with ruins on them */
  islands: () => merged(floating(ruins)),
  /** the same rocks with red trees, white gates and waterfalls */
  gardens: () => merged(floating(garden)),
  /** ridges of rock: bare and dark where they are steep, lighter where something could settle */
  mountains: () =>
    painted(
      range(130, 430, (k, b) => Math.sin(Math.min(1, k * 1.25) * 1.57) * (70 + b * 62)),
      (y, level, x, z) => {
        const v = lerp(0.72, 1.12, smooth((level - 0.5) / 0.4)) * (0.92 + 0.16 * noise(x / 21, z / 21));
        return [v, v, v * 1.02];
      }
    ),
  /** woods at the foot, then rock, and snow on sharp ridges */
  alps: () =>
    painted(
      range(150, 440, (k, b) => 30 + Math.sin(Math.min(1, k * 1.2) * 1.57) * (70 + b * 68)),
      (y, level, x, z) => {
        const at = y + (noise(x / 17, z / 17) - 0.5) * 22;
        return at > 46 + (1 - level) * 40 ? [2.5, 2.65, 2.85] : at > 22 ? [1.15, 1.12, 1.15] : [0.42, 0.72, 0.36];
      }
    ),
  /** dunes with flat-topped rocks */
  mesas() {
    const geos = [range(110, 420, (k, _, b) => 30 + k * 12 + b * 9)];
    around(34, 130, 340, 12, (x, z, r, R) => {
      const w = 12 + r() * 26,
        put = (r0, r1, y0, y1) => {
          const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, 26, 5),
            p = g.attributes.position;
          // the wall is worn differently all the way round
          for (let i = 0; i < p.count; i++) {
            const a = Math.atan2(p.getX(i), p.getZ(i)),
              f = 1 + Math.sin(a * 3 + x) * 0.17 + Math.sin(a * 7 - z) * 0.06 + (noise(p.getY(i) * 0.3 + x, 2) - 0.5) * 0.12;
            p.setX(i, p.getX(i) * f);
            p.setZ(i, p.getZ(i) * f);
          }
          const n = g.toNonIndexed();
          n.computeVertexNormals();
          geos.push(n.translate(x, (y0 + y1) / 2, z));
        },
        top = 12 + (R / 8) * (0.5 + r());
      put(w * 1.5, w, -30, top * 0.45);
      put(w * 0.92, w * 0.8, top * 0.45, top);
    });
    return merged(geos);
  },
  /** towers, the taller the further away */
  city: () => merged(towers()),
  /** the city behind a quay with container cranes */
  harbour() {
    const geos = towers();
    for (const [x, z, turn, s] of [
      [92, 46, 2.5, 1.15],
      [112, 2, 2.2, 1],
      [-92, -46, -0.64, 1.15],
      [-70, 88, 0.5, 1]
    ])
      crane(geos, x, z, turn, s);
    return merged(geos);
  },
  /** an old town: plastered houses under steep tiled roofs with chimneys, and a few bell towers */
  town() {
    const geos = [],
      tile = [0.92, 0.52, 0.42],
      roofed = (x, z, w, y, h, rgb) => {
        pyramid(geos, x, z, w, y, h);
        tint(geos.at(-1), rgb);
      };
    around(150, 78, 270, 9, (x, z, r) => {
      const w = 11 + r() * 9,
        top = 3 + r() * 10,
        k = 0.86 + r() * 0.34,
        h = 4.5 + r() * 3.5,
        slate = r() < 0.3;
      block(geos, x, z, w, w, top, FACES.holes, [k * 1.05, k, k * 0.9]);
      roofed(x, z, w * 1.1, top, h, slate ? [0.5, 0.53, 0.6] : tile.map(v => v * (0.8 + r() * 0.4)));
      block(geos, x + w * 0.24, z + w * 0.1, 1.3, 1.3, top + h * 0.75, 0, [0.7, 0.55, 0.48]);
    });
    around(9, 85, 190, 4, (x, z, r) => {
      const h = 34 + r() * 16;
      block(geos, x, z, 6, 6, h, 0, [1.05, 1, 0.92]);
      for (const y of [h - 7, h - 17]) block(geos, x, z, 6.9, 6.9, y, 0, [0.9, 0.86, 0.8]);
      block(geos, x, z, 6.9, 6.9, h + 0.6, 0, [0.9, 0.86, 0.8]);
      roofed(x, z, 6.8, h + 0.6, 12, [0.42, 0.62, 0.56]);
      block(geos, x, z, 0.3, 0.3, h + 15.5, 0, [0.6, 0.6, 0.6]);
    });
    return merged(geos);
  }
};
/** the land gets what one would see from far away: windows with their sills, rows of floors, grain in rock. `dusk`: how many of them have a light on */
const LANDFRAG = `
float seen=length(fwidth(vAt)),side=step(abs(vUp),.5)*step(.5,vFace),pane=0.,lamp=0.;
if(side>.5){
  float u=abs(vFacing.x)>abs(vFacing.z)?vAt.z:vAt.x,glass=step(2.5,vFace),band=step(1.5,vFace)*(1.-glass);
  vec2 size=mix(mix(vec2(3.1,3.5),vec2(6.2,3.7),band),vec2(2.3,3.6),glass),q=vec2(u,vAt.y)/size,i=floor(q),f=abs(fract(q)-.5),w=fwidth(q)*.75+.001,
  open=mix(mix(vec2(.24,.29),vec2(.47,.25),band),vec2(.455,.43),glass);
  pane=(1.-smoothstep(open.x-w.x,open.x+w.x,f.x))*(1.-smoothstep(open.y-w.y,open.y+w.y,f.y));
  // too small to tell apart: their share of the wall
  pane=mix(pane,4.*open.x*open.y,smoothstep(.45,1.1,max(w.x,w.y)));
  float one=h21(i+floor(vAt.xz*vec2(abs(vFacing.x),abs(vFacing.z))*.1)*7.);
  lamp=step(1.-.34*dusk,one)*pane*step(.05,dusk);
  vec3 dark=mix(diffuseColor.rgb*.34,vec3(.10,.125,.15),.55);
  diffuseColor.rgb=mix(diffuseColor.rgb*(.94+.06*h21(i.yy)),dark*(.75+.5*one),pane*.82);
}else if(vFace<.5){
  // layers of stone that lie a little aslant, and gullies down the slope
  float y=vAt.y+fbm(vAt.xz*.02,256.)*16.,rock=vn(vec2(y*.42,3.),256.)*.45+vn(vec2(y*1.5,9.),256.)*.11+fbm(vec2(vAt.x-vAt.z,vAt.x+vAt.z)*.11,256.)*.35;
  diffuseColor.rgb*=.56+.88*mix(rock,.5,clamp(smoothstep(2.,7.,seen)+.7*smoothstep(.45,.85,abs(vUp)),0.,1.));
}`;

export class Backdrop {
  /** time and sun are shared with the rest of the world */
  constructor(scene, time, sun) {
    this.time = time;
    this.sun = { value: sun };
    this.dusk = { value: 0 }; // 1 when it is dark enough for lights in the windows
    this.skyU = { time, sun: this.sun, planet: { value: 1 }, stars: { value: 1 }, puffs: { value: 0 } };
    for (const k in SKY) this.skyU[k] = colour();
    this.seaU = { time, sun: this.sun, lo: colour(), hi: colour(), hz: colour(), glow: colour() };
    this.addSky(scene);
    this.addSea(scene);
    this.addLand(scene);
  }
  /** the land with and without colours of its own, which are two shaders, see stock.js */
  samples() {
    return [true, false].map(vertexColors => Object.assign(this.landMat(), { vertexColors }));
  }
  apply(T) {
    const K = T.sky,
      set = (u, c) => u.value.setRGB(...c);
    for (const [k, name] of Object.entries(SKY)) set(this.skyU[k], K[name]);
    this.skyU.planet.value = K.planet;
    this.skyU.stars.value = K.stars;
    this.skyU.puffs.value = K.puffs;
    set(this.seaU.lo, T.sea.lo);
    set(this.seaU.hi, T.sea.hi);
    // the far sea fades into the lowest strip of the sky, without a line between them
    this.seaU.hz.value.setRGB(...K.horizon).lerp(new THREE.Color(...K.glow), 0.25);
    set(this.seaU.glow, K.halo);
    this.far.material.color.setRGB(...T.far);
    this.dusk.value = T.dusk;
    this.far.visible = !!T.land;
    if (!T.land) return;
    const g = (this.far.geometry = this.lands[T.land] ||= LANDS[T.land]()),
      m = this.far.material,
      tinted = !!g.attributes.color;
    if (m.vertexColors !== tinted) m.needsUpdate = true;
    m.vertexColors = tinted;
  }
  /** the visible sky, and a scene with only the sky in it for reflections */
  addSky(scene) {
    const geo = new THREE.SphereGeometry(1, 48, 32),
      sky = (env, vertexShader, o) =>
        new THREE.Mesh(
          geo,
          new THREE.ShaderMaterial({
            uniforms: { ...this.skyU, env: { value: env } },
            vertexShader,
            fragmentShader: SKYFRAG,
            side: THREE.BackSide,
            ...o
          })
        ),
      m = sky(0, SKYVERT, { depthWrite: false, fog: false });
    m.frustumCulled = false;
    m.renderOrder = 10; // after everything solid, so that only the visible part of this costly shader is worked out
    scene.add(m);
    this.env = new THREE.Scene();
    this.env.add(sky(1, 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position*50.,1.);}'));
  }
  addSea(scene) {
    const g = new THREE.RingGeometry(1, 900, 96, 40);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.ShaderMaterial({
      uniforms: this.seaU,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vP;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}',
      fragmentShader: `precision highp float;varying vec3 vP;uniform float time;uniform vec3 sun,lo,hi,hz,glow;${NOISE}
      float H(vec2 p){return fbm(p*.013+vec2(time*.003,0.)+fbm(p*.006,512.)*.8,512.);}
      void main(){vec2 p=vP.xz;float n=H(p);float n2=H(p+normalize(sun.xz)*9.);float l=clamp((n-n2)*4.5+.5,0.,1.);vec3 v=normalize(vP-cameraPosition);float s=pow(max(dot(v,sun),0.),3.);
      vec3 c=mix(lo,hi,l);c=mix(c,hi*1.25,s*.5);float d=length(vP-cameraPosition);c=mix(c,hz+glow*.35*s,smoothstep(60.,520.,d));
      float a=smoothstep(.28,.5,n)*.95;a=mix(a,1.,smoothstep(90.,300.,d));gl_FragColor=vec4(c,a);}`
    });
    for (const [y, o] of [
      [-46, 0],
      [-34, 1]
    ]) {
      const c = new THREE.Mesh(g, m);
      c.position.y = y;
      c.rotation.y = o;
      c.renderOrder = -5 + o;
      c.frustumCulled = false;
      scene.add(c);
    }
  }
  landMat() {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.8 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, PAINT, { dusk: this.dusk });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float face;varying float vFace,vUp;varying vec3 vAt,vFacing;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace=face;vAt=position;vFacing=normal;vUp=normal.y;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float dusk;varying float vFace,vUp;varying vec3 vAt,vFacing;${NOISE}${BRUSH}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>\n${LANDFRAG}\ndiffuseColor.rgb*=mix(vec3(1.),stroke(brush(abs(vFacing.x)>.7?vAt.zy:abs(vFacing.y)>.7?vAt.xz:vAt.xy,120.).r),.6);`
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.22,pane);')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(1.,.72,.42)*lamp*.9*dusk;');
    };
    m.customProgramCacheKey = () => 'land';
    return m;
  }
  /** the land on the horizon, built when a map first asks for it */
  addLand(scene) {
    this.far = new THREE.Mesh(new THREE.BufferGeometry(), this.landMat());
    this.lands = {};
    scene.add(this.far);
  }
}
