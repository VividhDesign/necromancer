import semver from 'semver';
import type { OsvAffected, OsvEvent } from '../model/index.js';

// Production evaluation: build closed/half-open intervals from the sorted events, then test membership.
// (The PBT oracle walks events literally; the two are written differently on purpose, B8 P4a.)

function evVersion(e: OsvEvent): string { return (e.introduced ?? e.fixed ?? e.last_affected ?? e.limit)!; }
function cmpEv(a: OsvEvent, b: OsvEvent): number {
  const va = evVersion(a), vb = evVersion(b);
  if (va === '0' && vb === '0') return 0;
  if (va === '0') return -1;
  if (vb === '0') return 1;
  return semver.compare(va, vb);
}

interface Interval { lo: string; hi: string | null; hiInclusive: boolean }

export function intervalsOf(events: OsvEvent[]): { intervals: Interval[]; limits: string[] } {
  const sorted = events.map((e, i) => ({ e, i })).sort((a, b) => cmpEv(a.e, b.e) || a.i - b.i).map((x) => x.e);
  const intervals: Interval[] = [];
  const limits: string[] = [];
  let open: string | null = null;
  for (const e of sorted) {
    if (e.limit !== undefined) { limits.push(e.limit); continue; }
    if (e.introduced !== undefined) { if (open === null) open = e.introduced; continue; }
    // A `fixed` at the same version as an earlier inclusive end still wins: the OSV walk applies it after last_affected.
    if (e.fixed !== undefined) for (const r of intervals) if (r.hiInclusive && r.hi !== null && semver.eq(r.hi, e.fixed)) r.hiInclusive = false;
    if (open === null) continue;
    if (e.fixed !== undefined) { intervals.push({ lo: open, hi: e.fixed, hiInclusive: false }); open = null; }
    else if (e.last_affected !== undefined) { intervals.push({ lo: open, hi: e.last_affected, hiInclusive: true }); open = null; }
  }
  if (open !== null) intervals.push({ lo: open, hi: null, hiInclusive: false });
  return { intervals, limits };
}

function inInterval(v: string, r: Interval): boolean {
  if (r.lo !== '0' && semver.lt(v, r.lo)) return false;
  if (r.hi === null) return true;
  return r.hiInclusive ? semver.lte(v, r.hi) : semver.lt(v, r.hi);
}

export function isAffected(version: string, affected: OsvAffected): boolean {
  if (!semver.valid(version)) return false;
  if (affected.versions?.includes(version)) return true;
  for (const range of affected.ranges) {
    if (range.type === 'GIT') continue;
    const valid = range.events.every((e) => { const v = evVersion(e); return v === '0' || semver.valid(v) !== null; });
    if (!valid) continue;
    const { intervals, limits } = intervalsOf(range.events);
    if (limits.some((l) => l !== '0' && semver.gte(version, l))) continue;
    if (intervals.some((r) => inInterval(version, r))) return true;
  }
  return false;
}
