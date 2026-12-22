import * as THREE from 'three';
import { Bucket, canvas, tex, speckle, rng, pick, rnd, waveNormal, clamp } from './util.js';
export const P = 64, RW = 14, HB = 25;
const R = rng(2027);
export const colliders = []; const hash = new Map(); const CELL = 16;
export function addCollider(x, z, w, d, h, y0 = 0) {
  const c = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0, y1: h }; colliders.push(c);
  for (let i = Math.floor(c.x0 / CELL); i <= Math.floor(c.x1 / CELL); i++) for (let j = Math.floor(c.z0 / CELL); j <= Math.floor(c.z1 / CELL); j++) { const k = i + ',' + j; if (!hash.has(k)) hash.set(k, []); hash.get(k).push(c); }
}
export const isLand = (x, z, m = 0) => (Math.abs(x) <= 268 - m && z >= -268 + m && z <= 140 - m) || (Math.abs(x) <= 204 - m && z >= 372 + m && z <= 524 - m) || (Math.abs(x) <= 7.6 - m && z > 130 && z < 382);
// push a circle out of buildings and off the lagoon; returns true when something was hit
export function resolve(o, r) {
  let hit = false; const ci = Math.floor(o.x / CELL), cj = Math.floor(o.z / CELL);
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const c of hash.get(i + ',' + j) || []) {
    if (c.y0 > 2) continue; const nx = clamp(o.x, c.x0, c.x1), nz = clamp(o.z, c.z0, c.z1), dx = o.x - nx, dz = o.z - nz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue; hit = true;
    if (d2 > 1e-6) { const d = Math.sqrt(d2); o.x = nx + dx / d * r; o.z = nz + dz / d * r; }
    else { const l = o.x - c.x0, q = c.x1 - o.x, t = o.z - c.z0, b = c.z1 - o.z, m = Math.min(l, q, t, b); if (m === l) o.x = c.x0 - r; else if (m === q) o.x = c.x1 + r; else if (m === t) o.z = c.z0 - r; else o.z = c.z1 + r; }
  }
  if (!isLand(o.x, o.z, r)) {
    hit = true; if (o.z > 140 - r && o.z < 372 + r) { if (Math.abs(o.x) < 13) o.x = clamp(o.x, -7.6 + r, 7.6 - r); else o.z = o.z < 256 ? 140 - r : 372 + r; }
    else if (o.z <= 140) { o.x = clamp(o.x, -268 + r, 268 - r); o.z = Math.max(o.z, -268 + r); } else { o.x = clamp(o.x, -204 + r, 204 - r); o.z = Math.min(o.z, 524 - r); }
  }
  return hit;
}
export function raycast(o, d, max) {
  let best = max;
  for (const c of colliders) {
    let t0 = 0, t1 = best;
    for (const [p, v, a, b] of [[o.x, d.x, c.x0, c.x1], [o.y, d.y, c.y0, c.y1], [o.z, d.z, c.z0, c.z1]]) {
      if (Math.abs(v) < 1e-7) { if (p < a || p > b) { t1 = -1; break; } } else { let q = (a - p) / v, w = (b - p) / v; if (q > w) [q, w] = [w, q]; t0 = Math.max(t0, q); t1 = Math.min(t1, w); if (t0 > t1) break; }
    }
    if (t1 >= t0 && t0 > 0 && t0 < best) best = t0;
  }
  if (d.y < 0) best = Math.min(best, Math.max(0, -o.y / d.y)); return best;
}
export const blocks = [];
for (let i = -4; i < 4; i++) for (let j = -4; j < 2; j++) blocks.push({ i, j, x: (i + .5) * P, z: (j + .5) * P, isl: false });
for (let i = -3; i < 3; i++) for (let j = 6; j < 8; j++) blocks.push({ i, j, x: (i + .5) * P, z: (j + .5) * P, isl: true });
const bmap = new Map(blocks.map(b => [b.i + ',' + b.j, b]));
export const blockAt = (i, j) => bmap.get(i + ',' + j);
export function groundY(x, z) { const b = bmap.get(Math.floor(x / P) + ',' + Math.floor(z / P)); return b && Math.abs(x - b.x) < HB && Math.abs(z - b.z) < HB ? .18 : 0; }
// road graph
export const nodes = new Map();
const addN = (i, j) => nodes.set(i + ',' + j, { i, j, x: i * P, z: j * P, nb: [] });
for (let i = -4; i <= 4; i++) for (let j = -4; j <= 2; j++) addN(i, j);
for (let i = -3; i <= 3; i++) for (let j = 6; j <= 8; j++) addN(i, j);
for (const n of nodes.values()) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = nodes.get((n.i + a) + ',' + (n.j + b)); if (m) n.nb.push(m); }
{ const a = nodes.get('0,2'), b = nodes.get('0,6'); a.nb.push(b); b.nb.push(a); }
export const nodeList = [...nodes.values()];
const type = { '-1,0': 'market', '0,0': 'motorpark', '-3,-2': 'pitch', '1,0': 'fuel', '-2,-1': 'mosque', '2,-2': 'church', '-3,7': 'warehouse', '2,7': 'mansion', '0,6': 'plaza', '-4,1': 'park', '3,-3': 'park' };
for (const b of blocks) b.type = type[b.i + ',' + b.j] || (b.isl ? 'tower' : b.i < -1 || b.j < -2 ? 'low' : 'mid');
const B = (i, j, dx = 0, dz = 0) => ({ x: (i + .5) * P + dx, z: (j + .5) * P + dz });
export const places = {
  buka: { name: 'Mama Ejiro Buka', ...B(-1, 0, 23, 8), icon: '🍲' }, motorpark: { name: 'Oshodi-Waf Motor Park', ...B(0, 0, -23, 0), icon: '🚐' },
  guns: { name: 'Skippo Backyard', ...B(-4, -1, 23, 0), icon: '🔫' }, pitch: { name: 'Baranje Pitch', ...B(-3, -2, 0, 0), icon: '⚽' },
  dispatch: { name: 'Sharp-Sharp Dispatch', ...B(1, 0, -23, -8), icon: '📦' }, mansion: { name: "Chief Dagogo's Mansion", ...B(2, 7, 0, -23), icon: '🏛️' },
  warehouse: { name: 'Razor Warehouse', ...B(-3, 7, 0, -12), icon: '💀' }, hospital: { name: 'Waf General Hospital', ...B(1, -1, -23, 0), icon: '🏥' }, plaza: { name: 'Independence Plaza', ...B(0, 6, 0, 0), icon: '🏙️' }
};
const SIGNS = ['NO SHAKING PHONES', "GOD'S TIME BARBER", 'MAMA EJIRO BUKA', 'SHARP-SHARP DISPATCH', 'BIG BOY BOUTIQUE', 'WAF GENERAL HOSPITAL', 'E GO BETTER PHARMACY', 'NEPA NO FIT GENERATORS', 'CHOP LIFE LOUNGE', 'BLESSED HANDS TAILOR', 'UP WAFTOWN BETTING', 'SURE PLUG ELECTRONICS', 'JOLLOF REPUBLIC', 'SABI TECH HUB', 'OGA MECHANIC', 'SWEET SIXTEEN SALON'];
const ADS = [['PEPPER KING', 'Noodles wey dey bite back', '#c8231c', '#ffd23f'], ['WAFTEL 6G', 'E no dey cut. Most times.', '#0b6b4f', '#fff'], ['ICE WATA', 'Pure. Cold. Legal.', '#0d5fb8', '#d9f3ff'], ['CHIEF DAGOGO 4 GOVERNOR', 'He go do am. Trust.', '#0f3d23', '#f4e3b0'], ['LAGOON HEIGHTS', '4 bed duplex. Minor flooding.', '#1d2440', '#f0b27a'], ['ZOBO MAX', 'Red pass your eye', '#7a0f3c', '#ffc2dd']];
export const lamps = [], spots = { umbrella: [] };

