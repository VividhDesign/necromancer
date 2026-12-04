// G1 health stub (executor's declared exception). Spec 2 replaces this with the full API (B14).
export interface FnUrlEvent {
  rawPath: string;
  rawQueryString?: string;
  headers?: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
  requestContext: { http: { method: string } };
}
export interface FnUrlResult { statusCode: number; headers: Record<string, string>; body: string }

export async function handler(event: FnUrlEvent): Promise<FnUrlResult> {
  const method = event.requestContext.http.method;
  if (event.rawPath === '/api/health' && method === 'GET') {
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      body: JSON.stringify({ ok: true, version: process.env.GIT_SHA ?? 'dev', time: new Date().toISOString() }),
    };
  }
  return {
    statusCode: 404,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify({ error: { code: 'NOT_FOUND', message: 'No such route.' } }),
  };
}
