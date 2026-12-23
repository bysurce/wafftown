// Full-screen Warri map: where you are, every named place, and road directions to the one you pick.
import * as AR from './airport.js';
import { nodeList, places, whereAmI, P, VR, HR } from './world.js';
import { clamp } from './util.js';
const A = k => { const [x, z] = AR.pos(AR.SP[k[0]], k[1]); return { x, z }; }, p = (k, name) => ({ x: places[k].x, z: places[k].z, name: name || places[k].name });
export const GROUPS = [
  ['Everyday', [p('buka', 'Mama Ejiro, food'), p('motorpark'), p('dispatch'), p('hub'), p('hospital'), p('station'), p('canoe', 'Canoe to Udu, ₦20')]],
  ['Markets and shopping', [{ ...p('buka', 'Igbudu Market'), z: places.buka.z + 14 }, p('waterside'), p('udu', 'Jigbale Market, Udu'), p('mall'), { ...A(['market', -15]), name: 'Ugborikoko roadside market' }]],
  ['Junctions', [p('flyover'), p('airport'), p('sedeco'), p('roundabout'), p('marine'), { name: 'PTI Junction', x: 3 * P, z: -3 * P }, { ...A(['lights', 12]), name: 'Tank Junction, Ugboroke' }]],
  ['Big places', [{ ...p('pitch'), x: -292 }, p('palace'), p('college'), p('father'), p('water'), p('port'), p('refinery'), p('pti'), p('mangrove'), p('mansion'), p('warehouse')]],
  ['Along Airport Road', [{ ...A(['plaza', -14]), name: 'Blue Corner shop' }, { ...A(['hotel', 14]), name: 'TM Palace Hotel' }, { ...A(['air', 16]), name: 'Old Airstrip' }, { ...A(['delta', 14]), name: 'Delta Palace Hotel' }, { ...A(['church', 14]), name: 'Catholic Church' }, { ...A(['motors', -13]), name: 'Car park, Ugboroke' }, { ...A(['green', 13]), name: 'Generator shop, end of road' }]]
];
const BIG = new Set(['Enerhen Junction', 'Airport Junction', 'Warri City Stadium', 'Tank Junction, Ugboroke', 'Old Airstrip', 'Jigbale Market, Udu', 'Igbudu Market', 'Effurun Roundabout', 'Warri Port', 'Catholic Church']);
const AREA = [['UDU', 90, 470], ['UGBORIKOKO', ...AR.pos(1790, 130)], ['UGBOROKE', ...AR.pos(3150, 130)], ['ENERHEN', 100, 100], ['EFFURUN', 40, -290]];

