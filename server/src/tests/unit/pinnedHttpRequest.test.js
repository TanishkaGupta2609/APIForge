import { afterEach, describe, expect, it } from 'vitest';
import http from 'node:http';
import { pinnedHttpRequest } from '../../shared/utils/pinnedHttpRequest.js';

describe('Pinned outbound HTTP request', () => {
  let server;

  afterEach(async () => {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    server = null;
  });

  it('uses the supplied address while retaining the requested hostname and path', async () => {
    server = http.createServer((req, res) => {
      res.setHeader('X-Observed-Host', req.headers.host);
      res.end(`${req.method} ${req.url}`);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    const result = await pinnedHttpRequest({
      url: `http://pinned-target.invalid:${port}/items?q=1`,
      address: '127.0.0.1',
      method: 'OPTIONS',
      timeoutMs: 1000,
    });

    expect(result.status).toBe(200);
    expect(result.body).toBe('OPTIONS /items?q=1');
    expect(result.headers['x-observed-host']).toBe(`pinned-target.invalid:${port}`);
  });
});
