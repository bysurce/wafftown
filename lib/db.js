// Neon in production, an in-memory Postgres when testing on this machine.
import { neon } from '@neondatabase/serverless';
let q, ready;
const url = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
export const hasDb = () => !!(url() || process.env.LOCAL_DB);
async function open() {
  if (process.env.LOCAL_DB) { const { PGlite } = await import(['@electric-sql', 'pglite'].join('/')); const db = globalThis.__pg ||= new PGlite(); return async (t, v) => (await db.query(t, v)).rows; }
  const sql = neon(url()); return (t, v) => sql.query(t, v);
}
const SCHEMA = [
  `create table if not exists users (id bigserial primary key, provider text not null, sub text not null, name text not null, email text, picture text, banned boolean not null default false, created timestamptz not null default now(), unique (provider, sub))`,
  `create table if not exists ideas (id bigserial primary key, user_id bigint not null references users(id) on delete cascade, cat text not null, to_who text not null, title text not null, body text not null default '', place text not null default '', x real, z real, votes int not null default 1, reports int not null default 0, created timestamptz not null default now())`,
  `create index if not exists ideas_top on ideas (votes desc, id desc)`,
  `create table if not exists idea_votes (idea_id bigint not null references ideas(id) on delete cascade, user_id bigint not null references users(id) on delete cascade, primary key (idea_id, user_id))`,
  `create table if not exists chat (id bigserial primary key, user_id bigint not null references users(id) on delete cascade, room text not null, body text not null, reports int not null default 0, created timestamptz not null default now())`,
  `create index if not exists chat_room on chat (room, id desc)`,
  `create table if not exists presence (user_id bigint primary key references users(id) on delete cascade, x real not null, z real not null, yaw real not null, room text not null default '', look text not null default '', seen timestamptz not null default now())`,
  `create table if not exists props (id text primary key, user_id bigint not null references users(id) on delete cascade, name text not null, kind text not null, lvl int not null default 1, open boolean not null default true, x real not null, z real not null, created timestamptz not null default now())`,
  `create table if not exists saves (user_id bigint not null references users(id) on delete cascade, role text not null, data jsonb not null, updated timestamptz not null default now(), primary key (user_id, role))`,
  `create table if not exists reports (user_id bigint not null references users(id) on delete cascade, what text not null, ref bigint not null, created timestamptz not null default now(), primary key (user_id, what, ref))`
];
export async function db(text, vals = []) { q ||= await open(); ready ||= (async () => { const r = await q(`select to_regclass('public.reports') is not null as ok`, []); if (!r[0]?.ok) for (const s of SCHEMA) await q(s, []); })().catch(e => { ready = null; throw e; }); await ready; return q(text, vals); }
