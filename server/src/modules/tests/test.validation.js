import { z } from 'zod';
import mongoose from 'mongoose';

/**
 * Helper to validate MongoDB ObjectId
 */
const mongoIdSchema = z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), {
  message: 'Invalid MongoDB ObjectId format',
});

const requestHeadersSchema = z.record(z.string().max(100), z.string().max(1000))
  .refine((headers) => Object.keys(headers).length <= 50, 'Cannot exceed 50 request headers')
  .refine((headers) => Object.keys(headers).every((key) => key.trim() && !/[\r\n]/.test(key)), 'Request header names must be valid')
  .refine((headers) => Object.keys(headers).every((key) => !['host', 'connection', 'content-length', 'transfer-encoding', 'proxy-authorization'].includes(key.toLowerCase())), 'Transport-managed request headers cannot be set');

const responseCheckSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('status'), expectedStatus: z.number().int().min(100).max(599) }),
  z.object({ type: z.literal('duration'), maxDurationMs: z.number().positive().max(60000) }),
  z.object({ type: z.literal('body_contains'), value: z.string().min(1).max(1000) }),
  z.object({ type: z.literal('json_field_equals'), path: z.string().min(1).max(200), expectedValue: z.string().max(1000) }),
  z.object({ type: z.literal('header_contains'), headerName: z.string().min(1).max(100), value: z.string().min(1).max(1000) }),
]);

/**
 * Safe bounds for load testing execution.
 * Authoritative backend constraints to prevent resource exhaustion.
 */
export const TEST_CONSTRAINTS = {
  MIN_VUS: 1,
  MAX_VUS: 50, // Authoritative student project safety limit
  DEFAULT_VUS: 10,
  MIN_DURATION_SECONDS: 5,
  MAX_DURATION_SECONDS: 300, // 5 minutes max
  DEFAULT_DURATION_SECONDS: 30,
  MAX_BODY_BYTES: 64 * 1024, // 64 KB
  MAX_CONCURRENT_RUNS_PER_USER: 2,
};

/**
 * Validation schema for creating a new load test run configuration.
 */
