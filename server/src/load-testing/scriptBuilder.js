import { URL } from 'url';
import { BadRequestError } from '../shared/errors/AppError.js';
import { revealHeaders, revealSecret, revealSensitiveQuery } from '../shared/utils/secretVault.js';

/**
 * Safely constructs and normalizes the target URL by combining base URL and endpoint.
 *
 * @param {string} baseUrl - Target API base URL
 * @param {string} endpoint - Relative target endpoint
 * @returns {string} Fully qualified target URL
 */
export function buildTargetUrl(baseUrl, endpoint) {
  if (!baseUrl || typeof baseUrl !== 'string') {
    throw new BadRequestError('Target base URL is required.');
  }

  const trimmedBase = baseUrl.trim();
  const trimmedEndpoint = revealSensitiveQuery((endpoint || '').trim());

  // Strip trailing slashes from base
  const cleanBase = trimmedBase.replace(/\/+$/, '');

  // Ensure leading slash on endpoint if not empty
  const cleanEndpoint = trimmedEndpoint
    ? trimmedEndpoint.startsWith('/')
      ? trimmedEndpoint
      : `/${trimmedEndpoint}`
    : '';

  try {
    const fullUrl = new URL(`${cleanBase}${cleanEndpoint}`);
    if (!['http:', 'https:'].includes(fullUrl.protocol)) {
      throw new BadRequestError(`Unsupported URL protocol: '${fullUrl.protocol}'. Only http: and https: are permitted.`);
    }
    return fullUrl.toString();
  } catch (error) {
    throw new BadRequestError(`Invalid target URL construction: ${error.message}`);
  }
}

/**
 * Normalizes headers from a Map, Object, or undefined into a plain object.
 *
 * @param {Map|object} headers - Raw headers
 * @returns {object} Plain headers key-value object
 */
export function normalizeHeaders(headers) {
  if (!headers) return {};

  if (headers instanceof Map) {
    const result = {};
    for (const [key, value] of headers.entries()) {
      if (key && value !== undefined && value !== null) {
        result[String(key).trim()] = String(value);
      }
    }
    return result;
  }

  if (typeof headers === 'object' && !Array.isArray(headers)) {
    const result = {};
    for (const [key, value] of Object.entries(headers)) {
      if (key && value !== undefined && value !== null) {
        result[String(key).trim()] = String(value);
      }
    }
    return result;
  }

  return {};
}

/**
 * Generates an executable, secure k6 ES6 test script string from validated TestRun configuration.
 *
 * Security Guarantee:
 * All user-supplied inputs (URL, headers, body, method) are serialized into script constants
 * via JSON.stringify(). Arbitrary user input CANNOT break out of string literals or execute
 * arbitrary JavaScript in the k6 runtime.
 *
 * @param {object} testConfig - Test configuration object from TestRun.configuration
 * @returns {string} Fully formed k6 JavaScript test script
 */
