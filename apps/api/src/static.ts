// LITE mode (B15): when CloudFront is unavailable, the Function URL also serves the SPA from ./public.
import { readFileSync, statSync } from 'node:fs';
import { join, normalize, extname } from 'node:path';

export const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000',
};

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json',
  '.zip': 'application/zip',
};
const TEXT = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.map']);

/** Same rule as the CloudFront Function: /autopsy/* and dotless last segments are SPA routes. */
export function spaRewrite(uri: string): string {
  if (uri.startsWith('/autopsy/')) return '/index.html';
  if (uri === '/' || uri === '') return '/index.html';
  const last = uri.substring(uri.lastIndexOf('/') + 1);
  return last.includes('.') ? uri : '/index.html';
}

export interface StaticResult { statusCode: number; headers: Record<string, string>; body: string; isBase64Encoded?: boolean }

export function serveStatic(rawPath: string, root = join(__dirname, 'public')): StaticResult {
  const uri = spaRewrite(decodeURIComponent(rawPath));
  const rel = normalize(uri).replace(/^([/\\])+/, '');
  if (rel.split(/[/\\]/).includes('..')) return notFound();
  const file = join(root, rel);
  try {
    if (!statSync(file).isFile()) return notFound();
  } catch {
    return notFound();
  }
  const ext = extname(file).toLowerCase();
  const cache = uri === '/index.html' ? 'no-cache' : uri.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=300';
  const headers = { ...SECURITY_HEADERS, 'Content-Type': TYPES[ext] ?? 'application/octet-stream', 'Cache-Control': cache };
  const buf = readFileSync(file);
  return TEXT.has(ext)
    ? { statusCode: 200, headers, body: buf.toString('utf8') }
    : { statusCode: 200, headers, body: buf.toString('base64'), isBase64Encoded: true };
}

function notFound(): StaticResult {
  return { statusCode: 404, headers: { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }, body: 'Not found' };
}