function facade(kind) {
  const S = 512, N = 4, r = rng(kind * 77 + 5), wins = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) wins.push([x, y, r(), r()]);
  const q = S / N, draw = (g, mode) => {
    const c = mode === 0;
    g.fillStyle = c ? ['#e9e2d4', '#e4e0d8', '#c9c6be', '#5d7f95'][kind] : mode === 1 ? '#bbb' : '#000'; g.fillRect(0, 0, S, S);
    if (c && kind < 3) { speckle(g, S, S, 5000, ['#8d7f6b', '#fff', '#6a5d4c'], r, .25, 4); for (let i = 0; i < 26; i++) { const x = r() * S, h = 40 + r() * 150, y = r() * S, gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(70,55,40,.22)'); gr.addColorStop(1, 'rgba(70,55,40,0)'); g.fillStyle = gr; g.fillRect(x, y, 3 + r() * 14, h); } }
    for (const [x, y, a, b] of wins) {
      const X = x * q, Y = y * q, lit = a > .66, warm = b > .35 ? '#ffc873' : '#cfe6ff';
      if (kind === 0) {
        const w = 62, h = 60, wx = X + 33, wy = Y + 30; if (c) { g.fillStyle = '#f6f0e2'; g.fillRect(wx - 7, wy - 7, w + 14, h + 14); g.fillStyle = '#8b7a63'; g.fillRect(wx - 9, wy + h + 6, w + 18, 5); }
        if (mode === 1) { g.fillStyle = '#eee'; g.fillRect(wx - 7, wy - 7, w + 14, h + 14); }
        g.fillStyle = c ? '#26323a' : mode === 1 ? '#444' : lit ? warm : '#000'; g.fillRect(wx, wy, w, h);
        for (let k = 0; k < 7; k++) { g.fillStyle = c ? (k % 2 ? '#4d6470' : '#394c57') : mode === 1 ? '#666' : 'rgba(0,0,0,.35)'; g.fillRect(wx, wy + k * 8.6, w, 4); }
        for (let k = 1; k < 5; k++) { g.fillStyle = c ? '#d8d3c6' : mode === 1 ? '#fff' : '#000'; g.fillRect(wx + k * w / 5, wy, 2, h); }
      } else if (kind === 1) {
        if (c) { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(X, Y + 112, q, 5); g.fillStyle = '#f4f0e8'; g.fillRect(X, Y + 116, q, 12); } if (mode === 1) { g.fillStyle = '#fff'; g.fillRect(X, Y + 114, q, 14); }
        const wx = X + 16, wy = Y + 22, w = 96, h = 82; g.fillStyle = c ? '#fff' : mode === 1 ? '#eee' : '#000'; g.fillRect(wx - 5, wy - 5, w + 10, h + 10);
        const gr = g.createLinearGradient(wx, wy, wx + w, wy + h); gr.addColorStop(0, '#2d4350'); gr.addColorStop(.5, '#547484'); gr.addColorStop(1, '#22333d'); g.fillStyle = c ? gr : mode === 1 ? '#333' : lit ? warm : '#000'; g.fillRect(wx, wy, w, h);
        if (c && a > .3) { g.fillStyle = `rgba(${b > .5 ? '220,190,150' : '170,190,200'},.55)`; g.fillRect(wx, wy, w * .32, h); }
        g.fillStyle = c ? '#e8e8e8' : mode === 1 ? '#ddd' : '#000'; g.fillRect(wx + w / 2 - 2, wy, 4, h);
        for (let k = 0; k < 13; k++) { g.fillStyle = c ? '#3a3a3a' : mode === 1 ? '#ccc' : '#000'; g.fillRect(X + k * 10, Y + 92, 2, 23); } g.fillRect(X, Y + 91, q, 3);
      } else if (kind === 2) {
        g.fillStyle = c ? '#d8d5cc' : mode === 1 ? '#fff' : '#000'; g.fillRect(X, Y, 12, q); const gr = g.createLinearGradient(0, Y + 34, 0, Y + 112); gr.addColorStop(0, '#1c2a33'); gr.addColorStop(1, '#4a6672');
        g.fillStyle = c ? gr : mode === 1 ? '#333' : lit ? warm : '#000'; g.fillRect(X + 12, Y + 34, q - 12, 78); g.fillStyle = c ? '#99968d' : mode === 1 ? '#aaa' : '#000'; g.fillRect(X + 68, Y + 34, 4, 78);
      } else {
        for (let k = 0; k < 2; k++) { g.fillStyle = c ? `hsl(${200 + a * 14},${34 + b * 12}%,${30 + (k ? a : b) * 15}%)` : mode === 1 ? '#555' : (k ? a > .72 : b > .74) ? '#ffe2b0' : '#000'; g.fillRect(X + k * q / 2, Y, q / 2 - 3, q - 22); }
        g.fillStyle = c ? '#1f313c' : mode === 1 ? '#999' : '#000'; g.fillRect(X, Y + q - 22, q, 19);
      }
    }
  };
  const map = tex(canvas(S, S, g => draw(g, 0))), bump = tex(canvas(S, S, g => draw(g, 1)), { srgb: false }), em = tex(canvas(S, S, g => draw(g, 2)));
  return new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: kind === 3 ? 1 : 4, emissiveMap: em, emissive: '#fff', emissiveIntensity: 0, vertexColors: true, roughness: kind === 3 ? .16 : .84, metalness: kind === 3 ? .55 : 0, envMapIntensity: kind === 3 ? 1.6 : 1 });
}