export function buildK6Script(testConfig) {
  if (!testConfig) {
    throw new BadRequestError('Test configuration is required to generate k6 script.');
  }

  const {
    targetSnapshot,
    method = 'GET',
    endpoint = '',
    headers = {},
    responseChecks = [],
    body = null,
    timeoutMs = 30000,
    vus = 1,
    duration = 10,
    rampUpDuration = 0,
    thresholds = {},
    workloadProfile = 'fixed',
    stages = null,
  } = testConfig;

  if (!targetSnapshot || !targetSnapshot.baseUrl) {
    throw new BadRequestError('Test configuration must include a valid target snapshot with baseUrl.');
  }

  const targetUrl = buildTargetUrl(targetSnapshot.baseUrl, endpoint);
  const normalizedMethod = String(method).toUpperCase();
  const validMethods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

  if (!validMethods.includes(normalizedMethod)) {
    throw new BadRequestError(`Invalid HTTP method '${method}'. Allowed methods: ${validMethods.join(', ')}.`);
  }

  const cleanHeaders = revealHeaders(normalizeHeaders(headers));
  const requestBodyValue = revealSecret(body);

  // Default content-type for mutations with body if not explicitly set
  if (requestBodyValue && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(normalizedMethod)) {
    const hasContentType = Object.keys(cleanHeaders).some(
      (k) => k.toLowerCase() === 'content-type'
    );
    if (!hasContentType) {
      try {
        JSON.parse(requestBodyValue);
        cleanHeaders['Content-Type'] = 'application/json';
      } catch {
        // Leave as is if not valid JSON
      }
    }
  }

  // Construct options object with support for multi-stage workload profiles
  const optionsObj = {};

  if (Array.isArray(stages) && stages.length > 0) {
    optionsObj.stages = stages.map((s) => ({
      duration: `${s.duration}s`,
      target: s.target,
    }));
  } else if (workloadProfile === 'ramping') {
    // Multi-stage ramping: Ramp-up -> Steady hold -> Ramp-down
    const rampUpTime = rampUpDuration > 0 ? rampUpDuration : Math.max(1, Math.round(duration * 0.25));
    const rampDownTime = Math.max(1, Math.round(duration * 0.2));
    const steadyTime = Math.max(1, duration - rampUpTime - rampDownTime);
    optionsObj.stages = [
      { duration: `${rampUpTime}s`, target: vus },
      { duration: `${steadyTime}s`, target: vus },
      { duration: `${rampDownTime}s`, target: 0 },
    ];
  } else if (workloadProfile === 'spike') {
    // Spike profile: Low baseline -> Sharp surge -> Recovery
    const baselineVus = Math.max(1, Math.round(vus * 0.2));
    const warmupTime = Math.max(1, Math.round(duration * 0.2));
    const spikeTime = Math.max(1, Math.round(duration * 0.4));
    const recoveryTime = Math.max(1, duration - warmupTime - spikeTime);
    optionsObj.stages = [
      { duration: `${warmupTime}s`, target: baselineVus },
      { duration: `${spikeTime}s`, target: vus },
      { duration: `${recoveryTime}s`, target: baselineVus },
    ];
  } else if (workloadProfile === 'stress') {
    // Stress test: Stepped staircase progression to find breaking capacity
    const s1 = Math.max(1, Math.round(vus * 0.25));
    const s2 = Math.max(1, Math.round(vus * 0.5));
    const s3 = Math.max(1, Math.round(vus * 0.75));
    const stepTime = Math.max(1, Math.round(duration / 4));
    const finalTime = Math.max(1, duration - stepTime * 3);
    optionsObj.stages = [
      { duration: `${stepTime}s`, target: s1 },
      { duration: `${stepTime}s`, target: s2 },
      { duration: `${stepTime}s`, target: s3 },
      { duration: `${finalTime}s`, target: vus },
    ];
  } else if (rampUpDuration > 0 && rampUpDuration < duration) {
    const steadyDuration = duration - rampUpDuration;
    optionsObj.stages = [
      { duration: `${rampUpDuration}s`, target: vus },
      { duration: `${steadyDuration}s`, target: vus },
    ];
  } else {
    optionsObj.vus = vus;
    optionsObj.duration = `${duration}s`;
  }

  // Configure k6 thresholds
  const thresholdRules = {};
  if (thresholds?.httpReqDurationP95 && thresholds.httpReqDurationP95 > 0) {
    thresholdRules.http_req_duration = [`p(95)<${Number(thresholds.httpReqDurationP95)}`];
  }
  if (thresholds?.httpReqFailedRate !== undefined && thresholds.httpReqFailedRate !== null && thresholds.httpReqFailedRate >= 0) {
    thresholdRules.http_req_failed = [`rate<=${Number(thresholds.httpReqFailedRate)}`];
  }

  if (Object.keys(thresholdRules).length > 0) {
    optionsObj.thresholds = thresholdRules;
  }

  if (targetSnapshot.host && targetSnapshot.resolvedAddress) {
    optionsObj.hosts = { [targetSnapshot.host]: targetSnapshot.resolvedAddress };
  }

  // Serialized constants
  const serializedOptions = JSON.stringify(optionsObj, null, 2);
  const serializedTargetUrl = JSON.stringify(targetUrl);
  const serializedMethod = JSON.stringify(normalizedMethod);
  const serializedHeaders = JSON.stringify(cleanHeaders, null, 2);
  const serializedBody = JSON.stringify(requestBodyValue);
  const serializedResponseChecks = JSON.stringify(Array.isArray(responseChecks) ? responseChecks : []);

  // Generate clean, secure script template
  return `import http from 'k6/http';
import { check } from 'k6';
import { Rate } from 'k6/metrics';

export const options = ${serializedOptions};

const TARGET_URL = ${serializedTargetUrl};
const METHOD = ${serializedMethod};
const HEADERS = ${serializedHeaders};
const BODY = ${serializedBody};
const RESPONSE_CHECKS = ${serializedResponseChecks};
const responseCheckRate = new Rate('apiforge_response_checks');
const responseCheckRates = RESPONSE_CHECKS.map((_, index) => new Rate('apiforge_response_check_' + (index + 1)));
const TIMEOUT = ${Math.min(60000, Math.max(1000, Number(timeoutMs) || 30000))};

function getJsonPath(value, path) {
  return path.split('.').reduce((current, key) => current == null ? undefined : current[key], value);
}

function matchesResponseCheck(response, criterion) {
  if (criterion.type === 'status') return response.status === criterion.expectedStatus;
  if (criterion.type === 'duration') return response.timings.duration <= criterion.maxDurationMs;
  if (criterion.type === 'body_contains') return String(response.body || '').includes(criterion.value);
  if (criterion.type === 'header_contains') {
    const header = Object.keys(response.headers || {}).find((key) => key.toLowerCase() === criterion.headerName.toLowerCase());
    return Boolean(header && String(response.headers[header]).includes(criterion.value));
  }
  if (criterion.type === 'json_field_equals') {
    try {
      return String(getJsonPath(response.json(), criterion.path)) === criterion.expectedValue;
    } catch {
      return false;
    }
  }
  return false;
}

export default function () {
  const params = {
    headers: HEADERS,
    timeout: TIMEOUT,
    redirects: 0,
    tags: { name: 'apiforge_load_request' },
  };

  const requestBody = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(METHOD) ? BODY : null;
  const res = http.request(METHOD, TARGET_URL, requestBody, params);

  if (res) {
    check(res, {
      'status is 2xx': (r) => r.status >= 200 && r.status < 300,
      'status is not 5xx': (r) => r.status < 500,
    });
    for (let index = 0; index < RESPONSE_CHECKS.length; index += 1) {
      const criterion = RESPONSE_CHECKS[index];
      const label = 'response check ' + (index + 1) + ' (' + criterion.type + ')';
      const passed = matchesResponseCheck(res, criterion);
      responseCheckRate.add(passed);
      responseCheckRates[index].add(passed);
      check(res, { [label]: () => passed });
    }
  }
}
`;
}

export default {
  buildTargetUrl,
  normalizeHeaders,
  buildK6Script,
};
