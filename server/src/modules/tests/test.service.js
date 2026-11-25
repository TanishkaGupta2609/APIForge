import TestRun, { TEST_RUN_STATUS, TERMINAL_STATUSES } from './testRun.model.js';
import Target from '../targets/target.model.js';
import { TEST_CONSTRAINTS } from './test.validation.js';
import {
  BadRequestError,
  NotFoundError,
  ForbiddenError,
  ConflictError,
} from '../../shared/errors/AppError.js';
import processManager from '../../load-testing/processManager.js';
import k6Runner from '../../load-testing/k6Runner.js';
import { checkK6Installed } from '../../load-testing/k6Detector.js';
import { redactSensitiveHeaders } from '../results/results.service.js';
import env from '../../config/env.js';
import { validateTargetUrl } from '../../shared/utils/ssrfFilter.js';
import { buildTargetUrl } from '../../load-testing/scriptBuilder.js';
import { protectHeaders, protectSecret, revealHeaderValue } from '../../shared/utils/secretVault.js';
import { pinnedHttpRequest } from '../../shared/utils/pinnedHttpRequest.js';
import { redactSensitiveQuery } from '../../shared/utils/secretVault.js';

const MAX_PREVIEW_BYTES = 256 * 1024;
const SECRET_HEADER = /(auth|cookie|api[-_]key|secret|token|password)/i;
const UNSAFE_REQUEST_HEADERS = new Set(['host', 'connection', 'content-length', 'transfer-encoding', 'proxy-authorization']);

function maskResponseHeaders(headers) {
  const entries = headers && typeof headers.entries === 'function'
    ? [...headers.entries()]
    : Object.entries(headers || {});
  return Object.fromEntries(entries.map(([key, value]) => [
    key,
    SECRET_HEADER.test(key) ? '[REDACTED]' : value,
  ]));
}

export async function executeApiRequest(userId, input) {
  const target = await Target.findById(input.targetId);
  if (!target) throw new NotFoundError('Target API not found.');
  if (target.owner.toString() !== userId.toString()) {
    throw new ForbiddenError('You do not have permission to send requests to this target.');
  }

  const url = buildTargetUrl(target.baseUrl, input.endpoint);
  const validation = await validateTargetUrl(url);

  const headers = {};
  for (const header of target.defaultHeaders || []) {
    if (header.key && header.value) headers[header.key] = revealHeaderValue(header.value);
  }
  for (const [key, value] of Object.entries(input.headers || {})) {
    if (UNSAFE_REQUEST_HEADERS.has(key.toLowerCase())) {
      throw new BadRequestError(`The ${key} header is managed by the server and cannot be set.`);
    }
    headers[key] = value;
  }

  const startedAt = Date.now();
  try {
    const response = await pinnedHttpRequest({
      url,
      address: validation.resolvedAddresses[0],
      method: input.method,
      headers,
      body: ['GET', 'HEAD'].includes(input.method) ? undefined : input.body || undefined,
      timeoutMs: input.timeoutMs || 10000,
      maxResponseBytes: MAX_PREVIEW_BYTES,
    });
    const body = input.method === 'HEAD' ? '' : `${response.body}${response.truncated ? '\n[Response truncated at 256 KB]' : ''}`;
    return {
      status: response.status,
      statusText: response.statusText,
      durationMs: Date.now() - startedAt,
      sizeBytes: response.sizeBytes,
      headers: maskResponseHeaders(response.headers),
      body,
      redirected: response.status >= 300 && response.status < 400,
    };
  } catch (error) {
    if (error.name === 'AbortError') throw new BadRequestError('Request timed out. Reduce the timeout or check the target availability.');
    throw new BadRequestError('Could not connect to the target. Check its availability and TLS configuration.');
  }
}

/**
 * Sanitizes a TestRun JSON representation by masking sensitive headers.
 *
 * @param {object} testRunJson
 * @returns {object}
 */
export function sanitizeTestRun(testRunJson) {
  if (!testRunJson) return testRunJson;
  if (testRunJson.configuration) {
    return {
      ...testRunJson,
      configuration: {
        ...testRunJson.configuration,
        headers: redactSensitiveHeaders(testRunJson.configuration.headers, testRunJson.configuration.secretHeaders),
        endpoint: redactSensitiveQuery(testRunJson.configuration.endpoint),
        body: testRunJson.configuration.body ? '[REDACTED]' : null,
      },
    };
  }
  return testRunJson;
}

/**
 * Creates and queues a new test run after enforcing tenant authorization,
 * target existence, and user concurrency limits.
 *
 * @param {string} userId - Authenticated user ID
 * @param {object} input - Validated test configuration input
 * @returns {Promise<object>} Created TestRun
 */
