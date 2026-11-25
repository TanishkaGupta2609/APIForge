import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { URL } from 'node:url';
import { Buffer } from 'node:buffer';
import { BadRequestError } from '../errors/AppError.js';

/**
 * Makes one HTTP request while pinning DNS to an address already checked by
 * validateTargetUrl(). The original hostname remains in the URL and TLS SNI.
 */
export function pinnedHttpRequest({ url, address, method, headers = {}, body, timeoutMs = 10000, maxResponseBytes = 256 * 1024 }) {
  const parsed = new URL(url);
  if (!['http:', 'https:'].includes(parsed.protocol) || !net.isIP(address)) {
    throw new BadRequestError('A validated HTTP(S) URL and destination IP are required.');
  }
  const transport = parsed.protocol === 'https:' ? https : http;
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  const family = net.isIP(address);
  const requestHeaders = Object.fromEntries(Object.entries(headers).filter(([key]) =>
    !['host', 'connection', 'content-length', 'transfer-encoding', 'proxy-authorization'].includes(key.toLowerCase())
  ));

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(result);
    };

    const request = transport.request({
      protocol: parsed.protocol,
      hostname,
      port: parsed.port || undefined,
      path: `${parsed.pathname}${parsed.search}`,
      method,
      headers: { 'Accept-Encoding': 'identity', ...requestHeaders },
      agent: false,
      maxHeaderSize: 16 * 1024,
      ...(!net.isIP(hostname) ? { servername: hostname } : {}),
      lookup(_host, options, callback) {
        if (options?.all) callback(null, [{ address, family }]);
        else callback(null, address, family);
      },
    }, (response) => {
      const chunks = [];
      let size = 0;
      let truncated = false;
      const finalizeResponse = () => finish(null, {
        status: response.statusCode || 0,
        statusText: response.statusMessage || '',
        headers: response.headers,
        body: Buffer.concat(chunks).toString('utf8'),
        sizeBytes: size,
        truncated,
        redirected: (response.statusCode || 0) >= 300 && (response.statusCode || 0) < 400,
      });

      response.on('data', (chunk) => {
        const remaining = maxResponseBytes - size;
        if (chunk.length > remaining) {
          if (remaining > 0) chunks.push(chunk.subarray(0, remaining));
          size = maxResponseBytes;
          truncated = true;
          response.destroy();
          finalizeResponse();
          return;
        }
        chunks.push(chunk);
        size += chunk.length;
      });
      response.on('end', finalizeResponse);
      response.on('error', (error) => {
        if (!truncated) finish(error);
      });
      response.on('aborted', () => {
        if (!truncated) finish(new Error('Target closed the response early.'));
      });
    });

    const timer = setTimeout(() => {
      const timeoutError = new Error('Request timed out.');
      timeoutError.name = 'AbortError';
      request.destroy(timeoutError);
    }, timeoutMs);
    request.on('error', (error) => finish(error));
    if (body && !['GET', 'HEAD'].includes(method)) request.write(body);
    request.end();
  });
}

export default { pinnedHttpRequest };
