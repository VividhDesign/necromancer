import type { NpmPackageDoc, NpmVersionInfo, SourceWarning } from '@necro/core';
import { request, TtlCache, type HttpCtx } from './http.js';

const NAME_RE = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/i;
const ACCEPT = 'application/vnd.npm.install-v1+json; q=1.0, application/json; q=0.8';
const cache = new TtlCache<NpmPackageDoc | null>();

export const encodeNpmName = (name: string): string => (name.startsWith('@') ? '@' + encodeURIComponent(name.slice(1)) : encodeURIComponent(name));
export const isValidNpmName = (name: string): boolean => name.length <= 214 && NAME_RE.test(name);

export async function fetchPackage(ctx: HttpCtx, name: string, warnings: SourceWarning[]): Promise<NpmPackageDoc | null> {
  const url = `https://registry.npmjs.org/${encodeNpmName(name)}`;
  if (!isValidNpmName(name)) { warnings.push({ source: 'npm', ref: name, message: 'Not a valid npm package name.' }); return null; }
  const hit = cache.get(url);
  if (hit !== undefined) { ctx.cacheHits++; return hit; }
  let res: Response;
  try {
    res = await request(ctx, 'npm', url, { headers: { Accept: ACCEPT } });
  } catch (e) {
    if ((e as { code?: string }).code === 'TIMEOUT') throw e;
    warnings.push({ source: 'npm', ref: url, message: 'The registry did not answer.' });
    return null;
  }
  if (res.status === 404) { warnings.push({ source: 'npm', ref: url, message: 'Package not found on the npm registry.' }); cache.set(url, null); return null; }
  if (!res.ok) { warnings.push({ source: 'npm', ref: url, message: `Registry answered ${res.status}.` }); return null; }
  const j = (await res.json()) as { 'dist-tags'?: Record<string, string>; versions?: Record<string, Record<string, any>> };
  const versions: Record<string, NpmVersionInfo> = {};
  for (const [v, info] of Object.entries(j.versions ?? {})) {
    const out: NpmVersionInfo = { version: v };
    if (typeof info.deprecated === 'string' && info.deprecated) out.deprecated = info.deprecated;
    if (info.engines && typeof info.engines.node === 'string') out.engines = { node: info.engines.node };
    if (info.peerDependencies && typeof info.peerDependencies === 'object') {
      const peers: Record<string, string> = {};
      for (const [p, r] of Object.entries(info.peerDependencies)) if (typeof r === 'string') peers[p] = r;
      if (Object.keys(peers).length) out.peerDependencies = peers;
    }
    versions[v] = out;
  }
  const doc: NpmPackageDoc = { name, distTags: { ...(j['dist-tags'] ?? {}) }, versions };
  cache.set(url, doc);
  return doc;
}