export async function createTestRun(userId, input) {
  // 1. Verify target existence and tenant ownership
  const target = await Target.findById(input.targetId);
  if (!target) {
    throw new NotFoundError('Target API not found.');
  }
  if (target.owner.toString() !== userId.toString()) {
    throw new ForbiddenError('You do not have permission to launch tests against this target API.');
  }

  // 2. Enforce concurrency limit (max active runs per user)
  const activeCount = await TestRun.countDocuments({
    owner: userId,
    status: { $in: [TEST_RUN_STATUS.QUEUED, TEST_RUN_STATUS.RUNNING] },
  });

  if (activeCount >= TEST_CONSTRAINTS.MAX_CONCURRENT_RUNS_PER_USER) {
    throw new ConflictError(
      `Concurrency limit reached: You currently have ${activeCount} active test run(s). Maximum allowed is ${TEST_CONSTRAINTS.MAX_CONCURRENT_RUNS_PER_USER}. Wait for active runs to complete or cancel them.`
    );
  }

  // 3. Take immutable target snapshot
  const targetSnapshot = {
    name: target.name,
    baseUrl: target.baseUrl,
  };

  // 4. Create TestRun record in initial QUEUED status
  const testRun = await TestRun.create({
    owner: userId,
    target: target._id,
    name: input.name.trim(),
    configuration: {
      targetSnapshot,
      method: input.method,
      endpoint: input.endpoint.trim(),
      headers: protectHeaders(input.headers || {}, input.secretHeaders || []),
      secretHeaders: input.secretHeaders || [],
      secretQueryNames: input.secretQueryNames || [],
      responseChecks: input.responseChecks || [],
      body: input.body ? protectSecret(input.body) : null,
      timeoutMs: input.timeoutMs || 30000,
      vus: input.vus,
      duration: input.duration,
      rampUpDuration: input.rampUpDuration || 0,
      thresholds: input.thresholds || {},
      workloadProfile: input.workloadProfile || 'fixed',
      stages: input.stages || undefined,
    },
    status: TEST_RUN_STATUS.QUEUED,
    progress: {
      percent: 0,
      stage: 'Queued',
      message: 'Test run scheduled and awaiting worker allocation',
    },
  });

  return sanitizeTestRun(testRun.toJSON());
}

/**
 * Lists test runs for an authenticated user with pagination and optional filters.
 *
 * @param {string} userId - Authenticated user ID
 * @param {object} options - Query filters and pagination
 * @returns {Promise<{ testRuns: Array<object>, pagination: object }>}
 */
export async function listTestRuns(userId, { page = 1, limit = 10, status, targetId } = {}) {
  const query = { owner: userId };

  if (status) {
    query.status = status;
  }
  if (targetId) {
    query.target = targetId;
  }

  const total = await TestRun.countDocuments(query);
  const totalPages = Math.ceil(total / limit) || 1;

  const testRuns = await TestRun.find(query)
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate('target', 'name baseUrl');

  return {
    testRuns: testRuns.map((r) => sanitizeTestRun(r.toJSON())),
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };
}

/**
 * Fetches a single test run by ID, strictly verifying tenant ownership.
 *
 * @param {string} userId - Authenticated user ID
 * @param {string} testRunId - Test run ID
 * @returns {Promise<object>} TestRun details
 */
export async function getTestRunById(userId, testRunId) {
  const testRun = await TestRun.findById(testRunId).populate('target', 'name baseUrl');

  if (!testRun) {
    throw new NotFoundError('Test run not found.');
  }

  if (testRun.owner.toString() !== userId.toString()) {
    throw new ForbiddenError('You do not have permission to access this test run.');
  }

  return sanitizeTestRun(testRun.toJSON());
}

/**
 * Cancels an active or queued test run.
 *
 * @param {string} userId - Authenticated user ID
 * @param {string} testRunId - Test run ID
 * @param {string} [reason] - Optional cancellation reason
 * @returns {Promise<object>} Updated TestRun
 */
export async function cancelTestRun(userId, testRunId, reason) {
  const testRun = await TestRun.findById(testRunId);

  if (!testRun) {
    throw new NotFoundError('Test run not found.');
  }

  if (testRun.owner.toString() !== userId.toString()) {
    throw new ForbiddenError('You do not have permission to cancel this test run.');
  }

  if (TERMINAL_STATUSES.includes(testRun.status)) {
    throw new BadRequestError(
      `Cannot cancel test run because it is already in terminal status: '${testRun.status}'.`
    );
  }

  // If a real child process is active for this run, terminate it immediately
  if (processManager.isProcessRunning(testRunId)) {
    await processManager.cancelProcess(testRunId, reason || 'Cancelled by user request');
  }

  testRun.transitionTo(TEST_RUN_STATUS.CANCELLED, {
    reason: reason || 'Test run cancelled by user request',
  });

  await testRun.save();
  return sanitizeTestRun(testRun.toJSON());
}

