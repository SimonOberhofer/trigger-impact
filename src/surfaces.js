// Procedural surface textures and the level material. A map picks a texture per material slot through theme.tex.
import * as THREE from 'three';
import { MATS, LIGHTS, MATERIALS, isClear } from './theme.js';
import { SPACE } from './space.js';
import { BAND, SORTS } from './flora.js';
import { BRUSH, DABS, PAINT } from './paint.js';

export const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p,float per){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 float a=h21(mod(i,per)),b=h21(mod(i+vec2(1,0),per)),c=h21(mod(i+vec2(0,1),per)),d=h21(mod(i+vec2(1,1),per));return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
float fbm(vec2 p,float per){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*vn(p,per);p*=2.;per*=2.;a*=.5;}return s;}`;

/**
 * The `kind` of every entry in MATERIALS is a branch in here. Every texture tiles once per 4 metres, so noise has to repeat after as many cells as fit
 * on it: vn and fbm for as many both ways, vn2 and fbm2 for another number along x and y. Otherwise a line runs through every map at each tile.
 */
const TEXFRAG = `precision highp float; varying vec2 vUv; uniform int kind; uniform int outp; uniform float strength; ${NOISE}
vec2 brick(vec2 uv,vec2 n,out vec2 id){vec2 p=uv*n;float r=floor(p.y);p.x+=mod(r,2.)*.5+floor(h21(vec2(r,7.))*2.)*.25;id=vec2(mod(floor(p.x),n.x),r);return fract(p);}
float vn2(vec2 p,vec2 per){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(mod(i,per)),h21(mod(i+vec2(1,0),per)),f.x),mix(h21(mod(i+vec2(0,1),per)),h21(mod(i+vec2(1,1),per)),f.x),f.y);}
/** a joint between two slabs, w metres wide: the edges beside it are rounded, so a stone reads from afar */
float gap(vec2 f,vec2 sz,float w){vec2 d=min(f,1.-f)*sz;float m=min(d.x,d.y);return smoothstep(w*.25,w*.5,m)*.62+smoothstep(w*.4,w*3.4,m)*.38;}
float line(vec2 f,vec2 sz,float w){vec2 d=min(f,1.-f)*sz;return smoothstep(w*.25,w*.6,min(d.x,d.y));}
/** height, tone, roughness, second colour. Large calm areas and a few big shapes, what a brush would paint: no grain, cracks, pits, stains or scratches.
 *  The strokes on top come from paint.js. Heights: a step of .1 within a few pixels is a steep edge */
