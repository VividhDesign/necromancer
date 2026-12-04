import type { Dep, DepKind, Evidence, Finding, FindingSeverity, OsvVuln, ScoreFactors, World } from '../model/index.js';
import { DEP_SECTIONS, depEntries, enginesNode, parseManifest, type Manifest } from './manifest.js';
import { affectingVulns, latestOf, majorsBehind, resolve } from './versions.js';
import { declaredRuntime, eolDate, isRuntimeEol, type DeclaredRuntime } from './runtime.js';
import { bookEntry } from './book.js';
import { SEVERITY_WEIGHT, clamp01, yearsSince } from './score.js';

const KIND_OF: Record<string, DepKind> = { dependencies: 'prod', devDependencies: 'dev', peerDependencies: 'peer', optionalDependencies: 'optional' };
export const SEVERITY_RANK: Record<FindingSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
const OSV_SEV: Record<string, FindingSeverity> = { CRITICAL: 'critical', HIGH: 'high', MODERATE: 'medium', LOW: 'low' };

export interface Analysis {
  manifest: Manifest;
  deps: Dep[];
  findings: Finding[];
  factors: ScoreFactors;
  runtime: DeclaredRuntime;
  runtimeEol: boolean;
  deprecatedDeps: string[];           // sorted, counted once
  vulnsByDep: Record<string, OsvVuln[]>;
  distinctVulns: OsvVuln[];          // sorted by id
  ciDead: number;                     // 0 | 0.5 | 1
  noLockfile: boolean;
}

const npmUrl = (d: string) => `https://www.npmjs.com/package/${d}`;
const osvUrl = (id: string) => `https://osv.dev/vulnerability/${id}`;

export function readManifest(world: World): Manifest {
  return parseManifest(world.files.packageJson ?? '{}');
}