// ---------- directions: shortest way along the road network
const onEdge = q => { let b = null, bd = 1e12; for (const n of nodeList) for (const m of n.nb) { const dx = m.x - n.x, dz = m.z - n.z, t = clamp(((q.x - n.x) * dx + (q.z - n.z) * dz) / (dx * dx + dz * dz), 0, 1), x = n.x + dx * t, z = n.z + dz * t, d = (x - q.x) ** 2 + (z - q.z) ** 2; if (d < bd) { bd = d; b = { n, m, x, z, t }; } } return b; };
export function route(from, to) {
  const a = onEdge(from), b = onEdge(to), D = new Map(), prev = new Map(), done = new Set(), H = (u, v) => Math.hypot(u.x - v.x, u.z - v.z), same = (a.n === b.n && a.m === b.m) || (a.n === b.m && a.m === b.n);
  let pts; if (same) pts = [a, b]; else {
    D.set(a.n, H(a, a.n)); D.set(a.m, H(a, a.m)); for (; ;) { let u = null, ud = 1e12; for (const [n, d] of D) if (!done.has(n) && d < ud) { ud = d; u = n; } if (!u) break; done.add(u); if (done.has(b.n) && done.has(b.m)) break; for (const v of u.nb) { const d = ud + H(u, v); if (d < (D.get(v) ?? 1e12)) { D.set(v, d); prev.set(v, u); } } }
    const dn = (D.get(b.n) ?? 1e12) + H(b, b.n), dm = (D.get(b.m) ?? 1e12) + H(b, b.m); let u = dn < dm ? b.n : b.m; const back = [b]; while (u) { back.push(u); u = prev.get(u); } back.push(a); pts = back.reverse(); }
  const out = [{ x: from.x, z: from.z }]; for (const q of [...pts, to]) if (H(out.at(-1), q) > 1.5) out.push({ x: q.x, z: q.z, w: !!(q.wide || (q.n && q.n.wide && q.m.wide)), end: q === to }); let len = 0; for (let i = 1; i < out.length; i++) len += H(out[i - 1], out[i]); return { pts: out, len };
}
// first real turn on the way; dir: 0 ahead, 1 right, -1 left, 2 behind
export function guide(r, yaw, name) {
  const q = r.pts, far = m => m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.max(10, Math.round(m / 10) * 10) + ' m'; let i0 = 0; while (i0 < q.length - 2 && Math.hypot(q[i0 + 1].x - q[0].x, q[i0 + 1].z - q[0].z) < 14) i0++;
  const hx = q[i0 + 1].x - q[0].x, hz = q[i0 + 1].z - q[0].z; let off = Math.atan2(hx, hz) - yaw; off = Math.atan2(Math.sin(off), Math.cos(off)); if (r.len > 30 && Math.abs(off) > 2.2) return { dir: 2, text: 'Turn back' };
  let run = Math.hypot(hx, hz); for (let i = i0 + 1; i < q.length - 1; i++) { const a = q[i - 1 < i0 + 1 ? 0 : i - 1], b = q[i], c = q[i + 1], ux = b.x - a.x, uz = b.z - a.z, vx = c.x - b.x, vz = c.z - b.z, l = Math.hypot(ux, uz) * Math.hypot(vx, vz) || 1, cr = (ux * vz - uz * vx) / l, dt = (ux * vx + uz * vz) / l; if (!(b.w && (c.w || a.w || c.end)) && Math.abs(Math.atan2(cr, dt)) > .7 && Math.hypot(vx, vz) > (c.end ? 26 : 12)) { const v = Math.hypot(vx, vz), k = Math.min(26, v * .6), s = whereAmI(b.x + vx / v * k, b.z + vz / v * k).replace(/,.*/, ''); return { dir: cr > 0 ? 1 : -1, text: `${run < 28 ? 'Now turn' : `In ${far(run)}, turn`} ${cr > 0 ? 'right' : 'left'}${/Road|Avenue|Expressway|Bridge/.test(s) ? ', ' + s : ''}` }; } run += Math.hypot(vx, vz); }
  const e = q.at(-1), f = q.at(-2), h = q.at(-3); let side = ''; if (h && Math.hypot(e.x - f.x, e.z - f.z) > 5) { const cr = (f.x - h.x) * (e.z - f.z) - (f.z - h.z) * (e.x - f.x); side = cr > 0 ? ', on your right' : ', on your left'; }
  return { dir: 0, text: r.len < 40 ? `${name} dey here` : `Go straight, ${far(r.len)}${r.len < 400 ? side : ''}` };
}