vec4 S(vec2 uv){
 uv=fract(uv);float l=fbm(uv*3.+9.,3.),soft=vn(uv*4.+5.,4.);
 if(kind==0){vec2 id;vec2 f=brick(uv,vec2(2.,4.),id);float e=gap(f,vec2(2.,1.),.03),t=h21(id+3.);return vec4(e*.16,.86+.16*(t-.5)-.34*(1.-line(f,vec2(2.,1.),.03)),.86,t*.8);}
 if(kind==1){vec2 p=uv*2.;vec2 id=mod(floor(p),2.);vec2 f=fract(p);float t=h21(id+11.);vec2 q2=abs(f-.5);float inl=smoothstep(.009,.005,abs(max(q2.x,q2.y)-.4));return vec4(gap(f,vec2(2.),.02)*.10-inl*.03,.87+.10*(t-.5)-.28*(1.-line(f,vec2(2.),.02))-.13*inl,.66,t*.7);}
 if(kind==2){vec2 p=uv*vec2(2.,4.);vec2 f=fract(p);vec2 id=mod(floor(p),vec2(2.,4.));vec2 rv=abs(f-.5);float rivet=smoothstep(.034,.022,length((rv-vec2(.46,.41))*vec2(2.,1.))),t=h21(id);
  return vec4(gap(f,vec2(2.,1.),.02)*.12+rivet*.12,.86+.12*(t-.5)-.30*(1.-line(f,vec2(2.,1.),.02))+.06*rivet,.45,smoothstep(.35,.65,soft)*.6);}
 if(kind==3)return vec4(soft*.02,.87+.06*(l-.5),.55,l);
 if(kind==4){ // rock: blunt pyramids that grow into each other, so it is made of large flat facets with one tone each
  vec2 per=vec2(4.,3.),q=uv*per;float top=-9.,tone=.5;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 c=floor(q)+vec2(i,j),w=mod(c,per);float a=h21(w+17.)*3.14,r=h21(w+29.);vec2 d=q-c-.1-.8*vec2(h21(w+3.),h21(w+41.));d=vec2(d.x*cos(a)+d.y*sin(a),d.y*cos(a)-d.x*sin(a));
   float x=abs(d.x)*(.7+.5*r),y=abs(d.y)*(1.2-.5*r),h=r*.55-max(x,y);if(h>top){top=h;tone=h21(w+vec2(53.+(x>y?sign(d.x):0.),x>y?0.:2.*sign(d.y)));}}
  return vec4(.6+top*.9,.88+.16*(tone-.5),.95,smoothstep(.25,.75,tone*.5+l*.5));}
 if(kind==20){ // bark: long plates with furrows between them
  vec2 per=vec2(12.,2.),q=uv*per+(vec2(vn(uv*12.,12.),vn(uv*12.+5.,12.))-.5)*.55;float a=9.,b=9.,t=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 c=floor(q)+vec2(i,j),w=mod(c,per);float r=length(c+.1+.8*vec2(h21(w+3.),h21(w+17.))-q);if(r<a){b=a;a=r;t=h21(w+29.);}else b=min(b,r);}
  float e=smoothstep(0.,.3,b-a);return vec4(e*.4+t*.1,.62+.22*e+.16*t,.95,t*.7);}
 if(kind==6){vec2 p=uv*vec2(1.,2.);vec2 f=fract(p);float hole=smoothstep(.046,.034,length(abs(f-.5)*vec2(4.,2.)-vec2(1.35,.62)));return vec4(gap(f,vec2(4.,2.),.02)*.10-hole*.2,.87+.08*(h21(floor(p))-.5)+.08*(l-.5)-.26*(1.-line(f,vec2(4.,2.),.02))-.34*hole,.82,smoothstep(.3,.7,l)*.7);}
 if(kind==7){float r=smoothstep(.28,.62,abs(fract(uv.x*16.)-.5)*2.),fr=smoothstep(.0,.008,min(uv.y,1.-uv.y));return vec4(r*.50*fr,.84+.08*r-.22*(1.-fr),.45,smoothstep(.3,.7,soft)*.25);}
 if(kind==8)return vec4(soft*.03,.86+.10*(smoothstep(.44,.56,l)-.5),.9,smoothstep(.35,.65,l)*.8);
 if(kind==9){vec2 f=fract(uv*2.),q=uv*20.,c=floor(q),r=fract(q)-.5;float o=mod(c.x+c.y,2.)<.5?1.:-1.;vec2 k=vec2(r.x+o*r.y,r.x-o*r.y)*.7071;float st=smoothstep(1.,.8,length(k/vec2(.36,.11)));return vec4(gap(f,vec2(2.),.02)*.10+st*.12,.83+.10*st-.28*(1.-line(f,vec2(2.),.02)),.5,smoothstep(.35,.65,l)*.6);}
 if(kind==10){float b=vn(uv*11.,11.)*.6+vn(uv*26.+3.,26.)*.4;return vec4(b*.45,.84+.3*(smoothstep(.3,.7,b)-.5),.95,smoothstep(.35,.65,l));}
 if(kind==11){vec2 p=uv*vec2(1.,12.);float r=floor(p.y);p.x+=h21(vec2(r,3.));vec2 f=fract(p);float t=h21(vec2(r,9.)),g=vn2(vec2(uv.x*3.,uv.y*60.+t*20.),vec2(3.,60.)),streak=smoothstep(.60,.72,g);return vec4(gap(f,vec2(4.,.333),.014)*.13-streak*.015,.84+.24*(t-.5)-.12*streak-.40*(1.-line(f,vec2(4.,.333),.014)),.78,t*.7+.2*streak);}
 if(kind==12){float d=max(vn(uv*26.,26.),vn(uv*15.+5.,15.));return vec4(d*.9,.56+.55*smoothstep(.35,.85,d),.85,smoothstep(.3,.7,soft*.5+l*.5));}
 if(kind==14){float d=vn2(uv*vec2(3.,6.)+soft,vec2(3.,6.));return vec4(d*.5,.94+.08*(d-.5),.85,smoothstep(.45,.75,l));}
 if(kind==15){return vec4(fbm(uv*10.,10.)*.5,.85,.06,l);}
 if(kind==16){vec2 f=fract(uv*vec2(2.,1.)),q=min(f,1.-f)*vec2(2.,4.);float win=smoothstep(.16,.19,q.x)*smoothstep(.55,.60,q.y);return vec4(.5-win*.2,mix(.87,.16,win),mix(.8,.08,win),win);}
 if(kind==17){vec2 id;vec2 f=brick(uv,vec2(4.,6.),id);float t=h21(id+5.);return vec4(gap(f,vec2(1.,.667),.026)*.14,.85+.18*(t-.5)-.32*(1.-line(f,vec2(1.,.667),.026)),.86,t*.8);}
 if(kind==19){vec2 id;vec2 f=brick(uv,vec2(2.),id);float t=h21(id+2.),ve=smoothstep(.05,.0,abs(fbm(uv*2.+t*3.,2.)-.5))*.35;return vec4(gap(f,vec2(2.),.016)*.07,.90+.08*(t-.5)-.24*(1.-line(f,vec2(2.),.016))-.05*ve,.34,ve);}
 if(kind==21){float y=uv.y*20.,f=fract(y),t=h21(vec2(floor(y),4.));return vec4((1.-f)*.30,.90+.08*(t-.5)-.32*smoothstep(.10,.0,f),.72,t*.4);}
 if(kind==22){vec2 id;vec2 f=brick(uv,vec2(10.,12.),id);float t=h21(id+7.),q=smoothstep(.0,.05,min(f.x,1.-f.x));return vec4((1.-f.y)*.34*q+t*.10,.80+.28*(t-.5)-.34*smoothstep(.14,.0,f.y)-.20*(1.-q),.85,t*.8);}
 if(kind==23){vec2 q=uv+(soft-.5)*.06;float a=1.-abs(vn(q*9.,9.)*2.-1.);return vec4(l*.5,.72+.25*pow(a,6.),.06,pow(a,6.)*.8);}
 if(kind==24){vec2 id;vec2 f=brick(uv,vec2(2.),id);float t=h21(id+2.);vec2 q=(.5-abs(f-.5))*2.;float bolt=smoothstep(.034,.022,length(q-.13));return vec4(gap(f,vec2(2.),.02)*.10+bolt*.08,.87+.10*(t-.5)-.30*(1.-line(f,vec2(2.),.02))-.10*bolt,.5,t*.5);}
 if(kind==25){vec2 p=uv*vec2(48.,8.);float r=floor(p.y),y=fract(p.y);float i=mod(floor(p.x),48.),f=fract(p.x),t=h21(vec2(i,r)),c=h21(vec2(i,r+40.)),tall=.62+.24*h21(vec2(floor(i/3.),r+60.))+.05*c;
  float in_=step(y,tall),back=sqrt(max(0.,1.-pow(2.*f-1.,2.)));return vec4(in_*(.25+.6*back),in_*(.45+.5*t)*(.5+.5*smoothstep(0.,.55,back))+.05,mix(.95,.6,in_),c);}
 if(kind==26){float a=vn2(vec2(uv.x*5.,uv.y*52.+soft*3.),vec2(5.,52.));return vec4(a*.6,.66+.4*(a-.3),.95,smoothstep(.3,.7,a));}
 // one smooth coat: plaster, paint, sheet metal, cloth
 float dull=kind==5?.38:.85;return vec4(soft*.012,.90+.06*(smoothstep(.42,.58,l)-.5),dull,smoothstep(.35,.65,l)*.6);
}
/** a slow noise for where puddles lie (r, g: the same twice, a little apart) and for how colours change over many metres (a) */
float slow(vec2 uv){return clamp((fbm(uv*8.,8.)-.49)*1.9+.5,0.,1.);}
${DABS}
void main(){
 if(outp==3){float e=1./1024.;vec2 s=dab(vUv);float hx=dab(fract(vUv+vec2(e,0.))).y-s.y,hy=dab(fract(vUv+vec2(0.,e))).y-s.y;gl_FragColor=vec4(s,clamp(vec2(hx,hy)*1.6+.5,0.,1.));return;}
 if(outp==2){gl_FragColor=vec4(slow(vUv+.13),slow(vUv.yx+.57),0.,slow(vUv));return;}
 vec4 s=S(vUv);if(outp==1){float e=1./1024.;float hx=S(vUv+vec2(e,0)).x-s.x,hy=S(vUv+vec2(0,e)).x-s.x;vec3 n=normalize(vec3(-hx*strength*22.,-hy*strength*22.,1.));gl_FragColor=vec4(n*.5+.5,1.);return;}
 gl_FragColor=vec4(clamp(s.y,0.,1.),clamp(s.z,0.,1.),clamp(s.w,0.,1.),1.);}`;

/** what the shade gets of the baked light (2.1 would be all of it): less than in nature, so that sun and shade stay apart on every map */
const FILL = '2.25',
  /** the baked light of a corner; blue sky makes blue shade, but the eye takes half of that away again */
  SHADE = `vec3 shade(vec3 q){q*=q*${FILL};return mix(vec3(dot(q,vec3(.3,.59,.11))),q,.72);}`;

/** Slots with rounded shapes. They blend three projections, because flat texture coordinates smear where a surface curves. */
const ROUND = new Set(['rock', 'leaf']);

/**
 * What lies between the eye and a surface. `air` holds the haze per metre, how fast it thins out with height and the strength of the shafts
 * of sunlight, which are looked up in the shadow map in a few steps along the way.
 */
const AIR = `
uniform vec3 airCol,sunHaze,sunV; uniform vec4 air; uniform mat4 sunM;
vec3 through(vec3 c,vec3 p){
 vec3 ray=p-cameraPosition; float len=length(ray); ray/=len;
 float s=max(dot(ray,sunV),0.), low=exp(-max(0.,.5*(p.y+cameraPosition.y))*air.y);
 c=mix(c,mix(airCol,sunHaze,.75*s*s*s*s),1.-exp(-len*air.x*low-len*len*fogDensity*fogDensity));
 #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
 if(air.z>0.){
  float far=min(len,24.),o=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),n=0.;
  for(int i=0;i<10;i++){vec4 q=sunM*vec4(cameraPosition+ray*far*(float(i)+o)*.1,1.); n+=textureLod(directionalShadowMap[0],q.xyz,0.);}
  c+=sunHaze*air.z*n*.1*far*(.35+.65*s*s);
 }
 #endif
 return c;}`;

/**
 * Blades and leaves are drawn many at a time (flora.js): `root`, `up` and `gi` say where one grows, `luck` holds turn, size, shade and lean.
 * vTip: shade from root to tip, and the shade of its own. `stay`: 1 for a plant that is there, less for one that is about to go because of the
 * distance, 0 when it may be left out; it depends on where the plant is and on nothing else, so none of them ever pops up.
 */
const fade = sort => `smoothstep(${SORTS[sort].fade[1].toFixed(1)}*sown.w,${SORTS[sort].fade[0].toFixed(1)}*sown.w,away)`;
const plant = (shape, normal) => v =>
  v
    .replace(
      '#include <common>',
      '#include <common>\nattribute vec3 root,up; attribute vec4 luck; attribute float rank; uniform float time; uniform vec4 sown; varying vec2 vTip;'
    )
    .replace('#include <uv_vertex>', 'vMapUv=root.xz*.25;')
    .replace('#include <beginnormal_vertex>', `vec3 objectNormal=${normal};`)
    .replace(
      '#include <begin_vertex>',
      `vGi=shade(gi); vWp=root; vWn=up; float turn=luck.x*6.2832,cs=cos(turn),sn=sin(turn),gust=sin(time*1.3+root.x*.35+root.z*.22)*.6+sin(time*2.9+root.x*1.1+luck.w*6.)*.4;
      vTip=vec2(1.,.82+.36*luck.z); float away=distance(root,cameraPosition),sparse=1.+max(0.,away-sown.y)*sown.z,grown=sqrt(sparse),stay=step(rank,sown.x)*clamp((1.+${BAND}-rank/sown.x*sparse)/${BAND},0.,1.); vec3 transformed; ${shape}`
    );
const PLANT = {
  // a tuft: thin blades that bend over with their height. Far away the ground alone will do
  blades: plant(
    `vec3 q=position*vec3(1.,.55+.75*luck.y,1.); q.xz=mat2(cs,sn,-sn,cs)*q.xz; float k=position.y*5.; q.xz*=grown; q.xz+=(vec2(gust*.035)+(luck.wz-.5)*.10)*k*k;
     transformed=root+q*stay*${fade('blades')}; vTip.x=.62+.75*min(k,1.);`,
    'up'
  ),
  // a sprig that sits on the crown at an angle and trembles
  leaves: plant(
    `vec3 t=normalize(abs(up.y)>.9?vec3(1.,0.,0.):vec3(up.z,0.,-up.x)),b=cross(up,t),q=position*(.65+.7*luck.y)*grown*stay;
     vec3 side=t*cs+b*sn,ahead=normalize(cross(side,up)*(1.-.5*luck.w)+up*(.25+.75*luck.w)),face=cross(ahead,side);
     transformed=root+side*q.x+ahead*(q.y+gust*.02*position.y*4.*stay)+face*q.z; vTip.x=.78+.34*uv.y;`,
    'normalize(up+vec3(0.,.25,0.)+(luck.zxy-.5)*1.1)'
  ),
  fallen: plant(
    `vec3 t=normalize(abs(up.y)>.9?vec3(1.,0.,0.):vec3(up.z,0.,-up.x)),b=cross(up,t),q=position*(.6+luck.y)*stay*${fade('fallen')};
     transformed=root+t*(q.x*cs-q.z*sn)+b*(q.x*sn+q.z*cs)+up*q.y;`,
    'up'
  )
};
/** water: two layers of ripples that drift apart, clear where it is shallow, foam where it meets a wall or a bank */
const WATER = f =>
  f
    .replace(
      'float dirt=',
      `float bank=near(vWp),lap=vn(vWp.xz*2.6+vec2(time*.35,-time*.2),512.)*.6+vn(vWp.xz*7.-time*.5,512.)*.4;
       float foam=smoothstep(.30,.02,bank+(lap-.5)*.34+.05*sin(time*1.1+vWp.x+vWp.z))*step(.5,vWn.y);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.68,.7),foam*.75); diffuseColor.a=mix(mix(diffuseColor.a*.62,diffuseColor.a,smoothstep(.05,.5,bank)),.92,foam); float dirt=`
    )
    .replace('clamp(tx.g,.06,1.)', 'mix(.07,.8,foam)')
    .replace(
      '#include <normal_fragment_maps>',
      `vec2 ra=texture2D(normalMap,vWp.xz*.21+vec2(time*.021,time*.013)).xy+texture2D(normalMap,vWp.zx*.13-vec2(time*.017,-time*.011)).xy-1.;
       if(vWn.y>.5)normal=normalize((viewMatrix*vec4(ra.x*1.15,1.,ra.y*1.15,0.)).xyz);`
    )
    .replace(
      '#include <opaque_fragment>',
      `float glance=1.-max(0.,dot(normal,normalize(vViewPosition))); diffuseColor.a=mix(diffuseColor.a,1.,glance*glance*glance*glance*.8);\n#include <opaque_fragment>`
    );

