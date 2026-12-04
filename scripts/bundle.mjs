#!/usr/bin/env node
// esbuild bundles: api (Lambda), cli (.cache/necro.mjs for scripts), local (dev API server).
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';

const banner = { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" };
const targets = {
  api: { entryPoints: ['apps/api/src/handler.ts'], format: 'cjs', outfile: 'apps/api/dist/index.js' },
  cli: { entryPoints: ['scripts/necro-entry.ts'], format: 'esm', outfile: '.cache/necro.mjs', banner },
  local: { entryPoints: ['apps/api/src/local.ts'], format: 'cjs', outfile: '.cache/local.cjs' },
};
const name = process.argv[2];
const t = targets[name];
if (!t) { console.error(`usage: bundle.mjs ${Object.keys(targets).join('|')}`); process.exit(1); }
await build({ bundle: true, platform: 'node', target: 'node22', sourcemap: true, logLevel: 'warning', ...t });
if (name === 'api') { mkdirSync('apps/api/dist', { recursive: true }); writeFileSync('apps/api/dist/package.json', '{"type":"commonjs"}\n'); }
console.log(`bundled ${name} -> ${t.outfile}`);