export function initMap({ S, me, look, town, roadP, airP, lock, target, life, peds, touch, toast }) {
  const $ = s => document.querySelector(s), el = $('#mapx'), cv = $('#mapx canvas'), g = cv.getContext('2d'), V = { x: 0, z: 0, k: 1 }; let open = false, sel = null, W = 1, H = 1, R = null, rt = 0, dpr = 1;
  const km = m => m >= 950 ? (m / 1000).toFixed(1) + ' km' : Math.round(m / 10) * 10 + ' m', all = () => [...GROUPS, ['Your place', [{ ...life().home(), name: 'My home' }]]];
  const PAL = { Everyday: '#ffb51f', 'Markets and shopping': '#f08a4b', Junctions: '#f6f1e4', 'Big places': '#7fd0f5', 'Along Airport Road': '#c9e07a', 'Your place': '#2fd0a0' };
  function size() { const r = cv.getBoundingClientRect(); dpr = Math.min(devicePixelRatio, 2); W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; }
  const kMin = () => Math.min(W / 5200, H / 2100), sx = x => (x - V.x) * V.k + W / 2, sz = z => (z - V.z) * V.k + H / 2;
  const fit = (pts, m = 70) => { const X = pts.map(q => q.x), Z = pts.map(q => q.z), a = Math.min(...X), b = Math.max(...X), c = Math.min(...Z), d = Math.max(...Z); V.x = (a + b) / 2; V.z = (c + d) / 2; V.k = clamp(Math.min((W - m * 2) / (b - a + 1), (H - m * 2) / (d - c + 1)), kMin(), 2.4); };
  function draw() {
    if (!open) return; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#23402f'; g.fillRect(0, 0, W, H); g.save(); g.translate(W / 2, H / 2); g.scale(V.k, V.k); g.translate(-V.x, -V.z);
    g.fillStyle = '#1b5563'; g.beginPath(); g.roundRect(-640, 140, 1700, 232, 90); g.fill(); g.lineCap = g.lineJoin = 'round'; town(g, 1, 0, 0);
    for (const [w, c] of [[70, '#3d5a3c'], [44, '#cfc6b2'], [20, '#6a6764']]) { g.lineWidth = Math.max(w, w === 20 ? 4.5 / V.k : w === 44 ? 7 / V.k : 0); g.strokeStyle = c; g.stroke(roadP); if (w === 44) { g.lineWidth = 40; g.strokeStyle = '#8c887c'; g.stroke(airP); } }
    if (R) for (const [w, c] of [[9, '#fff'], [5.5, '#1b8fd6']]) { g.lineWidth = w / V.k; g.strokeStyle = c; g.beginPath(); R.pts.forEach(q => g.lineTo(q.x, q.z)); g.stroke(); } g.restore();
    const used = [], fits = (x, y, w, h) => { if (used.some(u => x < u[0] + u[2] && x + w > u[0] && y < u[1] + u[3] && y + h > u[1])) return false; used.push([x, y, w, h]); return true; }, F = (n, w = 700) => g.font = `${w} ${n}px "Barlow Semi Condensed",system-ui,sans-serif`;
    const label = (t, x, y, n, c, force) => { F(n); const w = g.measureText(t).width; if (x < -w || x > W + 10 || y < -10 || y > H + 20) return; for (const [a, b] of force ? [[16, -16], [-w - 16, -16], [16, 14], [-w - 16, 14], [-w / 2, -40], [-w / 2, 32], [-w / 2, 50]] : [[12, 5], [-w - 12, 5], [-w / 2, -13], [-w / 2, 24]]) if (x + a > 2 && x + a + w < W - 2 && fits(x + a - 2, y + b - n, w + 4, n + 5)) { g.lineWidth = 4; g.strokeStyle = '#0d1117d9'; g.lineJoin = 'round'; g.strokeText(t, x + a, y + b); g.fillStyle = c; g.fillText(t, x + a, y + b); return true; } if (force) { g.lineWidth = 4; g.strokeStyle = '#0d1117d9'; g.strokeText(t, x + 12, y + 5); g.fillStyle = c; g.fillText(t, x + 12, y + 5); } };
    const mx = sx(me.x), mz = sz(me.z), dst = S.pin || sel || target(); used.push([mx - 16, mz - 16, 32, 32]);
    if (dst) { const x = sx(dst.x), z = sz(dst.z); used.push([x - 12, z - 30, 24, 32]); label(dst.name || 'Go here', x, z, 17, '#ffb51f', 1); }
    label('You dey here', mx, mz, 17, '#fff', 1);
    for (const [n, L] of all()) for (const q of L) { if (dst && dst.name === q.name) continue; const x = sx(q.x), z = sz(q.z); if (x < -20 || z < -20 || x > W + 20 || z > H + 20) continue; const big = BIG.has(q.name) || n === 'Your place'; if (V.k < .45 && !big) continue; g.beginPath(); g.arc(x, z, 5.5, 0, 7); g.fillStyle = PAL[n]; g.fill(); g.lineWidth = 2; g.strokeStyle = '#0d1117'; g.stroke(); if (big || V.k > .8) label(q.name, x, z, 14, '#f6f1e4'); }
    if (V.k > .8) for (const q of peds) if (q.vendor) { g.beginPath(); g.arc(sx(q.x), sz(q.z), 4, 0, 7); g.fillStyle = '#ff7a2e'; g.fill(); }
    F(13, 600); g.fillStyle = '#ffffffd0'; const road = (t, x, z, a) => { const w = g.measureText(t).width; x = sx(x); z = sz(z); if (x < 0 || z < 0 || x > W || z > H || !fits(x - (a ? 8 : w / 2), z - (a ? w / 2 : 8), a ? 16 : w, a ? w : 16)) return; g.save(); g.translate(x, z); g.rotate(a); g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#3a3d40'; g.strokeText(t, 0, 4); g.fillText(t, 0, 4); g.restore(); };
    if (V.k > 1.05) { for (const i in VR) for (const z of [-160, 32]) road(VR[i], i * P, z, -Math.PI / 2); for (const j in HR) for (const x of j < 5 ? [-160, 96] : [-96, 96]) road(HR[j], x, j * P, 0); } else if (V.k > .3) for (const i of [-1]) road('Warri-Sapele Road', i * P, -60, -Math.PI / 2);
    if (V.k > .12) for (let s = 420; s < AR.L; s += V.k > .6 ? 460 : 1500) { const [x, z, a, b] = AR.at(s); let t = Math.atan2(b, a); if (Math.cos(t) < 0) t += Math.PI; road('Airport Road', x, z, t); }
    for (const [t, x, z] of [...AREA, ['WARRI RIVER', 420, 256]]) { F(15, 700); const w = g.measureText(t).width; if (fits(sx(x) - w / 2, sz(z) - 14, w, 18)) { g.fillStyle = t === 'WARRI RIVER' ? '#9fd4e6' : '#d5e3c4b8'; g.fillText(t, sx(x) - w / 2, sz(z)); } }
    if (dst) { const x = sx(dst.x), z = sz(dst.z); g.beginPath(); g.moveTo(x, z); g.bezierCurveTo(x - 5, z - 10, x - 12, z - 13, x - 12, z - 20); g.arc(x, z - 20, 12, Math.PI, 0); g.bezierCurveTo(x + 12, z - 13, x + 5, z - 10, x, z); g.fillStyle = '#ffb51f'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#0d1117'; g.stroke(); g.beginPath(); g.arc(x, z - 20, 4.5, 0, 7); g.fillStyle = '#0d1117'; g.fill(); }
    const yaw = me.car ? me.car.yaw : me.yaw; g.save(); g.translate(mx, mz); g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fillStyle = '#ffffff3a'; g.fill(); g.rotate(Math.PI - yaw); g.beginPath(); g.moveTo(0, -13); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#0d1117'; g.lineJoin = 'round'; g.stroke(); g.restore();
  }
  const same = (a, b) => a && b && a.name === b.name;
  function info() {
    $('#mhere').textContent = whereAmI(me.x, me.z, me.y) || 'Warri'; const q = sel || S.pin, c = $('#mcard'); c.classList.toggle('hide', !q); if (q) { const r = route(me, q); $('#mcn').textContent = q.name; const t = Math.max(1, Math.round(r.len / 540)), w = Math.max(1, Math.round(r.len / 150)); $('#mcd').textContent = `${km(r.len)} by road. About ${t} min by motor${r.len < 1500 ? `, ${w} min by leg` : ''}.`; $('#mgo').textContent = same(S.pin, q) ? 'Stop directions' : 'Show me the way'; R = r; } else { const t = target(); R = t ? route(me, t) : null; }
    document.querySelectorAll('#mlist button').forEach(b => b.setAttribute('aria-pressed', !!q && b._q.name === q.name));
  }
  function list() { $('#mlist').replaceChildren(...all().slice(-1).concat(all().slice(0, -1)).flatMap(([n, L]) => { const h = document.createElement('h3'); h.textContent = n; h.style.setProperty('--c', PAL[n]); return [h, ...L.map(q => { const b = document.createElement('button'), s = document.createElement('span'); b.type = 'button'; b._q = q; b.append(q.name); s.textContent = km(Math.hypot(q.x - me.x, q.z - me.z)); b.append(s); b.onclick = () => choose(q); return b; })]; })); }
  function choose(q) { sel = q; info(); fit([me, q, ...R.pts], Math.min(90, W * .16)); draw(); }
  function show() { if (open) return hide(); open = true; S.menu = true; sel = null; document.exitPointerLock?.(); el.classList.remove('hide'); size(); list(); info(); if (S.pin) fit([me, S.pin, ...(R?.pts || [])], 80); else { V.x = me.x; V.z = me.z; V.k = clamp(W / 760, .7, 1.5); } draw(); }
  function hide() { open = false; sel = null; el.classList.add('hide'); S.menu = false; lock(); }
  const zoom = (f, x = W / 2, y = H / 2) => { const wx = (x - W / 2) / V.k + V.x, wz = (y - H / 2) / V.k + V.z; V.k = clamp(V.k * f, kMin(), 4); V.x = clamp(wx - (x - W / 2) / V.k, -4500, 500); V.z = clamp(wz - (y - H / 2) / V.k, -500, 1650); draw(); };
  $('#mx').onclick = hide; $('#mzi').onclick = () => zoom(1.6); $('#mzo').onclick = () => zoom(1 / 1.6); $('#mme').onclick = () => { V.x = me.x; V.z = me.z; V.k = Math.max(V.k, 1); draw(); }; $('#mall').onclick = () => { fit([{ x: -4170, z: -320 }, { x: 290, z: 1440 }], 26); draw(); };
  $('#mgo').onclick = () => { const q = sel || S.pin; if (same(S.pin, q)) { S.pin = null; sel = null; info(); draw(); return; } S.pin = { x: q.x, z: q.z, name: q.name, map: 1 }; S.way = null; hide(); toast(q.name, 'Follow the blue line', 2.6); };
  const pts = new Map(); let moved = 0, pd = 0;
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.offsetX, e.offsetY]); if (pts.size === 1) moved = 0; pd = 0; };
  cv.onpointermove = e => { const o = pts.get(e.pointerId); if (!o) return; const n = [e.offsetX, e.offsetY]; pts.set(e.pointerId, n); if (pts.size === 1) { moved += Math.hypot(n[0] - o[0], n[1] - o[1]); if (moved > 6) { V.x = clamp(V.x - (n[0] - o[0]) / V.k, -4500, 500); V.z = clamp(V.z - (n[1] - o[1]) / V.k, -500, 1650); draw(); } } else { moved = 99; const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pd) zoom(d / pd, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pd = d; } };
  cv.onpointerup = cv.onpointercancel = e => { const had = pts.delete(e.pointerId); pd = 0; if (!had || pts.size || moved > 6 || e.type === 'pointercancel') return; let b = null, bd = 24; for (const [n, L] of all()) for (const q of L) { if (V.k < .45 && !BIG.has(q.name) && n !== 'Your place') continue; const d = Math.hypot(sx(q.x) - e.offsetX, sz(q.z) - e.offsetY); if (d < bd) { bd = d; b = q; } } if (!b) { const x = (e.offsetX - W / 2) / V.k + V.x, z = (e.offsetY - H / 2) / V.k + V.z, r = onEdge({ x, z }); if (Math.hypot(r.x - x, r.z - z) > Math.max(60, 26 / V.k)) return; const s = whereAmI(r.x, r.z); b = { x: r.x, z: r.z, name: s ? 'Spot on ' + s.replace(/,.*/, '') : 'This spot' }; } sel = b; info(); draw(); };
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0016), e.offsetX, e.offsetY); }, { passive: false }); addEventListener('resize', () => { if (open) { size(); draw(); } });
  $('#map').addEventListener('click', () => { if (S.on && !S.menu) show(); });
  // called by the HUD: keeps the route fresh and returns it with the next instruction
  let last = null; return {
    show, hide, get open() { return open; }, view: V, choose, key(e) { if (e.key === 'Escape' || e.code === 'KeyM') { e.preventDefault(); hide(); } },
    tick(dt) { const t = target(); if (S.pin?.map && Math.hypot(S.pin.x - me.x, S.pin.z - me.z) < 14) { toast('You don reach', S.pin.name, 3); S.pin = null; last = null; if (open) { info(); draw(); } return null; } if (!t) { last = null; if (open && (rt -= dt) < 0) { rt = .5; info(); draw(); } return null; } if ((rt -= dt) < 0 || !last || last.t !== t) { rt = .5; const r = route(me, t); last = { t, r, gd: guide(r, me.car ? me.car.yaw : me.sp > .5 ? me.yaw : look.yaw, t.name || 'E') }; if (open) { info(); draw(); } } return last; }
  };
}
