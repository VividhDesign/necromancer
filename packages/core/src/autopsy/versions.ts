import semver from 'semver';
import type { NpmPackageDoc, OsvVuln } from '../model/index.js';
import { isAffected } from './osv.js';

export const isStable = (v: string): boolean => semver.valid(v) !== null && semver.prerelease(v) === null;

export function stableVersions(doc: NpmPackageDoc): string[] {
  return Object.keys(doc.versions).filter(isStable).sort(semver.compare);
}

/** B6.1 resolve(): what a fresh `npm install` would pick today. */
export function resolve(doc: NpmPackageDoc | undefined, spec: string): string | null {
  if (!doc) return null;
  const s = spec.trim();
  if (Object.prototype.hasOwnProperty.call(doc.distTags, s)) {
    const t = doc.distTags[s]!;
    return doc.versions[t] ? t : null;
  }
  if (semver.validRange(s) === null) return null;
  const latest = doc.distTags.latest;
  if (latest && doc.versions[latest] && semver.satisfies(latest, s)) return latest;
  return semver.maxSatisfying(stableVersions(doc), s);
}

export function latestOf(doc: NpmPackageDoc | undefined): string | null {
  if (!doc) return null;
  const l = doc.distTags.latest;
  return l && doc.versions[l] ? l : null;
}

export function breakingKey(v: string): string {
  const p = semver.parse(v)!;
  if (p.major > 0) return `${p.major}`;
  if (p.minor > 0) return `0.${p.minor}`;
  return `0.0.${p.patch}`;
}

/** Distinct breaking keys among stable v with resolved < v <= latest, excluding resolved's own key. Never negative. */
export function majorsBehind(doc: NpmPackageDoc | undefined, resolved: string | null, latest: string | null): number {
  if (!doc || !resolved || !latest || !semver.valid(resolved) || !semver.valid(latest)) return 0;
  if (semver.lte(latest, resolved)) return 0;
  const own = breakingKey(resolved);
  const keys = new Set<string>();
  for (const v of stableVersions(doc)) {
    if (semver.gt(v, resolved) && semver.lte(v, latest)) {
      const k = breakingKey(v);
      if (k !== own) keys.add(k);
    }
  }
  return keys.size;
}

export function affectingVulns(version: string, vulns: OsvVuln[] | undefined): OsvVuln[] {
  if (!vulns) return [];
  return vulns.filter((v) => v.affected.some((a) => isAffected(version, a)));
}

export function healthy(doc: NpmPackageDoc, v: string, vulns: OsvVuln[] | undefined): boolean {
  return isStable(v) && !!doc.versions[v] && !doc.versions[v]!.deprecated && affectingVulns(v, vulns).length === 0;
}

/** Smallest stable v >= from affected by no vuln (deprecation ignored). */
export function minimalSafeVersion(doc: NpmPackageDoc, vulns: OsvVuln[] | undefined, from: string): string | null {
  for (const v of stableVersions(doc)) {
    if (semver.gte(v, from) && affectingVulns(v, vulns).length === 0) return v;
  }
  return null;
}

/** B6.1 range rule. */
export function rangeFor(doc: NpmPackageDoc, t: string): string {
  if (resolve(doc, '^' + t) === t) return '^' + t;
  if (resolve(doc, '~' + t) === t) return '~' + t;
  return t;
}
