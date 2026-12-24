import * as THREE from 'three';
import { VU } from './vector.js';
import { clamp, lerp } from './util.js';
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
export class Sky {
  constructor(scene, renderer, shadowSize) {
    this.scene = scene; this.hour = Sky.now(); this.night = 0;
    this.u = { sun: { value: new THREE.Vector3() }, top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, night: { value: 0 }, time: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `varying vec3 d;uniform vec3 sun,top,hor,glow;uniform float night,time;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);float sd=max(dot(v,sun),0.);
      vec3 c=mix(hor,top,smoothstep(0.,.55,y));
      c=mix(c,vec3(1.,.95,.72),smoothstep(.9965,.9968,sd)*(1.-night));c=mix(c,vec3(1.,.93,.6),smoothstep(.990,.9903,sd)*.35*(1.-night));
      if(v.y>.01){vec2 p=vec2(atan(v.x,v.z)*3.4,v.y*7.)+vec2(time*.004,0.);float cl=0.;for(int i=0;i<2;i++){vec2 q=p*(i==0?1.:.62)+float(i)*3.7;vec2 g=floor(q);for(int a=-1;a<=1;a++)for(int b=-1;b<=0;b++){vec2 o=g+vec2(float(a),float(b));float k=h(o);if(k<.6)continue;vec2 m=o+vec2(.2+h(o+5.)*.6,.35+h(o+9.)*.3);for(int e=0;e<4;e++){float fe=float(e);vec2 w=(q-m-vec2((fe-1.5)*.2,0.))*vec2(1.,1.5);float r=.13+.1*sin(fe*1.05+.35)+.03*h(o+fe);if(q.y>m.y-.07&&length(w)<r)cl=1.;}}}
      c=mix(c,mix(vec3(1.),vec3(.2,.24,.44),night),cl*.92*smoothstep(.02,.1,v.y)*(1.-smoothstep(.5,.75,v.y)));
      vec2 g2=floor(v.xz/(v.y+.3)*160.);c+=step(.9965,h(g2))*night*(1.-cl)*.7;}
      float md=dot(v,normalize(vec3(-.4,.55,.5)));c+=vec3(.8,.88,1.)*smoothstep(.9975,.9977,md)*night;
      gl_FragColor=vec4(c,1.);}`
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight('#fff', 3); this.sun.castShadow = shadowSize > 0;
    if (shadowSize) { this.sun.shadow.mapSize.set(shadowSize, shadowSize); const c = this.sun.shadow.camera; c.left = c.bottom = -75; c.right = c.top = 75; c.near = 10; c.far = 420; this.sun.shadow.normalBias = .06; this.sun.shadow.bias = -.0004; }
    this.hemi = new THREE.HemisphereLight('#bcd', '#6b5642', .6);
    scene.add(this.sun, this.sun.target, this.hemi); scene.fog = new THREE.FogExp2('#fff', .0026);
    
  }
  // Hour of day on the player's own device, so the town follows their local time zone
  static now() { const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; }
  update(dt, px, pz) {
    this.hour = this.fixed ?? Sky.now(); this.u.time.value += dt;
    const a = (this.hour - 6) / 12 * Math.PI, el = Math.sin(a), s = this.u.sun.value.set(Math.cos(a) * .86, el, .38).normalize();
    const day = clamp((el + .06) / .4, 0, 1), dusk = clamp(1 - Math.abs(el - .08) / .42, 0, 1); this.night = clamp((.1 - el) / .22, 0, 1); this.u.night.value = this.night;
    this.u.top.value.copy(mix('#141a4a', '#2f9bf0', day)).lerp(new THREE.Color('#7a63d8'), dusk * .6);
    this.u.hor.value.copy(mix('#343a86', '#bfeaff', day)).lerp(new THREE.Color('#ffb469'), dusk * .9);
    this.u.glow.value.copy(mix('#ffe2b0', '#ff8a3c', dusk));
    const moon = el < .02;
    this.sun.position.set(px, 0, pz).addScaledVector(moon ? new THREE.Vector3(-.4, .75, .5) : new THREE.Vector3(s.x, Math.max(s.y, .1), s.z).normalize(), 200); this.sun.target.position.set(px, 0, pz);
    this.sun.color.copy(moon ? new THREE.Color('#7f9be0') : mix('#fff3dd', '#ff9d52', dusk)); this.sun.intensity = moon ? 1.25 : lerp(.5, 3.9, clamp(el / .3, 0, 1));
    this.hemi.intensity = lerp(1.5, .55, day); this.hemi.color.copy(mix('#34447c', '#cfe2f5', day));
    this.scene.fog.color.copy(this.u.hor.value).multiplyScalar(1); this.scene.environmentIntensity = lerp(1.05, .72, day);
    VU.vSun.value.copy(moon ? this.sun.position : s).normalize(); if (moon) VU.vSun.value.set(-.4, .75, .5).normalize(); VU.vTint.value.copy(mix('#7f86d8', '#ffffff', day)).lerp(new THREE.Color('#ffd9b0'), dusk * .45);
  }
  day() { return new Date().toLocaleDateString('en-GB', { weekday: 'short' }); }
  clock() { const h = Math.floor(this.hour), m = Math.floor(this.hour % 1 * 60); return `${(h % 12) || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }
}
