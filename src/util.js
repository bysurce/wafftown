import * as THREE from 'three';
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];
export const rnd = (a, b, r = Math.random) => a + (b - a) * r();
export function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const naira = n => '₦' + Math.round(n).toLocaleString('en-NG');

export function canvas(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; }
export function tex(c, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8; return t;
}
export function speckle(g, w, h, n, cols, r, a = .15, s = 2) { return; // vector look: no grain
  for (let i = 0; i < n; i++) { g.globalAlpha = a * r(); g.fillStyle = pick(cols, r); const z = s * (0.4 + r()); g.fillRect(r() * w, r() * h, z, z); }
  g.globalAlpha = 1;
}
// Tileable normal map built from summed waves
export function waveNormal(size, waves, amp, seed) {
  const r = rng(seed), ws = [];
  for (let i = 0; i < waves; i++) { const f = 1 + Math.floor(r() * 14); ws.push([Math.round((r() * 2 - 1) * f), Math.round((r() * 2 - 1) * f), r() * 6.28, amp / (1 + f * .5)]); }
  return tex(canvas(size, size, g => {
    const im = g.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let dx = 0, dy = 0;
      for (const [a, b, p, m] of ws) { const c = Math.cos((a * x + b * y) / size * 6.2832 + p) * m; dx += a * c; dy += b * c; }
      const l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
      im.data[i] = (-dx / l * .5 + .5) * 255; im.data[i + 1] = (-dy / l * .5 + .5) * 255; im.data[i + 2] = (1 / l * .5 + .5) * 255; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }), { srgb: false });
}

// Accumulates static geometry into one draw call per material
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _n = new THREE.Matrix3();
export class Bucket {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  quad(a, b, c, d, uv, col = '#fff') {
    const k = this.p.length / 3; _c.set(col);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; let l = Math.hypot(nx, ny, nz); if (l < 1e-9) { nx = nz = 0; ny = l = 1; }
    for (const q of [a, b, c, d]) { this.p.push(...q); this.n.push(nx / l, ny / l, nz / l); this.c.push(_c.r, _c.g, _c.b); }
    this.u.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // four vertical walls; uv in metres / s
  walls(x, z, w, d, y0, y1, col, s = 12, sv = s) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, u = Math.max(1, Math.round(w / s * 4)) / 4, v = Math.max(1, Math.round(d / s * 4)) / 4, h0 = 0, h1 = (y1 - y0) / sv;
    this.quad([a, y0, e], [b, y0, e], [b, y1, e], [a, y1, e], [0, h0, u, h1], col);
    this.quad([b, y0, c], [a, y0, c], [a, y1, c], [b, y1, c], [0, h0, u, h1], col);
    this.quad([b, y0, e], [b, y0, c], [b, y1, c], [b, y1, e], [0, h0, v, h1], col);
    this.quad([a, y0, c], [a, y0, e], [a, y1, e], [a, y1, c], [0, h0, v, h1], col);
  }
  flat(x, z, w, d, y, col, s = 8) { const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2; this.quad([a, y, e], [b, y, e], [b, y, c], [a, y, c], [a / s, -e / s, b / s, -c / s], col); }
  box(x, y, z, w, h, d, col, s = 4) { this.walls(x, z, w, d, y - h / 2, y + h / 2, col, s); this.flat(x, z, w, d, y + h / 2, col, s); }
  geo(g, x = 0, y = 0, z = 0, col = '#fff', ry = 0, sx = 1, sy = sx, sz = sx, rx = 0) {
    _m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), new THREE.Vector3(sx, sy, sz)); _n.getNormalMatrix(_m); _c.set(col);
    const k = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(_m); this.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize(); if (!(_v.lengthSq() > .5)) _v.set(0, 1, 0); this.n.push(_v.x, _v.y, _v.z);
      this.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); this.c.push(_c.r, _c.g, _c.b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(k + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.i.push(k + i);
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g;
  }
  mesh(mat, cast = true, receive = true) { const m = new THREE.Mesh(this.build(), mat); m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false; return m; }
}