export function buildWorld(scene, quality) {
  const K = {}; for (const k of ['road', 'pave', 'dirt', 'grass', 'f0', 'f1', 'f2', 'f3', 'shop', 'roof', 'tin', 'prop', 'leaf', 'mark', 'sign', 'ad', 'glow', 'lampHead', 'conc', 'puddle', 'fol']) K[k] = new Bucket();
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 10), cyl6 = new THREE.CylinderGeometry(.7, 1, 1, 7), sph = new THREE.SphereGeometry(1, 12, 8), cone = new THREE.ConeGeometry(1, 1, 10, 1, true);
  // ---- textures
  const asphalt = canvas(1024, 1024, (g, w, h) => { const r = rng(3); g.fillStyle = '#6a6764'; g.fillRect(0, 0, w, h); speckle(g, w, h, 60000, ['#111', '#8b8680', '#6d6255', '#2a2a2c'], r, .5, 3); for (let i = 0; i < 22; i++) { g.fillStyle = `rgba(${r() > .5 ? '120,95,65' : '20,20,22'},${.06 + r() * .12})`; g.beginPath(); g.ellipse(r() * w, r() * h, 30 + r() * 110, 20 + r() * 60, r() * 3, 0, 7); g.fill(); } g.strokeStyle = 'rgba(15,15,15,.5)'; for (let i = 0; i < 16; i++) { g.lineWidth = 1 + r() * 1.5; g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let k = 0; k < 9; k++) g.lineTo(x += (r() - .5) * 70, y += (r() - .5) * 70); g.stroke(); } });
  const paving = canvas(512, 512, (g, w) => { const r = rng(9); g.fillStyle = '#8f8373'; g.fillRect(0, 0, w, w); for (let y = 0; y < 16; y++) for (let x = -1; x < 8; x++) { g.fillStyle = `hsl(${26 + r() * 10},${10 + r() * 12}%,${54 + r() * 13}%)`; g.fillRect(x * 64 + (y % 2) * 32 + 1.5, y * 32 + 1.5, 61, 29); } speckle(g, w, w, 9000, ['#4b3b28', '#fff'], r, .25, 3); });
  const dirt = canvas(512, 512, (g, w) => { const r = rng(12); g.fillStyle = '#a27a55'; g.fillRect(0, 0, w, w); speckle(g, w, w, 26000, ['#6b4a2e', '#d1a779', '#8b6a4a', '#5a4630'], r, .5, 5); });
  const grass = canvas(512, 512, (g, w) => { const r = rng(14); g.fillStyle = '#5d7f35'; g.fillRect(0, 0, w, w); for (let i = 0; i < 26000; i++) { g.strokeStyle = `hsla(${72 + r() * 35},${35 + r() * 25}%,${22 + r() * 26}%,.6)`; const x = r() * w, y = r() * w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 4 - 2, y - 7 * r()); g.stroke(); } });
  const tin = canvas(256, 256, (g, w) => { const r = rng(16); g.fillStyle = '#a5755a'; g.fillRect(0, 0, w, w); for (let i = 0; i < 26; i++) { g.fillStyle = pick(['#7d4a30', '#c2a08a', '#8f5a3c', '#b8b0a6'], r); g.globalAlpha = .4; g.fillRect(r() * w, r() * w, 20 + r() * 70, 30 + r() * 80); } g.globalAlpha = 1; for (let x = 0; x < w; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(.5, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = gr; g.fillRect(x, 0, 16, w); } });
  const shopT = m => tex(canvas(1024, 256, (g, w, h) => {
    const r = rng(21); g.fillStyle = m ? '#000' : '#cfc6b6'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const x = i * 256 + 14, W = 228, open = i !== 2; g.fillStyle = m ? (open ? '#ffb95c' : '#000') : open ? '#2e2119' : '#5b7288'; g.fillRect(x, 26, W, 230);
      if (open) for (let s = 0; s < 4; s++) for (let k = 0; k < 13; k++) { g.fillStyle = m ? `rgba(0,0,0,${.2 + r() * .5})` : `hsl(${pick([8, 28, 42, 50, 95, 200, 215], r)},${25 + r() * 30}%,${30 + r() * 28}%)`; const hh = 14 + r() * 18; g.fillRect(x + 8 + k * 17, 72 + s * 44 - hh, 9 + r() * 6, hh); if (k === 12) { g.fillStyle = m ? '#000' : '#7a5a3a'; g.fillRect(x, 72 + s * 44, W, 4); } }
      else for (let k = 0; k < 24; k++) { g.fillStyle = m ? '#000' : k % 2 ? '#4a6076' : '#6b8299'; g.fillRect(x, 26 + k * 9.6, W, 5); }
    }
  }));
  const signT = m => tex(canvas(1024, 2048, (g, w) => { const pal = [['#b3201b', '#ffe45c'], ['#0b4ea2', '#fff'], ['#f3b61f', '#1b1b1b'], ['#0c6b3b', '#fff'], ['#fff', '#b3201b'], ['#2a1a4a', '#ffb3e1']]; SIGNS.forEach((s, i) => { const [b, f] = pal[i % 6], y = i * 128; g.fillStyle = b; g.fillRect(0, y, w, 128); g.strokeStyle = f; g.lineWidth = 7; g.strokeRect(9, y + 9, w - 18, 110); g.fillStyle = f; g.textAlign = 'center'; g.textBaseline = 'middle'; let z = 84; do { g.font = `900 ${z}px "Arial Black",Impact,sans-serif`; z -= 3; } while (g.measureText(s).width > 950); g.fillText(s, w / 2, y + 67); }); }));
  const adT = tex(canvas(1024, 1536, (g, w) => ADS.forEach(([a, b, bg, fg], i) => { const X = i % 2 * 512, Y = Math.floor(i / 2) * 512, r = rng(i + 90); g.save(); g.beginPath(); g.rect(X, Y, 512, 512); g.clip(); const gr = g.createLinearGradient(X, Y, X + 512, Y + 512); gr.addColorStop(0, bg); gr.addColorStop(1, '#0a0a0a'); g.fillStyle = gr; g.fillRect(X, Y, 512, 512); g.globalAlpha = .28; for (let k = 0; k < 7; k++) { g.fillStyle = fg; g.beginPath(); g.arc(X + 390 + r() * 90, Y + 160 + r() * 220, 20 + r() * 80, 0, 7); g.fill(); } g.globalAlpha = 1; g.fillStyle = fg; g.textBaseline = 'top'; const ws = a.split(' '), L = []; ws.forEach(q => { if (L.length && (L.at(-1) + q).length < 9) L[L.length - 1] += ' ' + q; else L.push(q); }); let z = Math.min(108, 300 / L.length); g.font = `900 ${z}px "Arial Black",Impact,sans-serif`; const mw = Math.max(...L.map(q => g.measureText(q).width)); if (mw > 460) { z *= 460 / mw; g.font = `900 ${z}px "Arial Black",Impact,sans-serif`; } L.forEach((q, k) => g.fillText(q, X + 28, Y + 56 + k * z * 1.02)); g.font = '600 31px Arial'; g.fillText(b, X + 30, Y + 430); g.restore(); })));
  const leafT = tex(canvas(256, 256, g => { const r = rng(61); for (let i = 0; i < 80; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 96, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d; g.save(); g.translate(x, y); g.rotate(r() * 6.283); g.fillStyle = `hsl(${80 + r() * 30},${10 + r() * 20}%,${58 + r() * 38}%)`; g.beginPath(); g.ellipse(0, 0, 22, 8.5, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(60,80,30,.4)'; g.beginPath(); g.moveTo(-20, 0); g.lineTo(20, 0); g.stroke(); g.restore(); } }));
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, ...o });
  const M = {
    road: std({ map: tex(asphalt), bumpMap: tex(asphalt, { srgb: false }), bumpScale: 1.5, roughness: .82 }), pave: std({ map: tex(paving), bumpMap: tex(paving, { srgb: false }), bumpScale: 2 }), dirt: std({ map: tex(dirt), bumpMap: tex(dirt, { srgb: false }), bumpScale: 2, roughness: 1 }), grass: std({ map: tex(grass), roughness: 1 }),
    f0: facade(0), f1: facade(1), f2: facade(2), f3: facade(3), shop: std({ map: shopT(0), emissiveMap: shopT(1), emissive: '#fff', emissiveIntensity: 0 }), roof: std({ map: tex(dirt), color: '#b9b2a8' }), tin: std({ map: tex(tin), bumpMap: tex(tin, { srgb: false }), bumpScale: 4, roughness: .62, metalness: .25 }),
    prop: std({ roughness: .72 }), leaf: std({ roughness: .75, side: THREE.DoubleSide }), conc: std({ color: '#c9c3b8', roughness: .9 }),
    mark: std({ roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), puddle: std({ roughness: .04, metalness: .1, transparent: true, opacity: .82, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    fol: std({ map: leafT, alphaTest: .45, side: THREE.DoubleSide, roughness: .8 }), sign: std({ map: signT(), emissiveMap: signT(), emissive: '#fff', emissiveIntensity: 0, roughness: .5 }), ad: std({ map: adT, emissiveMap: adT, emissive: '#fff', emissiveIntensity: .05, roughness: .4 }),
    lampHead: new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffc56e', emissiveIntensity: 0 }), glow: new THREE.MeshBasicMaterial({ map: tex(canvas(128, 128, g => { const q = g.createRadialGradient(64, 64, 2, 64, 64, 64); q.addColorStop(0, 'rgba(255,190,105,.75)'); q.addColorStop(.5, 'rgba(255,165,80,.22)'); q.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); })), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
  };
  // ---- pieces
  const palm = (x, z, h = rnd(7, 11, R)) => {
    const y = groundY(x, z), lean = rnd(-.6, .6, R); for (let k = 0; k < 5; k++) K.prop.geo(cyl6, x + lean * k * k * .06, y + h * (k + .5) / 5, z, k % 2 ? '#8a745a' : '#7a654d', 0, .24 - k * .018, h / 5 + .04, .24 - k * .018);
    const tx = x + lean * 16 * .06, ty = y + h; for (let f = 0; f < 11; f++) {
      const a = f / 11 * 6.283 + R() * .3, L = rnd(3, 4.2, R), up = rnd(.2, 1.1, R), ca = Math.cos(a), sa = Math.sin(a), col = pick(['#47702c', '#5a8434', '#3a5f27'], R); let q = null;
      for (let s = 0; s <= 6; s++) { const t = s / 6, d = t * L, yy = ty + up * Math.sin(t * 2.2) * 1.2 - t * t * 2.4, w = Math.sin(Math.min(1, t * 1.25 + .12) * 2.9) * .55 + .03, c = [tx + ca * d, yy, z + sa * d], l = [c[0] - sa * w, yy - w * .6, c[2] + ca * w], r = [c[0] + sa * w, yy - w * .6, c[2] - ca * w]; if (q) { K.leaf.quad(q.c, c, l, q.l, [0, 0, 1, 1], col); K.leaf.quad(q.r, r, c, q.c, [0, 0, 1, 1], col); } q = { c, l, r }; }
    }
    for (let k = 0; k < 4; k++) K.prop.geo(sph, tx + Math.cos(k * 1.6) * .3, ty - .25, z + Math.sin(k * 1.6) * .3, '#6d5a2a', 0, .17); addCollider(x, z, .5, .5, h);
  };
  const leafCard = (cx, cy, cz, r, n, cols) => { for (let k = 0; k < n; k++) { const a = R() * 6.283, u = R() * 1.7 - .7, q = Math.sqrt(Math.max(0, 1 - u * u)), nx = Math.cos(a) * q, ny = u, nz = Math.sin(a) * q, d = r * (.62 + R() * .4), x = cx + nx * d, y = cy + ny * d * .72, z = cz + nz * d, s = r * (.42 + R() * .25), t = R() * 6.283, ax = Math.cos(t), az = Math.sin(t), ty = (R() - .5) * 1.1, L = Math.hypot(ax, ty, az), e = [ax / L * s, ty / L * s, az / L * s], w = R() * 6.283, h = [Math.cos(w) * s * .5, s * .86, Math.sin(w) * s * .5], i0 = K.fol.n.length; K.fol.quad([x - e[0] - h[0], y - e[1] - h[1], z - e[2] - h[2]], [x + e[0] - h[0], y + e[1] - h[1], z + e[2] - h[2]], [x + e[0] + h[0], y + e[1] + h[1], z + e[2] + h[2]], [x - e[0] + h[0], y - e[1] + h[1], z - e[2] + h[2]], [0, 0, 1, 1], pick(cols, R)); for (let j = 0; j < 4; j++) { K.fol.n[i0 + j * 3] = nx * .8; K.fol.n[i0 + j * 3 + 1] = ny * .8 + .5; K.fol.n[i0 + j * 3 + 2] = nz * .8; } } };
  const ico = new THREE.IcosahedronGeometry(1, 2); { const p = ico.attributes.position; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), s = .84 + .26 * Math.abs(Math.sin(v.x * 7.1 + v.y * 5.3) * Math.cos(v.z * 6.7 + v.y * 3)); p.setXYZ(i, v.x * s, v.y * s, v.z * s); } ico.computeVertexNormals(); }
  const tree = (x, z) => { const y = groundY(x, z), h = rnd(3, 4.5, R); K.prop.geo(cyl6, x, y + h / 2, z, '#5d4a38', 0, .28, h, .28); for (let k = 0; k < 5; k++) { const a = k * 1.26, X = x + Math.cos(a) * 1.25, Z = z + Math.sin(a) * 1.25, Y = y + h + rnd(.1, 1.3, R); K.leaf.geo(ico, X, Y, Z, '#1f3312', a, 1, .75, 1); leafCard(X, Y, Z, rnd(1.7, 2.2, R), quality ? 46 : 26, ['#5f8a35', '#4c7a2c', '#76993f', '#3f6a26']); } addCollider(x, z, .6, .6, h); };
  const lamp = (x, z, dx, dz) => { const y = groundY(x, z); K.prop.geo(cyl, x, y + 3.6, z, '#70757a', 0, .075, 7.2, .075); K.prop.box(x + dx * .9, y + 7.15, z + dz * .9, .1 + Math.abs(dx) * 1.9, .09, .1 + Math.abs(dz) * 1.9, '#70757a'); K.lampHead.box(x + dx * 1.7, y + 7.07, z + dz * 1.7, .32 + Math.abs(dx) * .5, .1, .32 + Math.abs(dz) * .5, '#fff'); K.glow.flat(x + dx * 2, z + dz * 2, 15, 15, .2, '#fff', 15); fixUV(K.glow); lamps.push(new THREE.Vector3(x + dx * 1.7, 6.8, z + dz * 1.7)); addCollider(x, z, .25, .25, 7); };
  const fixUV = b => b.u.splice(-8, 8, 0, 0, 1, 0, 1, 1, 0, 1);
  const sign = (i, x, y, z, ry, w = 6.5, h = 1.05) => { const c = Math.cos(ry), s = Math.sin(ry), a = [x - c * w / 2, y, z + s * w / 2], b = [x + c * w / 2, y, z - s * w / 2]; const v = 1 - i / 16; K.sign.quad(a, b, [b[0], y + h, b[2]], [a[0], y + h, a[2]], [0, v - 1 / 16, 1, v]); };
  const awn = (x, y, z, ry, w, col) => { const c = Math.cos(ry), s = Math.sin(ry), n = Math.round(w / .8); for (let k = 0; k < n; k++) { const u0 = -w / 2 + k * w / n, u1 = u0 + w / n, f = (u, o, yy) => [x + c * u + s * o, yy, z - s * u + c * o]; K.leaf.quad(f(u0, 1.7, y - .65), f(u1, 1.7, y - .65), f(u1, 0, y), f(u0, 0, y), [0, 0, 1, 1], k % 2 ? '#f0ead8' : col); } };
  const PAL = ['#f3cfa0', '#e9b48c', '#bcd8c6', '#f2e3bd', '#a9c8d8', '#e8a9a0', '#d9d2c3', '#cfe0a8', '#f6d978', '#c9b6d6'];
  const tank = (x, y, z) => { K.prop.geo(cyl, x, y + .9, z, pick(['#1d1f22', '#1d4e8a', '#23262a'], R), 0, .75, 1.6, .75); K.prop.geo(sph, x, y + 1.7, z, '#1d1f22', 0, .74, .2, .74); };
  let signI = 0;
  const building = (x, z, w, d, h, st, o = {}) => {
    const y = .18, col = o.col || (st === 3 ? pick(['#fff', '#cfe6f2', '#e7dcc8', '#bcd3dd'], R) : pick(PAL, R)); let b = y; addCollider(x, z, w, d, h + y);
    if (o.shop) { K.shop.walls(x, z, w, d, y, y + 3.6, '#fff', 14, 3.6); b = y + 3.6; K.prop.box(x, b + .12, z, w + .5, .24, d + .5, '#d9d2c3'); }
    K['f' + st].walls(x, z, w, d, b, y + h, col, 12, 12.8);
    if (o.shop) for (const [ry, ox, oz, l] of [[0, 0, d / 2, w], [Math.PI, 0, -d / 2, w], [Math.PI / 2, w / 2, 0, d], [-Math.PI / 2, -w / 2, 0, d]]) { const s = Math.sin(ry), c = Math.cos(ry), i = o.sign && ry === o.sign[1] ? o.sign[0] : [0, 1, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15][signI++ % 13]; sign(i, x + ox + s * .34, b + .3, z + oz + c * .34, ry, Math.min(l * .75, 9), 1.15); if (R() > .3) awn(x + ox, b - .1, z + oz, ry, l * .8, pick(['#b8322a', '#1f6f4a', '#1c5fa8', '#d98a1c'], R)); }
    if (o.gable) { const e = .9, ph = Math.min(w, d) * .24, X = w / 2 + e, Z = d / 2 + e, Y = y + h - .1, rx = Math.max(0, w - d) / 2, rz = Math.max(0, d - w) / 2, A = [x - rx, Y + ph, z - rz], C = [x + rx, Y + ph, z + rz], t = pick(['#fff', '#d9c0b0', '#c4d0d8', '#e8a58a'], R); K.tin.quad([x - X, Y, z + Z], [x + X, Y, z + Z], C, rx ? A : C, [0, 0, w / 4, 2], t); K.tin.quad([x + X, Y, z - Z], [x - X, Y, z - Z], A, rx ? C : A, [0, 0, w / 4, 2], t); K.tin.quad([x + X, Y, z + Z], [x + X, Y, z - Z], rz ? A : C, C, [0, 0, d / 4, 2], t); K.tin.quad([x - X, Y, z - Z], [x - X, Y, z + Z], rz ? C : A, A, [0, 0, d / 4, 2], t); }
    else { K.roof.flat(x, z, w, d, y + h, '#cfc8bc'); for (const [a, c, e, f] of [[0, d / 2, w + .3, .3], [0, -d / 2, w + .3, .3], [w / 2, 0, .3, d], [-w / 2, 0, .3, d]]) K.prop.box(x + a, y + h + .35, z + c, e, .9, f, st === 3 ? '#39505e' : '#e5ddcd'); tank(x + w * .25, y + h, z - d * .25); if (st < 3) tank(x + w * .25 - 1.8, y + h, z - d * .25); K.prop.box(x - w * .2, y + h + 1.3, z, 3.4, 2.6, 3.4, '#cbc3b4'); K.prop.geo(cyl, x - w * .3, y + h + 3.4, z + d * .3, '#888', 0, .04, 6, .04); }
    if (st < 3) for (let k = 0; k < 5; k++) { const f = Math.floor(R() * Math.max(1, (h - 4) / 3.2)), yy = b + 1 + f * 3.2, s = R() > .5 ? 1 : -1; if (yy < h - 1) { if (R() > .5) K.prop.box(x + rnd(-.4, .4, R) * w, yy, z + s * (d / 2 + .2), .95, .65, .4, '#dcdcd6'); else K.prop.box(x + s * (w / 2 + .2), yy, z + rnd(-.4, .4, R) * d, .4, .65, .95, '#dcdcd6'); } }
  };
  const umbrella = (x, z, col) => { const y = .18; K.prop.geo(cyl, x, y + 1.3, z, '#ddd', 0, .035, 2.6, .035); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283, b = (k + 1) / 8 * 6.283, p = (t) => [x + Math.cos(t) * 1.7, y + 2.2, z + Math.sin(t) * 1.7]; K.leaf.quad(p(b), p(a), [x, y + 2.85, z], [x, y + 2.85, z], [0, 0, 1, 1], k % 2 ? '#f4f0e4' : col); } };
  const stall = (x, z, ry = 0) => { const y = .18; K.prop.box(x, y + .45, z, 2.3, .9, 1.2, '#8b6540'); const c = pick(['#d23b22', '#e78a1d', '#6ea233', '#e8c62e', '#8b2f4f'], R); for (let k = 0; k < 14; k++) K.prop.geo(sph, x + rnd(-1, 1, R), y + 1 + R() * .12, z + rnd(-.45, .45, R), R() > .25 ? c : '#e8d9b0', 0, .13); umbrella(x, z - .2, pick(['#c8302a', '#1c62b0', '#1d8a4e', '#e0a01c'], R)); addCollider(x, z, 2.3, 1.2, 1.1); };
  const billboard = (x, z, ry, i) => { const y = groundY(x, z), s = Math.sin(ry), c = Math.cos(ry), W = 11, H = 11 * .62; K.prop.geo(cyl, x, y + 4.5, z, '#555b60', 0, .3, 9, .3); K.prop.geo(new THREE.BoxGeometry(W + .5, H + .5, .35), x, y + 9 + H / 2, z, '#2b2e31', ry); for (const f of [1, -1]) { const p = (u, v) => [x + c * u * f + s * .2 * f, y + 9 + v, z - s * u * f + c * .2 * f], X = i % 2 / 2, Y = 1 - Math.floor(i / 2) / 3; K.ad.quad(p(-W / 2, 0), p(W / 2, 0), p(W / 2, H), p(-W / 2, H), [X, Y - 1 / 3 + .02, X + .5, Y - .005]); } addCollider(x, z, .7, .7, 9); };
  // ---- land slabs, kerbs, markings
  K.road.flat(0, -64, 536, 408, 0, '#fff', 14); K.road.flat(0, 448, 408, 152, 0, '#fff', 14); K.road.flat(0, 256, 15.2, 236, 0, '#fff', 14);
  K.conc.walls(0, -64, 536, 408, -6, 0, '#a99f90', 6); K.conc.walls(0, 448, 408, 152, -6, 0, '#a99f90', 6);
  for (const s of [-1, 1]) { K.conc.box(s * 7.8, .1, 256, .5, 2, 232, '#e2ddd2'); }
  K.conc.box(0, -.6, 256, 15.8, 1.1, 232, '#bdb6aa'); for (let z = 158; z < 372; z += 27) for (const s of [-4, 4]) K.conc.geo(cyl, s, -4, z, '#b0a99c', 0, 1, 7, 1);
  // cable-stayed pylon
  for (const s of [-1, 1]) { K.conc.geo(new THREE.BoxGeometry(1.5, 48, 2.4), s * 9.2, 20, 256, '#efe9dc'); for (let k = 1; k <= 11; k++) for (const q of [-1, 1]) { const z0 = 256 + q * k * 8.6, y1 = 42 - (11 - k) * 1.9, L = Math.hypot(y1 - 1, z0 - 256); K.prop.geo(cyl, s * 8.6, (y1 + 1) / 2, (z0 + 256) / 2, '#f5f1e6', 0, .07, L, .07, q * Math.atan2(z0 - 256 > 0 ? 256 - z0 : z0 - 256, y1 - 1)); } } K.conc.box(0, 40, 256, 18, 1.6, 2, '#efe9dc'); K.conc.box(0, 30, 256, 18, 1.2, 1.8, '#efe9dc');
  for (let z = 150; z < 372; z += 24) for (const s of [-1, 1]) lamp(s * 7.7, z, -s, 0);
  const edge = (x, z, w, d) => { K.pave.box(x, .09, z, w, .18, d, '#fff', 4); };
  edge(0, -265.5, 536, 5); edge(-265.5, -64, 5, 398); edge(265.5, -64, 5, 398); edge(-138, 137.5, 260, 5); edge(138, 137.5, 260, 5); edge(0, 521.5, 408, 5); edge(-201.5, 448, 5, 142); edge(201.5, 448, 5, 142); edge(-106, 374.5, 196, 5); edge(106, 374.5, 196, 5);
  for (const n of nodeList) for (const m of n.nb) {
    if (m.i < n.i || m.j < n.j) continue; const L = Math.hypot(m.x - n.x, m.z - n.z), hz = m.i !== n.i, N = Math.floor((L - 26) / 5);
    for (let k = 0; k <= N; k++) { const t = 13 + k * 5; K.mark.flat(n.x + (hz ? t + 1 : 0), n.z + (hz ? 0 : t + 1), hz ? 2.4 : .16, hz ? .16 : 2.4, .012, '#e8dfc8'); }
    for (const o of [-6.6, 6.6]) K.mark.flat(n.x + (hz ? L / 2 : o), n.z + (hz ? o : L / 2), hz ? L - 16 : .12, hz ? .12 : L - 16, .012, '#d9b93a');
    if ((n.i + n.j) % 2 === 0) for (const t of [9.4, L - 9.4]) for (let k = -5; k <= 5; k++) K.mark.flat(n.x + (hz ? t : k * 1.15), n.z + (hz ? k * 1.15 : t), hz ? 2.6 : .55, hz ? .55 : 2.6, .012, '#e6e2d8');
    for (let k = 0; k < 2; k++) if (R() > .45) { const t = rnd(14, L - 14, R), o = rnd(-5.5, 5.5, R), g = new THREE.CircleGeometry(1, 14); const p = g.attributes.position; for (let q = 1; q < p.count; q++) { const f = .7 + .3 * Math.sin(q * 2.3 + t); p.setXY(q, p.getX(q) * f, p.getY(q) * f); } K.puddle.geo(g, n.x + (hz ? t : o), .015, n.z + (hz ? o : t), '#3a332b', R() * 6, rnd(.8, 2.2, R), rnd(.6, 1.3, R), 1, -Math.PI / 2); }
  }
  // ---- blocks
  for (const b of blocks) {
    const { x, z } = b; K.pave.box(x, .09, z, 50, .18, 50, '#fff', 4); const inner = { pitch: 'grass', park: 'grass', mansion: 'grass', mosque: 'pave', plaza: 'pave', church: 'grass' }[b.type] || (b.isl ? 'pave' : 'dirt'); if (inner !== 'pave') K[inner].flat(x, z, 43, 43, .195, '#fff', 6);
    for (const [ox, oz, dx, dz] of [[-24, -10, -1, 0], [24, 10, 1, 0], [-10, 24, 0, 1], [10, -24, 0, -1]]) lamp(x + ox, z + oz, dx, dz);
    if (R() > .3) (b.isl ? palm : R() > .5 ? palm : tree)(x - 23.2, z + 14); if (R() > .3) (b.isl ? palm : R() > .5 ? tree : palm)(x + 15, z - 23.2); if (R() > .4) palm(x + 23.2, z - 16);
    const T = b.type;
    if (T === 'low') { for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) { const w = rnd(15, 18, R), d = rnd(9.5, 11.5, R); building(x + sx * 11.2, z + sz * 14.2, w, d, pick([3.4, 6.6, 6.6, 9.8], R), 0, { gable: true }); } if (R() > .4) stall(x + rnd(-14, 14, R), z + 22.2); }
    else if (T === 'mid') { const hosp = b.i === 1 && b.j === -1; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const h = 3.6 + 3.2 * Math.floor(rnd(2, 7, R)); building(x + sx * 11, z + sz * 11, rnd(16, 19, R), rnd(16, 19, R), h, R() > .4 ? 1 : 2, { shop: true, sign: hosp && sx < 0 ? [5, -Math.PI / 2] : null, col: hosp ? '#f4f4f0' : null }); } if (R() > .5) stall(x, z + 22); }
    else if (T === 'tower') { if (R() > .45) { const h = 12.8 * Math.floor(rnd(3, 7, R)); building(x, z, 27, 27, h, 3); K.f2.walls(x, z, 38, 38, .18, 6.6, '#fff', 12, 12.8); K.roof.flat(x, z, 38, 38, 6.6, '#ddd'); addCollider(x, z, 38, 38, 6.6); K.prop.geo(cyl, x, h + 10, z, '#ccd', 0, .18, 20, .18); } else for (const s of [-1, 1]) building(x + s * 11, z, 18, 36, 12.8 * Math.floor(rnd(2, 5, R)), pick([2, 3, 1], R), { shop: R() > .5 }); }
    else if (T === 'market') { for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) if (!(r === 1 && c === 5)) stall(x - 18 + c * 6.6, z - 17 + r * 8.6); building(x + 8, z + 17, 24, 8, 3.6, 0, { shop: true, gable: true, sign: [2, Math.PI / 2] }); }
    else if (T === 'motorpark') { building(x + 14, z - 15, 15, 12, 6.8, 1, { shop: true }); for (const s of [-1, 1]) { K.tin.box(x + 6, 4, z + 12 + s * 5, 26, .15, 5, '#fff'); for (const q of [-12, 0, 12]) K.prop.geo(cyl, x + 6 + q, 2, z + 12 + s * 5, '#666', 0, .08, 4, .08); } for (let k = 0; k < 3; k++) umbrella(x - 21, z - 14 + k * 6, '#e0a01c'); }
    else if (T === 'fuel') { building(x + 12, z - 12, 16, 10, 4, 1, { shop: true, sign: [3, Math.PI] }); building(x - 13, z - 13, 14, 10, 4, 0, { shop: true, sign: [3, -Math.PI / 2] }); K.prop.box(x, 5.6, z + 9, 26, .9, 14, '#d8382c'); K.prop.box(x, 5.1, z + 9, 25, .1, 13, '#fff'); for (const s of [-1, 1]) for (const q of [-1, 1]) { K.prop.box(x + s * 8, 2.6, z + 9 + q * 3, .5, 5.2, .5, '#eee'); K.prop.box(x + s * 8, 1, z + 9, 1, 1.7, .7, '#d8382c'); addCollider(x + s * 8, z + 9, 1, 7, 5); } }
    else if (T === 'pitch') { for (const [a, c, w, d] of [[0, 19, 36, .15], [0, -19, 36, .15], [18, 0, .15, 38], [-18, 0, .15, 38], [0, 0, 36, .15]]) K.mark.flat(x + a, z + c, w, d, .21, '#f4f4ee'); const ring = new THREE.RingGeometry(4.4, 4.55, 40); K.mark.geo(ring, x, .21, z, '#f4f4ee', 0, 1, 1, 1, -Math.PI / 2); for (const s of [-1, 1]) { for (const q of [-3, 3]) K.prop.geo(cyl, x + q, 1.4, z + s * 19, '#fff', 0, .07, 2.5, .07); K.prop.box(x, 2.6, z + s * 19, 6.1, .13, .13, '#fff'); } }
    else if (T === 'mosque') { K.f2.walls(x, z, 24, 24, .18, 8, '#f3efe2', 12, 12.8); K.roof.flat(x, z, 24, 24, 8, '#eee'); addCollider(x, z, 24, 24, 8); K.prop.geo(new THREE.SphereGeometry(1, 28, 16), x, 8.6, z, '#1f8a5b', 0, 7); K.prop.geo(cyl, x, 16.4, z, '#d9b445', 0, .1, 2.4, .1); for (const a of [-1, 1]) for (const c of [-1, 1]) { K.prop.geo(cyl, x + a * 15, 9, z + c * 15, '#f5f1e4', 0, 1, 18, 1); K.prop.geo(cone, x + a * 15, 19.4, z + c * 15, '#1f8a5b', 0, 1.3, 3, 1.3); addCollider(x + a * 15, z + c * 15, 2, 2, 18); } }
    else if (T === 'church') { building(x, z - 2, 18, 30, 9.5, 0, { gable: true, col: '#f7efe0' }); K.prop.box(x, 9, z + 16, 6, 18, 6, '#f3e7d2'); K.prop.geo(new THREE.ConeGeometry(4.6, 6, 4), x, 21, z + 16, '#7d3a2a', Math.PI / 4); K.prop.box(x, 25.4, z + 16, .2, 3, .2, '#fff'); K.prop.box(x, 25.7, z + 16, 1.5, .2, .2, '#fff'); addCollider(x, z + 16, 6, 6, 20); for (let k = 0; k < 3; k++) { tree(x - 17, z - 14 + k * 13); tree(x + 17, z - 14 + k * 13); } }
    else if (T === 'park') { for (let k = 0; k < 12; k++) (R() > .5 ? palm : tree)(x + rnd(-19, 19, R), z + rnd(-19, 19, R)); K.pave.flat(x, z, 5, 43, .21, '#fff', 4); }
    else if (T === 'plaza') { for (let k = 0; k < 4; k++) K.conc.geo(cyl, x, .4 + k * .4, z, '#eee6d6', 0, 9 - k * 1.8, .5, 9 - k * 1.8); K.prop.geo(new THREE.CylinderGeometry(.5, 1.6, 15, 4), x, 9, z, '#efe7d4', .78); K.prop.geo(new THREE.OctahedronGeometry(1.5), x, 17.6, z, '#e8a92a', .4); addCollider(x, z, 11, 11, 3); addCollider(x, z, 2.4, 2.4, 18); for (let k = 0; k < 8; k++) palm(x + Math.cos(k * .785 + .39) * 18, z + Math.sin(k * .785 + .39) * 18, 9); }
    else if (T === 'warehouse') { building(x, z + 10, 38, 20, 9, 2, { gable: true, col: '#b7a48e' }); for (const [a, c, q] of [[-14, -14, '#b5442e'], [-14, -8, '#2a5d8f'], [13, -15, '#3f7a4a'], [6, -5, '#c78a2b']]) { K.tin.box(x + a, 1.48, z + c, 6.2, 2.6, 2.5, q); addCollider(x + a, z + c, 6.2, 2.5, 2.8); } }
    else if (T === 'mansion') { building(x, z + 6, 28, 18, 9.8, 1, { gable: true, col: '#fff7e6' }); for (let k = -2; k <= 2; k++) K.prop.geo(cyl, x + k * 4, 4.2, z - 5.6, '#fff', 0, .42, 8, .42); K.prop.box(x, 8.4, z - 4.6, 20, .7, 4, '#fff'); for (const s of [-1, 1]) { K.prop.box(x + s * 13, 1.2, z - 20.5, 17, 2.2, .4, '#f0e4cb'); addCollider(x + s * 13, z - 20.5, 17, .5, 2.3); K.prop.box(x + s * 21, 1.2, z, .4, 2.2, 41, '#f0e4cb'); addCollider(x + s * 21, z, .5, 41, 2.3); palm(x + s * 8, z - 14); } }
  }
  for (const [i, j, dx, dz, ry, a] of [[0, 1, -23, 21, 0, 3], [-1, 1, 22, -22, .6, 0], [1, -1, 22, 22, -.6, 1], [-2, 0, 22, 22, .7, 2], [2, 0, -22, -22, .7, 5], [0, -3, 22, 22, -.7, 4], [-1, 6, 22, -22, 0, 4], [1, 6, -22, -22, 0, 0], [-3, -1, 22, 22, .7, 5]]) billboard((i + .5) * P + dx, (j + .5) * P + dz, ry, a);
  // power poles + tangled wires
  const W = []; for (let i = -4; i <= 4; i++) { if (i === 0) continue; let pv = null; for (let z = -240; z <= 110; z += 32) { const x = i * P + 9.2; if (Math.abs(((z + 256) % 64)) < 12 || i === 4) { continue; } K.prop.geo(cyl6, x, 4.6, z, '#6b5a48', 0, .17, 9.2, .17); K.prop.box(x, 8.7, z, 1.9, .12, .12, '#6b5a48'); addCollider(x, z, .35, .35, 9); if (pv !== null) for (const o of [-.85, 0, .85, .4]) for (let s = 0; s < 8; s++) for (const e of [s, s + 1]) { const t = e / 8; W.push(x + o, 8.8 - Math.sin(t * Math.PI) * (.9 + Math.abs(o)), pv + (z - pv) * t); } pv = z; } }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(W, 3)); scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#16181a' })));
  // distant skyline
  const far = new Bucket(); for (let k = 0; k < 150; k++) { const a = R() * 6.283, r = rnd(620, 820, R); far.box(Math.cos(a) * r, 0, 128 + Math.sin(a) * r, rnd(20, 60, R), rnd(30, 150, R), rnd(20, 60, R), '#6b7a88'); } scene.add(far.mesh(std({ roughness: 1 }), false, false));
  for (const k in K) { const cast = !['road', 'pave', 'dirt', 'grass', 'mark', 'glow', 'puddle', 'roof', 'lampHead'].includes(k), m = K[k].mesh(M[k], cast, k !== 'glow'); if (k === 'glow') m.renderOrder = 5; scene.add(m); }
  const wn = waveNormal(256, 26, .16, 5); wn.repeat.set(70, 70); const water = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ color: '#0e3b42', roughness: .12, metalness: .25, normalMap: wn, normalScale: new THREE.Vector2(.55, .55), envMapIntensity: 1.5 })); water.rotation.x = -Math.PI / 2; water.position.set(0, -2.6, 128); scene.add(water);
  const pts = []; for (let i = 0; i < (quality > 0 ? 5 : 2); i++) { const l = new THREE.PointLight('#ffbb6b', 0, 26, 1.6); pts.push(l); scene.add(l); }
  let lt = 0;
  return {
    update(dt, night, px, pz, t) {
      const n = clamp(night * 1.3, 0, 1); for (let k = 0; k < 4; k++) M['f' + k].emissiveIntensity = n * .6; M.shop.emissiveIntensity = n * .55; M.sign.emissiveIntensity = n * .75; M.ad.emissiveIntensity = .05 + n * .8; M.lampHead.emissiveIntensity = n * 9; M.glow.opacity = n * .8; wn.offset.set(t * .012, t * .008);
      if ((lt -= dt) < 0) { lt = .5; const s = lamps.map(l => [l, (l.x - px) ** 2 + (l.z - pz) ** 2]).sort((a, b) => a[1] - b[1]); pts.forEach((p, i) => p.position.copy(s[i][0])); } for (const p of pts) p.intensity = n * 130;
    }
  };
}
