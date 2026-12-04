import type { AutopsyResult, Plan, World } from '../model/index.js';
import { analyze } from './analyze.js';
import { buildPlan, applyPlan } from '../planner/index.js';
import { makeCertificate } from './certificate.js';
import { serializeManifest } from './manifest.js';

export { analyze } from './analyze.js';
export { parseManifest, serializeManifest } from './manifest.js';
export { isAffected } from './osv.js';
export { resolve, majorsBehind, minimalSafeVersion, breakingKey, rangeFor } from './versions.js';
export { deathScore, labelFor, WEIGHTS } from './score.js';
export { fnv1a32 } from './certificate.js';
export { declaredRuntime, targetRuntime, isRuntimeEol } from './runtime.js';
export { BOOK, bookEntry } from './book.js';

/** B5 projected world: the plan applied, resurrected today, on a supported runtime with CI and a lockfile. */
export function projectWorld(world: World, plan: Plan, now: Date): World {
  const a = analyze(world, now);
  const manifest = applyPlan(a.manifest, plan);
  return {
    ...world,
    repo: world.repo ? { ...world.repo, pushedAt: now.toISOString(), archived: false } : null,
    files: { ...world.files, packageJson: serializeManifest(manifest), nvmrc: plan.runtime, nodeVersion: null, travisYml: null, hasGithubActions: true, lockfile: 'npm' },
  };
}

export function autopsy(world: World, now: Date): AutopsyResult {
  const a = analyze(world, now);
  const plan = buildPlan(world, a, now);
  const projected = analyze(projectWorld(world, plan, now), now);
  const certificate = makeCertificate(world, a, plan, projected.factors, now);
  const warnings = [...world.warnings].sort((x, y) => (x.source + x.ref + x.message < y.source + y.ref + y.message ? -1 : 1));
  return { schemaVersion: 1, repo: certificate.repo, generatedAt: now.toISOString(), deps: a.deps, findings: a.findings, certificate, plan, warnings };
}