export const createTestSchema = z.object({
  body: z
    .object({
      targetId: mongoIdSchema,
      name: z
        .string({ required_error: 'Test name is required' })
        .trim()
        .min(2, 'Test name must be at least 2 characters')
        .max(100, 'Test name cannot exceed 100 characters'),
      method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'], {
        errorMap: () => ({ message: 'Method must be one of: GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS' }),
      }),
      endpoint: z
        .string({ required_error: 'Endpoint path is required' })
        .trim()
        .refine((path) => path.startsWith('/'), {
          message: 'Endpoint must start with a forward slash (e.g., /api/users)',
        })
        .refine((path) => !path.startsWith('//'), {
          message: 'Endpoint cannot start with protocol-relative double slash //',
        })
        .refine((path) => !path.includes('://'), {
          message: 'Endpoint must be a relative path and cannot contain URL protocols (http://, https://)',
        }),
      headers: requestHeadersSchema.optional().default({}),
      responseChecks: z.array(responseCheckSchema).max(20).optional().default([]),
      secretHeaders: z.array(z.string().trim().min(1).max(100)).max(50).optional().default([]),
      secretQueryNames: z.array(z.string().trim().min(1).max(100)).max(50).optional().default([]),
      body: z
        .string()
        .max(TEST_CONSTRAINTS.MAX_BODY_BYTES, 'Request body cannot exceed 64KB')
        .nullable()
        .optional()
        .default(null),
      timeoutMs: z.number().int().min(1000).max(60000).optional().default(30000),
      vus: z
        .number({ invalid_type_error: 'Virtual users (VUs) must be a number' })
        .int('Virtual users must be an integer')
        .min(TEST_CONSTRAINTS.MIN_VUS, `VUs must be at least ${TEST_CONSTRAINTS.MIN_VUS}`)
        .max(TEST_CONSTRAINTS.MAX_VUS, `VUs cannot exceed authoritative limit of ${TEST_CONSTRAINTS.MAX_VUS}`)
        .default(TEST_CONSTRAINTS.DEFAULT_VUS),
      duration: z
        .number({ invalid_type_error: 'Duration must be a number' })
        .int('Duration must be an integer (in seconds)')
        .min(TEST_CONSTRAINTS.MIN_DURATION_SECONDS, `Duration must be at least ${TEST_CONSTRAINTS.MIN_DURATION_SECONDS}s`)
        .max(TEST_CONSTRAINTS.MAX_DURATION_SECONDS, `Duration cannot exceed ${TEST_CONSTRAINTS.MAX_DURATION_SECONDS}s`)
        .default(TEST_CONSTRAINTS.DEFAULT_DURATION_SECONDS),
      rampUpDuration: z
        .number({ invalid_type_error: 'Ramp-up duration must be a number' })
        .int('Ramp-up duration must be an integer (in seconds)')
        .min(0, 'Ramp-up duration cannot be negative')
        .default(0),
      thresholds: z
        .object({
          httpReqDurationP95: z
            .number()
            .positive('p95 threshold must be positive in milliseconds')
            .optional(),
          httpReqFailedRate: z
            .number()
            .min(0, 'Failure rate threshold cannot be negative')
            .max(1, 'Failure rate threshold must be between 0.0 and 1.0')
            .optional(),
        })
        .optional()
        .default({}),
      workloadProfile: z
        .enum(['fixed', 'ramping', 'spike', 'stress'])
        .optional()
        .default('fixed'),
      stages: z
        .array(
          z.object({
            duration: z.number().int().positive('Stage duration must be a positive integer in seconds'),
            target: z
              .number()
              .int()
              .min(0, 'Target VUs cannot be negative')
              .max(TEST_CONSTRAINTS.MAX_VUS, `Target VUs cannot exceed ${TEST_CONSTRAINTS.MAX_VUS}`),
          })
        )
        .optional(),
    })
    .refine((data) => data.rampUpDuration < data.duration, {
      message: 'Ramp-up duration must be strictly less than the total test duration',
      path: ['rampUpDuration'],
    }),
});

export const executeRequestSchema = z.object({
  body: z.object({
    targetId: mongoIdSchema,
    method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']),
    endpoint: z.string().trim().min(1).max(2000)
      .refine((path) => path.startsWith('/') && !path.startsWith('//') && !path.includes('://'), {
        message: 'Endpoint must be a relative path beginning with a single slash.',
      }),
    headers: requestHeadersSchema.optional().default({}),
    body: z.string().max(TEST_CONSTRAINTS.MAX_BODY_BYTES).nullable().optional().default(null),
    secretHeaders: z.array(z.string().trim().min(1).max(100)).max(50).optional().default([]),
    secretQueryNames: z.array(z.string().trim().min(1).max(100)).max(50).optional().default([]),
    timeoutMs: z.number().int().min(1000).max(30000).optional().default(10000),
  }),
});

/**
 * Validation schema for listing test runs with query filters and pagination.
 */
export const listTestsQuerySchema = z.object({
  query: z.object({
    page: z
      .string()
      .optional()
      .default('1')
      .transform((val) => parseInt(val, 10))
      .refine((val) => !isNaN(val) && val >= 1, { message: 'Page must be a positive integer >= 1' }),
    limit: z
      .string()
      .optional()
      .default('10')
      .transform((val) => parseInt(val, 10))
      .refine((val) => !isNaN(val) && val >= 1 && val <= 50, { message: 'Limit must be between 1 and 50' }),
    status: z
      .enum(['queued', 'running', 'completed', 'failed', 'cancelled'])
      .optional(),
    targetId: mongoIdSchema.optional(),
  }),
});

/**
 * Validation schema for URL parameter containing a Mongo ObjectId.
 */
export const testIdParamSchema = z.object({
  params: z.object({
    id: mongoIdSchema,
  }),
});
