// Local dev server on :8787: turns each request into a Function URL v2 event and calls the handler.
import { createServer } from 'node:http';
import { handler } from './handler.js';

const PORT = Number(process.env.PORT ?? 8787);
createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on('data', (c: Buffer) => chunks.push(c));
  req.on('end', async () => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers[k] = v;
    const body = Buffer.concat(chunks);
    const out = await handler({
      rawPath: url.pathname, rawQueryString: url.search.slice(1), headers,
      body: body.length ? body.toString('base64') : undefined, isBase64Encoded: body.length > 0,
      requestContext: { http: { method: req.method ?? 'GET' } },
    });
    res.writeHead(out.statusCode, out.headers);
    res.end(out.isBase64Encoded ? Buffer.from(out.body, 'base64') : out.body);
  });
}).listen(PORT, () => console.log(`necromancer api on http://localhost:${PORT}`));