/**
 * Puddles where rain would stay: on level ground without a roof, in the hollows, with a damp edge around them. The joints fill first.
 * pool: how much of a pixel is under water
 */
const POOLS = `if(pools.x*rich*(1.-soaks)>0.&&up.y>.97){
   vec2 at=(vWp.xz+(texture2D(grit,vWp.zx*.11).xy-.5)*1.6-roofBox.xy)/roofBox.zw; float dry=max(step(vWp.y+1.2,texture2D(roof,at).r),max(step(.5,abs(at.x-.5)),step(.5,abs(at.y-.5))));
   float deep=texture2D(grit,vWp.xz*.043+.37).a*.72+texture2D(grit,vWp.zx*.19).a*.28-dry;
   pool=smoothstep(pools.y,pools.y+.035,deep); float damp=max(smoothstep(pools.y-.13,pools.y+.01,deep)*.75,pool);
   diffuseColor.rgb*=1.-.40*damp-.22*pool; tx.g*=1.-.45*damp; }`,
  /** what a puddle or a polished floor (`shine` in MATERIALS) shows, the floor the less sharply the further away it is: a wall where one is in the way of the mirrored look, or else the sky. It feels its way through the distances to the next wall */
  MIRROR = `float shows=max(pool,shine*rich*step(.97,up.y)); if(shows>.02){ float soft=(1.-pool)*.045; vec3 R=normalize((vec4(reflect(-normalize(vViewPosition),normal),0.)*viewMatrix).xyz),p=vWp+vec3(0.,.2,0.); float s=.12,wall=0.;
   for(int i=0;i<22;i++){ float d=near(p+R*s); wall=max(wall,smoothstep(.2+soft*s*2.,.06-soft*s,d)*smoothstep(17.,11.,s)); if(wall>.98||s>17.)break; s+=max(d*.8,.07); }
   radiance=mix(radiance,mix(sky,vGi*.34,wall),shows); }`;

