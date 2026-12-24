// Packs the site and the online service for Vercel (Build Output API). Usage: node tools/vercel_output.mjs <output dir>
import fs from 'node:fs'; import path from 'node:path'; import { build } from 'esbuild'; import { build as vite } from 'vite';
const out = path.resolve(process.argv[2] || '.vercel/output'), fn = out + '/functions/api.func'; await vite(); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(fn, { recursive: true }); fs.cpSync('dist', out + '/static', { recursive: true });
await build({ entryPoints: ['api/index.js'], bundle: true, platform: 'node', format: 'esm', target: 'node22', outfile: fn + '/index.mjs', banner: { js: "import{createRequire as __c}from'module';const require=__c(import.meta.url);" } });
fs.writeFileSync(fn + '/.vc-config.json', JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false }));
fs.writeFileSync(out + '/config.json', JSON.stringify({ version: 3, routes: [{ src: '^/api/(.*)$', dest: '/api?p=$1' }, { src: '^/assets/(.*)$', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true }, { handle: 'filesystem' }] }));
