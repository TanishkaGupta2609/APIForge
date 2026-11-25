import { describe, it, expect } from 'vitest';
import {
  buildTargetUrl,
  normalizeHeaders,
  buildK6Script,
} from '../../load-testing/scriptBuilder.js';
import { BadRequestError } from '../../shared/errors/AppError.js';
import { protectHeaderValue, protectSecret, protectSensitiveQuery } from '../../shared/utils/secretVault.js';

describe('k6 Script Builder Suite', () => {
  describe('buildTargetUrl()', () => {
    it('safely normalizes base URL and relative endpoint', () => {
      const url = buildTargetUrl('http://localhost:5001/', '/api/demo/ping');
      expect(url).toBe('http://localhost:5001/api/demo/ping');
    });

    it('handles base URL without trailing slash and endpoint without leading slash', () => {
      const url = buildTargetUrl('https://api.example.com', 'v1/users');
      expect(url).toBe('https://api.example.com/v1/users');
    });

    it('handles empty endpoint by pointing directly to base URL', () => {
      const url = buildTargetUrl('http://localhost:5001', '');
      expect(url).toBe('http://localhost:5001/');
    });

    it('reveals encrypted credential query parameters only while constructing the request URL', () => {
      const endpoint = protectSensitiveQuery('/v1/items?api_key=private-key&limit=2');
      expect(endpoint).not.toContain('private-key');
      expect(buildTargetUrl('https://api.example.com', endpoint))
        .toBe('https://api.example.com/v1/items?api_key=private-key&limit=2');
    });

    it('rejects invalid or missing base URLs', () => {
      expect(() => buildTargetUrl('', '/endpoint')).toThrow(BadRequestError);
      expect(() => buildTargetUrl(null, '/endpoint')).toThrow(BadRequestError);
      expect(() => buildTargetUrl('ftp://example.com', '/endpoint')).toThrow(BadRequestError);
    });
  });

  describe('normalizeHeaders()', () => {
    it('normalizes JS Map into key-value object', () => {
      const map = new Map([
        ['Authorization', 'Bearer token123'],
        ['X-Custom', 'Value'],
      ]);
      const normalized = normalizeHeaders(map);
      expect(normalized).toEqual({
        Authorization: 'Bearer token123',
        'X-Custom': 'Value',
      });
    });

    it('normalizes plain object headers and trims whitespace', () => {
      const headers = { ' X-Api-Key ': ' secret123 ' };
      const normalized = normalizeHeaders(headers);
      expect(normalized).toEqual({
        'X-Api-Key': ' secret123 ',
      });
    });

    it('returns empty object for falsy headers', () => {
      expect(normalizeHeaders(null)).toEqual({});
      expect(normalizeHeaders(undefined)).toEqual({});
    });
  });

  describe('buildK6Script()', () => {
    const validConfig = {
      targetSnapshot: {
        name: 'Demo Ping Target',
        baseUrl: 'http://localhost:5001',
      },
      method: 'GET',
      endpoint: '/api/demo/ping',
      headers: { 'Accept': 'application/json' },
      body: null,
      vus: 10,
      duration: 15,
      rampUpDuration: 0,
    };

    it('generates executable k6 script with constant virtual users', () => {
      const script = buildK6Script(validConfig);

      expect(script).toContain("import http from 'k6/http'");
      expect(script).toContain("import { check } from 'k6'");
      expect(script).toContain('"vus": 10');
      expect(script).toContain('"duration": "15s"');
      expect(script).toContain('http://localhost:5001/api/demo/ping');
      expect(script).toContain('"GET"');
      expect(script).toContain('http.request(METHOD, TARGET_URL, requestBody, params)');
    });

    it('generates ramp-up stages when rampUpDuration is greater than 0', () => {
      const rampConfig = {
        ...validConfig,
        duration: 30,
        rampUpDuration: 10,
        vus: 25,
      };

      const script = buildK6Script(rampConfig);

      expect(script).toContain('"stages"');
      expect(script).toContain('"duration": "10s"');
      expect(script).toContain('"duration": "20s"');
      expect(script).toContain('"target": 25');
    });

    it('generates threshold rules when thresholds are configured', () => {
      const thresholdConfig = {
        ...validConfig,
        thresholds: {
          httpReqDurationP95: 250,
          httpReqFailedRate: 0.05,
        },
      };

      const script = buildK6Script(thresholdConfig);

      expect(script).toContain('"thresholds"');
      expect(script).toContain('p(95)<250');
      expect(script).toContain('rate<=0.05');
    });

    it('serializes response checks safely and records their pass or fail result', () => {
      const script = buildK6Script({
        ...validConfig,
        responseChecks: [
          { type: 'status', expectedStatus: 201 },
          { type: 'body_contains', value: "quoted ' value" },
          { type: 'json_field_equals', path: 'data.id', expectedValue: '7' },
        ],
      });

      expect(script).toContain('apiforge_response_checks');
      expect(script).toContain('response check ');
      expect(script).toContain('"expectedStatus":201');
      expect(script).toContain("quoted ' value");
      expect(script).toContain('response.json()');
    });

    it('generates multi-stage ramping profile with ramp-up, steady, and ramp-down stages', () => {
      const rampingConfig = {
        ...validConfig,
        duration: 40,
        vus: 20,
        workloadProfile: 'ramping',
      };

      const script = buildK6Script(rampingConfig);

      expect(script).toContain('"stages"');
      // 3 stages: ramp-up, steady, ramp-down to 0
      expect(script).toContain('"target": 20');
      expect(script).toContain('"target": 0');
    });

    it('generates spike workload profile with baseline, spike surge, and recovery stages', () => {
      const spikeConfig = {
        ...validConfig,
        duration: 30,
        vus: 40,
        workloadProfile: 'spike',
      };

      const script = buildK6Script(spikeConfig);

      expect(script).toContain('"stages"');
      expect(script).toContain('"target": 40');
      // Baseline VUs (40 * 0.2 = 8)
      expect(script).toContain('"target": 8');
    });

    it('generates stress test profile with stepped staircase increments', () => {
      const stressConfig = {
        ...validConfig,
        duration: 40,
        vus: 40,
        workloadProfile: 'stress',
      };

      const script = buildK6Script(stressConfig);

      expect(script).toContain('"stages"');
      expect(script).toContain('"target": 10'); // 25%
      expect(script).toContain('"target": 20'); // 50%
      expect(script).toContain('"target": 30'); // 75%
      expect(script).toContain('"target": 40'); // 100%
    });

    it('generates custom stages when explicit stages array is configured', () => {
      const customConfig = {
        ...validConfig,
        stages: [
          { duration: 5, target: 10 },
          { duration: 15, target: 30 },
          { duration: 5, target: 0 },
        ],
      };

      const script = buildK6Script(customConfig);

      expect(script).toContain('"stages"');
      expect(script).toContain('"duration": "5s"');
      expect(script).toContain('"duration": "15s"');
      expect(script).toContain('"target": 30');
    });

    it('safely handles POST methods with request body and Content-Type', () => {
      const postConfig = {
        ...validConfig,
        method: 'POST',
        endpoint: '/api/demo/echo',
        body: '{"username":"tester","action":"probe"}',
      };

      const script = buildK6Script(postConfig);

      expect(script).toContain('"POST"');
      expect(script).toContain('http.request(METHOD, TARGET_URL, requestBody, params)');
      expect(script).toContain('"Content-Type": "application/json"');
      expect(script).toContain('tester');
    });

    it.each(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'])(
      'supports %s through the generic k6 request API', (method) => {
        const script = buildK6Script({ ...validConfig, method, timeoutMs: 12000 });
        expect(script).toContain(`"${method}"`);
        expect(script).toContain('const TIMEOUT = 12000');
        expect(script).toContain('redirects: 0');
      }
    );

    it('strictly prevents JavaScript injection via hostile body or headers', () => {
      const hostileConfig = {
        ...validConfig,
        body: '"); } function evil() { process.exit(1); } /*',
        headers: {
          'X-Hostile': '"; evil(); //',
        },
      };

      const script = buildK6Script(hostileConfig);

      // Verify that code cannot break out into executable functions
      expect(script).toContain('\\"); } function evil()');
      expect(script).toContain('\\"; evil(); //');
    });

    it('decrypts encrypted auth headers only into the generated k6 script', () => {
      const encryptedToken = protectHeaderValue('Authorization', 'Bearer execution-token');
      const script = buildK6Script({
        ...validConfig,
        headers: { Authorization: encryptedToken },
      });
      expect(script).toContain('Bearer execution-token');
      expect(script).not.toContain(encryptedToken);
    });

    it('pins k6 DNS resolution to a validated destination address when provided', () => {
      const script = buildK6Script({
        ...validConfig,
        targetSnapshot: { ...validConfig.targetSnapshot, host: 'api.example.com', resolvedAddress: '203.0.113.7' },
      });
      expect(script).toContain('"hosts": {\n    "api.example.com": "203.0.113.7"');
    });

    it('decrypts encrypted request bodies only into the generated k6 script', () => {
      const encryptedBody = protectSecret('{"message":"private-body"}');
      const script = buildK6Script({ ...validConfig, method: 'POST', body: encryptedBody });
      expect(script).toContain('private-body');
      expect(script).not.toContain(encryptedBody);
    });

    it('rejects invalid configurations without baseUrl or method', () => {
      expect(() => buildK6Script(null)).toThrow(BadRequestError);
      expect(() => buildK6Script({ targetSnapshot: null })).toThrow(BadRequestError);
      expect(() => buildK6Script({ ...validConfig, method: 'INVALID' })).toThrow(BadRequestError);
    });
  });
});
