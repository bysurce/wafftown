import * as THREE from 'three';
import { canvas, tex, rng, pick, lerp } from './util.js';
// Skinned characters are lofted from rings, so each person is one smooth mesh and one draw call.
const BONES = [['hips', -1, 0, .95, 0], ['spine', 0, 0, 1.12, 0], ['head', 1, 0, 1.52, 0], ['armR', 1, -.225, 1.425, 0], ['foreR', 3, -.262, 1.15, 0], ['armL', 1, .225, 1.425, 0], ['foreL', 5, .262, 1.15, 0], ['legR', 0, -.108, .93, 0], ['shinR', 7, -.113, .5, 0], ['legL', 0, .108, .93, 0], ['shinL', 9, .113, .5, 0]];
let DET = 1; export const setDetail = v => DET = v;
class Loft {
  constructor() { this.p = []; this.c = []; this.u = []; this.si = []; this.sw = []; this.i = []; this.seams = []; this.col = new THREE.Color(); }
  // ring: [y, rx, rz, cx, cz, boneA, boneB, blendToB]
  add(rings, col, seg = 14, cloth = false) {
    seg = Math.max(5, Math.round(seg * DET));
    const k0 = this.p.length / 3; this.col.set(col);
    rings.forEach(([y, rx, rz, cx = 0, cz = 0, a = 0, b = a, t = 0], r) => { for (let s = 0; s <= seg; s++) { const th = s / seg * Math.PI * 2; this.p.push(cx + Math.sin(th) * rx, y, cz + Math.cos(th) * rz); this.c.push(this.col.r, this.col.g, this.col.b); this.u.push(...(cloth ? [.06 + s / seg * .92, .06 + (y * 1.1 % 1) * .92] : [.02, .02])); this.si.push(a, b, 0, 0); this.sw.push(1 - t, t, 0, 0); } this.seams.push([k0 + r * (seg + 1), k0 + r * (seg + 1) + seg]); });
    const flip = rings[0][0] > rings.at(-1)[0]; for (let r = 0; r < rings.length - 1; r++) for (let s = 0; s < seg; s++) { const a = k0 + r * (seg + 1) + s, b = a + 1, c = a + seg + 1, d = c + 1; flip ? this.i.push(a, c, b, b, c, d) : this.i.push(a, b, c, b, d, c); }
  }
  ball(x, y, z, rx, ry, rz, col, bone, seg = 12, n = 8, cloth = false, y0 = -1, y1 = 1) { n = Math.max(3, Math.round(n * DET)); const R = []; for (let k = 0; k <= n; k++) { const h = lerp(y0, y1, k / n), a = Math.asin(h * .9999), c = Math.cos(a); R.push([y + Math.sin(a) * ry, Math.max(c, .012) * rx, Math.max(c, .012) * rz, x, z, bone]); } this.add(R, col, seg, cloth); }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); g.setIndex(this.i); g.computeVertexNormals();
    const n = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3(); for (const [i, j] of this.seams) { a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, j)).normalize(); n.setXYZ(i, a.x, a.y, a.z); n.setXYZ(j, a.x, a.y, a.z); } for (let i = 0; i < n.count; i++) if (!(a.fromBufferAttribute(n, i).lengthSq() > .5)) n.setXYZ(i, 0, 1, 0); return g;
  }
}
const patterns = [null];
function mats() {
  if (patterns.mats) return patterns.mats; const r = rng(44);
  const mk = fn => tex(canvas(256, 256, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); fn(g); g.fillStyle = '#fff'; g.fillRect(0, 244, 12, 12); }));
  const ank = (a, b, c) => mk(g => { g.fillStyle = a; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { const X = x * 54 + (y % 2) * 27, Y = y * 54 + 20; for (const [q, w] of [[b, 25], [c, 17], [a, 10], [b, 5]]) { g.fillStyle = q; g.beginPath(); g.arc(X, Y, w, 0, 7); g.fill(); } } });
  const stripe = (a, b) => mk(g => { for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? a : b; g.fillRect(k * 32, 0, 32, 256); } });
  const maps = [mk(() => { }), ank('#d9481c', '#f7c531', '#12366e'), ank('#0f6b58', '#f2efe0', '#c7271f'), ank('#4a1c6e', '#f29ac0', '#f7d23c'), stripe('#1c4f9c', '#e9eef5'), stripe('#c1272d', '#f1e7d6')];
  return patterns.mats = maps.map(map => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .72, side: THREE.DoubleSide }));
}
const SKIN = ['#4a2c1c', '#5c3824', '#6f452c', '#3b2317', '#7d5236'];
const cache = new Map();
export function outfit(o = {}, r = Math.random) {
  const f = o.f ?? r() > .55; return { f, skin: o.skin ?? pick(SKIN, r), style: o.style ?? (f ? pick(['gown', 'jeans', 'wrapper'], r) : pick(['tee', 'tee', 'shirt', 'agbada', 'senator'], r)), top: o.top ?? pick(['#f4f1e8', '#1f2937', '#b3262e', '#1f7a4d', '#e2a21b', '#2b5fa8', '#7c3f98', '#e07a4a'], r), bot: o.bot ?? pick(['#1e2a44', '#2b2b2e', '#5a4a38', '#3c4a5c'], r), pat: o.pat ?? (r() > .4 ? 1 + Math.floor(r() * 5) : 0), hat: o.hat ?? (f ? pick(['afro', 'gele', 'braids', 'bun'], r) : pick(['low', 'low', 'fila', 'cap', 'low'], r)), hatc: o.hatc ?? pick(['#b3262e', '#e2a21b', '#1f7a4d', '#1c1c22', '#6b2f86'], r), size: o.size ?? (.95 + r() * .1), wide: o.wide ?? (.97 + r() * .18), belly: o.belly ?? (r() > .7 ? .02 + r() * .045 : 0), shoe: o.shoe ?? pick(['#1b1b1b', '#f1f1ee', '#5d3a22'], r), beard: o.beard ?? (!f && r() > .5), vest: o.vest, belt: o.belt };
}
function buildGeo(o) {
  const L = new Loft(), W = o.wide, S = o.skin, robe = o.style === 'agbada', sen = o.style === 'senator', gown = o.style === 'gown', wrap = o.style === 'wrapper', pt = o.pat > 0, topc = pt ? '#fff' : o.top, botc = robe || sen ? topc : o.bot, bust = o.f ? 1.1 : 1, hip = o.f ? 1.13 : 1.02, bl = o.belly || 0;
  for (const [s, T, C] of [[-1, 7, 8], [1, 9, 10]]) {
    const x = .108 * s, bare = gown || wrap, c = bare ? S : botc, cl = !bare && (robe || sen) && pt, j = bare ? .84 : 1, m = .5 + W * .5;
    L.add([[.07, .062 * j, .068 * j, x * 1.06, -.008, C], [.14, .06 * j, .066 * j, x * 1.06, -.01, C], [.26, .073 * j * m, .083 * j * m, x * 1.06, -.022, C], [.36, .079 * j * m, .09 * j * m, x * 1.06, -.024, C], [.46, .072 * j, .08 * j, x * 1.05, -.006, T, C, .7], [.54, .078 * m, .086 * m, x * 1.04, .006, T, C, .25], [.68, .096 * m, .108 * m, x * 1.0, .008, T], [.82, .111 * hip * m, .127 * m, x * .96, 0, T, 0, .12], [.92, .112 * hip * m, .134 * m, x * .88, -.01, T, 0, .5], [.99, .1 * hip * m, .128 * m, x * .72, -.01, T, 0, .8]], c, 16, cl);
    L.ball(x * 1.08, .06, .055, .06, .062, .15, o.shoe, C, 14, 7); L.ball(x * 1.08, .07, -.03, .055, .065, .075, o.shoe, C, 12, 6); L.add([[0, .062, .152, x * 1.08, .052, C], [.026, .064, .155, x * 1.08, .052, C]], o.shoe === '#f1f1ee' ? '#d5d5d2' : '#0d0d0d', 16);
  }
  L.add([[.84, .185 * hip * W, .142, 0, -.012, 0], [.93, .196 * hip * W, .15, 0, -.014, 0], [1.03, .182 * W, .136 + bl * .4, 0, bl * .4, 0, 1, .4]], gown || wrap ? topc : botc, 20, pt && (robe || sen || gown));
  const out = o.style === 'tee' || o.style === 'jeans'; L.add([...(out ? [[.875, .225 * hip * W, .186, 0, -.008, 0], [.93, .219 * hip * W, .178 + bl * .5, 0, -.006 + bl * .4, 0], [.98, .203 * hip * W, .16 + bl * .7, 0, bl * .6, 0]] : []), [out ? 1.02 : .99, .19 * W, .143 + bl * .9, 0, bl * .8, 0, 1, .2], [1.09, .172 * W * (o.f ? .93 : 1.02), .134 + bl, 0, .004 + bl * .9, 1], [1.2, .194 * W, .146 * bust + bl * .4, 0, .01 + bl * .3, 1], [1.3, .204 * W, .152 * bust, 0, .012 * bust, 1], [1.38, .206 * W, .138, 0, .002, 1], [1.435, .172 * W, .112, 0, -.008, 1], [1.475, .118, .09, 0, -.012, 1], [1.5, .074, .072, 0, -.008, 1]], topc, 22, pt);
  if (gown || wrap) L.add([[wrap ? .18 : .32, .235, .22, 0, 0, 0], [.5, .228, .2, 0, 0, 0], [.72, .23 * hip, .186, 0, -.006, 0], [.9, .214 * hip * W, .168, 0, -.012, 0], [1.05, .18 * W, .136, 0, 0, 0, 1, .3]], wrap ? '#fff' : topc, 22, true);
  if (robe) L.add([[.3, .36, .23, 0, 0, 0], [.6, .37, .225, 0, 0, 0], [.95, .36, .205 + bl, 0, bl * .5, 0, 1, .4], [1.2, .335, .19, 0, .006, 1], [1.38, .27, .16, 0, 0, 1], [1.465, .15, .105, 0, -.006, 1], [1.5, .084, .08, 0, -.006, 1]], topc, 22, pt);
  if (sen) L.add([[.52, .222, .18, 0, 0, 0], [.8, .222, .172, 0, -.004, 0], [1.02, .196 * W, .15 + bl, 0, bl * .8, 0, 1, .4]], topc, 20, pt);
  if (o.vest) { L.add([[1.02, .2 * W, .162 + bl, 0, bl * .8, 1], [1.2, .206 * W, .17, 0, .008, 1], [1.35, .226 * W, .166, 0, .004, 1], [1.43, .185 * W, .128, 0, -.006, 1]], o.vest, 20); for (const x of [-.1, 0, .1]) L.ball(x, 1.13, .17 + bl, .038, .05, .032, '#15171b', 1, 8, 5); }
  if (!out) L.add([[.965, .202 * hip * W, .152 + bl * .8, 0, bl * .6, 0], [1.012, .199 * hip * W, .15 + bl * .8, 0, bl * .7, 0]], o.belt || (robe || sen || gown ? topc : wrap ? '#e2b13a' : '#17120e'), 20);
  for (const [s, A, F] of [[-1, 3, 4], [1, 5, 6]]) {
    const x = .225 * s * (.45 + W * .55), long = ['shirt', 'agbada', 'senator'].includes(o.style) || o.long, sl = robe ? 1.55 : 1.12, m = (o.f ? .88 : 1) * (.5 + W * .5);
    L.add([[.93, .03, .037, x + .04 * s, .004, F], [1.0, .04 * m, .043 * m, x + .039 * s, 0, F], ...(long ? [] : [[1.08, .051 * m, .053 * m, x + .039 * s, 0, F], [1.14, .049 * m, .052 * m, x + .036 * s, 0, F, A, .4], [1.2, .053 * m, .057 * m, x + .03 * s, 0, A], [1.28, .06 * m, .064 * m, x + .021 * s, 0, A]])], S, 14);
    L.add(long ? [[robe ? 1.0 : .95, .042 * sl * 1.1, .046 * sl * 1.2, x + .04 * s, 0, F], [1.08, .054 * sl, .057 * sl, x + .039 * s, 0, F, A, .2], [1.17, .056 * sl, .06 * sl, x + .034 * s, 0, A, F, .4], [1.3, .07 * m * sl * .94, .075 * m * sl * .94, x + .014 * s, 0, A], [1.4, .071 * m, .08 * m, x - .012 * s, 0, A, 1, .15], [1.455, .046, .066, x - .06 * s, -.004, 1]] : [[1.2, .067 * m, .072 * m, x + .029 * s, 0, A], [1.3, .07 * m, .077 * m, x + .012 * s, 0, A], [1.4, .071 * m, .08 * m, x - .012 * s, 0, A, 1, .15], [1.455, .046, .066, x - .06 * s, -.004, 1]], topc, 16, pt);
    L.ball(x + .042 * s, .88, .008, .029, .058, .044, S, F, 10, 6); L.ball(x + .018 * s, .892, .04, .0145, .036, .017, S, F, 8, 5);
    for (let k = 0; k < 4; k++) L.ball(x + .046 * s, .826 - (k === 0 || k === 3 ? 0 : .008), -.026 + k * .0205, .0115, .038, .011, S, F, 6, 4);
  }
  // head
  L.add([[1.44, .095, .078, 0, -.012, 1], [1.485, .071, .07, 0, -.008, 1, 2, .2], [1.53, .063, .066, 0, -.004, 1, 2, .6], [1.58, .062, .066, 0, -.002, 2]], S, 16);
  L.add([[1.535, .02, .022, 0, .06, 2], [1.545, .049, .055, 0, .034, 2], [1.57, .069, .081, 0, .018, 2], [1.605, .079, .094, 0, .008, 2], [1.65, .082, .1, 0, .002, 2], [1.7, .081, .102, 0, -.002, 2], [1.745, .076, .096, 0, -.005, 2], [1.78, .06, .077, 0, -.008, 2], [1.803, .034, .045, 0, -.01, 2], [1.81, .004, .005, 0, -.01, 2]], S, 20);
  const dk = new THREE.Color(S).multiplyScalar(.62), lip = o.f ? '#8c2f38' : '#' + new THREE.Color(S).lerp(new THREE.Color('#7a3a34'), .5).getHexString();
  L.ball(0, 1.638, .103, .019, .015, .02, S, 2, 10, 6); L.ball(0, 1.662, .099, .0095, .034, .011, S, 2, 8, 6); L.ball(0, 1.598, .092, .026, .007, .012, lip, 2, 10, 5); L.ball(0, 1.587, .09, .022, .008, .012, lip, 2, 10, 5);
  for (const s of [-1, 1]) { L.ball(.033 * s, 1.676, .083, .0155, .0082, .0135, '#e6ded2', 2, 10, 6); L.ball(.032 * s, 1.6755, .0925, .0074, .0078, .0055, '#120b08', 2, 8, 5); L.ball(.034 * s, 1.698, .088, .021, .0042, .011, '#0f0a08', 2, 8, 4); L.ball(.034 * s, 1.6855, .0845, .0195, .0068, .0148, '#' + dk.getHexString(), 2, 8, 4); L.ball(.082 * s, 1.662, -.004, .012, .029, .019, S, 2, 8, 6); }
  const H = '#0e0b0a', cap = (g, c, lo = -.1) => L.ball(0, 1.698, -.006, .085 + g, .11 + g, .106 + g, c, 2, 18, 8, false, lo, 1);
  if (o.beard) { L.add([[1.533, .02, .022, 0, .064, 2], [1.545, .052, .059, 0, .035, 2], [1.57, .072, .084, 0, .018, 2], [1.6, .0815, .092, 0, .003, 2]], H, 18); L.ball(0, 1.597, .094, .027, .008, .0135, lip, 2, 10, 5); }
  if (o.hat === 'low') cap(.006, H, .12); if (o.hat === 'afro') { cap(.05, H, -.25); } if (o.hat === 'bun') { cap(.007, H); L.ball(0, 1.83, -.05, .048, .045, .048, H, 2); }
  if (o.hat === 'braids') { cap(.008, H); for (let k = 0; k < 11; k++) { const a = Math.PI * (.55 + k / 10 * .9), x = Math.sin(a) * .083, z = Math.cos(a) * .1 - .01; L.add([[1.36, .008, .008, x * 1.15, z * 1.12, 2], [1.55, .012, .012, x * 1.15, z * 1.12, 2], [1.72, .013, .013, x, z, 2]], k % 4 ? H : '#a0701f', 6); } }
  if (o.hat === 'gele') { cap(.006, H); L.add([[1.72, .09, .11, 0, -.012, 2], [1.76, .125, .135, 0, -.02, 2], [1.83, .165, .13, .012, -.03, 2], [1.9, .185, .09, .03, -.045, 2], [1.925, .13, .05, .04, -.05, 2], [1.9, .05, .02, .04, -.05, 2]], o.hatc, 16); L.add([[1.7, .087, .108, 0, -.01, 2], [1.74, .1, .118, 0, -.012, 2]], '#e8c34a', 16); }
  if (o.hat === 'fila') { cap(.004, H, .05); L.add([[1.728, .083, .102, 0, -.01, 2], [1.79, .086, .104, 0, -.01, 2], [1.845, .078, .09, .016, -.012, 2], [1.86, .04, .05, .03, -.012, 2], [1.855, .004, .005, .03, -.012, 2]], o.hatc, 16); }
  if (o.hat === 'cap' || o.hat === 'police') { cap(.009, o.hatc, .12); L.ball(0, 1.725, .095, .07, .008, .07, o.hatc, 2, 14, 5); if (o.hat === 'police') { L.add([[1.76, .1, .12, 0, 0, 2], [1.8, .115, .135, 0, .004, 2], [1.815, .1, .12, 0, 0, 2], [1.82, .01, .01, 0, 0, 2]], o.hatc, 18); L.ball(0, 1.775, .117, .014, .018, .008, '#e3bd3c', 2, 8, 5); } }
  if (o.hat === 'none') cap(.001, S, .3); if (o.shades) for (const s of [-1, 1]) L.ball(.034 * s, 1.675, .096, .024, .017, .008, '#060606', 2, 12, 5);
  return L.build();
}
export function makePerson(o) {
  const key = JSON.stringify(o); let g = cache.get(key); if (!g) cache.set(key, g = buildGeo(o));
  const bones = BONES.map(([n]) => { const b = new THREE.Bone(); b.name = n; return b; });
  BONES.forEach(([, p, x, y, z], i) => { const q = BONES[p]; bones[i].position.set(x - (q ? q[2] : 0), y - (q ? q[3] : 0), z - (q ? q[4] : 0)); if (p >= 0) bones[p].add(bones[i]); });
  const m = new THREE.SkinnedMesh(g, mats()[o.pat || 0]); m.add(bones[0]); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(bones)); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
  const root = new THREE.Group(); root.add(m); root.scale.setScalar(o.size || 1); root.rotation.order = 'YXZ';
  const B = {}; bones.forEach(b => B[b.name] = b); return { root, mesh: m, B, phase: Math.random() * 6, move: 0, aim: 0, sit: 0, talk: 0, dead: 0 };
}
const L = (b, x, z, k) => { b.rotation.x += (x - b.rotation.x) * k; b.rotation.z += (z - b.rotation.z) * k; };
// Procedural animation driven by speed and a few blend weights
export function animate(p, speed, dt, t, o = {}) {
  const { B } = p, k = 1 - Math.exp(-14 * dt), run = Math.min(1, Math.max(0, (speed - 2) / 4)), mv = Math.min(1, speed / 1.2); p.phase += dt * (speed < .1 ? 0 : 3.6 + speed * 1.55);
  const s = Math.sin(p.phase), c = Math.cos(p.phase), A = mv * lerp(.48, .95, run), br = Math.sin(t * 1.7 + p.phase) * .02; p.aim += ((o.aim ? 1 : 0) - p.aim) * (1 - Math.exp(-18 * dt));
  if (o.sit) { for (const q of ['R', 'L']) { const g = q === 'R' ? -1 : 1; L(B['leg' + q], -1.45, g * .2, k); L(B['shin' + q], 1.35, 0, k); L(B['arm' + q], -.95, g * .12, k); L(B['fore' + q], -.35, 0, k); } L(B.spine, .1, 0, k); L(B.head, -.05, 0, k); B.hips.position.y = .95; return; }
  const sway = (1 - mv) * Math.sin(t * .55 + (p.seed ||= Math.random() * 9)) * .035; B.hips.position.x = sway * .55; B.hips.rotation.z = sway * .6;
  for (const [q, d] of [['R', 1], ['L', -1]]) {
    const v = s * d, w = c * d; L(B['leg' + q], -v * A - run * .12 + (1 - mv) * (d > 0 ? -.05 : .03), d * -(.015 + (1 - mv) * .045) + sway * -.6, k); L(B['shin' + q], mv * (.12 + Math.max(0, w) * lerp(.75, 1.7, run)), 0, k);
    let ax = v * A * .85, fx = -mv * lerp(.22, 1.45, run) - .1, az = -d * (.1 + br);
    if (o.talk) { ax = -.35 + Math.sin(t * 3.1 + d) * .28; fx = -1.05 + Math.sin(t * 4.3 + d * 2) * .35; az = -d * .16; } if (o.hands) { ax = -2.7; fx = -.35; az = -d * .25; } if (o.wave && d > 0) { ax = -2.5; fx = -.5; az = Math.sin(t * 9) * .3; }
    if (o.punch) { ax = d === (o.punch > 0 ? 1 : -1) ? -1.55 : -.7; fx = d === (o.punch > 0 ? 1 : -1) ? -.05 : -1.9; }
    ax = lerp(ax, (d > 0 ? -1.5 : -1.36) - (o.pitch || 0), p.aim); fx = lerp(fx, d > 0 ? -.05 : -.32, p.aim); az = lerp(az, d > 0 ? .12 : -.5, p.aim); L(B['arm' + q], ax, az, p.aim > .5 || o.punch ? Math.max(k, .5) : k); L(B['fore' + q], fx, 0, k);
  }
  L(B.spine, .03 + run * .2 + br, s * .03 * mv - sway * .9, k); B.spine.rotation.y = -s * .13 * mv; L(B.head, -run * .14 + (o.talk ? Math.sin(t * 2.6) * .07 : 0), 0, k); B.head.rotation.y += ((o.look || 0) - B.head.rotation.y) * k; B.hips.position.y = .95 + Math.abs(c) * .035 * mv - mv * .02 - (1 - mv) * .004;
}
const gunM = new THREE.MeshStandardMaterial({ color: '#17191c', roughness: .35, metalness: .8 }), woodM = new THREE.MeshStandardMaterial({ color: '#6d3f1f', roughness: .55 });
export function makeGun(kind) {
  const g = new THREE.Group(), b = (w, h, d, x, y, z, m = gunM, rx = 0) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.rotation.x = rx; q.castShadow = true; g.add(q); };
  if (kind === 1) { b(.028, .036, .2, 0, .035, .06); b(.026, .1, .042, 0, -.03, -.02, gunM, .2); b(.01, .025, .05, 0, -.005, .045); } else { b(.04, .06, .34, 0, .03, .05); b(.018, .018, .36, 0, .045, .38); b(.044, .045, .17, 0, .03, .28, woodM); b(.035, .08, .22, 0, 0, -.22, woodM, .16); b(.03, .19, .055, 0, -.1, .14, gunM, -.35); b(.03, .1, .04, 0, -.05, -.05, woodM, .25); b(.01, .045, .012, 0, .075, .53); }
  g.rotation.x = Math.PI / 2; g.position.set(-.03, -.27, .01); return g;
}
