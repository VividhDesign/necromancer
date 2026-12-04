import { afterEach, describe, expect, it, vi } from 'vitest';
import { SourceError } from '@necro/core';

vi.mock('@necro/sources', async (orig) => {
  const real = await orig<typeof import('@necro/sources')>();
  return { ...real, buildWorld: vi.fn(), buildWorldFromManifest: vi.fn() };
});
const sources = await import('@necro/sources');
const { handler } = await import('./handler.js');
const { oldWorld } = await import('../../../packages/core/src/testing/fixtures.js');

const ev = (method: string, rawPath: string, extra: Record<string, unknown> = {}) => ({ rawPath, requestContext: { http: { method } }, ...extra });
afterEach(() => { vi.restoreAllMocks(); delete process.env.GIT_SHA; delete process.env.GITHUB_TOKEN; });

describe('api handler (B14)', () => {
  it('health returns the version, no-store', async () => {
    process.env.GIT_SHA = 'abc123';
    const r = await handler(ev('GET', '/api/health'));
    expect(r.statusCode).toBe(200);
    expect(JSON.parse(r.body).version).toBe('abc123');
    expect(r.headers['Cache-Control']).toBe('no-store');
  });
  it('autopsy validates input', async () => {
    for (const q of ['repo=..%2Fx', 'repo=', 'repo=a/b/c/..', 'repo=%3Cscript%3E']) {
      const r = await handler(ev('GET', '/api/autopsy', { rawQueryString: q }));
      expect(r.statusCode, q).toBe(400);
      expect(JSON.parse(r.body).error.code).toBe('INVALID_INPUT');
    }
  });
  it('autopsy returns a result with a public cache header; accepts github URLs', async () => {
    vi.mocked(sources.buildWorld).mockResolvedValue(oldWorld());
    const r = await handler(ev('GET', '/api/autopsy', { rawQueryString: 'repo=' + encodeURIComponent('https://github.com/acme/old-app') }));
    expect(r.statusCode).toBe(200);
    expect(JSON.parse(r.body).repo).toBe('acme/old-app');
    expect(r.headers['Cache-Control']).toBe('public, max-age=300, s-maxage=3600');
    expect(vi.mocked(sources.buildWorld).mock.calls[0]![0]).toBe('acme/old-app');
  });
  it('maps source errors to statuses and copy', async () => {
    const cases: [SourceError, number][] = [
      [new SourceError('NOT_FOUND', 'github', 'x'), 404], [new SourceError('NO_MANIFEST', 'github', 'x'), 422],
      [new SourceError('TOO_LARGE', 'github', 'x'), 422], [new SourceError('RATE_LIMITED', 'github', 'x', 403, 42), 429],
      [new SourceError('UPSTREAM', 'npm', 'x'), 503], [new SourceError('TIMEOUT', 'osv', 'x'), 504],
    ];
    for (const [err, status] of cases) {
      vi.mocked(sources.buildWorld).mockRejectedValueOnce(err);
      const r = await handler(ev('GET', '/api/autopsy', { rawQueryString: 'repo=a/b' }));
      expect(r.statusCode).toBe(status);
      expect(r.headers['Cache-Control']).toBe('no-store');
      if (status === 429) expect(r.headers['Retry-After']).toBe('42');
    }
    vi.mocked(sources.buildWorld).mockRejectedValueOnce(new Error('boom'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await handler(ev('GET', '/api/autopsy', { rawQueryString: 'repo=a/b' }));
    expect(r.statusCode).toBe(500);
    expect(JSON.parse(r.body).error.code).toBe('INTERNAL');
  });
  it('sandbox: 100 KB limit, base64 bodies, no-store', async () => {
    vi.mocked(sources.buildWorldFromManifest).mockImplementation(async (text) => ({ ...oldWorld(), repo: null, files: { ...oldWorld().files, packageJson: text } }));
    const ok = await handler(ev('POST', '/api/autopsy-manifest', { body: Buffer.from(JSON.stringify({ packageJson: '{"name":"x"}' })).toString('base64'), isBase64Encoded: true }));
    expect(ok.statusCode).toBe(200);
    expect(JSON.parse(ok.body).repo).toBe('sandbox');
    expect(ok.headers['Cache-Control']).toBe('no-store');
    const big = await handler(ev('POST', '/api/autopsy-manifest', { body: JSON.stringify({ packageJson: '{"a":"' + 'x'.repeat(101 * 1024) + '"}' }) }));
    expect(big.statusCode).toBe(422);
    const bad = await handler(ev('POST', '/api/autopsy-manifest', { body: 'nope' }));
    expect(bad.statusCode).toBe(400);
  });
  it('405 with Allow, 404 otherwise', async () => {
    const r = await handler(ev('POST', '/api/health'));
    expect(r.statusCode).toBe(405);
    expect(r.headers.Allow).toBe('GET');
    const g = await handler(ev('GET', '/api/autopsy-manifest'));
    expect(g.headers.Allow).toBe('POST');
    expect((await handler(ev('GET', '/api/nope'))).statusCode).toBe(404);
  });
  it('never logs the token', async () => {
    process.env.GITHUB_TOKEN = 'ghp_SECRET_TOKEN_VALUE';
    const lines: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((s: string) => { lines.push(s); });
    vi.mocked(sources.buildWorld).mockResolvedValue(oldWorld());
    await handler(ev('GET', '/api/autopsy', { rawQueryString: 'repo=acme/old-app' }));
    expect(lines.length).toBe(1);
    expect(lines.join('\n')).not.toContain('ghp_SECRET');
    expect(JSON.parse(lines[0]!)).toMatchObject({ method: 'GET', path: '/api/autopsy', repo: 'acme/old-app', status: 200 });
  });
});

describe('GET /api/badge', () => {
  it('6.1 valid repo returns SVG with correct headers', async () => {
    vi.mocked(sources.buildWorld).mockResolvedValue(oldWorld());
    const r = await handler(ev('GET', '/api/badge', { rawQueryString: 'repo=a/b' }));
    expect(r.statusCode).toBe(200);
    expect(r.headers['Content-Type']).toBe('image/svg+xml');
    expect(r.headers['Cache-Control']).toBe('public, max-age=3600');
    expect(r.body.startsWith('<svg')).toBe(true);
  });

  it('6.2 missing or invalid repo returns fallback badge (HTTP 200)', async () => {
    const noRepo = await handler(ev('GET', '/api/badge'));
    expect(noRepo.statusCode).toBe(200);
    expect(noRepo.headers['Content-Type']).toBe('image/svg+xml');
    expect(noRepo.body).toContain('unknown');

    const invalid = await handler(ev('GET', '/api/badge', { rawQueryString: 'repo=../evil' }));
    expect(invalid.statusCode).toBe(200);
    expect(invalid.headers['Content-Type']).toBe('image/svg+xml');
    expect(invalid.body).toContain('unknown');

    expect(vi.mocked(sources.buildWorld)).not.toHaveBeenCalled();
  });

  it('6.3 SourceError from buildWorld returns fallback badge (HTTP 200)', async () => {
    vi.mocked(sources.buildWorld).mockRejectedValueOnce(new SourceError('NOT_FOUND', 'github', 'x'));
    const r = await handler(ev('GET', '/api/badge', { rawQueryString: 'repo=a/b' }));
    expect(r.statusCode).toBe(200);
    expect(r.headers['Content-Type']).toBe('image/svg+xml');
    expect(r.body).toContain('unknown');
  });

  it('6.4 POST to /api/badge returns 405', async () => {
    const r = await handler(ev('POST', '/api/badge'));
    expect(r.statusCode).toBe(405);
    expect(r.headers.Allow).toBe('GET');
  });
});
