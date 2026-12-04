import type { AutopsyResult } from '@necro/core';

export interface FeaturedEntry { repo: string; score: number; label: string; causeOfDeath: string; generatedAt: string; note?: string }

export const ERROR_COPY: Record<string, string> = {
  INVALID_INPUT: "That's not a repo name. Try owner/repo.",
  NOT_FOUND: 'No grave found at that address.',
  NO_MANIFEST: 'No package.json at the root — Necromancer reads JavaScript repos.',
  TOO_LARGE: 'Too big to examine here (over 150 direct dependencies or a very large package.json). Try the sandbox with a smaller one.',
  RATE_LIMITED: 'The spirits are tired (GitHub rate limit). Try a featured repo or the sandbox.',
  UPSTREAM: 'The underworld is slow. Try again.',
  TIMEOUT: 'The underworld is slow. Try again.',
  NETWORK: 'Lost contact with the underworld. Check your connection and try again.',
  INTERNAL: 'Something broke on our side. Try again.',
};
const BY_STATUS: Record<number, string> = { 400: 'INVALID_INPUT', 404: 'NOT_FOUND', 422: 'NO_MANIFEST', 429: 'RATE_LIMITED', 503: 'UPSTREAM', 504: 'TIMEOUT' };

export class ApiError extends Error {
  constructor(public code: string) { super(ERROR_COPY[code] ?? ERROR_COPY.INTERNAL); }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try { res = await fetch(url, init); } catch { throw new ApiError('NETWORK'); }
  if (res.ok) return (await res.json()) as T;
  let code: string | undefined;
  try { code = ((await res.json()) as { error?: { code?: string } }).error?.code; } catch { /* not JSON */ }
  throw new ApiError(code && ERROR_COPY[code] ? code : BY_STATUS[res.status] ?? 'INTERNAL');
}

export const featuredFile = (repo: string) => `/featured/${repo.replace('/', '__')}.json`;

export async function getFeatured(): Promise<FeaturedEntry[]> {
  try { return await call<FeaturedEntry[]>('/featured/index.json'); } catch { return []; }
}
export async function getFeaturedResult(repo: string): Promise<AutopsyResult | null> {
  try {
    const res = await fetch(featuredFile(repo));
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
    return (await res.json()) as AutopsyResult;
  } catch { return null; }
}
export const getAutopsy = (repo: string) => call<AutopsyResult>(`/api/autopsy?repo=${encodeURIComponent(repo)}`);
export const postManifest = (text: string) =>
  call<AutopsyResult>('/api/autopsy-manifest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ packageJson: text }) });
