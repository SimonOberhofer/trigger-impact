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
const TEXFRAG = `precision highp float; varying vec2 vUv; uniform int kind; uniform int outp; uniform float strength,calm; ${NOISE}
vec2 brick(vec2 uv,vec2 n,out vec2 id){vec2 p=uv*n;float r=floor(p.y);p.x+=mod(r,2.)*.5+floor(h21(vec2(r,7.))*2.)*.25;id=vec2(mod(floor(p.x),n.x),r);return fract(p);}
float edge(vec2 f,vec2 sz,float w){vec2 d=min(f,1.-f)*sz;return smoothstep(0.,w,min(d.x,d.y));}
float vn2(vec2 p,vec2 per){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(mod(i,per)),h21(mod(i+vec2(1,0),per)),f.x),mix(h21(mod(i+vec2(0,1),per)),h21(mod(i+vec2(1,1),per)),f.x),f.y);}
float fbm2(vec2 p,vec2 per){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*vn2(p,per);p*=2.;per*=2.;a*=.5;}return s;}
float fibre(vec2 uv,vec2 per){return vn2(uv*per,per)*.5+vn2(uv*per*2.+5.,per*2.)*.3+vn2(uv*per*4.+9.,per*4.)*.2;}
/** a joint between two slabs: as narrow as w in metres, its edges broken by the noise r */
float gap(vec2 f,vec2 sz,float w,float r){vec2 d=min(f,1.-f)*sz;return smoothstep(0.,w,min(d.x,d.y)+(r-.5)*w*1.3);}
/** hairline cracks: where a noise crosses its middle, and only in some places */
float crack(vec2 uv,float per,float w,float where){return smoothstep(w,0.,abs(fbm(uv*per+2.,per)-.5))*smoothstep(.5,.62,where);}
vec4 S(vec2 uv){ // height, tone, roughness, second colour. Heights: a step of .1 within a few pixels is a steep edge
 uv=fract(uv);float n=fbm(uv*8.,8.),m=fbm(uv*32.+3.,32.),l=fbm(uv*3.+9.,3.),g=mix(fbm(uv*128.+7.,128.),.5,calm),worn=fbm(uv*5.+21.,5.);
 // painted: no grain, what is left are shapes
 m=mix(m,.5,calm*.55);
 if(kind==0){vec2 id;vec2 f=brick(uv,vec2(2.,4.),id);float e=gap(f,vec2(2.,1.),.016+.012*n,m),t=h21(id+3.),pit=smoothstep(.60,.70,m),dr=smoothstep(.35,.8,f.y)*worn;
  return vec4(e*.13+n*.17+g*.06-pit*.06+t*.04,.80+.17*(t-.5)+.34*(n-.5)+.26*(g-.5)-.34*(1.-e)-.10*pit+.10*dr,.84+.12*n,l*.75+t*.25);}
 if(kind==1){vec2 p=uv*2.;vec2 id=mod(floor(p),2.);vec2 f=fract(p);float e=gap(f,vec2(2.),.011,m);vec2 q2=abs(f-.5);float q=max(q2.x,q2.y);float inl=smoothstep(.006,.0,abs(q-.4)-.004);
  float dm=abs(q2.x+q2.y-.31);float dia=(mod(id.x+id.y,2.)<.5)?smoothstep(.006,.0,dm-.004):0.;float t=h21(id+11.);float wear=smoothstep(.38,.66,worn);
  return vec4(e*.09+n*.08+g*.05-max(inl,dia)*.05+t*.03,.82+.12*(t-.5)+.26*(n-.5)+.16*(g-.5)-.30*(1.-e)-.20*max(inl,dia)*(1.-.5*wear),.66+.24*n-.26*wear,l);}
 if(kind==2){vec2 p=uv*vec2(2.,4.);vec2 f=fract(p);vec2 id=mod(floor(p),vec2(2.,4.));float e=edge(f,vec2(2.,1.),.012);vec2 rv=abs(f-.5);float rr=length((rv-vec2(.46,.41))*vec2(2.,1.));float rivet=smoothstep(.030,.016,rr),ring=smoothstep(.055,.03,rr)*(1.-rivet);
  float st=fbm2(uv*vec2(48.,2.),vec2(48.,2.));float pat=smoothstep(.40,.60,l*.45+st*.35+g*.2);return vec4(e*.10+rivet*.14+n*.035+g*.008,.84+.22*(n-.5)+.16*(st-.5)-.30*(1.-e)-.22*ring+.10*h21(id),.34+.34*pat+.20*worn+.10*g,pat);}
 if(kind==3){float c=fbm(uv*48.,48.),sc=smoothstep(.022,.0,abs(vn2(uv*vec2(60.,7.)+m,vec2(60.,7.))-.5))*smoothstep(.55,.7,worn);return vec4(n*.05+c*.05+g*.03,.82+.20*(n-.5)+.24*(c-.5)+.14*(g-.5)+.16*sc,.50+.26*n+.16*(g-.5)-.14*sc,l);}
 if(kind==4){float s=fbm2(uv*vec2(4.,20.),vec2(4.,20.)),r=1.-abs(2.*fbm(uv*6.+4.,6.)-1.),cr=smoothstep(.93,.99,r);return vec4(n*.9+s*.6+m*.25+g*.08-cr*.2,.64+.75*(s-.4)+.4*(n-.5)+.28*(g-.5)-.24*cr,.95,l);}
 if(kind==6){vec2 p=uv*vec2(1.,2.);vec2 f=fract(p);float e=gap(f,vec2(4.,2.),.012,m);vec2 q=abs(f-.5)*vec2(4.,2.);float r=length(q-vec2(1.35,.62)),hole=smoothstep(.040,.028,r),rim=smoothstep(.065,.045,r)*(1.-hole);float bub=smoothstep(.69,.74,fbm(uv*64.+11.,64.)),cr=crack(uv,4.,.006,worn),cloud=fbm(uv*5.+17.,5.);
  return vec4(e*.10-hole*.25+n*.05+g*.04-bub*.05-cr*.08,.83+.26*(cloud-.5)+.16*(n-.5)+.18*(g-.5)-.30*(1.-e)-.42*hole-.07*rim-.14*bub-.26*cr+.05*h21(floor(p)),.78+.16*n-.10*rim,smoothstep(.36,.66,l*.55+n*.25+g*.2));}
 if(kind==7){float w=abs(fract(uv.x*16.)-.5)*2.;float r=smoothstep(.28,.62,w);vec2 f=fract(uv);float fr=smoothstep(.0,.008,min(f.y,1.-f.y));float run=fbm2(uv*vec2(64.,3.)+vec2(0.,1.),vec2(64.,3.)),rust=smoothstep(.615,.665,n*.30+m*.20+worn*.28+run*.12+g*.16),sc=smoothstep(.03,.0,abs(vn2(uv*vec2(9.,90.)+n,vec2(9.,90.))-.5))*smoothstep(.56,.7,l)*r;
  return vec4(r*.50*fr+.03*n-.03*rust+.03*g*rust,.84+.07*r+.16*(worn-.5)+.10*(g-.5)-.26*(1.-fr)-.12*smoothstep(.5,.72,run)+.14*sc,.40+.42*rust+.14*n-.06*sc,rust);}
 if(kind==8){float q=fbm(uv*96.,96.),st=vn(uv*200.,200.);float cr=crack(uv,5.,.007,l);float wet=smoothstep(.52,.60,fbm(uv*2.+31.,2.)+(m-.5)*.10),tar=smoothstep(.57,.60,worn+(m-.5)*.08);
  return vec4((q*.10+st*.05-cr*.08)*(1.-wet*.9),.80+.26*(q-.5)+.16*(st-.5)+.20*(n-.5)-.36*cr-.30*wet-.12*tar,mix(.90-.10*tar,.07,wet),l);}
 if(kind==9){vec2 p=uv*2.;vec2 f=fract(p);float e=edge(f,vec2(2.),.012);vec2 q=uv*32.;vec2 c=floor(q);vec2 r=fract(q)-.5;float o=mod(c.x+c.y,2.)<.5?1.:-1.;vec2 k=vec2(r.x+o*r.y,r.x-o*r.y)*.7071;float st=smoothstep(1.,.75,length(k/vec2(.40,.11))),wear=smoothstep(.42,.64,worn+(g-.5)*.2);
  return vec4(e*.10+st*.15*e+g*.012,.80+.10*st*(1.+wear)-.30*(1.-e)+.20*(n-.5)+.14*(g-.5),.52+.22*n+.1*(1.-st)-.22*wear*st,smoothstep(.45,.65,l*.5+n*.3+g*.2));}
 if(kind==10){float b=fbm(vec2(uv.x*64.,uv.y*64.),64.),c=fbm(uv*128.+7.,128.);return vec4(n*.6+b*.35+c*.3,.55+.55*b+.35*(c-.5)+.25*(worn-.5),.95,smoothstep(.35,.65,l*.55+n*.45));}
 if(kind==11){vec2 p=uv*vec2(1.,12.);float r=floor(p.y);p.x+=h21(vec2(r,3.));vec2 f=vec2(fract(p.x),fract(p.y));float e=gap(f,vec2(4.,.333),.008,m),t=h21(vec2(r,9.));float gr=fbm2(uv*vec2(5.,96.)+vec2(0.,(n-.5)*3.),vec2(5.,96.)),fi=vn2(uv*vec2(24.,384.),vec2(24.,384.));
  vec2 nail=vec2(min(f.x,1.-f.x)*4.-.05,abs(abs(f.y-.5)-.28)*.333);float na=smoothstep(.012,.007,length(nail));
  return vec4(e*.10+gr*.06+fi*.02-na*.05,.68+.26*t+.34*(gr-.5)+.12*(fi-.5)+.14*(worn-.5)-.44*(1.-e)-.35*na,.74+.2*gr-.2*na,t*.6+l*.3);}
 if(kind==12){float b=fbm(uv*20.,20.),c=vn(uv*48.,48.),d=vn(uv*24.+5.,24.);float h=max(c,d);return vec4(h*.9+b*.4,.42+.75*h*b*1.4,.8,smoothstep(.3,.7,b*.5+l*.5));}
 if(kind==13){float w=fbm(uv*12.+40.,12.),h=n*.45+l*.35+g*.2,cr=smoothstep(.598,.610,h),lip=smoothstep(.565,.598,h)*(1.-cr);vec2 id;vec2 f=brick(uv,vec2(12.,40.),id);float e=edge(f,vec2(.333,.1),.012),t=h21(id),hair=crack(uv,5.,.005,worn),tr=fbm2(uv*vec2(7.,22.)+w,vec2(7.,22.));
  return vec4(mix(.17+w*.06+tr*.04+g*.03-hair*.05,e*.07+.05*g,cr),mix(.87+.18*(w-.5)+.14*(l-.5)+.12*(g-.5)+.08*(tr-.5)-.26*hair+.05*lip,.60+.28*(t-.5)+.2*(g-.5)+.12*e,cr),.9-.05*tr,cr);}
 if(kind==14){float d=fbm2(uv*vec2(5.,9.)+3.,vec2(5.,9.));float s=fbm(uv*64.,64.);return vec4(d*.55+s*.06+g*.04,.90+.16*(d-.5)+.10*(s-.5)+.08*(g-.5),.62+.3*s,smoothstep(.5,.75,l));}
 if(kind==15){float a=fbm(uv*10.+n*1.,10.);return vec4(a*.5,.8+.3*(a-.5),.06,l);}
 if(kind==16){vec2 p=uv*vec2(2.,1.);vec2 f=fract(p);vec2 q=min(f,1.-f)*vec2(2.,4.);float win=smoothstep(.16,.19,q.x)*smoothstep(.55,.60,q.y);return vec4(.5-win*.2,mix(.85+.2*(n-.5)+.14*(g-.5),.16,win),mix(.8,.08,win),win);}
 if(kind==17){vec2 id;vec2 f=brick(uv,vec2(4.,6.),id);float e=gap(f,vec2(1.,.667),.014+.012*n,m),t=h21(id+5.),pit=smoothstep(.60,.70,m),wear=smoothstep(.4,.65,worn);return vec4(e*.13+n*.10+g*.055+t*.05-pit*.05,.80+.22*(t-.5)+.26*(n-.5)+.24*(g-.5)-.36*(1.-e)-.08*pit,.84+.12*n-.20*e*wear,l*.7+t*.3);}
 if(kind==19){vec2 id;vec2 f=brick(uv,vec2(2.,2.),id);float e=edge(f,vec2(2.),.008);float k=h21(id)*3.,a=abs(fbm(uv*3.+n*1.6+k,3.)-.5),c=abs(fbm(uv*7.+m*.7,7.)-.5);float ve=smoothstep(.016,.0,a)*.55+smoothstep(.10,.0,a)*.18+smoothstep(.010,.0,c)*.3,wear=smoothstep(.42,.62,worn);
  return vec4(e*.07+n*.02+g*.015,.88+.10*(h21(id+2.)-.5)+.14*(l-.5)+.08*(g-.5)-.34*(1.-e)-.10*ve,.30+.22*n+.22*wear,clamp(ve,0.,1.));}
 if(kind==20){ // long plates with furrows between them: how far the two nearest plates are away says where a furrow runs
  vec2 per=vec2(22.,5.),q=uv*per+vec2((vn(uv*6.,6.)-.5)*.8+(vn(uv*18.,18.)-.5)*.45,(vn(uv*8.+3.,8.)-.5)*.6);float a=9.,b=9.,t=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 c=floor(q)+vec2(i,j),g=mod(c,per);float d=length(c+.1+.8*vec2(h21(g+3.),h21(g+17.))-q);if(d<a){b=a;a=d;t=h21(g+29.);}else b=min(b,d);}
  float f=fibre(uv,vec2(56.,7.)),e=smoothstep(.02,.34,b-a+(f-.5)*.12);
  t*=e;return vec4(e*.55+f*.3+t*.1,.46+.36*e+.12*t+.34*(f-.5),.95,smoothstep(.35,.75,l*.5+t*.4));}
 if(kind==21){float y=uv.y*20.,f=fract(y);float t=h21(vec2(floor(y),4.)),gr=fbm2(uv*vec2(4.,120.),vec2(4.,120.)),peel=smoothstep(.645,.685,n*.4+worn*.35+gr*.25);return vec4((1.-f)*.30+gr*.03-peel*.02,.88+.08*(t-.5)+.10*(n-.5)+.10*(gr-.5)-.34*smoothstep(.07,.0,f)-.10*smoothstep(.90,1.,f)-.20*peel,.70+.15*n+.1*peel,l*.4+peel*.5);}
 if(kind==22){vec2 id;vec2 f=brick(uv,vec2(10.,12.),id);float t=h21(id+7.);float q=smoothstep(.0,.03,min(f.x,1.-f.x)),moss=smoothstep(.56,.66,worn*.6+m*.4);return vec4((1.-f.y)*.34*q+t*.10+g*.05,.64+.32*(t-.25)+.2*(m-.5)+.22*(g-.5)-.36*smoothstep(.10,.0,f.y)-.24*(1.-q)-.12*moss,.85,t*.55+l*.3+.2*moss);}
 if(kind==23){vec2 q=uv+vec2(n-.5,m-.5)*.05;float a=1.-abs(vn(q*9.,9.)*2.-1.),b=1.-abs(vn(q*13.+5.,13.)*2.-1.);float web=pow(a,7.)*.7+pow(b,7.)*.5;return vec4(n*.5,.68+.3*web+.2*(l-.5),.06,clamp(web,0.,1.));}
 if(kind==24){vec2 id;vec2 f=brick(uv,vec2(2.,2.),id);float e=edge(f,vec2(2.),.011),t=h21(id+2.);vec2 q=(.5-abs(f-.5))*2.;float r=length(q-.13),bolt=smoothstep(.030,.018,r),ring=smoothstep(.05,.03,r)*(1.-bolt);float seam=smoothstep(.006,.0,abs(q.x-.62))*step(.5,t),sc=smoothstep(.025,.0,abs(vn2(uv*vec2(80.,6.)+n,vec2(80.,6.))-.5))*smoothstep(.52,.66,worn);
  return vec4(e*.10+bolt*.09-seam*.07+g*.006+n*.012,.84+.12*(t-.5)+.12*(n-.5)+.10*(g-.5)-.34*(1.-e)-.18*seam-.16*ring+.08*sc,.44+.2*n+.12*worn-.12*sc,l);}
 if(kind==25){vec2 p=uv*vec2(72.,8.);float r=floor(p.y),y=fract(p.y);p.x+=h21(vec2(r,1.))*72.;float i=floor(p.x);p.x+=(h21(vec2(mod(i,72.),r+20.))-.5)*.3;i=mod(floor(p.x),72.);float f=fract(p.x),t=h21(vec2(i,r)),c=h21(vec2(i,r+40.)),tall=.62+.24*h21(vec2(floor(i/3.),r+60.))+.05*c;
  float in_=step(y,tall),back=sqrt(max(0.,1.-pow(2.*f-1.,2.))),band=step(.45,t)*(smoothstep(.022,.012,abs(y-tall*.78))+smoothstep(.022,.012,abs(y-tall*.18)));
  return vec4(in_*(.25+.6*back),in_*(.42+.5*t)*(.45+.55*smoothstep(0.,.55,back))+in_*band*.35*back+.05,mix(.95,.62-.2*band,in_),c);}
 if(kind==26){float a=fibre(uv+vec2(0.,(n-.5)*.03),vec2(6.,72.)),b=fibre(uv+vec2(0.,(l-.5)*.2),vec2(9.,56.));float f=max(a,b);return vec4(f*.8,.52+.75*(f-.2)+.15*(n-.5),.95,b);}
 if(kind==27){vec2 q=uv*256.;float o=mod(floor(q.x)+floor(q.y),2.);vec2 f=fract(q)-.5;float we=o<.5?1.-2.*abs(f.y):1.-2.*abs(f.x);return vec4(we*.022+n*.20+m*.05,.86+.05*we+.14*(n-.5)+.12*(l-.5),.93,l*.6+n*.4);}
 if(kind==28){float w=fbm(uv*12.+40.,12.),hair=crack(uv,4.,.005,worn);return vec4(w*.05+g*.04+n*.03-hair*.05,.87+.18*(l-.5)+.14*(w-.5)+.16*(g-.5)-.24*hair,.84+.12*n,smoothstep(.35,.65,l*.6+n*.4));}
 if(kind==18){float sc=smoothstep(.02,.0,abs(vn2(uv*vec2(7.,70.)+m,vec2(7.,70.))-.5))*smoothstep(.58,.70,worn);return vec4(m*.02+g*.03,.90+.08*(worn-.5)+.06*(n-.5)+.08*(g-.5)-.10*sc,.80+.1*m-.06*sc,.4);}
 float sc=smoothstep(.016,.0,abs(vn2(uv*vec2(8.,80.)+m*.8,vec2(8.,80.))-.5))*smoothstep(.56,.68,worn),sm=smoothstep(.35,.7,worn);
 return vec4(n*.022+g*.006-sc*.006,.88+.10*(n-.5)+.12*(l-.5)+.06*(g-.5)+.10*sc,.30+.24*sm+.12*m+.10*(g-.5)+.14*sc,l);
}
/** the fine grain that lies on everything: its slope, its tone, and a slow noise of 8 cells for stains and runs of water */
float grain(vec2 uv){uv=fract(uv);return fbm(uv*48.,48.)*.6+vn(uv*170.,170.)*.25+vn(uv*250.+3.,250.)*.15;}
${DABS}
void main(){
 if(outp==3){float e=1./1024.;vec2 s=dab(vUv);float hx=dab(fract(vUv+vec2(e,0.))).y-s.y,hy=dab(fract(vUv+vec2(0.,e))).y-s.y;gl_FragColor=vec4(s,clamp(vec2(hx,hy)*1.6+.5,0.,1.));return;}
 if(outp==2){float e=1./512.,h=grain(vUv);vec3 n=normalize(vec3((h-grain(vUv+vec2(e,0)))*5.,(h-grain(vUv+vec2(0,e)))*5.,1.));gl_FragColor=vec4(n.xy*.5+.5,clamp((h-.5)*1.5+.5,0.,1.),clamp((fbm(vUv*8.,8.)-.49)*1.9+.5,0.,1.));return;}
 vec4 s=S(vUv);if(outp==1){float e=1./1024.;float hx=S(vUv+vec2(e,0)).x-s.x,hy=S(vUv+vec2(0,e)).x-s.x;vec3 n=normalize(vec3(-hx*strength*22.,-hy*strength*22.,1.));gl_FragColor=vec4(n*.5+.5,1.);return;}
 gl_FragColor=vec4(clamp(s.y,0.,1.),clamp(s.z,0.,1.),clamp(s.w,0.,1.),1.);}`;