/**
 * Starts real k6 load test execution for a queued TestRun.
 *
 * @param {string} userId - Authenticated user ID
 * @param {string} testRunId - Test run ID
 * @returns {Promise<object>} TestRun with initial executing state
 */
export async function startRealTestRun(userId, testRunId) {
  const testRun = await TestRun.findById(testRunId);

  if (!testRun) {
    throw new NotFoundError('Test run not found.');
  }

  if (testRun.owner.toString() !== userId.toString()) {
    throw new ForbiddenError('You do not have permission to execute this test run.');
  }

  if (testRun.status !== TEST_RUN_STATUS.QUEUED) {
    throw new BadRequestError(
      `Only queued test runs can be started. Current status is '${testRun.status}'.`
    );
  }

  // Check global worker capacity
  if (processManager.getActiveProcessCount() >= env.MAX_CONCURRENT_TESTS) {
    throw new ConflictError(
      `Worker capacity reached: ${processManager.getActiveProcessCount()} active test(s) running. Maximum concurrency limit is ${env.MAX_CONCURRENT_TESTS}.`
    );
  }

  // Launch real k6 execution in background
  k6Runner.startTestExecution(String(testRun._id));

  // Return the queued or transitioning test run
  return sanitizeTestRun(testRun.toJSON());
}

/**
 * Retrieves the diagnostic readiness status of the k6 load testing engine.
 *
 * @returns {Promise<object>}
 */
export async function getEngineStatus() {
  const check = await checkK6Installed();
  return {
    engine: 'k6',
    available: check.available,
    version: check.version,
    path: check.path,
    error: check.error,
    activeProcesses: processManager.getActiveProcessCount(),
    maxConcurrent: env.MAX_CONCURRENT_TESTS,
  };
}

/**
 * Deletes a test run, verifying ownership and preventing deletion of active tests.
 *
 * @param {string} userId - Authenticated user ID
 * @param {string} testRunId - Test run ID
 * @returns {Promise<{ id: string, deleted: boolean }>}
 */
export async function deleteTestRun(userId, testRunId) {
  const testRun = await TestRun.findById(testRunId);

  if (!testRun) {
    throw new NotFoundError('Test run not found.');
  }

  if (testRun.owner.toString() !== userId.toString()) {
    throw new ForbiddenError('You do not have permission to delete this test run.');
  }

  if (testRun.status === TEST_RUN_STATUS.RUNNING) {
    throw new BadRequestError('Cannot delete an actively running test. Cancel it first.');
  }

  await TestRun.findByIdAndDelete(testRunId);
  return { id: testRunId, deleted: true };
}

/**
 * Controlled lifecycle simulator for Stage 6 verification.
 * Clearly labels the execution as `isSimulated: true`.
 * In Stage 7, real k6 child process runner will execute actual load tests.
 *
 * @param {string} userId - Authenticated user ID
 * @param {string} testRunId - Test run ID
 * @returns {Promise<object>}
 */
export async function simulateLifecycleRun(userId, testRunId) {
  const testRun = await TestRun.findById(testRunId);

  if (!testRun) {
    throw new NotFoundError('Test run not found.');
  }

  if (testRun.owner.toString() !== userId.toString()) {
    throw new ForbiddenError('You do not have permission to execute this test run.');
  }

  if (testRun.status !== TEST_RUN_STATUS.QUEUED) {
    throw new BadRequestError(
      `Only queued test runs can be simulated. Current status is '${testRun.status}'.`
    );
  }

  // 1. Transition: QUEUED -> RUNNING
  testRun.transitionTo(TEST_RUN_STATUS.RUNNING, {
    isSimulated: true,
    percent: 30,
    stage: 'Simulating Traffic',
    message: 'Controlled synthetic traffic simulation for Stage 6 verification',
  });
  await testRun.save();

  // 2. Calculate simulated deterministic metrics for verification
  const durationSec = testRun.configuration.duration || 10;
  const vus = testRun.configuration.vus || 5;
  const requestsPerSec = vus * 4;
  const totalRequests = Math.round(requestsPerSec * durationSec);

  const simulatedMetrics = {
    totalRequests,
    successfulRequests: totalRequests,
    failedRequests: 0,
    requestsPerSecond: requestsPerSec,
    avgLatency: 38.4,
    medianLatency: 35.1,
    p90Latency: 52.8,
    p95Latency: 64.2,
    maxLatency: 118.0,
    failureRate: 0.0,
    networkErrors: 0,
    statusCodeCounts: {
      '200': totalRequests,
    },
  };

  // 3. Transition: RUNNING -> COMPLETED (clearly marked as simulated)
  testRun.transitionTo(TEST_RUN_STATUS.COMPLETED, {
    metrics: simulatedMetrics,
    isSimulated: true,
  });

  await testRun.save();
  return sanitizeTestRun(testRun.toJSON());
}