/** Owns the texture cache and one material per slot. */
export class Surfaces {
  /** time and sun are shared with the rest of the world, `space` is what is known about the room around every point (space.js) */
  constructor(renderer, { time, sun, space }) {
    this.gl = renderer;
    this.shared = {
      ...space.u,
      time,
      sunV: { value: sun },
      sunM: { value: new THREE.Matrix4() },
      airCol: { value: new THREE.Color() },
      sunHaze: { value: new THREE.Color() },
      air: { value: new THREE.Vector4() },
      sown: { value: new THREE.Vector4() }, // share, near, thin and reach, see flora.js
      grit: { value: null }, // see slow() above
      hue: { value: new THREE.Color() }, // `shade` of the map
      pools: { value: new THREE.Vector2(0, 2) }, // `wet` of the map: how much of the open ground is under water, see POOLS
      rich: { value: 1 } // 0 on low quality: no puddles, nothing mirrored
    };
    this.plants = {};
    this.cache = new Map();
    this.u = {};
    this.mats = {};
    this.lamp = { value: new THREE.Color() };
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.gen = new THREE.ShaderMaterial({
      uniforms: { kind: { value: 0 }, outp: { value: 0 }, strength: { value: 3 } },
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: TEXFRAG,
      depthTest: false
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.gen));
    this.shared.grit.value = this.draw(2, 512).texture;
    PAINT.dabs.value = this.draw(3, 1024).texture;
    for (const m of MATS) this.mats[m] = LIGHTS[m] ? new THREE.MeshBasicMaterial({ fog: false }) : this.material(m);
  }
  /** colour data and normal map, rendered on first use; materials that look alike share them */
  texture(name) {
    const { kind, bump } = MATERIALS[name];
    if (this.cache.has(kind)) return this.cache.get(kind);
    const u = this.gen.uniforms;
    u.kind.value = kind;
    u.strength.value = bump;
    const pair = [this.draw(0, 1024), this.draw(1, 1024)];
    this.cache.set(kind, pair);
    return pair;
  }
  /** one picture of TEXFRAG: 0 colour data, 1 normals, 2 the grain */
  draw(what, size) {
    const old = this.gl.getRenderTarget(),
      rt = new THREE.WebGLRenderTarget(size, size, {
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.RepeatWrapping,
        anisotropy: 8,
        depthBuffer: false
      });
    this.gen.uniforms.outp.value = what;
    this.gl.setRenderTarget(rt);
    this.gl.render(this.scene, this.cam);
    this.gl.setRenderTarget(old);
    return rt;
  }
  /** Draws the textures a map will need. A yield of true asks for a break until the next picture: this is work for the graphics card. */
  *ahead(T) {
    for (const name of new Set(Object.keys(this.u).map(m => T.tex[m])))
      if (!this.cache.has(MATERIALS[name].kind)) {
        this.texture(name);
        yield true;
      }
  }
  /** Switches every slot to a map's colours and textures and frees the ones no longer used. */
  apply(T) {
    this.shared.hue.value.setRGB(...T.shade);
    this.shared.deep.value = T.deep;
    const used = new Set();
    for (const m in LIGHTS) this.mats[m].color.setRGB(...T[LIGHTS[m]]);
    // only a front with windows has lit windows, not a slot that wears shingles or bark
    this.lamp.value.setRGB(...(T.tex.facade === 'facade' ? T.windowCol : [0, 0, 0]));
    this.shared.airCol.value.setRGB(...T.fog.col);
    this.shared.pools.value.set(T.wet, 0.66 - 0.2 * T.wet);
    this.shared.sunHaze.value.setRGB(...T.sky.halo);
    this.shared.air.value.set(T.fog.haze, T.fog.thin, T.fog.shafts, 0);
    for (const m in this.u) {
      const t = T.tex[m],
        [a, b] = this.texture(t),
        mat = this.mats[m],
        u = this.u[m];
      used.add(MATERIALS[t].kind);
      mat.map = a.texture;
      mat.normalMap = b.texture;
      mat.metalness = T.metal[m];
      if (mat.transparent !== isClear(T, m)) {
        mat.transparent = !mat.transparent;
        mat.needsUpdate = true; // glass is another shader than stone
      }
      mat.opacity = mat.transparent ? T.clear : 1;
      u.cA.value.setRGB(...T.pal[m][0]);
      u.cB.value.setRGB(...T.pal[m][1]);
      u.shine.value = MATERIALS[t].shine ?? 0;
      u.soaks.value = MATERIALS[t].grows === 'blades' ? 1 : 0; // a meadow has no puddles
    }
    for (const [k, pair] of this.cache)
      if (!used.has(k)) {
        pair.forEach(r => r.dispose());
        this.cache.delete(k);
      }
  }
  /** The material of a slot; with `grows` for the blades or leaves on it, which take their colour and their light from where they are rooted. u: colours of its own */
  material(name, grows, u) {
    u ||= this.u[name] ||= { cA: { value: new THREE.Color() }, cB: { value: new THREE.Color() }, shine: { value: 0 }, soaks: { value: 0 } };
    const white = (this.white ||= new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1)),
      round = ROUND.has(name),
      wet = name === 'water',
      // plants and water are too small for broad strokes
      soft = wet || !!grows;
    white.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({ map: white, normalMap: grows ? null : white, roughness: 1, normalScale: new THREE.Vector2(0.9, 0.9) });
    if (grows) m.side = THREE.DoubleSide;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u, this.shared, PAINT, { lamp: this.lamp });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 gi; varying vec3 vGi,vWp,vWn;\n' + SHADE);
      s.vertexShader = grows
        ? PLANT[grows](s.vertexShader)
        : s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvGi=shade(gi); vWp=position; vWn=normal;`);
      // the shadow map cannot shade a face that looks away from the sun, so normal-map grooves there would catch sunlight
      const lights = THREE.ShaderChunk.lights_fragment_begin.replace(
        'getDirectionalLightInfo( directionalLight, directLight );',
        'getDirectionalLightInfo( directionalLight, directLight );\n float facing=dot(nonPerturbedNormal,directLight.direction); directLight.color*=smoothstep(.0,.10,facing); directLight.visible=facing>.0;'
      );
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vGi,vWp,vWn; uniform vec3 cA,cB,lamp; uniform vec3 hue; uniform float time,rich,shine,soaks; uniform vec2 pools; uniform sampler2D grit,roof; uniform vec4 roofBox; float pool=0.; vec3 tx; ${NOISE} ${SPACE} ${BRUSH}\n#define DABTILE ${round ? '2.2' : '3.2'}\nvec4 dabA=vec4(.5); vec3 flatU,flatV;`
        )
        .replace('void main() {', `${AIR}\nvoid main() {`)
        .replace(
          '#include <map_fragment>',
          `tx=texture2D(map,vMapUv).rgb; vec3 up=normalize(vWn); float macro=texture2D(grit,vec2(vWp.x+vWp.y*.6,vWp.z-vWp.y*.37)*.029).a*.6+texture2D(grit,vec2(vWp.z+vWp.y*.5,vWp.x-vWp.y*.6)*.087).a*.4;
          // the strokes run over each face as it lies
          vec3 way=abs(up); flatU=way.x>max(way.y,way.z)?vec3(0.,0.,1.):vec3(1.,0.,0.); flatV=way.y>max(way.x,way.z)?vec3(0.,0.,1.):vec3(0.,1.,0.);
          vec2 at=vec2(dot(vWp,flatU),dot(vWp,flatV)); dabA=brush(at,DABTILE); vec4 wide=brush(at.yx+3.7,DABTILE*3.3); macro=mix(macro,wide.r,.5);
          dabA.r=dabA.r*.6+wide.r*.4; tx.g=clamp(tx.g+(dabA.g-.5)*.16,.06,1.);
          float two=.8*clamp(tx.b*1.15+(macro-.5)*.9-.05,0.,1.);
          float open=${wet || grows === 'leaves' ? '1.' : '1.-shut(vWp,up)'};
          diffuseColor.rgb=mix(cA,cB,two)*pow(tx.r,deep*1.6-.6)*(.90+.2*macro)*mix(1.,open,min(.6*(deep-1.),.5)); float dirt=smoothstep(.55,.12,dot(vGi,vec3(.333))*open); diffuseColor.rgb*=mix(1.,.72,dirt);
          diffuseColor.rgb*=mix(vec3(1.),stroke(dabA.r)*(.96+.08*dabA.g),${soft ? '.35' : '.68'});
          ${
            soft || round
              ? ''
              : `// a light line along every edge, as broken as a brush leaves it
          float rim=smoothstep(8.,26.,length(fwidth(vWn))/max(length(fwidth(vWp)),1e-4)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.4+.07,rim*(.35+.5*dabA.g));`
          }
          ${soft || round ? '' : POOLS}
          // light goes back and forth between bright walls, so their corners stay brighter than dark ones and take on their colour
          vec3 al=min(diffuseColor.rgb*1.4,vec3(1.)),nook=max(vec3(open),((open*(2.0404*al-.3324)+(.6417-4.7951*al))*open+(2.7552*al+.6903))*open);`
        )
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\nnormal=normalize(normal-(viewMatrix*vec4(flatU*(dabA.b-.5)+flatV*(dabA.a-.5),0.)).xyz*.24);'
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(tx.g,.06,1.);')
        .replace('#include <lights_fragment_begin>', lights)
        .replace(
          '#include <lights_fragment_maps>',
          `#include <lights_fragment_maps>
          #if defined(USE_ENVMAP)
          iblIrradiance=vec3(0.); ${soft || round ? '' : 'vec3 sky=radiance;'} radiance*=clamp(dot(vGi,vec3(.333))*2.6,0.05,1.)*open;
          ${soft || round ? '' : MIRROR}
          #endif
          // the light of the sky comes from above and from the side of the sun, so grooves and bumps are seen in the shade as well
          float relief=clamp(1.+.95*dot(normal-nonPerturbedNormal,normalize((viewMatrix*vec4(sunV+vec3(0.,.7,0.),0.)).xyz)),.4,1.5);
          // shade is never grey: it has the colour of the sky of this map (shade of the theme), deeper in every corner. Only coloured lamps keep their own
          float lum=dot(vGi,vec3(.3,.59,.11)); lum+=.07*exp(-lum*9.); // nobody disappears in the darkest corner
          float own=max(max(vGi.r,vGi.g),vGi.b); own=smoothstep(.5,.9,(own-min(min(vGi.r,vGi.g),vGi.b))/max(own,1e-3));
          vec3 fill=mix(vGi,lum*hue*mix(vec3(.89,.65,.81),vec3(1.),open),.78*(1.-own));
          irradiance+=fill*nook*PI*relief;`
        )
        .replace('#include <fog_fragment>', 'gl_FragColor.rgb=through(gl_FragColor.rgb,vWp);');
      if (round)
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvec3 tw;').replace(
          'tx=texture2D(map,vMapUv).rgb;',
          `tw=pow(abs(normalize(vWn)),vec3(5.)); tw/=tw.x+tw.y+tw.z; vec3 q=vWp*.25;
          tx=texture2D(map,q.zy).rgb*tw.x+texture2D(map,q.xz).rgb*tw.y+texture2D(map,q.xy).rgb*tw.z;`
        );
      if (grows)
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec2 vTip;')
          .replace('float dirt=', 'diffuseColor.rgb*=vTip.x*vTip.y; float dirt=')
          // lit like what it grows on, whichever side one looks at
          .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;');
      else if (round)
        s.fragmentShader = s.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          `vec2 nx=texture2D(normalMap,q.zy).xy*2.-1.,ny=texture2D(normalMap,q.xz).xy*2.-1.,nz=texture2D(normalMap,q.xy).xy*2.-1.;
          vec3 bend=vec3(0.,nx.y,nx.x)*tw.x+vec3(ny.x,0.,ny.y)*tw.y+vec3(nz.xy,0.)*tw.z;
          normal=normalize((viewMatrix*vec4(normalize(vWn)+bend*normalScale.x,0.)).xyz);`
        );
      else if (wet) s.fragmentShader = WATER(s.fragmentShader);
      // from afar the bumps shrink below a pixel: what they lose in the smaller versions of the texture makes the surface duller instead of flicker
      else
        s.fragmentShader = s.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\n normal=normalize(mix(normal,nonPerturbedNormal,pool)); roughnessFactor=min(1.,sqrt(roughnessFactor*roughnessFactor+1.6*max(0.,.985-length(texture2D(normalMap,vNormalMapUv).xyz*2.-1.)))); if(pool>0.)roughnessFactor=mix(roughnessFactor,.05,pool); roughnessFactor=mix(roughnessFactor,min(roughnessFactor,.2),shine*rich*step(.97,normalize(vWn).y));'
        );
      if (name === 'facade')
        s.fragmentShader = s.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          vec2 wc=floor(vMapUv*vec2(2.,1.)); float on=h21(mod(wc,97.)+3.); float fl=h21(vec2(mod(wc.y,89.),5.)); totalEmissiveRadiance+=lamp*smoothstep(.5,.9,tx.b)*(step(.70-.25*step(.8,fl),on)*(.25+.75*h21(mod(wc,83.)+9.)));`
        );
    };
    const key = ['surf', grows || (name === 'facade' || wet ? name : ''), round ? 'round' : ''].join();
    m.customProgramCacheKey = () => key;
    return m;
  }
  /** a coat of paint in this colour, on whatever `accent` is on this map; for something that is not part of the map but lit like it */
  paint(color) {
    const { map, normalMap } = this.mats.accent,
      dim = color.clone().multiplyScalar(0.8),
      m = this.material('accent', null, { cA: { value: color }, cB: { value: dim }, shine: { value: 0 }, soaks: { value: 0 } });
    return Object.assign(m, { map, normalMap });
  }
  /** one plant of every kind, on a flat and on a rounded slot */
  samples() {
    return Object.keys(PLANT).flatMap(grows => [this.plant('stone', grows), this.plant('leaf', grows)]);
  }
  /** what grows on a slot: 'blades', 'leaves' or 'fallen' ones */
  plant(name, grows) {
    const m = (this.plants[name + grows] ||= this.material(name, grows));
    m.map = this.mats[name].map;
    return m;
  }
}
