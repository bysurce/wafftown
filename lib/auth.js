import crypto from 'node:crypto';
const key = () => crypto.createHash('sha256').update('wafftown:' + (process.env.SESSION_SECRET || process.env.DATABASE_URL || process.env.LOCAL_DB || '')).digest();
const b64 = v => Buffer.from(v).toString('base64url'), mac = s => crypto.createHmac('sha256', key()).update(s).digest('base64url');
export const seal = (o, sec) => { const p = b64(JSON.stringify({ ...o, exp: Math.floor(Date.now() / 1000) + sec })); return p + '.' + mac(p); };
export const unseal = t => { try { const [p, m] = String(t || '').split('.'); const a = Buffer.from(m), b = Buffer.from(mac(p)); if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null; const o = JSON.parse(Buffer.from(p, 'base64url')); return o.exp > Date.now() / 1000 ? o : null; } catch { return null; } };
export const cookies = req => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).filter(Boolean).map(c => { const i = c.indexOf('='); return [c.slice(0, i), decodeURIComponent(c.slice(i + 1))]; }));
export const cookie = (n, v, age, req) => `${n}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${/^(localhost|127\.)/.test(req.headers.host || '') ? '' : '; Secure'}`;
export const origin = req => `${/^(localhost|127\.)/.test(req.headers.host || '') ? 'http' : 'https'}://${req.headers.host}`;
const appleSecret = () => { const h = b64(JSON.stringify({ alg: 'ES256', kid: process.env.APPLE_KEY_ID })), n = Math.floor(Date.now() / 1000), p = b64(JSON.stringify({ iss: process.env.APPLE_TEAM_ID, iat: n, exp: n + 300, aud: 'https://appleid.apple.com', sub: process.env.APPLE_CLIENT_ID })); return `${h}.${p}.` + crypto.sign('sha256', Buffer.from(h + '.' + p), { key: process.env.APPLE_PRIVATE_KEY.replace(/\\n/g, '\n'), dsaEncoding: 'ieee-p1363' }).toString('base64url'); };
export const PROV = {
  google: { on: () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET), auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', id: () => process.env.GOOGLE_CLIENT_ID, secret: () => process.env.GOOGLE_CLIENT_SECRET, scope: 'openid email profile', iss: ['https://accounts.google.com', 'accounts.google.com'] },
  apple: { on: () => !!(process.env.APPLE_CLIENT_ID && process.env.APPLE_TEAM_ID && process.env.APPLE_KEY_ID && process.env.APPLE_PRIVATE_KEY), auth: 'https://appleid.apple.com/auth/authorize', token: 'https://appleid.apple.com/auth/token', id: () => process.env.APPLE_CLIENT_ID, secret: appleSecret, scope: '', iss: ['https://appleid.apple.com'] }
};
export function start(p, req) {
  const P = PROV[p], state = crypto.randomBytes(18).toString('base64url'), ver = crypto.randomBytes(32).toString('base64url'), nonce = crypto.randomBytes(12).toString('base64url');
  const u = new URL(P.auth); for (const [k, v] of Object.entries({ client_id: P.id(), redirect_uri: `${origin(req)}/api/auth/${p}/callback`, response_type: 'code', scope: P.scope, state, nonce, code_challenge: crypto.createHash('sha256').update(ver).digest('base64url'), code_challenge_method: 'S256' })) if (v) u.searchParams.set(k, v);
  return [u.href, seal({ state, ver, nonce, p }, 600)];
}
// the ID token comes straight from the provider over TLS; we still check who issued it, for whom, and that it answers this request
export async function finish(p, req, query, saved) {
  const P = PROV[p]; if (!saved || saved.p !== p || !query.code || saved.state !== query.state) return null;
  const r = await fetch(P.token, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code: query.code, client_id: P.id(), client_secret: P.secret(), redirect_uri: `${origin(req)}/api/auth/${p}/callback`, code_verifier: saved.ver }) });
  if (!r.ok) return null; const t = await r.json(), c = JSON.parse(Buffer.from(t.id_token.split('.')[1], 'base64url')); if (!P.iss.includes(c.iss) || c.aud !== P.id() || c.nonce !== saved.nonce || c.exp < Date.now() / 1000) return null;
  return { sub: String(c.sub), email: c.email_verified === false || c.email_verified === 'false' ? null : c.email || null, name: c.given_name || c.name || 'Warri person', picture: c.picture || null };
}
