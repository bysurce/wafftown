// Surfaces that read as real: photographed-style maps, weathering, puddles, and rooms you can see through the glass.
import * as THREE from 'three';
export const RU = { uN: { value: 0 }, uDay: { value: 1 }, uT: { value: 0 }, uWet: { value: .35 } };
const T = {}; export const tx = n => T[n];
const NAMES = { road: 'cn', plaster: 'cn', conc: 'cn', sand: 'cn', dirt: 'cn', grass: 'cn', tin: 'cn', pave: 'cn', tile: 'cn', wood: 'cn', cloth: 'n', f0: 'cnm', f1: 'cnm', f2: 'cnm', f3: 'cnm', shop: 'cne' };
// Light copies first, so the town opens fast on slow internet; the sharp ones arrive while you play.
const later = [], bmp = async (u, flip) => createImageBitmap(await (await fetch(u)).blob(), { imageOrientation: flip ? 'flipY' : 'none', colorSpaceConversion: 'none' });
export async function lightTex(n, Q, { flip = true, srgb = true } = {}) {
  const t = new THREE.Texture(await bmp(`/tx/s/${n}.webp`, flip)); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Q ? 8 : 3; t.minFilter = THREE.LinearMipmapLinearFilter; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; later.push([t, `/tx/${Q ? '' : 'm/'}${n}.webp`, flip]); return t;
}
export async function sharpen() { const go = async () => { for (let q; (q = later.shift());) { try { const im = await bmp(q[1], q[2]); q[0].dispose(); q[0].image = im; q[0].needsUpdate = true; } catch { } await new Promise(r => setTimeout(r, 120)); } }; await Promise.all([go(), go()]); }
export const gz = async u => new Response((await fetch(u)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
export async function loadSurfaces(Q, onProgress) {
  const L = []; for (const k of 'cenm') for (const [n, ks] of Object.entries(NAMES)) if (ks.includes(k)) L.push(lightTex(n + '_' + k, Q, { srgb: k === 'c' || k === 'e' }).then(t => { T[n + '_' + k] = t; })); let d = 0; for (const p of L) p.then(() => onProgress?.(++d / L.length)); await Promise.all(L);
}
const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;
const VERT = s => { s.vertexShader = 'varying vec3 vWP;varying vec3 vWN;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;vWN=normalize(mat3(modelMatrix)*objectNormal);'); };
const NMAP = 'vec4 nT=texture2D(normalMap,vNormalMapUv);vec2 nxy=(nT.xy*2.-1.)*normalScale;normal=normalize(tbn*vec3(nxy,sqrt(max(.0,1.-dot(nxy,nxy)))));';
// kind: ground (varied, puddled), wall (splashed and streaked), glass (rooms behind the windows)
export function surface(n, kind, o = {}) {
  if (o.rep) for (const e of 'cn') T[n + '_' + e].repeat.set(o.rep, o.rep); const m = new THREE.MeshStandardMaterial({ map: T[n + '_c'], normalMap: T[n + '_n'], vertexColors: true, roughness: 1, normalScale: new THREE.Vector2(o.bump ?? 1, o.bump ?? 1), ...o.m }), k = `${n}|${kind}|${o.wet ? 1 : 0}|${o.size || 0}|${o.mix || ''}`;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, RU); VERT(s); if (kind === 'glass') s.uniforms.mk = { value: T[n + '_m'] };
    let f = 'varying vec3 vWP;varying vec3 vWN;uniform float uN,uDay,uT,uWet;\n' + (kind === 'glass' ? 'uniform sampler2D mk;\n' : '') + NOISE + '\n' + s.fragmentShader; const rep = (a, b) => { f = f.replace(`#include <${a}>`, b); };
    if (kind === 'ground') { rep('map_fragment', `vec2 gp=vWP.xz;float mA=vn(gp*.13),mB=vn(gp*.47+7.),mC=vn(gp*2.1+3.);${o.mix ? 'float gw=smoothstep(.34,.62,1.-vColor.b/max(vColor.r,.01)+(mB-.5)*.42+(mC-.5)*.3)*step(.9,vWN.y);vec2 gu=vMapUv*1.2;' : ''}vec3 tA=texture2D(map,vMapUv).rgb,tB=texture2D(map,vMapUv.yx*.37+.31).rgb;float dz=smoothstep(45.,240.,distance(cameraPosition,vWP))*.85;tA=mix(tA,texture2D(map,vMapUv,5.).rgb,dz);tB=mix(tB,tA,dz);diffuseColor.rgb*=mix(tA,tB,smoothstep(.3,.7,mB)*.6)*(.76+.34*mA+.14*mC);${o.mix ? 'if(gw>.003)diffuseColor.rgb=mix(diffuseColor.rgb,mix(texture2D(gC,gu).rgb,texture2D(gC,gu.yx*.43+.2).rgb,.4)*vec3(.70,.64,.46)*(.7+.5*mA+.2*mC),gw);' : ''}
      float pud=${o.wet ? 'smoothstep(.70,.735,vn(gp*.19+11.)*.62+mB*.24+mC*.14)*uWet*2.' : '0.'};pud=min(pud,1.)*step(.9,vWN.y);float damp_=${o.wet ? 'smoothstep(.56,.72,vn(gp*.19+11.)*.62+mB*.24+mC*.14)*uWet' : '0.'};diffuseColor.rgb*=(1.-.45*pud)*(1.-.3*damp_);`); rep('roughnessmap_fragment', 'float roughnessFactor=mix(mix(roughness*texture2D(normalMap,vNormalMapUv).z,.42,damp_),.03,pud);'); if (o.mix) { s.uniforms.gC = { value: T[o.mix + '_c'] }; f = 'uniform sampler2D gC;\n' + f; rep('color_fragment', 'diffuseColor.rgb*=vColor.rrr;'); } rep('normal_fragment_maps', NMAP + `normal=normalize(mix(normal,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz),pud*.985));`); }
    else {
      const age = `float al=abs(vWN.x)>abs(vWN.z)+.02?vWP.z:vWP.x,up_=abs(vWN.y);float st=vn(vec2(al*2.7,vWP.y*.16+al*.02))*.65+vn(vec2(al*9.,vWP.y*.4))*.35,mA=vn(vec2(al,vWP.y)*.33),spl=smoothstep(1.05,.0,vWP.y+mA*.7-.25)*(1.-up_);diffuseColor.rgb*=.86+.2*mA;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.52,.47,.40),smoothstep(.62,.95,st)*.5*(1.-up_));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.155,.095),spl*.62);`;
      if (kind === 'glass') { rep('map_fragment', 'vec3 M_=texture2D(mk,vMapUv).rgb;diffuseColor.rgb*=texture2D(map,vMapUv).rgb;'); rep('color_fragment', `diffuseColor.rgb*=mix(vec3(1.),vColor.rgb,M_.g);{vec3 k0=diffuseColor.rgb;${age}diffuseColor.rgb=mix(diffuseColor.rgb,k0,M_.r);}`); rep('metalnessmap_fragment', 'float metalnessFactor=M_.b*.85;');
        rep('emissivemap_fragment', `if(M_.r>.25){vec3 rd=normalize(vWP-cameraPosition),N_=normalize(vWN),T_=normalize(cross(vec3(0.,1.,0.),N_));vec2 c_=vMapUv*4.,ce=floor(c_),fr=fract(c_);float id=h21(ce+floor(dot(vWP,N_)*2.)*.37+floor(dot(vWP,T_)/3.2)*.0),i2=h21(ce*1.7+id*9.);
          vec3 d=vec3(dot(rd,T_),rd.y,max(.02,-dot(rd,N_))),p=vec3(fr.x*3.,fr.y*3.2,0.),bx=vec3(3.,3.2,3.6);vec3 tt=(mix(vec3(0.),bx,step(0.,d))-p)/(d+sign(d+1e-6)*1e-5);tt.z=(bx.z-p.z)/d.z;float t=min(tt.x,min(tt.y,tt.z));vec3 q=p+d*t,wc=mix(vec3(.62,.52,.38),vec3(.42,.5,.52),i2);
          vec3 c=t==tt.z?wc*(.85+.15*sin(q.x*2.)):t==tt.x?wc*.72:d.y<0.?vec3(.26,.19,.13):vec3(.8,.78,.72);if(t==tt.z){float a=step(.35,fr.x*0.+fract(id*7.));vec2 b=abs(q.xy-vec2(1.5+id-.5,.55));if(b.x<.75&&b.y<.55)c=vec3(.2,.13,.09)*(1.+id);b=abs(q.xy-vec2(1.1+i2,1.95));if(b.x<.34&&b.y<.26)c=mix(vec3(.1,.12,.15),vec3(.5,.4,.3),i2);}
          float sh=exp(-q.z*.42);float zc=.16/d.z;vec3 pc=p+d*zc;float w=.28+id*1.1;if(i2>.28&&(pc.x<w||pc.x>3.-w*.8)){c=mix(mix(vec3(.55,.16,.12),vec3(.75,.68,.52),fract(id*13.)),vec3(.18,.3,.36),step(.72,i2))*(.55+.45*sin(pc.x*34.+sin(pc.y*3.)*.6));sh=.95;}
          float on=step(.44,fract(id*31.7+i2*3.));vec3 lc=mix(vec3(1.,.74,.42),vec3(.78,.9,1.),step(.78,i2));totalEmissiveRadiance+=c*(sh*.16*uDay+uN*on*lc*(.62+.35*sh)*exp(-q.z*.12)+uN*.012)*M_.r;}`); rep('roughnessmap_fragment', 'float roughnessFactor=mix(texture2D(normalMap,vNormalMapUv).z,.045,step(.5,M_.r));'); rep('normal_fragment_maps', NMAP); }
      else if (kind === 'box' || kind === 'room') { rep('map_fragment', `vec3 an=abs(vWN);bool pU=an.y>.65,pX=an.x>an.z+.02;vec2 bu=(pU?vec2(vWP.x,-vWP.z):vec2(pX?-vWP.z*sign(vWN.x):vWP.x*sign(vWN.z),vWP.y))*${(1 / o.size).toFixed(4)};vec4 bn=texture2D(normalMap,bu);diffuseColor.rgb*=texture2D(map,bu).rgb;`); rep('color_fragment', '#include <color_fragment>\n' + (kind === 'box' ? age : '')); rep('roughnessmap_fragment', 'float roughnessFactor=min(1.,roughness*(.35+bn.z*.75));');
        rep('normal_fragment_maps', `{vec2 q=(bn.xy*2.-1.)*normalScale;vec3 a=pU?vec3(1.,0.,0.):pX?vec3(0.,0.,-sign(vWN.x)):vec3(sign(vWN.z),0.,0.),b=pU?vec3(0.,0.,-1.):vec3(0.,1.,0.);normal=normalize(normal+(viewMatrix*vec4(a*q.x+b*q.y,0.)).xyz);}`); }
      else { rep('color_fragment', '#include <color_fragment>\n' + (kind === 'wall' ? age : '')); if (n) { rep('roughnessmap_fragment', 'float roughnessFactor=roughness*texture2D(normalMap,vNormalMapUv).z;'); rep('normal_fragment_maps', NMAP); } }
    } s.fragmentShader = f;
  }; m.customProgramCacheKey = () => k; return m;
}
// any plain painted or printed material, weathered the same way
export function weather(m, amt = 1) { m.onBeforeCompile = s => { VERT(s); s.fragmentShader = 'varying vec3 vWP;varying vec3 vWN;\n' + NOISE + '\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n{float g=vn(vWP.xz*1.3+vWP.y*2.1)*.6+vn(vWP.zy*5.+vWP.x*3.)*.4;diffuseColor.rgb*=${(1 - .16 * amt).toFixed(2)}+${(.26 * amt).toFixed(2)}*g;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.16,.1),smoothstep(.5,.0,vWP.y+g*.3)*${(.35 * amt).toFixed(2)}*step(vWN.y,.5));}`); }; m.customProgramCacheKey = () => 'weather' + amt; return m; }
// Everything a person wears, in one material. mk: 0 hard, 1 cotton, 2 trousers, 3 hair, 4 eye. Folds are worked out from
// where the cloth sits on the body, so sleeves bunch, shirts hang and trousers break over the shoe.
const N3 = `float h31(vec3 p){p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);i+=57.;return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+1.),f.x),f.y),f.z);}
float rd(float n){float a=1.-abs(2.*n-1.);return a*a*(3.-2.*a);}
float fold(vec3 p,float k){float y=p.y,ax=abs(p.x);
 if(k>1.5){float lo=smoothstep(.40,.10,y),kn=exp(-pow((y-.50)/.09,2.)),cr=exp(-pow((y-.87)/.06,2.))*step(0.,p.z);
  return rd(n3(vec3(p.x*9.,y*30.+p.z*9.,p.z*9.)))*(lo*.95+kn*.6)+rd(n3(vec3(p.x*13.,(y+ax*1.2)*11.,p.z*13.)))*.42+rd(n3(vec3(p.x*8.,y*46.-ax*38.,p.z*6.)))*cr*.5;}
 float arm=smoothstep(.185,.225,ax)*smoothstep(1.52,1.40,y);
 float t=rd(n3(vec3(p.x*8.,(y-ax*.9)*19.,p.z*8.)))*.5*smoothstep(1.46,1.3,y)+rd(n3(vec3(p.x*17.,y*4.,p.z*15.)))*.6*smoothstep(1.32,1.02,y)+rd(n3(vec3(p.x*6.,y*40.+p.x*9.,p.z*6.)))*.55*exp(-pow((y-1.)/.07,2.));
 float a=rd(n3(vec3(p.x*13.,y*24.+p.z*16.,p.z*13.)))*.85;return mix(t,a,arm);}`;
export function wear(m, lite) {
  m.onBeforeCompile = s => {
    s.uniforms.cn = { value: T.cloth_n }; s.vertexShader = 'attribute float mk;varying float vMk;varying vec3 vBP;varying vec3 vBN;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP=position;vBN=normal;vMk=mk;');
    s.fragmentShader = 'varying float vMk;varying vec3 vBP;varying vec3 vBN;uniform sampler2D cn;\n' + N3 + '\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    float isC=step(.5,vMk)*step(vMk,2.5),isH=step(2.5,vMk)*step(vMk,3.5),isE=step(3.5,vMk),isD=step(1.5,vMk)*isC;float fH=isC>.5?fold(vBP,vMk):0.;
    if(isC>.5){vec3 w=abs(vBN);vec2 q=w.x>w.z?vBP.zy:vBP.xy;float wv=texture2D(cn,q*9.).x-.5;diffuseColor.rgb*=(.74+.3*smoothstep(.05,.75,fH))*(1.+wv*.5);
     if(isD>.5){float fd=exp(-pow((vBP.y-.70)/.13,2.))*smoothstep(-.02,.09,vBP.z)*.55+exp(-pow((vBP.y-.48)/.06,2.))*.35*step(0.,vBP.z);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.5+vec3(.035,.04,.05),fd*(.6+.6*n3(vBP*38.)));
      float px=abs(vBP.x),l=abs(vBP.y-(.985-(px-.075)*1.5-max(0.,px-.12)*1.4)),st=smoothstep(.0035,.0012,l)*step(.07,px)*step(px,.155)*step(.02,vBP.z);st=max(st,smoothstep(.003,.001,abs(vBP.x-.018))*step(.86,vBP.y)*step(0.,vBP.z));diffuseColor.rgb*=1.-st*.55;}
     else diffuseColor.rgb*=.95+.1*n3(vBP*14.);}
    if(isH>.5)diffuseColor.rgb*=.55+1.5*n3(vBP*430.);if(!gl_FrontFacing)diffuseColor.rgb*=.28;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=isE>.5?.07:isH>.5?.82:isC>.5?.94:roughness;')
      .replace('#include <normal_fragment_maps>', lite ? '' : `{float hs=isC>.5?.0075:isH>.5?.004:0.;if(hs>0.){vec3 dx=dFdx(vBP),dy=dFdy(vBP);float h0,hx,hy;
      if(isH>.5){h0=n3(vBP*330.);hx=n3((vBP+dx)*330.);hy=n3((vBP+dy)*330.);}else{h0=fH;hx=fold(vBP+dx,vMk);hy=fold(vBP+dy,vMk);}
      vec3 P_=-vViewPosition,sx=dFdx(P_),sy=dFdy(P_),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 gr=sign(dt)*((hx-h0)*r1+(hy-h0)*r2)*hs;normal=normalize(abs(dt)*normal-gr);
      if(isC>.5){vec3 w=abs(vBN);vec2 q=w.x>w.z?vBP.zy:vBP.xy;vec3 c=texture2D(cn,q*7.).xyz-.5;normal=normalize(normal+(viewMatrix*vec4(c.x,c.y,0.,0.)).xyz*.35);}}}`)
      .replace('#include <opaque_fragment>', 'if(isC>.5){float fz=pow(1.-saturate(dot(normalize(vViewPosition),normal)),3.);outgoingLight+=diffuseColor.rgb*fz*.14*(ambientLightColor+.15);}\n#include <opaque_fragment>');
  }; m.customProgramCacheKey = () => 'wear' + (lite ? 0 : 1); return m;
}
// skin: pores and oil, light passing a little way in so shadow edges turn warm, soft rim
export function skin(m) { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float hrT=smoothstep(.12,.36,dot(texture2D(map,vMapUv).rgb,vec3(.333)));float roughnessFactor=mix(.95,texture2D(normalMap,vNormalMapUv).z*.92,hrT);diffuseColor.rgb*=mix(vec3(.34,.36,.4),vec3(1.),hrT);').replace('#include <normal_fragment_maps>', NMAP).replace('#include <opaque_fragment>', `vec3 nV=normalize(vViewPosition);float rm=pow(1.-saturate(dot(nV,normal)),2.6);
  #if NUM_DIR_LIGHTS > 0
  float wr=dot(normal,directionalLights[0].direction);outgoingLight+=diffuseColor.rgb*directionalLights[0].color*vec3(.34,.09,.035)*smoothstep(-.38,.05,wr)*smoothstep(.42,.0,wr)*.3;
  #endif
  outgoingLight+=diffuseColor.rgb*vec3(1.,.6,.42)*rm*.2*(ambientLightColor+.1);\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'skin3'; return m; }

