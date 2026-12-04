import semver from 'semver';
import { bookEntry, SourceError } from '@necro/core';
import type { NodeCycle, NpmPackageDoc, RepoFiles, SourceWarning, World } from '@necro/core';
import eolSnapshot from './data/nodejs-eol.json';
import { makeCtx, type HttpCtx } from './http.js';
import { fetchRepo, normalizeRepo, REPO_RE } from './github.js';
import { fetchPackage } from './npm.js';
import { fetchVulns } from './osv.js';

export { normalizeRepo, REPO_RE } from './github.js';
export { encodeNpmName, isValidNpmName } from './npm.js';
export { toVuln } from './osv.js';
export const MAX_DIRECT_DEPS = 150;
export const NODE_CYCLES = eolSnapshot as NodeCycle[];

export interface BuildOptions { token?: string; now: Date; fetchImpl?: typeof fetch }
export interface BuildStats { cacheHits: number }

const SECTIONS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];
const DIST_TAG = /^[a-z][a-z0-9._-]*$/i;

/** Names to fetch: direct deps with a range or dist-tag spec, plus the replacements of Book entries present. */
export function namesToFetch(packageJson: string): string[] {
  let pkg: Record<string, unknown>;
  try { pkg = JSON.parse(packageJson) as Record<string, unknown>; } catch { throw new SourceError('INVALID_INPUT', 'github', 'package.json is not valid JSON.'); }
  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) throw new SourceError('INVALID_INPUT', 'github', 'package.json must be an object.');
  const direct = new Map<string, string>();
  for (const s of SECTIONS) {
    const sec = pkg[s];
    if (!sec || typeof sec !== 'object') continue;
    for (const [n, spec] of Object.entries(sec as Record<string, unknown>)) if (!direct.has(n) && typeof spec === 'string') direct.set(n, spec);
  }
  if (direct.size > MAX_DIRECT_DEPS) throw new SourceError('TOO_LARGE', 'github', `More than ${MAX_DIRECT_DEPS} direct dependencies.`);
  const names = new Set<string>();
  for (const [n, spec] of direct) {
    if (semver.validRange(spec) !== null || (DIST_TAG.test(spec) && !spec.includes(':'))) names.add(n);
    const b = bookEntry(n);
    if (b?.with) names.add(b.with);
  }
  return [...names].sort();
}

async function registryAndVulns(ctx: HttpCtx, packageJson: string, warnings: SourceWarning[]) {
  const names = namesToFetch(packageJson);
  const docs = await Promise.all(names.map((n) => fetchPackage(ctx, n, warnings)));
  const packages: Record<string, NpmPackageDoc> = {};
  names.forEach((n, i) => { if (docs[i]) packages[n] = docs[i]!; });
  const vulns = await fetchVulns(ctx, Object.keys(packages), warnings);
  return { packages, vulns };
}

export async function buildWorld(repoInput: string, opts: BuildOptions, stats?: BuildStats): Promise<World> {
  const repo = normalizeRepo(repoInput);
  if (!repo || !REPO_RE.test(repo)) throw new SourceError('INVALID_INPUT', 'github', "That's not a repo name. Try owner/repo.");
  const ctx = makeCtx({ token: opts.token, fetchImpl: opts.fetchImpl });
  const warnings: SourceWarning[] = [];
  const { meta, files } = await fetchRepo(ctx, repo);
  const { packages, vulns } = await registryAndVulns(ctx, files.packageJson!, warnings);
  if (stats) stats.cacheHits += ctx.cacheHits;
  return { schemaVersion: 1, fetchedAt: opts.now.toISOString(), repo: meta, files, packages, vulns, nodeCycles: NODE_CYCLES, warnings };
}

export async function buildWorldFromManifest(text: string, opts: BuildOptions, stats?: BuildStats): Promise<World> {
  const ctx = makeCtx({ fetchImpl: opts.fetchImpl });
  const warnings: SourceWarning[] = [];
  const files: RepoFiles = { packageJson: text, nvmrc: null, nodeVersion: null, travisYml: null, hasGithubActions: false, hasOtherCi: false, lockfile: null };
  const { packages, vulns } = await registryAndVulns(ctx, text, warnings);
  if (stats) stats.cacheHits += ctx.cacheHits;
  return { schemaVersion: 1, fetchedAt: opts.now.toISOString(), repo: null, files, packages, vulns, nodeCycles: NODE_CYCLES, warnings };
}
