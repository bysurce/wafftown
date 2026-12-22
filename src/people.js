import * as THREE from 'three';
import { canvas, tex, rng, pick, lerp, clamp, waveNormal } from './util.js';
// Anatomical bodies baked offline (tools/build_people.py) from the CC0 MakeHuman base mesh.
// Each person is one skinned mesh: real skin, tailored cloth, and lofted hats, wrappers and beads.
let BIN, META, LOD = 'hi'; export const setDetail = v => LOD = v;
const skinTex = {};
export async function loadPeople() {
  const b = await (await fetch('./people.bin')).arrayBuffer(), n = new Uint32Array(b, 0, 1)[0]; META = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); BIN = { b, o: 4 + n };
  const L = new THREE.TextureLoader(); await Promise.all(['skin_m1', 'skin_m2', 'skin_f'].map(async k => { const t = await L.loadAsync(`./${k}.jpg`); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; skinTex[k] = t; }));
}
const arr = (T, off, n) => new T(BIN.b, BIN.o + off, n);
const B_ = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, armR: 5, foreR: 6, handR: 7, armL: 8, foreL: 9, handL: 10, legR: 11, shinR: 12, footR: 13, legL: 14, shinL: 15, footL: 16 }, PAR = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15];
class Mix { // collects parts for one draw group
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.si = []; this.sw = []; this.i = []; this.col = new THREE.Color(); }
  get N() { return this.p.length / 3; }
  part(name, body, col, { gain = 1, off = 0, keep, uv, noise } = {}) {
    const m = META.pieces[(this.lod || LOD) + '/' + name], P = arr(Int16Array, m.p[body], m.n * 3), Q = arr(Int8Array, m.q[body], m.n * 3), U = arr(Float32Array, m.u, m.n * 2), I = arr(Uint16Array, m.i, m.k), X = arr(Uint8Array, m.b, m.n * 4), W = arr(Uint8Array, m.w, m.n * 4), k = this.N; this.col.set(col).multiplyScalar(gain); const ok = keep && new Uint8Array(m.n);
    for (let i = 0; i < m.n; i++) { const x = P[i * 3] / 8000, y = P[i * 3 + 1] / 8000, z = P[i * 3 + 2] / 8000, a = Q[i * 3] / 127, b = Q[i * 3 + 1] / 127, c = Q[i * 3 + 2] / 127, o = off + (noise ? noise(x, y, z) : 0); this.p.push(x + a * o, y + b * o, z + c * o); this.n.push(a, b, c); this.c.push(this.col.r, this.col.g, this.col.b); uv ? this.u.push(...uv) : this.u.push(U[i * 2], U[i * 2 + 1]); let aw = 0; for (let j = 0; j < 4; j++) { this.si.push(X[i * 4 + j]); this.sw.push(W[i * 4 + j] / 255); const q = X[i * 4 + j]; if (q > 4 && q < 11) aw += W[i * 4 + j] / 255; } if (ok) ok[i] = keep(x, y, z, aw) ? 1 : 0; }
    for (let i = 0; i < m.k; i += 3) if (!ok || (ok[I[i]] && ok[I[i + 1]] && ok[I[i + 2]])) this.i.push(k + I[i], k + I[i + 1], k + I[i + 2]);
  }
  // ring: [y, rx, rz, cx, cz, boneA, boneB, blend]
  loft(rings, col, seg = 18, { pat = 0, w } = {}) {
    if (LOD === 'lo') seg = Math.max(6, Math.round(seg * .7)); const k0 = this.N; this.col.set(col); const P = [];
    rings.forEach(([y, rx, rz, cx = 0, cz = 0, a = 0, b = a, t = 0]) => { for (let s = 0; s <= seg; s++) { const th = s / seg * Math.PI * 2, x = cx + Math.sin(th) * rx, z = cz + Math.cos(th) * rz; P.push([x, y, z]); this.p.push(x, y, z); this.c.push(this.col.r, this.col.g, this.col.b); this.u.push(...(pat ? [s / seg * pat, y * 1.25] : [0, 0])); const q = w?.(x, y, z) || [[a, 1 - t], [b, t]]; for (let j = 0; j < 4; j++) { this.si.push(q[j]?.[0] || 0); this.sw.push(q[j]?.[1] || 0); } } });
    const N = P.map(() => new THREE.Vector3()), A = new THREE.Vector3(), B = new THREE.Vector3(), flip = rings[0][0] > rings.at(-1)[0] && !rings.outer; const tri = (a, b, c) => { this.i.push(k0 + a, k0 + b, k0 + c); A.set(P[b][0] - P[a][0], P[b][1] - P[a][1], P[b][2] - P[a][2]); B.set(P[c][0] - P[a][0], P[c][1] - P[a][1], P[c][2] - P[a][2]); A.cross(B); N[a].add(A); N[b].add(A); N[c].add(A); };
    for (let r = 0; r < rings.length - 1; r++) for (let s = 0; s < seg; s++) { const a = r * (seg + 1) + s, b = a + 1, c = a + seg + 1, d = c + 1; flip ? (tri(a, c, b), tri(b, c, d)) : (tri(a, b, c), tri(b, d, c)); }
    for (let r = 0; r < rings.length; r++) { const a = r * (seg + 1); N[a].add(N[a + seg]); N[a + seg].copy(N[a]); } for (const v of N) { if (v.lengthSq() < 1e-14) v.set(0, 1, 0); v.normalize(); this.n.push(v.x, v.y, v.z); }
  }
  ball(x, y, z, rx, ry, rz, col, bone, seg = 12, n = 7) { const R = []; for (let k = 0; k <= n; k++) { const a = -Math.PI / 2 + Math.PI * k / n, c = Math.max(Math.cos(a), .01); R.push([y + Math.sin(a) * ry, c * rx, c * rz, x, z, bone]); } this.loft(R, col, seg); }
  // sneaker: cross-sections from heel to toe, with a contrasting sole
  shoe([ax, ay, az], g, bone, col, k) {
    const Z = [[-.088, .02, .05], [-.078, .034, .085], [-.045, .041, ay + .028], [0, .042, ay + .024], [.04, .043, .09], [.085, .049, .07], [.13, .051, .06], [.168, .044, .05], [.19, .028, .038], [.198, .01, .026]], n = LOD === 'lo' ? 8 : 14, sole = new THREE.Color(col === '#e8e6df' ? '#b4afa3' : col === '#5d3a22' ? '#2a1a10' : '#e4e1d8'), up = new THREE.Color(col);
    for (const [base, h0, wid, cl] of [[.024, 1, 1, up], [0, 0, 1.07, sole]]) { const k0 = this.N, pts = []; Z.forEach(([z, w, h]) => { for (let q = 0; q <= n; q++) { const t = q / n * Math.PI, c = Math.cos(t), sn = Math.sin(t), y = h0 ? base + Math.pow(sn, .62) * Math.max(.004, h * k - base) : (q === 0 || q === n ? 0 : .03), xx = Math.sign(c) * Math.pow(Math.abs(c), .72) * w * wid * k, zz = z * k * (h0 ? 1 : 1.03), tw = g * .1; pts.push([ax + (xx + g * .004) * Math.cos(tw) + zz * Math.sin(tw), y, az + zz * Math.cos(tw) - xx * Math.sin(tw)]); } });
      const N = pts.map(() => new THREE.Vector3()), A = new THREE.Vector3(), B = new THREE.Vector3(), tri = (a, b, c) => { this.i.push(k0 + a, k0 + b, k0 + c); A.fromArray(pts[b]).sub(B.fromArray(pts[a])); const C = new THREE.Vector3().fromArray(pts[c]).sub(B); A.cross(C); N[a].add(A); N[b].add(A); N[c].add(A); }; for (let r = 0; r < Z.length - 1; r++) for (let q = 0; q < n; q++) { const a = r * (n + 1) + q, c = a + n + 1; tri(a, a + 1, c); tri(a + 1, c + 1, c); }
      pts.forEach((p, i) => { this.p.push(...p); N[i].normalize(); this.n.push(N[i].x, N[i].y, N[i].z); this.c.push(cl.r, cl.g, cl.b); this.u.push(0, 0); this.si.push(bone, 0, 0, 0); this.sw.push(1, 0, 0, 0); }); }
  }
  tube(P, r, col, bone, b2 = bone, t = 0) { const k0 = this.N, m = P.length, s = 6; this.col.set(col); P.forEach((p, i) => { const a = P[(i + m - 1) % m], b = P[(i + 1) % m], T = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), O = new THREE.Vector3(p[0], 0, p[2]).normalize(), U = new THREE.Vector3().crossVectors(T, O).normalize(); O.crossVectors(U, T); for (let q = 0; q < s; q++) { const h = q / s * 6.2832, n = O.clone().multiplyScalar(Math.cos(h)).addScaledVector(U, Math.sin(h)); this.p.push(p[0] + n.x * r, p[1] + n.y * r * 1.5, p[2] + n.z * r); this.n.push(n.x, n.y, n.z); this.c.push(this.col.r, this.col.g, this.col.b); this.u.push(.5, .5); this.si.push(bone, b2, 0, 0); this.sw.push(1 - t, t, 0, 0); } }); for (let i = 0; i < m; i++) for (let q = 0; q < s; q++) { const a = k0 + i * s + q, b = k0 + i * s + (q + 1) % s, c = k0 + (i + 1) % m * s + q, d = k0 + (i + 1) % m * s + (q + 1) % s; this.i.push(a, b, c, b, d, c); } }
  eye([x, y, z, r]) { const k0 = this.N, R = [[0, '#050303'], [.2, '#050303'], [.21, '#2c1509'], [.44, '#3a1d0e'], [.47, '#cfc4b8'], [.9, '#d9d0c6'], [1.5, '#c9b8ac']], S = 14; R.forEach(([a, c]) => { this.col.set(c); for (let s = 0; s <= S; s++) { const t = s / S * 6.2832, n = [Math.sin(a) * Math.cos(t), Math.sin(a) * Math.sin(t), Math.cos(a)]; this.p.push(x + n[0] * r, y + n[1] * r, z + n[2] * r); this.n.push(...n); this.c.push(this.col.r, this.col.g, this.col.b); this.u.push(0, 0); this.si.push(4, 0, 0, 0); this.sw.push(1, 0, 0, 0); } }); for (let q = 0; q < R.length - 1; q++) for (let s = 0; s < S; s++) { const a = k0 + q * (S + 1) + s, c = a + S + 1; this.i.push(a, c, a + 1, a + 1, c, c + 1); } }
}
const patterns = [null];
function mats() {
  if (patterns.mats) return patterns.mats; const r = rng(44);
  const mk = fn => tex(canvas(256, 256, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); fn(g); })), folds = waveNormal(256, 18, .1, 8);
  const ank = (a, b, c) => mk(g => { g.fillStyle = a; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { const X = x * 54 + (y % 2) * 27, Y = y * 54 + 20; for (const [q, w] of [[b, 25], [c, 17], [a, 10], [b, 5]]) { g.fillStyle = q; g.beginPath(); g.arc(X, Y, w, 0, 7); g.fill(); } } });
  const stripe = (a, b) => mk(g => { for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? a : b; g.fillRect(k * 32, 0, 32, 256); } });
  const maps = [mk(() => { }), ank('#d9481c', '#f7c531', '#12366e'), ank('#0f6b58', '#f2efe0', '#c7271f'), ank('#4a1c6e', '#f29ac0', '#f7d23c'), stripe('#1c4f9c', '#e9eef5'), stripe('#c1272d', '#f1e7d6')];
  return patterns.mats = maps.map(map => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .86, side: THREE.DoubleSide, normalMap: folds, normalScale: new THREE.Vector2(.35, .35) }));
}

