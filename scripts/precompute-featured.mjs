#!/usr/bin/env node
// Precompute featured autopsies into apps/web/public/featured/ (the judge fallback when GitHub rate-limits).
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

execFileSync('node', ['scripts/bundle.mjs', 'cli'], { stdio: 'inherit' });
const { buildWorld, autopsy, featured } = await import(join(process.cwd(), '.cache/necro.mjs'));
const out = 'apps/web/public/featured';
mkdirSync(out, { recursive: true });
const now = new Date();
const index = [];
for (const f of featured) {
  try {
    const world = await buildWorld(f.repo, { token: process.env.GITHUB_TOKEN, now });
    const r = autopsy(world, now);
    writeFileSync(join(out, `${f.repo.replace('/', '__')}.json`), JSON.stringify(r) + '\n');
    index.push({ repo: r.repo, score: r.certificate.score, label: r.certificate.label, causeOfDeath: r.certificate.causeOfDeath, generatedAt: r.generatedAt, note: f.note });
    console.log(`${f.repo}: ${r.certificate.score} ${r.certificate.label} · ${r.plan.steps.length} steps · ${r.plan.quarantine.length} quarantined`);
  } catch (e) {
    console.error(`${f.repo}: FAILED ${e.code ?? ''} ${e.message}`);
  }
}
writeFileSync(join(out, 'index.json'), JSON.stringify(index, null, 2) + '\n');
console.log(`wrote ${index.length}/${featured.length} to ${out}`);
