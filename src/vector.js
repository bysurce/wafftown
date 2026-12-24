// The vector look: every surface is one flat colour in two tones, with a clean ink line round every shape.
import * as THREE from 'three';
export const VU = { vSun: { value: new THREE.Vector3(.4, .8, .4) }, vTint: { value: new THREE.Color('#fff') } };
const patch = function (s) { if (this.userData.paint) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb*=mix(vec3(1.),vColor.rgb,step(.985,diffuseColor.b));');
  s.uniforms.vSun = VU.vSun; s.uniforms.vTint = VU.vTint;
  s.fragmentShader = 'uniform vec3 vSun;uniform vec3 vTint;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
  #ifdef FLAT_SHADED
  vec3 vN=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
  #else
  vec3 vN=normalize(vNormal);
  #ifdef DOUBLE_SIDED
  vN*=gl_FrontFacing?1.:-1.;
  #endif
  #endif
  vec3 wN=inverseTransformDirection(vN,viewMatrix);float vL=dot(wN,vSun);
  float vS=wN.y>.62?1.04:vL>.42?1.:vL>-.05?.9:.76;
  outgoingLight=diffuseColor.rgb*vS*vTint+totalEmissiveRadiance;
  #include <opaque_fragment>`);
};
for (const M of [THREE.MeshStandardMaterial, THREE.MeshPhysicalMaterial]) { M.prototype.onBeforeCompile = patch; M.prototype.customProgramCacheKey = function () { return this.userData.paint ? 'vp' : 'vector'; }; }
export class Ink {
  constructor(R, samples) {
    this.R = R; this.t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples }); this.t.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.u = { c: { value: this.t.texture }, d: { value: this.t.depthTexture }, px: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2() }, w: { value: 1 }, far: { value: 95 } };
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `
      varying vec2 u;uniform sampler2D c,d;uniform vec2 px,nf;uniform float w,far;
      float z(vec2 o){float q=texture2D(d,u+o*px*w).x;return nf.x*nf.y/(nf.y-q*(nf.y-nf.x));}
      void main(){vec4 k=texture2D(c,u);float a=z(vec2(0.));
        if(a<far){float l=z(vec2(-1.,0.)),r=z(vec2(1.,0.)),t=z(vec2(0.,1.)),b=z(vec2(0.,-1.));
          float e=max(abs(1./l+1./r-2./a),abs(1./t+1./b-2./a))*a;
          float g=smoothstep(.02,.045,e)*(1.-smoothstep(far*.45,far,a));k.rgb=mix(k.rgb,k.rgb*k.rgb*.16+vec3(.004,.004,.02),g*.82);}
        gl_FragColor=vec4(k.rgb,1.);
        #include <colorspace_fragment>
      }` })); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q); this.cam = new THREE.Camera();
  }
  size(w, h, pr) { const W = Math.round(w * pr), H = Math.round(h * pr); this.t.setSize(W, H); this.u.px.value.set(1 / W, 1 / H); this.u.w.value = Math.max(1, pr * .95); }
  render(scene, cam) { const i = this.R.info.autoReset; this.R.setRenderTarget(this.t); this.R.render(scene, cam); this.R.setRenderTarget(null); this.u.nf.value.set(cam.near, cam.far); this.R.info.autoReset = false; this.R.render(this.s, this.cam); this.R.info.autoReset = i; }
}