// leaves: move in the wind and glow when the sun is behind them
export function foliage(m) { m.onBeforeCompile = s => { Object.assign(s.uniforms, RU); s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  float wh=smoothstep(.3,3.,position.y);transformed+=vec3(sin(uT*1.1+position.x*.25+position.z*.2),sin(uT*2.3+position.x*1.7+position.z*1.3)*.5,cos(uT*.9+position.z*.3))*.05*wh+sin(uT*4.1+position.zxy*3.)*.012*wh;`); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
  #if NUM_DIR_LIGHTS > 0
  outgoingLight+=diffuseColor.rgb*vec3(1.15,1.2,.45)*directionalLights[0].color*pow(saturate(dot(normalize(-vViewPosition),directionalLights[0].direction)),3.)*.22;
  #endif
  #include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'foliage'; return m; }

// ---------- final image: ambient occlusion and bloom come before this
export const Grade = { uniforms: { tDiffuse: { value: null }, sun: { value: new THREE.Vector3(.5, .5, 0) }, t: { value: 0 }, asp: { value: 1 }, rays: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;uniform vec3 sun;uniform float t,asp,rays;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+t)*43758.5453);}
  void main(){vec3 c=texture2D(tDiffuse,u).rgb;
  if(sun.z>.01&&rays>.5){vec2 d=(sun.xy-u)/26.;vec2 p=u+d*h(u)*.9;vec3 a=vec3(0.);float w=1.;for(int i=0;i<24;i++){vec3 q=texture2D(tDiffuse,clamp(p,0.,1.)).rgb;a+=q*smoothstep(.72,1.,dot(q,vec3(.333)))*w;w*=.955;p+=d;}c+=a/24.*sun.z*vec3(1.,.82,.58)*.55;}
  float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.1);c=mix(c*vec3(.93,.99,1.07),c*vec3(1.05,1.,.93),smoothstep(.12,.7,l));c=mix(c,c*c*(3.-2.*c),.32);vec2 q=(u-.5)*vec2(min(asp,1.6)/1.6,1.);c*=1.-dot(q,q)*.7;c+=(h(u*1.7)-.5)*.014;gl_FragColor=vec4(c,1.);}` };

// ---------- grass you can walk through, only close to you
export function initLawn(scene, Q, ok) {
  const G = [0, 74, 118][Q], C = [0, .62, .5][Q]; if (!G) return { update() { } }; const P = [], N = [], K = [], I = [], r = (a, b) => a + Math.random() * (b - a);
  for (let b = 0; b < 7; b++) { const a = b * .9 + r(0, .6), x0 = r(-.14, .14), z0 = r(-.14, .14), H = r(.55, 1.05), ln = r(.12, .34), ca = Math.cos(a), sa = Math.sin(a), w = r(.011, .019), k = P.length / 3; for (let s = 0; s < 4; s++) { const t = s / 3, W = w * (1 - t * .92), o = ln * t * t; for (const e of [-1, 1]) { P.push(x0 + ca * o - sa * W * e, H * t, z0 + sa * o + ca * W * e); N.push(ca * .35, .94, sa * .35); K.push(t); } if (s < 3) { const i = k + s * 2; I.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('tk', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I);
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .75, color: '#fff' }); m.onBeforeCompile = s => { Object.assign(s.uniforms, RU); s.vertexShader = 'attribute float tk;varying float vT;uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vT=tk;vec3 ip=instanceMatrix[3].xyz;float wv=sin(uT*1.7+ip.x*.35+ip.z*.28)*.6+sin(uT*3.9+ip.x*1.1)*.25;transformed.x+=wv*tk*tk*.16;transformed.z+=wv*tk*tk*.09;`); s.fragmentShader = 'varying float vT;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=mix(vec3(.34,.36,.2),vec3(1.12,1.1,.8),vT);'); }; m.customProgramCacheKey = () => 'lawn';
  const im = new THREE.InstancedMesh(g, m, G * G); im.frustumCulled = false; im.receiveShadow = true; im.userData.noAO = true; scene.add(im); const O = new THREE.Object3D(), key = new Int32Array(G * G * 2).fill(1 << 30), col = new THREE.Color(), h = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); }; im.setColorAt(0, col); let bx = 1e9, bz = 1e9;
  return { mesh: im, update(x, z) { const ci = Math.floor(x / C), cj = Math.floor(z / C); if (ci === bx && cj === bz) return; bx = ci; bz = cj; let n = 0; const H = G >> 1; for (let a = 0; a < G; a++) for (let b = 0; b < G; b++) { const i = ci - H + (((a - ci + H) % G) + G) % G, j = cj - H + (((b - cj + H) % G) + G) % G, k = a * G + b; if (key[k * 2] === i && key[k * 2 + 1] === j) continue; if (n > 900 && Math.abs(key[k * 2]) < 1 << 29) continue; key[k * 2] = i; key[k * 2 + 1] = j; n++; const X = (i + h(i, j)) * C, Z = (j + h(j, i + 7)) * C, q = ok(X, Z), v = h(i * 3.1, j * 1.7); if (!q || v > q) O.scale.setScalar(0); else { const s = (.24 + h(i + 3, j) * .34) * (q < .5 ? .7 : 1); O.scale.set(s * 1.5, s, s * 1.5); O.rotation.set(0, v * 40, 0); O.position.set(X, -.01, Z); col.setHSL(.2 + h(j, i) * .07, .42 + h(i, 9) * .2, .3 + h(8, j + i) * .13); im.setColorAt(k, col); } O.updateMatrix(); im.setMatrixAt(k, O.matrix); } if (n) { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; } if (n > 900) bx = 1e9; } };
}