export function analyze(world: World, now: Date): Analysis {
  const manifest = readManifest(world);
  // ---- deps (one per name, first section wins), sorted by name ----
  const seen = new Map<string, Dep>();
  for (const section of DEP_SECTIONS) {
    for (const [name, spec] of depEntries(manifest, section)) {
      if (seen.has(name)) continue;
      const doc = world.packages[name];
      const resolved = resolve(doc, spec);
      const latest = latestOf(doc);
      seen.set(name, { name, kind: KIND_OF[section]!, spec, resolved, latest, majorsBehind: majorsBehind(doc, resolved, latest) });
    }
  }
  const deps = [...seen.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  const findings: Finding[] = [];
  const add = (f: Finding) => findings.push(f);
  const deprecatedDeps: string[] = [];
  const vulnsByDep: Record<string, OsvVuln[]> = {};
  const vulnIds = new Map<string, OsvVuln>();
  let majorsSum = 0;

  for (const d of deps) {
    const doc = world.packages[d.name];
    const book = bookEntry(d.name);
    if (!d.resolved) {
      add({ id: `unresolvable:${d.name}`, kind: 'unresolvable', dep: d.name, severity: 'info', title: `${d.name} could not be resolved`,
        detail: doc ? `The spec "${d.spec}" is not a semver range or dist-tag, so it was not checked.` : `${d.name} was not found on the npm registry.`,
        evidence: [{ source: 'npm', ref: npmUrl(d.name) }] });
    }
    // vulnerable
    if (d.resolved) {
      const hits = affectingVulns(d.resolved, world.vulns[d.name]).slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      if (hits.length) vulnsByDep[d.name] = hits;
      for (const v of hits) {
        vulnIds.set(v.id, v);
        add({ id: `vulnerable:${d.name}:${v.id}`, kind: 'vulnerable', dep: d.name, severity: OSV_SEV[v.severity] ?? 'medium',
          title: `${d.name}@${d.resolved} is affected by ${v.id}`, detail: v.summary || v.id,
          evidence: [{ source: 'osv', ref: osvUrl(v.id) }] });
      }
    }
    // deprecated
    const regDeprecated = !!doc && ((d.resolved && doc.versions[d.resolved]?.deprecated) || (d.latest && doc.versions[d.latest]?.deprecated));
    if (regDeprecated || book?.kind === 'deprecated') {
      deprecatedDeps.push(d.name);
      const msg = (d.resolved && doc?.versions[d.resolved]?.deprecated) || (d.latest && doc?.versions[d.latest]?.deprecated) || book?.guide || 'Deprecated.';
      const ev: Evidence[] = [{ source: 'npm', ref: npmUrl(d.name) }];
      if (book) ev.push({ source: 'book', ref: d.name });
      add({ id: `deprecated:${d.name}`, kind: 'deprecated', dep: d.name, severity: 'high', title: `${d.name} is deprecated`,
        detail: book?.with ? `${msg} Replacement: ${book.with}.` : String(msg), evidence: ev });
    } else if (book?.kind === 'legacy') {
      add({ id: `legacy:${d.name}`, kind: 'legacy', dep: d.name, severity: 'info', title: `${d.name} is legacy`, detail: book.guide,
        evidence: [{ source: 'book', ref: d.name }] });
    }
    if (d.majorsBehind >= 1) {
      majorsSum += Math.min(d.majorsBehind, 3);
      add({ id: `major-behind:${d.name}`, kind: 'major-behind', dep: d.name, severity: d.majorsBehind >= 3 ? 'medium' : 'low',
        title: `${d.name} is ${d.majorsBehind} major version${d.majorsBehind === 1 ? '' : 's'} behind`,
        detail: `Resolved ${d.resolved}, latest ${d.latest}.`, evidence: [{ source: 'npm', ref: npmUrl(d.name) }] });
    }
  }

  // ---- repo-level ----
  const runtime = declaredRuntime(world.files, enginesNode(manifest), world.nodeCycles);
  const runtimeEol = runtime.major !== null && isRuntimeEol(runtime.major, world.nodeCycles, now);
  if (runtime.major === null) {
    add({ id: 'runtime-unknown:_repo', kind: 'runtime-unknown', dep: null, severity: 'low', title: 'No Node version declared',
      detail: 'No .nvmrc, .node-version, .travis.yml node_js or engines.node could be read.', evidence: [{ source: 'endoflife', ref: 'https://endoflife.date/nodejs' }] });
  } else if (runtimeEol) {
    const eol = eolDate(runtime.major, world.nodeCycles);
    add({ id: 'runtime-eol:_repo', kind: 'runtime-eol', dep: null, severity: 'high', title: `Node ${runtime.major} is end-of-life`,
      detail: `Declared in ${runtime.source}${eol ? `; end-of-life since ${eol}` : ''}.`, evidence: [{ source: 'endoflife', ref: 'https://endoflife.date/nodejs' }] });
  }
  const f = world.files;
  const ciDead = f.hasGithubActions || f.hasOtherCi ? 0 : f.travisYml !== null ? 1 : 0.5;
  if (ciDead > 0) {
    add({ id: 'ci-dead:_repo', kind: 'ci-dead', dep: null, severity: 'medium', title: ciDead === 1 ? 'CI runs on Travis only' : 'No CI',
      detail: ciDead === 1 ? 'travis-ci.org shut down in June 2021, so this CI no longer runs.' : 'No CI configuration was found.', evidence: [] });
  }
  const noLockfile = f.lockfile === null;
  if (noLockfile) add({ id: 'no-lockfile:_repo', kind: 'no-lockfile', dep: null, severity: 'low', title: 'No lockfile', detail: 'Installs are not reproducible.', evidence: [] });
  const repo = world.repo;
  if (repo?.archived) add({ id: 'archived:_repo', kind: 'archived', dep: null, severity: 'info', title: 'Repository is archived', detail: 'The owner archived it.', evidence: [{ source: 'github', ref: repo.htmlUrl }] });
  const years = repo ? yearsSince(repo.pushedAt, now) : 0;
  if (repo && years >= 2) add({ id: 'stale:_repo', kind: 'stale', dep: null, severity: 'info', title: `No commit for ${years.toFixed(1)} years`, detail: `Last push ${repo.pushedAt.slice(0, 10)}.`, evidence: [{ source: 'github', ref: repo.htmlUrl }] });

  findings.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const distinctVulns = [...vulnIds.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const factors: ScoreFactors = {
    stale: repo ? clamp01(years / 5) : 0,
    archived: repo?.archived ? 1 : 0,
    deprecated: clamp01(1 - Math.pow(0.7, deprecatedDeps.length)),
    vulns: clamp01(1 - distinctVulns.reduce((p, v) => p * (1 - SEVERITY_WEIGHT[v.severity]), 1)),
    majors: clamp01(1 - Math.pow(0.85, majorsSum)),
    runtime: runtime.major === null ? 0.3 : runtimeEol ? 1 : 0,
    tooling: clamp01(0.6 * ciDead + 0.4 * (noLockfile ? 1 : 0)),
  };
  return { manifest, deps, findings, factors, runtime, runtimeEol, deprecatedDeps: deprecatedDeps.sort(), vulnsByDep, distinctVulns, ciDead, noLockfile };
}

