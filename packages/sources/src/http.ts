import { SourceError } from '@necro/core';
import type { SourceErrorCode } from '@necro/core';

export const USER_AGENT = 'necromancer/1.0 (+https://github.com/VividhDesign/necromancer)';
export const ALLOWED_HOSTS = new Set(['api.github.com', 'raw.githubusercontent.com', 'registry.npmjs.org', 'api.osv.dev', 'endoflife.date']);
export const REQUEST_TIMEOUT_MS = 8000;
export const DEADLINE_MS = 25000;
export type Source = 'github' | 'npm' | 'osv' | 'endoflife';

/** Concurrency limiter (B9: 8 per buildWorld). */
export class Limiter {
  private active = 0;
  private queue: (() => void)[] = [];
  constructor(private readonly max: number) {}
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) await new Promise<void>((r) => this.queue.push(r));
    this.active++;
    try { return await fn(); } finally { this.active--; this.queue.shift()?.(); }
  }
}

/** In-memory TTL cache shared by warm Lambdas (npm docs and OSV records only). */
export class TtlCache<T> {
  private map = new Map<string, { at: number; v: T }>();
  constructor(private readonly ttlMs = 15 * 60_000, private readonly max = 500) {}
  get(k: string): T | undefined {
    const e = this.map.get(k);
    if (!e) return undefined;
    if (Date.now() - e.at > this.ttlMs) { this.map.delete(k); return undefined; }
    return e.v;
  }
  set(k: string, v: T): void {
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value!);
    this.map.set(k, { at: Date.now(), v });
  }
}

export interface HttpCtx { token?: string; deadline: number; limiter: Limiter; fetchImpl: typeof fetch; cacheHits: number }

export function makeCtx(opts: { token?: string; fetchImpl?: typeof fetch }): HttpCtx {
  return { token: opts.token || undefined, deadline: Date.now() + DEADLINE_MS, limiter: new Limiter(8), fetchImpl: opts.fetchImpl ?? fetch, cacheHits: 0 };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One HTTP request with an 8 s timeout, one retry on network errors and 5xx, and the overall deadline. */
export async function request(ctx: HttpCtx, source: Source, url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<Response> {
  const host = new URL(url).hostname;
  if (!ALLOWED_HOSTS.has(host)) throw new SourceError('INVALID_INPUT', source, `Host not allowed: ${host}`);
  const headers: Record<string, string> = { 'User-Agent': USER_AGENT, ...init.headers };
  if (host === 'api.github.com' && ctx.token) headers.Authorization = `Bearer ${ctx.token}`;
  return ctx.limiter.run(async () => {
    for (let attempt = 0; ; attempt++) {
      const left = ctx.deadline - Date.now();
      if (left <= 0) throw new SourceError('TIMEOUT', source, 'The 25 s deadline passed.');
      let res: Response | null = null;
      try {
        res = await ctx.fetchImpl(url, { method: init.method ?? 'GET', headers, body: init.body, redirect: 'follow', signal: AbortSignal.timeout(Math.min(REQUEST_TIMEOUT_MS, left)) });
      } catch {
        res = null;
      }
      if (res && res.status < 500) return res;
      if (attempt >= 1) {
        if (ctx.deadline - Date.now() <= 0) throw new SourceError('TIMEOUT', source, 'The 25 s deadline passed.');
        throw new SourceError('UPSTREAM', source, res ? `${host} answered ${res.status}` : `${host} did not answer`, res?.status);
      }
      await sleep(300);
    }
  });
}

export function fail(code: SourceErrorCode, source: Source, message: string, status?: number, retryAfter?: number): never {
  throw new SourceError(code, source, message, status, retryAfter);
}