const skinM = {}; const skinMat = k => { if (skinM[k]) return skinM[k]; const m = skinM[k] = new THREE.MeshStandardMaterial({ map: skinTex[k], vertexColors: true, roughness: .58 }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(.97,roughnessFactor,smoothstep(.12,.36,dot(texture2D(map,vMapUv).rgb,vec3(.333))));'); }; return m; }; let plainM; const plain = () => plainM ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: THREE.DoubleSide });
const SKIN = ['#7a4a30', '#8c5839', '#693f28', '#9a6644', '#5b3522'];
const cache = new Map();
export function outfit(o = {}, r = Math.random) {
  const f = o.f ?? r() > .55, elder = o.elder ?? r() > .86, style = o.style ?? (f ? pick(['jeans', 'gown', 'wrapper', 'jeans'], r) : elder ? pick(['chief', 'senator'], r) : pick(['tee', 'tee', 'shorts', 'shirt', 'senator'], r));
  return { f, style, body: o.body ?? (f ? pick(['lady', 'lady', 'madam'], r) : elder ? 'elder' : pick(['fit', 'man', 'man', 'big'], r)), skin: o.skin ?? pick(SKIN, r), top: o.top ?? pick(['#ece6d8', '#232a36', '#a8332d', '#1f6d48', '#cf9320', '#2a5796', '#6c3a86', '#d06a40'], r), bot: o.bot ?? pick(['#25324d', '#26272b', '#5b4d3c', '#3e4d5e', '#6d6a5e'], r), pat: o.pat ?? (r() > .45 ? 1 + Math.floor(r() * 5) : 0), hat: o.hat ?? (f ? pick(['afro', 'gele', 'braids', 'bun', 'braids'], r) : elder ? pick(['bowler', 'fila'], r) : pick(['low', 'low', 'low', 'cap'], r)), hatc: o.hatc ?? pick(['#a8332d', '#cf9320', '#1f6d48', '#1c1c22', '#6b2f86'], r), size: o.size ?? (.97 + r() * .06), shoe: o.shoe ?? pick(['#1c1b1b', '#e8e6df', '#5d3a22'], r), beard: o.beard ?? (!f && r() > .45), vest: o.vest, shades: o.shades, beads: o.beads ?? (style === 'chief'), hi: o.hi };
}
function build(o) {
  const sv = LOD; if (o.hi) LOD = 'hi'; const b = o.body, M = META.bodies[b], J = M.j, sk = new Mix(), pa = new Mix(), pl = new Mix(), T = o.pat ? pa : pl, top = o.pat ? '#fff' : o.top, wear = o.style, long = ['shirt', 'senator', 'chief'].includes(wear), tuv = o.pat ? undefined : undefined;
  const G = 1.75, hipY = J[0][1], kneeY = J[12][1], ank = J[13][1], prof = y => { let a = M.prof[0]; for (const q of M.prof) if (Math.abs(q[0] - y) < Math.abs(a[0] - y)) a = q; return a; };
  sk.part('head', b, o.skin, { gain: G }); sk.part(long ? 'hand' : 'arm', b, o.skin, { gain: G }); if (['gown', 'wrapper', 'shorts'].includes(wear)) sk.part('shank', b, o.skin, { gain: G }); for (const e of M.eyes) pl.eye(e);
  for (const [a, g, bf, bs] of [[J[13], -1, B_.footR, B_.shinR], [J[16], 1, B_.footL, B_.shinL]]) pl.shoe(a, g, bf, o.shoe, o.f ? .9 : 1);
  // skirts and wrappers follow the hips, then share weight with each leg
  const hem = (y0, y1, flare, col, mix, pat, over = .02) => { const R = [], n = 9; let X = 0, F = 0, Bk = 0; for (let k = 0; k <= n; k++) { const y = lerp(y1, y0, k / n), q = prof(y); if (y > hipY - .16) { X = Math.max(X * .985, q[1]); F = Math.max(F * .985, q[2]); Bk = Math.min(Bk * .985, q[3]); } const d = clamp((hipY - y) / (hipY - y0 + .001), 0, 1), f = 1 + flare * d; R.unshift([y, (X + over) * f, ((F - Bk) / 2 + over) * f, 0, (F + Bk) / 2]); }
    mix.loft(R, col, 26, { pat, w: (x, y) => { const d = clamp((hipY - .02 - y) / .5, 0, 1) * .72, s = clamp(x / .13 * .5 + .5, 0, 1), sh = clamp((kneeY - y) / .3, 0, 1) * .5; return [[B_.hips, 1 - d], [B_.legL, d * s * (1 - sh)], [B_.legR, d * (1 - s) * (1 - sh)], [s > .5 ? B_.shinL : B_.shinR, d * sh]]; } }); };
  if (wear === 'tee' || wear === 'jeans') { T.part('tee', b, top); pl.part('trouser', b, o.bot); }
  else if (wear === 'shorts') { T.part('tee', b, top); pl.part('short', b, o.bot); }
  else if (wear === 'shirt') { T.part('tuck', b, top); pl.part('trouser', b, o.bot); const y = hipY + .022, q = prof(y); pl.loft([[y - .02, q[1] + .024, (q[2] - q[3]) / 2 + .024, 0, (q[2] + q[3]) / 2, 0, 1, .4], [y + .02, q[1] + .024, (q[2] - q[3]) / 2 + .024, 0, (q[2] + q[3]) / 2, 0, 1, .4]], '#17120e', 24); pl.ball(0, y, q[2] + .024, .022, .017, .005, '#c9a94e', 0, 8, 4); }
  else if (wear === 'senator') { T.part('long', b, top); hem(kneeY + .1, hipY + .06, .1, top, T, 2.6, .03); T === pa ? pa.part('trouser', b, top) : pl.part('trouser', b, o.top); }
  else if (wear === 'chief') { pl.part('long', b, o.top); hem(hipY - .13, hipY + .05, .05, o.top, pl, 0, .042); hem(ank + .03, hipY + .02, .04, '#fff', pa, 2.6, .024); }
  else if (wear === 'wrapper') { pa.part('tee', b, '#fff'); hem(ank + .05, hipY + .1, .02, '#fff', pa, 2.6, .024); }
  else { T.part('tee', b, top); hem(kneeY - .06, hipY + .1, .3, top, T, 2.6, .022); }
  { const c = new THREE.Color(o.pat && wear !== 'chief' ? '#d8d2c4' : o.top).multiplyScalar(.86); pl.tube(M[long ? 'c_long' : 'c_tee'], long ? .0085 : .0065, c, 2, 3, .35); }
  if (o.vest) { pl.part('tee', b, o.vest, { off: .013, keep: (x, y, z, a) => a < .32 && y > hipY + .07 }); const q = prof(hipY + .17); for (const x of [-.09, 0, .09]) pl.ball(x, hipY + .17, q[2] + .03, .034, .045, .02, '#12151b', 1, 8, 5); }
  // head frame for hair, hats, glasses and beads
  const top_ = M.top, ch = M.chin, H = top_ - ch, U = u => ch + H * u, cz = (M.hf + M.hb) / 2, dz = (M.hf - M.hb) / 2, wx = M.hw, hr = '#0d0a09', ring = (u, a, c, x = 0, z = 0) => [U(u), wx * a, dz * c, x, cz + z, 4];
  const scalp = (off, col, u = 0, noise) => pl.part('scalp', b, col, { off, keep: (x, y) => y > U(u), noise });
  if (o.hat === 'afro') scalp(.03, hr, .3, (x, y, z) => .012 * Math.sin(x * 190) * Math.cos(z * 170 + y * 150) + .022 * clamp((y - U(.55)) / .1, 0, 1)); if (o.hat === 'bun') { scalp(.006, hr); pl.ball(0, U(1.08), cz - .03, .045, .04, .045, hr, 4); }
  if (o.hat === 'braids') { scalp(.007, hr); for (let k = 0; k < 15; k++) { const a = Math.PI * (.5 + k / 14), x = Math.sin(a) * wx * 1.05, z = cz + Math.cos(a) * dz * 1.02, g = k % 5 === 2 ? '#7a4a1c' : hr; pl.loft([[U(-.5), .005, .005, x * 1.12, z - .012, 2, 4, .4], [U(-.1), .0085, .0085, x * 1.1, z - .008, 4], [U(.35), .0095, .0095, x * 1.03, z, 4], [U(.62), .009, .009, x * .97, z, 4]], g, 6); } }
  if (o.hat === 'cap') { scalp(.012, o.hatc, .66); pl.loft([[U(.7), wx * 1.02, dz * .4, 0, M.hf + .012, 4], [U(.715), wx * .98, dz * .62, 0, M.hf + .01, 4], [U(.735), wx * .7, dz * .3, 0, M.hf - .005, 4]], o.hatc, 18); }
  if (o.hat === 'police') { pl.loft([ring(.7, 1.1, 1.08), ring(.82, 1.12, 1.1), ring(.86, 1.42, 1.36, 0, .004), ring(1.02, 1.34, 1.28), ring(1.05, 1, .95), ring(1.06, .02, .02)], o.hatc, 24); pl.loft([ring(.7, 1.115, 1.095), ring(.76, 1.12, 1.1)], '#b7352b', 24); pl.loft([[U(.69), wx, dz * .5, 0, M.hf + .01, 4], [U(.72), wx * .9, dz * .2, 0, M.hf, 4]], '#0a0a0a', 16); pl.ball(0, U(.9), M.hf + .042, .014, .018, .006, '#e3bd3c', 4, 8, 5); }
  if (o.hat === 'bowler') { pl.loft([ring(.735, 1.72, 1.62), ring(.75, 1.76, 1.66), ring(.765, 1.7, 1.6), ring(.775, 1.12, 1.1), ring(.95, 1.12, 1.1), ring(1.1, 1.0, .98), ring(1.18, .72, .7), ring(1.2, .02, .02)], '#1a1512', 26); pl.loft([ring(.78, 1.14, 1.12), ring(.85, 1.14, 1.12)], '#a8332d', 26); pl.loft([[U(.82), .006, .012, wx * 1.12, cz - .01, 4], [U(1.1), .004, .02, wx * 1.25, cz - .03, 4], [U(1.4), .002, .008, wx * 1.3, cz - .06, 4]], '#f3f0e6', 8); }
  if (o.hat === 'fila') pl.loft([ring(.72, 1.08, 1.07), ring(.95, 1.1, 1.08), ring(1.18, 1.02, .98, .008), ring(1.24, .7, .66, .012), ring(1.22, .02, .02, .012)], o.hatc, 22);
  if (o.hat === 'gele') { scalp(.006, hr, .3); pl.loft([ring(.66, 1.08, 1.09), ring(.78, 1.25, 1.22), ring(.98, 1.75, 1.35, .008, -.008), ring(1.2, 2.25, 1.15, .02, -.02), ring(1.42, 2.4, .72, .03, -.03), ring(1.5, 1.9, .4, .035, -.035), ring(1.36, .7, .2, .035, -.035)], o.hatc, 26); pl.loft([ring(.65, 1.09, 1.1), ring(.72, 1.13, 1.13)], '#dcb545', 24); }
  if (o.shades) { for (const e of M.eyes) pl.ball(e[0] * 1.04, e[1] + .002, e[2] + .016, .024, .017, .006, '#050505', 4, 14, 5); pl.ball(0, M.eyes[0][1] + .006, M.eyes[0][2] + .02, .012, .003, .003, '#050505', 4, 8, 4); }
  if (o.beads) for (const [y, r, d] of [[J[3][1] + .0, .092, .03], [J[3][1] - .05, .125, .075]]) for (let k = 0; k < 26; k++) { const a = k / 26 * 6.283, c = Math.cos(a), q = prof(J[2][1] + .1); pl.ball(Math.sin(a) * r, y - (c > 0 ? c * d * 1.5 : -c * -.012), J[3][2] + c * (r * .95 + (c > 0 ? d * .75 : 0)), .0085, .0085, .0085, k % 6 ? '#b8371f' : '#e9d7b0', 2, 6, 4); }
  const groups = [], mt = [skinMat(o.f ? 'skin_f' : o.beard ? 'skin_m1' : 'skin_m2'), mats()[o.pat || 1], plain()], use = [], all = [sk, pa, pl], g = new THREE.BufferGeometry(); const cat = k => { let n = 0; for (const m of all) n += m[k].length; const a = new Float32Array(n); let q = 0; for (const m of all) { a.set(m[k], q); q += m[k].length; } return a; };
  g.setAttribute('position', new THREE.BufferAttribute(cat('p'), 3)); g.setAttribute('normal', new THREE.BufferAttribute(cat('n'), 3)); g.setAttribute('color', new THREE.BufferAttribute(cat('c'), 3)); g.setAttribute('uv', new THREE.BufferAttribute(cat('u'), 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Uint16Array.from(cat('si')), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(cat('sw'), 4));
  const I = []; let v = 0; all.forEach((m, k) => { if (m.i.length) { groups.push([I.length, m.i.length]); use.push(mt[k]); for (const i of m.i) I.push(i + v); } v += m.N; }); g.setIndex(I); groups.forEach(([s, c], k) => g.addGroup(s, c, k)); g.normalizeSkinWeights?.(); LOD = sv; return { g, use, J };
}
const names = Object.keys(B_);
export function makePerson(o) {
  const key = JSON.stringify(o); let q = cache.get(key); if (!q) cache.set(key, q = build(o)); const J = q.J, bones = names.map(n => { const b = new THREE.Bone(); b.name = n; return b; });
  bones.forEach((b, i) => { const p = PAR[i], a = J[i], c = p >= 0 ? J[p] : [0, 0, 0]; b.position.set(a[0] - c[0], a[1] - c[1], a[2] - c[2]); if (p >= 0) bones[p].add(b); });
  const m = new THREE.SkinnedMesh(q.g, q.use); m.add(bones[0]); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(bones)); m.normalizeSkinWeights(); m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .95, 0), 1.35);
  const root = new THREE.Group(); root.add(m); root.scale.setScalar(o.size || 1); root.rotation.order = 'YXZ'; const B = {}; bones.forEach(b => B[b.name] = b); return { root, mesh: m, B, hy: J[0][1], phase: Math.random() * 6, aim: 0, seed: Math.random() * 9 };
}
const L = (b, x, z, k) => { b.rotation.x += (x - b.rotation.x) * k; b.rotation.z += (z - b.rotation.z) * k; };
// Procedural animation: hips lead, feet stay flat on the ground, arms counter-swing
export function animate(p, speed, dt, t, o = {}) {
  const { B } = p, k = 1 - Math.exp(-14 * dt), run = clamp((speed - 2) / 4, 0, 1), mv = Math.min(1, speed / 1.2); p.phase += dt * (speed < .1 ? 0 : 3.5 + speed * 1.5);
  const s = Math.sin(p.phase), c = Math.cos(p.phase), A = mv * lerp(.42, .74, run), br = Math.sin(t * 1.6 + p.seed) * .014, idle = 1 - mv, sway = idle * Math.sin(t * .5 + p.seed) * .03; p.aim += ((o.aim ? 1 : 0) - p.aim) * (1 - Math.exp(-18 * dt));
  if (o.sit) { for (const q of ['R', 'L']) { const g = q === 'R' ? -1 : 1; L(B['leg' + q], -1.42, g * .16, k); L(B['shin' + q], 1.35, 0, k); L(B['foot' + q], .05, 0, k); L(B['arm' + q], -.85, g * .02, k); L(B['fore' + q], -.5, 0, k); } L(B.spine, .06, 0, k); L(B.chest, .05, 0, k); L(B.head, -.06, 0, k); B.hips.position.set(0, p.hy, 0); return; }
  for (const [q, d] of [['R', 1], ['L', -1]]) {
    const v = s * d, w = c * d, lx = -v * A - run * .14 + idle * (d > 0 ? -.03 : .02), sx = mv * (.1 + Math.max(0, w) * lerp(.8, 1.5, run)) + idle * .03; L(B['leg' + q], lx, d * -idle * .035 - sway * .5, k); L(B['shin' + q], sx, 0, k); const push = mv * Math.max(0, -v) * Math.max(0, w + .3) * .5; L(B['foot' + q], clamp(-(lx + sx) * lerp(1, .6, mv) + push, -.45, .7), d * idle * .035 + sway * .5, k);
    let ax = v * A * .8 + idle * .03, fx = -mv * lerp(.25, 1.35, run) - .16, az = -d * (idle * .01 + br + run * .06), hz = 0;
    if (o.talk) { ax = -.42 + Math.sin(t * 2.6 + d + p.seed) * .22; fx = -1.15 + Math.sin(t * 3.7 + d * 2) * .32; az = -d * .1; } if (o.hands) { ax = -2.7; fx = -.35; az = -d * .2; } if (o.wave && d > 0) { ax = -2.5; fx = -.5; az = Math.sin(t * 9) * .28; } if (o.punch) { const h = d === (o.punch > 0 ? 1 : -1); ax = h ? -1.5 : -.75; fx = h ? -.08 : -1.8; }
    ax = lerp(ax, (d > 0 ? -1.5 : -1.34) - (o.pitch || 0), p.aim); fx = lerp(fx, d > 0 ? -.06 : -.36, p.aim); az = lerp(az, d > 0 ? .2 : -.52, p.aim); L(B['arm' + q], ax, az, p.aim > .5 || o.punch ? Math.max(k, .5) : k); L(B['fore' + q], fx, 0, k); L(B['hand' + q], 0, d * mv * .04, k);
  }
  L(B.spine, .02 + run * .13 + br, s * .025 * mv - sway * .6, k); L(B.chest, .01 + run * .08 + br * .8, -sway * .4, k); B.spine.rotation.y = -s * .07 * mv; B.chest.rotation.y = -s * .09 * mv; B.hips.rotation.y = s * .07 * mv; L(B.neck, -run * .08, 0, k); L(B.head, -run * .1 + (o.talk ? Math.sin(t * 2.3 + p.seed) * .06 : 0), sway * .5, k); B.head.rotation.y += ((o.look || idle * Math.sin(t * .31 + p.seed * 3) * .22) - s * -.05 * mv - B.head.rotation.y) * k * .5;
  B.hips.rotation.z = sway * .5; B.hips.position.x = sway * .5; B.hips.position.y = p.hy + Math.abs(c) * .032 * mv - mv * .024 - run * .02 - idle * .002;
}
const gunM = new THREE.MeshStandardMaterial({ color: '#17191c', roughness: .35, metalness: .8 }), woodM = new THREE.MeshStandardMaterial({ color: '#6d3f1f', roughness: .55 });
export function makeGun(kind) {
  const g = new THREE.Group(), b = (w, h, d, x, y, z, m = gunM, rx = 0) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.rotation.x = rx; q.castShadow = true; g.add(q); };
  if (kind === 1) { b(.028, .036, .2, 0, .035, .06); b(.026, .1, .042, 0, -.03, -.02, gunM, .2); b(.01, .025, .05, 0, -.005, .045); } else { b(.04, .06, .34, 0, .03, .05); b(.018, .018, .36, 0, .045, .38); b(.044, .045, .17, 0, .03, .28, woodM); b(.035, .08, .22, 0, 0, -.22, woodM, .16); b(.03, .19, .055, 0, -.1, .14, gunM, -.35); b(.03, .1, .04, 0, -.05, -.05, woodM, .25); b(.01, .045, .012, 0, .075, .53); }
  g.rotation.x = Math.PI / 2; g.position.set(.012, -.085, .025); return g;
}
