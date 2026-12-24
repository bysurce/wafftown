import * as THREE from 'three';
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
      vec3 c=mix(hor,top,pow(y,.48));c+=glow*(pow(sd,5.)*.45+pow(sd,60.)*.7)*(1.-night);
      c+=vec3(1.,.86,.62)*smoothstep(.9993,.9997,sd)*14.*(1.-night);
      if(v.y>.01){vec2 p=v.xz/(v.y+.14)*1.5+time*.006;float f=fbm(p);float cl=smoothstep(.47,.78,f)*smoothstep(.01,.2,v.y);
      float lit=clamp(fbm(p+sun.xz*.35)-f+.55,0.,1.);vec3 cc=mix(hor*.6+top*.3,vec3(1.)*(1.-night*.93)*.85+glow*.4*(1.-night),1.-lit*.85);c=mix(c,cc,cl*.86);
      vec2 g=floor(v.xz/(v.y+.3)*220.);float st=step(.9965,h(g));c+=st*night*(1.-cl)*h(g+3.)*.8;}
      float md=dot(v,normalize(vec3(-.4,.55,.5)));c+=vec3(.8,.88,1.)*smoothstep(.9991,.9994,md)*night*2.2+vec3(.12,.16,.25)*pow(max(md,0.),40.)*night;
      gl_FragColor=vec4(c,1.);}`
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight('#fff', 3); this.sun.castShadow = shadowSize > 0;
    if (shadowSize) { this.sun.shadow.mapSize.set(shadowSize, shadowSize); const c = this.sun.shadow.camera; const E = this.E = shadowSize > 3000 ? 95 : shadowSize > 1800 ? 75 : 48; c.left = c.bottom = -E; c.right = c.top = E; c.near = 10; c.far = 420; this.sun.shadow.normalBias = .06; this.sun.shadow.bias = -.0004; }
    this.hemi = new THREE.HemisphereLight('#bcd', '#6b5642', .6);
    scene.add(this.sun, this.sun.target, this.hemi); scene.fog = new THREE.FogExp2('#fff', .0031);
    this.pm = new THREE.PMREMGenerator(renderer); this.envScene = new THREE.Scene(); this.envDome = new THREE.Mesh(this.dome.geometry, mat); this.envDome.frustumCulled = false; this.envScene.add(this.envDome); this.envT = 99;
  }
  // Hour of day on the player's own device, so the town follows their local time zone
  static now() { const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; }
  update(dt, px, pz) {
    this.hour = this.fixed ?? Sky.now(); this.u.time.value += dt;
    const a = (this.hour - 6) / 12 * Math.PI, el = Math.sin(a), s = this.u.sun.value.set(Math.cos(a) * .86, el, .38).normalize();
    const day = clamp((el + .06) / .4, 0, 1), dusk = clamp(1 - Math.abs(el - .08) / .42, 0, 1); this.night = clamp((.1 - el) / .22, 0, 1); this.u.night.value = this.night;
    this.u.top.value.copy(mix('#050a1e', '#2f74c4', day)).lerp(new THREE.Color('#4f7fc0'), dusk * .55);
    this.u.hor.value.copy(mix('#1d2030', '#b4cfe2', day)).lerp(new THREE.Color('#ffc68a'), dusk * .8);
    this.u.glow.value.copy(mix('#ffe2b0', '#ff8a3c', dusk));
    const moon = el < .02;
    { const q = this.E ? 2 * this.E / this.sun.shadow.mapSize.x * 8 : 1; px = Math.round(px / q) * q; pz = Math.round(pz / q) * q; } this.sun.position.set(px, 0, pz).addScaledVector(moon ? new THREE.Vector3(-.4, .75, .5) : new THREE.Vector3(s.x, Math.max(s.y, .1), s.z).normalize(), 200); this.sun.target.position.set(px, 0, pz);
    this.sun.color.copy(moon ? new THREE.Color('#93a6d2') : mix('#fff3dd', '#ff9d52', dusk)); this.sun.intensity = moon ? 1.25 : lerp(.5, 3.9, clamp(el / .3, 0, 1));
    this.hemi.intensity = lerp(2, .55, day); this.hemi.color.copy(mix('#4b5679', '#cfe2f5', day));
    this.scene.fog.color.copy(this.u.hor.value).multiplyScalar(.92); this.scene.environmentIntensity = lerp(1.05, .72, day);
    this.envT += dt; if (this.envT > 6) { this.envT = 0; const o = this.env; this.env = this.pm.fromScene(this.envScene, .02, .1, 100); this.scene.environment = this.env.texture; o?.dispose(); }
  }
  day() { return new Date().toLocaleDateString('en-GB', { weekday: 'short' }); }
  clock() { const h = Math.floor(this.hour), m = Math.floor(this.hour % 1 * 60); return `${(h % 12) || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }
}
