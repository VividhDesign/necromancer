import type { OsvAffected, OsvVuln, Severity, SourceWarning } from '@necro/core';
import { request, TtlCache, type HttpCtx } from './http.js';

export const MAX_OSV_RECORDS = 400;
const SEVERITIES = new Set(['CRITICAL', 'HIGH', 'MODERATE', 'LOW']);
const cache = new TtlCache<Record<string, any> | null>();

async function queryIds(ctx: HttpCtx, names: string[]): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>(names.map((n) => [n, new Set<string>()]));
  if (!names.length) return out;
  const post = async (queries: object[]) => {
    const res = await request(ctx, 'osv', 'https://api.osv.dev/v1/querybatch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ queries }) });
    if (!res.ok) throw new Error(`OSV querybatch ${res.status}`);
    return ((await res.json()) as { results?: { vulns?: { id: string }[]; next_page_token?: string }[] }).results ?? [];
  };
  const results = await post(names.map((name) => ({ package: { ecosystem: 'npm', name } })));
  await Promise.all(results.map(async (r, i) => {
    const name = names[i]!;
    for (const v of r.vulns ?? []) out.get(name)!.add(v.id);
    let token = r.next_page_token;
    for (let guard = 0; token && guard < 20; guard++) {
      const [page] = await post([{ package: { ecosystem: 'npm', name }, page_token: token }]);
      for (const v of page?.vulns ?? []) out.get(name)!.add(v.id);
      token = page?.next_page_token;
    }
  }));
  return out;
}

async function details(ctx: HttpCtx, id: string): Promise<Record<string, any> | null> {
  const url = `https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`;
  const hit = cache.get(url);
  if (hit !== undefined) { ctx.cacheHits++; return hit; }
  const res = await request(ctx, 'osv', url);
  if (!res.ok) return null;
  const j = (await res.json()) as Record<string, any>;
  cache.set(url, j);
  return j;
}

export function toVuln(rec: Record<string, any>, pkg: string): OsvVuln | null {
  if (rec.withdrawn) return null;
  const affected: OsvAffected[] = (rec.affected ?? [])
    .filter((a: any) => a?.package?.ecosystem === 'npm' && a?.package?.name === pkg)
    .map((a: any) => ({
      package: pkg,
      ranges: (a.ranges ?? []).filter((r: any) => ['SEMVER', 'ECOSYSTEM', 'GIT'].includes(r?.type)).map((r: any) => ({
        type: r.type,
        events: (r.events ?? []).map((e: any) => {
          const o: Record<string, string> = {};
          for (const k of ['introduced', 'fixed', 'last_affected', 'limit']) if (typeof e[k] === 'string') o[k] = e[k];
          return o;
        }),
      })),
      ...(Array.isArray(a.versions) ? { versions: a.versions.filter((v: unknown) => typeof v === 'string') } : {}),
    }));
  if (!affected.length) return null;
  const sevRaw = String(rec.database_specific?.severity ?? '').toUpperCase();
  const severity = (SEVERITIES.has(sevRaw) ? sevRaw : 'UNKNOWN') as Severity;
  const summary = typeof rec.summary === 'string' && rec.summary ? rec.summary : typeof rec.details === 'string' ? rec.details.split('\n')[0]!.slice(0, 200) : String(rec.id);
  return { id: String(rec.id), aliases: Array.isArray(rec.aliases) ? rec.aliases.map(String).sort() : [], summary, severity, affected, ...(rec.published ? { published: String(rec.published) } : {}) };
}

export async function fetchVulns(ctx: HttpCtx, names: string[], warnings: SourceWarning[]): Promise<Record<string, OsvVuln[]>> {
  const out: Record<string, OsvVuln[]> = {};
  let byPkg: Map<string, Set<string>>;
  try {
    byPkg = await queryIds(ctx, names);
  } catch (e) {
    if ((e as { code?: string }).code === 'TIMEOUT') throw e;
    warnings.push({ source: 'osv', ref: 'https://api.osv.dev/v1/querybatch', message: 'OSV.dev did not answer; vulnerabilities are unknown.' });
    return out;
  }
  let ids = [...new Set([...byPkg.values()].flatMap((s) => [...s]))].sort();
  if (ids.length > MAX_OSV_RECORDS) {
    warnings.push({ source: 'osv', ref: 'https://api.osv.dev', message: `${ids.length} advisories found; only the first ${MAX_OSV_RECORDS} by id were read.` });
    ids = ids.slice(0, MAX_OSV_RECORDS);
  }
  const recs = new Map<string, Record<string, any> | null>();
  await Promise.all(ids.map(async (id) => {
    try { recs.set(id, await details(ctx, id)); } catch (e) {
      if ((e as { code?: string }).code === 'TIMEOUT') throw e;
      warnings.push({ source: 'osv', ref: id, message: 'Advisory details could not be read.' });
    }
  }));
  for (const [pkg, set] of byPkg) {
    const list = [...set].sort().map((id) => recs.get(id)).filter((r): r is Record<string, any> => !!r).map((r) => toVuln(r, pkg)).filter((v): v is OsvVuln => !!v);
    if (list.length) out[pkg] = list;
  }
  return out;
}