/** what the shade gets of the baked light (2.1 would be all of it): less than in nature, so that sun and shade stay apart on every map */
const FILL = '2.25',
  /** the baked light of a corner; blue sky makes blue shade, but the eye takes half of that away again */
  SHADE = `vec3 shade(vec3 q){q*=q*${FILL};return mix(vec3(dot(q,vec3(.3,.59,.11))),q,.72);}`;

/** Nothing outdoors keeps the pure colour it was painted in: a part of it goes to grey, more so the purer it is */
const aged = ([r, g, b], painted) => {
  if (painted) return [r, g, b];
  const l = 0.3 * r + 0.59 * g + 0.11 * b,
    pure = (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b, 1e-3),
    k = 0.92 - 0.14 * pure;
  return [r, g, b].map(v => (l + (v - l) * k) * (1 - 0.1 * pure));
};
/** What shows at the edges, by what a thing sounds like: bare steel below paint, fresh stone, light wood */
const WORN = {
  metal: { share: 0.75, of: () => [0.34, 0.33, 0.32] },
  stone: { share: 0.55, of: c => c.map(v => Math.min(0.8, v * 1.25 + 0.05)) },
  wood: { share: 0.5, of: c => c.map((v, i) => Math.min(0.75, v * 1.2 + [0.1, 0.08, 0.05][i])) }
};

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
    .replace('clamp(tx.g-.12*bare,.06,1.)', 'mix(.07,.8,foam)')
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
const POOLS = `if(pools.x*rich>0.&&up.y>.97){
   vec2 at=(vWp.xz+(texture2D(grit,vWp.zx*.11).xy-.5)*1.6-roofBox.xy)/roofBox.zw; float dry=max(step(vWp.y+1.2,texture2D(roof,at).r),max(step(.5,abs(at.x-.5)),step(.5,abs(at.y-.5))));
   float deep=texture2D(grit,vWp.xz*.043+.37).a*.72+texture2D(grit,vWp.zx*.19).a*.28-(tx.r-.8)*.12*(1.-.8*painted)-dry;
   pool=smoothstep(pools.y,pools.y+.035,deep); float damp=max(smoothstep(pools.y-.13,pools.y+.01,deep)*.75,pool);
   diffuseColor.rgb*=1.-.40*damp-.22*pool; tx.g*=1.-.45*damp; }`,
  /** what a puddle or a polished floor (`shine` in MATERIALS) shows, the floor the less sharply the further away it is: a wall where one is in the way of the mirrored look, or else the sky. It feels its way through the distances to the next wall */
  MIRROR = `float shows=max(pool,shine*rich*step(.97,up.y)*(1.-bare)); if(shows>.02){ float soft=(1.-pool)*.045; vec3 R=normalize((vec4(reflect(-normalize(vViewPosition),normal),0.)*viewMatrix).xyz),p=vWp+vec3(0.,.2,0.); float s=.12,wall=0.;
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
      grit: { value: null }, // see grain() above
      pools: { value: new THREE.Vector2(0, 2) }, // `wet` of the map: how much of the open ground is under water, see POOLS
      rich: { value: 1 } // 0 on low quality: no grain up close, no runs on walls, no worn edges
    };
    this.plants = {};
    this.cache = new Map();
    this.u = {};
    this.mats = {};
    this.lamp = { value: new THREE.Color() };
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.gen = new THREE.ShaderMaterial({
      uniforms: { kind: { value: 0 }, outp: { value: 0 }, strength: { value: 3 }, calm: { value: 0 } },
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
  texture(name, painted = PAINT.painted.value) {
    const { kind, bump } = MATERIALS[name];
    const key = kind + 100 * painted;
    if (this.cache.has(key)) return this.cache.get(key);
    const u = this.gen.uniforms;
    u.calm.value = painted;
    u.kind.value = kind;
    u.strength.value = bump;
    const pair = [this.draw(0, 1024), this.draw(1, 1024)];
    this.cache.set(key, pair);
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
      if (!this.cache.has(MATERIALS[name].kind + 100 * T.paint)) {
        this.texture(name, T.paint);
        yield true;
      }
  }
  /** Switches every slot to a map's colours and textures and frees the ones no longer used. */
  apply(T) {
    PAINT.painted.value = T.paint;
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
      used.add(MATERIALS[t].kind + 100 * T.paint);
      mat.map = a.texture;
      mat.normalMap = b.texture;
      mat.metalness = T.metal[m];
      if (mat.transparent !== isClear(T, m)) {
        mat.transparent = !mat.transparent;
        mat.needsUpdate = true; // glass is another shader than stone
      }
      mat.opacity = mat.transparent ? T.clear : 1;
      u.cA.value.setRGB(...aged(T.pal[m][0], T.paint));
      u.cB.value.setRGB(...aged(T.pal[m][1], T.paint));
      const how = WORN[MATERIALS[t].sound];
      u.fine.value = MATERIALS[t].fine ?? 1;
      u.shine.value = MATERIALS[t].shine ?? 0;
      u.wear.value.set(...(how ? how.of(u.cA.value.toArray()) : [0, 0, 0]), how ? how.share * (MATERIALS[t].worn ?? 1) : 0);
      u.sharp.value = t === 'copper' || t === 'ribbed' || t === 'plaster' ? 1 : 0;
    }
    for (const [k, pair] of this.cache)
      if (!used.has(k)) {
        pair.forEach(r => r.dispose());
        this.cache.delete(k);
      }
  }
  /** The material of a slot; with `grows` for the blades or leaves on it, which take their colour and their light from where they are rooted. u: colours of its own */
  material(name, grows, u) {
    u ||= this.u[name] ||= {
      cA: { value: new THREE.Color() },
      cB: { value: new THREE.Color() },
      sharp: { value: 0 },
      wear: { value: new THREE.Vector4() },
      fine: { value: 1 },
      shine: { value: 0 }
    };
    const white = (this.white ||= new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1)),
      round = ROUND.has(name),
      wet = name === 'water',
      // plants and water are too small or too smooth for grain and worn edges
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
          `#include <common>\nvarying vec3 vGi,vWp,vWn; uniform vec3 cA,cB,lamp; uniform vec4 wear; uniform float sharp,time,fine,rich,shine; uniform vec2 pools; uniform sampler2D grit,roof; uniform vec4 roofBox; float pool=0.; vec3 tx; vec4 gr; float bare=0.; ${NOISE} ${SPACE} ${BRUSH}\n#define DABTILE ${round ? '2.2' : '3.2'}\nvec4 dabA=vec4(.5); vec3 flatU,flatV;`
        )
        .replace('void main() {', `${AIR}\nvoid main() {`)
        .replace(
          '#include <map_fragment>',
          `tx=texture2D(map,vMapUv).rgb; vec3 up=normalize(vWn); float macro=texture2D(grit,vec2(vWp.x+vWp.y*.6,vWp.z-vWp.y*.37)*.029).a*.6+texture2D(grit,vec2(vWp.z+vWp.y*.5,vWp.x-vWp.y*.6)*.087).a*.4;
          gr=vec4(.5);${
            soft
              ? ''
              : `if(rich>painted){ gr=texture2D(grit,vMapUv*6.); tx.r*=1.+(gr.z-.5)*.42*fine; tx.g+=(gr.z-.5)*.22*fine;
           // rain and dust run down what stands upright
           float stands=smoothstep(.5,.2,abs(up.y)); if(stands>0.)tx.r*=1.-stands*(.10+.14*fine)*smoothstep(.48,.86,texture2D(grit,vec2((vWp.x+vWp.z)*.12,vWp.y*.011)).a); }`
          }
          if(painted>0.){ // the strokes run over each face as it lies
           vec3 way=abs(up); flatU=way.x>max(way.y,way.z)?vec3(0.,0.,1.):vec3(1.,0.,0.); flatV=way.y>max(way.x,way.z)?vec3(0.,0.,1.):vec3(0.,1.,0.);
           vec2 at=vec2(dot(vWp,flatU),dot(vWp,flatV)); dabA=brush(at,DABTILE); vec4 wide=brush(at.yx+3.7,DABTILE*3.3); macro=mix(macro,wide.r,.5);
           dabA.r=dabA.r*.6+wide.r*.4; tx.g=clamp(tx.g+(dabA.g-.5)*.16,.06,1.); }
          float pt=clamp(tx.b*1.15+(macro-.5)*.9-.05,0.,1.); float two=mix(pt*.8,smoothstep(.12,.55,${name === 'facade' ? '0.' : 'mix(pt,tx.b,step(.5,sharp)*.6)'}),sharp);
          float open=${wet || grows === 'leaves' ? '1.' : '1.-shut(vWp,up)'};
          diffuseColor.rgb=mix(cA,cB,two)*tx.r*(.86+.3*macro); float dirt=smoothstep(.55,.12,dot(vGi,vec3(.333))*open); diffuseColor.rgb*=mix(1.,.72,dirt);
          ${
            soft
              ? ''
              : `// edges are where the normal turns within a few centimetres: there the coat is rubbed off or the stone is chipped
          float turn=length(fwidth(vWn))/max(length(fwidth(vWp)),1e-4); bare=rich*wear.w*smoothstep(9.,30.,turn)*smoothstep(.40,.58,gr.z*.55+macro*.45);
          diffuseColor.rgb=mix(diffuseColor.rgb,wear.rgb*(.8+.4*gr.z),bare);`
          }
          if(painted>0.){ diffuseColor.rgb*=mix(vec3(1.),stroke(dabA.r)*(.96+.08*dabA.g),${soft ? '.35' : '.8'});
           ${
             soft || round
               ? ''
               : `// a light line along every edge, as broken as a brush leaves it
           float rim=smoothstep(8.,26.,length(fwidth(vWn))/max(length(fwidth(vWp)),1e-4)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.4+.07,rim*(.35+.5*dabA.g));`
           } }
          ${soft || round ? '' : POOLS}
          // light goes back and forth between bright walls, so their corners stay brighter than dark ones and take on their colour
          vec3 al=min(diffuseColor.rgb*1.4,vec3(1.)),nook=max(vec3(open),((open*(2.0404*al-.3324)+(.6417-4.7951*al))*open+(2.7552*al+.6903))*open);`
        )
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\nif(painted>0.)normal=normalize(normal-(viewMatrix*vec4(flatU*(dabA.b-.5)+flatV*(dabA.a-.5),0.)).xyz*.24);'
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(tx.g-.12*bare,.06,1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*(1.-.75*sharp*two)*(1.-bare*.5);')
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
          // painted shade is violet, and deeper in every corner
          vec3 fill=mix(vGi,dot(vGi,vec3(.3,.59,.11))*mix(vec3(.80,.52,1.15),vec3(.90,.80,1.42),open),painted*.78);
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
          '#include <normal_fragment_maps>\n normal=normalize(mix(normal+tbn*vec3((gr.xy*2.-1.)*fine*rich*.34,0.),nonPerturbedNormal,pool)); roughnessFactor=min(1.,sqrt(roughnessFactor*roughnessFactor+1.6*max(0.,.985-length(texture2D(normalMap,vNormalMapUv).xyz*2.-1.)))); if(pool>0.)roughnessFactor=mix(roughnessFactor,.05,pool); roughnessFactor=mix(roughnessFactor,min(roughnessFactor,.2),shine*rich*step(.97,normalize(vWn).y)*(1.-bare));'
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
      m = this.material('accent', null, {
        cA: { value: color },
        cB: { value: dim },
        sharp: { value: 0 },
        wear: { value: new THREE.Vector4() },
        fine: { value: 0.5 },
        shine: { value: 0 }
      });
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
