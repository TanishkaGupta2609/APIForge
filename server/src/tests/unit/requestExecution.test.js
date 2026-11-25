import { afterEach, describe, expect, it, vi } from 'vitest';
const { pinnedRequest } = vi.hoisted(() => ({ pinnedRequest: vi.fn() }));
vi.mock('../../shared/utils/pinnedHttpRequest.js', () => ({ pinnedHttpRequest: pinnedRequest }));
import Target from '../../modules/targets/target.model.js';
import { executeApiRequest } from '../../modules/tests/test.service.js';

describe('Functional API request execution', () => {
  afterEach(() => vi.restoreAllMocks());

  it('sends an authorized owned-target request, masks response secrets, and does not follow redirects', async () => {
    vi.spyOn(Target, 'findById').mockResolvedValue({
      owner: { toString: () => 'user-1' },
      baseUrl: 'http://localhost:5001',
      defaultHeaders: [{ key: 'X-Default', value: 'default' }],
    });
    pinnedRequest.mockResolvedValue({
      status: 302,
      statusText: 'Found',
      headers: { location: 'https://example.test/new', 'set-cookie': ['session=hidden'] },
      body: 'moved',
      sizeBytes: 5,
      redirected: true,
      truncated: false,
    });

    const result = await executeApiRequest('user-1', {
      targetId: 'target-1', method: 'OPTIONS', endpoint: '/api/ping?x=1',
      headers: { 'X-Request': 'custom' }, timeoutMs: 5000,
    });

    expect(pinnedRequest).toHaveBeenCalledWith(expect.objectContaining({
      url: 'http://localhost:5001/api/ping?x=1', address: '127.0.0.1', method: 'OPTIONS',
      headers: { 'X-Default': 'default', 'X-Request': 'custom' },
    }));
    expect(result.status).toBe(302);
    expect(result.redirected).toBe(true);
    expect(result.headers['set-cookie']).toBe('[REDACTED]');
  });

  it('rejects requests against targets owned by another user', async () => {
    vi.spyOn(Target, 'findById').mockResolvedValue({
      owner: { toString: () => 'user-2' }, baseUrl: 'http://localhost:5001', defaultHeaders: [],
    });
    pinnedRequest.mockClear();

    await expect(executeApiRequest('user-1', {
      targetId: 'target-2', method: 'GET', endpoint: '/', timeoutMs: 5000,
    })).rejects.toThrow('permission');
    expect(pinnedRequest).not.toHaveBeenCalled();
  });
});
