// B14 API: Lambda Function URL (payload v2). In LITE mode the same function also serves the SPA.
import { autopsy, SourceError, renderBadge, fallbackBadge } from '@necro/core';
import { buildWorld, buildWorldFromManifest, normalizeRepo } from '@necro/sources';
import { serveStatic } from './static.js';

export interface FnUrlEvent {
  rawPath: string;
  rawQueryString?: string;
  queryStringParameters?: Record<string, string | undefined>;
  headers?: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
  requestContext: { http: { method: string } };
}
export interface FnUrlResult { statusCode: number; headers: Record<string, string>; body: string; isBase64Encoded?: boolean }

export const MAX_SANDBOX_BYTES = 100 * 1024;
export const ERROR_COPY: Record<string, string> = {
  INVALID_INPUT: "That's not a repo name. Try owner/repo.",
  NOT_FOUND: 'No grave found at that address.',
  NO_MANIFEST: 'No package.json at the root — Necromancer reads JavaScript repos.',
  TOO_LARGE: 'Too big to examine here (over 150 direct dependencies or a very large package.json). Try the sandbox with a smaller one.',
  RATE_LIMITED: 'The spirits are tired (GitHub rate limit). Try a featured repo or the sandbox.',
  UPSTREAM: 'The underworld is slow. Try again.',
  TIMEOUT: 'The underworld is slow. Try again.',
  INTERNAL: 'Something broke on our side. Try again.',
};
const STATUS: Record<string, number> = { INVALID_INPUT: 400, NOT_FOUND: 404, NO_MANIFEST: 422, TOO_LARGE: 422, RATE_LIMITED: 429, UPSTREAM: 503, TIMEOUT: 504, INTERNAL: 500 };
const ROUTES: Record<string, string> = { '/api/health': 'GET', '/api/autopsy': 'GET', '/api/badge': 'GET', '/api/autopsy-manifest': 'POST' };

const json = (statusCode: number, body: unknown, cache: string, extra: Record<string, string> = {}): FnUrlResult => ({
  statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff', ...extra }, body: JSON.stringify(body),
});
const svgResult = (body: string, cache = 'no-store'): FnUrlResult => ({
  statusCode: 200,
  headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' },
  body,
});
export function errorResult(code: string, retryAfter?: number): FnUrlResult {
  const c = STATUS[code] ? code : 'INTERNAL';
  return json(STATUS[c]!, { error: { code: c, message: ERROR_COPY[c] } }, 'no-store', c === 'RATE_LIMITED' ? { 'Retry-After': String(retryAfter ?? 60) } : {});
}

function queryParam(event: FnUrlEvent, key: string): string | null {
  const v = event.queryStringParameters?.[key];
  if (typeof v === 'string') return v;
  return new URLSearchParams(event.rawQueryString ?? '').get(key);
}

interface LogLine { t: string; method: string; path: string; repo?: string; status: number; ms: number; cache: 'hit' | 'miss'; code?: string }
export const log = (line: LogLine): void => console.log(JSON.stringify(line));

export async function handler(event: FnUrlEvent): Promise<FnUrlResult> {
  const started = Date.now();
  const method = event.requestContext.http.method;
  const path = event.rawPath;
  const stats = { cacheHits: 0 };
  let repo: string | undefined;
  let res: FnUrlResult;
  try {
    res = await route();
  } catch (e) {
    if (e instanceof SourceError || (e as { name?: string }).name === 'SourceError') {
      const se = e as SourceError;
      res = errorResult(se.code, se.retryAfter);
    } else {
      console.error(JSON.stringify({ t: new Date().toISOString(), level: 'error', path, stack: String((e as Error)?.stack ?? e) }));
      res = errorResult('INTERNAL');
    }
  }
  if (path.startsWith('/api/')) {
    const code = res.statusCode >= 400 ? (JSON.parse(res.body) as { error?: { code?: string } }).error?.code : undefined;
    log({ t: new Date().toISOString(), method, path, ...(repo ? { repo } : {}), status: res.statusCode, ms: Date.now() - started, cache: stats.cacheHits > 0 ? 'hit' : 'miss', ...(code ? { code } : {}) });
  }
  return res;

  async function route(): Promise<FnUrlResult> {
    const allowed = ROUTES[path];
    if (allowed && method !== allowed) return json(405, { error: { code: 'METHOD_NOT_ALLOWED', message: `Use ${allowed}.` } }, 'no-store', { Allow: allowed });
    if (path === '/api/health') return json(200, { ok: true, version: process.env.GIT_SHA || 'dev', time: new Date().toISOString() }, 'no-store');
    if (path === '/api/autopsy') {
      const raw = queryParam(event, 'repo') ?? '';
      const r = normalizeRepo(raw);
      if (!r) return errorResult('INVALID_INPUT');
      repo = r;
      const now = new Date();
      const world = await buildWorld(r, { token: process.env.GITHUB_TOKEN, now }, stats);
      return json(200, autopsy(world, now), 'public, max-age=300, s-maxage=3600');
    }
    if (path === '/api/badge') {
      const raw = queryParam(event, 'repo') ?? '';
      const r = normalizeRepo(raw);
      if (!r) return svgResult(fallbackBadge());
      repo = r;
      try {
        const now = new Date();
        const world = await buildWorld(r, { token: process.env.GITHUB_TOKEN, now }, stats);
        const result = autopsy(world, now);
        return svgResult(renderBadge(result), 'public, max-age=3600');
      } catch {
        return svgResult(fallbackBadge());
      }
    }
    if (path === '/api/autopsy-manifest') {
      const rawBody = event.body ?? '';
      const text = event.isBase64Encoded ? Buffer.from(rawBody, 'base64').toString('utf8') : rawBody;
      if (Buffer.byteLength(text, 'utf8') > MAX_SANDBOX_BYTES + 1024) return errorResult('TOO_LARGE');
      let body: { packageJson?: unknown };
      try { body = JSON.parse(text) as { packageJson?: unknown }; } catch { return errorResult('INVALID_INPUT'); }
      if (typeof body?.packageJson !== 'string' || !body.packageJson.trim()) return errorResult('INVALID_INPUT');
      if (Buffer.byteLength(body.packageJson, 'utf8') > MAX_SANDBOX_BYTES) return errorResult('TOO_LARGE');
      repo = 'sandbox';
      const now = new Date();
      const world = await buildWorldFromManifest(body.packageJson, { now }, stats);
      return json(200, autopsy(world, now), 'no-store');
    }
    if (process.env.SERVE_STATIC === '1' && !path.startsWith('/api/') && (method === 'GET' || method === 'HEAD')) return serveStatic(path);
    return json(404, { error: { code: 'NOT_FOUND', message: 'No such route.' } }, 'no-store');
  }
}
