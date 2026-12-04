import type { RepoFiles, RepoMeta } from '@necro/core';
import { fail, request, type HttpCtx } from './http.js';

export const REPO_RE = /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/;
export const MAX_MANIFEST_BYTES = 512 * 1024;
export const MAX_FILE_BYTES = 64 * 1024;
const GH_HEADERS = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
const OTHER_CI = new Set(['.circleci', 'appveyor.yml', '.appveyor.yml', '.gitlab-ci.yml', 'azure-pipelines.yml']);

export function normalizeRepo(input: string): string | null {
  let s = input.trim();
  const m = s.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/]+)\/([^/#?]+)/i);
  if (m) s = `${m[1]}/${m[2]}`;
  s = s.replace(/\.git$/, '').replace(/\/+$/, '');
  return REPO_RE.test(s) && !s.includes('..') ? s : null;
}

async function gh(ctx: HttpCtx, path: string): Promise<Response> {
  const res = await request(ctx, 'github', `https://api.github.com${path}`, { headers: GH_HEADERS });
  if ((res.status === 403 || res.status === 429) && (res.headers.get('x-ratelimit-remaining') === '0' || res.headers.has('retry-after'))) {
    const ra = Number(res.headers.get('retry-after'));
    const reset = Number(res.headers.get('x-ratelimit-reset'));
    const retryAfter = Number.isFinite(ra) && ra > 0 ? ra : Number.isFinite(reset) && reset > 0 ? Math.max(1, Math.ceil(reset - Date.now() / 1000)) : 60;
    fail('RATE_LIMITED', 'github', 'GitHub rate limit reached.', res.status, retryAfter);
  }
  return res;
}

async function rawFile(ctx: HttpCtx, fullName: string, branch: string, path: string, max: number): Promise<string | null> {
  const res = await request(ctx, 'github', `https://raw.githubusercontent.com/${fullName}/${encodeURI(branch)}/${path}`);
  if (res.status === 404) return null;
  if (!res.ok) fail('UPSTREAM', 'github', `raw ${path} answered ${res.status}`, res.status);
  const text = await res.text();
  if (Buffer.byteLength(text, 'utf8') > max) {
    if (path === 'package.json') fail('TOO_LARGE', 'github', 'package.json is over 512 KB.');
    return null;
  }
  return text;
}

export async function fetchRepo(ctx: HttpCtx, repo: string): Promise<{ meta: RepoMeta; files: RepoFiles }> {
  const res = await gh(ctx, `/repos/${repo}`);
  if (res.status === 404 || res.status === 451) fail('NOT_FOUND', 'github', 'No such public repo.', res.status);
  if (!res.ok) fail('UPSTREAM', 'github', `GitHub answered ${res.status}`, res.status);
  const j = (await res.json()) as Record<string, any>;
  const meta: RepoMeta = {
    owner: String(j.owner?.login ?? repo.split('/')[0]), name: String(j.name), fullName: String(j.full_name),
    description: typeof j.description === 'string' ? j.description : null, defaultBranch: String(j.default_branch ?? 'main'),
    createdAt: String(j.created_at), pushedAt: String(j.pushed_at ?? j.updated_at), archived: Boolean(j.archived),
    stars: Number(j.stargazers_count ?? 0), license: j.license?.spdx_id && j.license.spdx_id !== 'NOASSERTION' ? String(j.license.spdx_id) : null,
    htmlUrl: String(j.html_url),
  };
  const branch = meta.defaultBranch;
  const lres = await gh(ctx, `/repos/${meta.fullName}/contents/?ref=${encodeURIComponent(branch)}`);
  if (lres.status === 404) fail('NO_MANIFEST', 'github', 'The repo is empty.');
  if (!lres.ok) fail('UPSTREAM', 'github', `GitHub contents answered ${lres.status}`, lres.status);
  const listing = (await lres.json()) as { name: string; type: string }[];
  const names = new Set(Array.isArray(listing) ? listing.map((e) => e.name) : []);
  if (!names.has('package.json')) fail('NO_MANIFEST', 'github', 'No package.json at the repo root.');
  let hasGithubActions = false;
  if (names.has('.github')) {
    const w = await gh(ctx, `/repos/${meta.fullName}/contents/.github/workflows?ref=${encodeURIComponent(branch)}`);
    if (w.ok) { const arr = (await w.json()) as unknown; hasGithubActions = Array.isArray(arr) && arr.length > 0; }
  }
  const want = (p: string, max = MAX_FILE_BYTES) => (names.has(p) ? rawFile(ctx, meta.fullName, branch, p, max) : Promise.resolve(null));
  const [packageJson, nvmrc, nodeVersion, travisYml] = await Promise.all([
    want('package.json', MAX_MANIFEST_BYTES), want('.nvmrc'), want('.node-version'), want('.travis.yml'),
  ]);
  if (packageJson === null) fail('NO_MANIFEST', 'github', 'package.json could not be read.');
  const lockfile = names.has('package-lock.json') || names.has('npm-shrinkwrap.json') ? 'npm' : names.has('yarn.lock') ? 'yarn' : names.has('pnpm-lock.yaml') ? 'pnpm' : null;
  return {
    meta,
    files: { packageJson, nvmrc, nodeVersion, travisYml, hasGithubActions, hasOtherCi: [...OTHER_CI].some((n) => names.has(n)), lockfile },
  };
}
