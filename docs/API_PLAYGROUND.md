# API Playground

APIForge's API Playground uses saved targets and the existing authenticated test API. A request can be sent once for a response preview or queued as a k6 load test.

## Request setup

1. Register an authorized HTTP or HTTPS API target in **Target APIs**. Target ownership and the existing SSRF checks apply.
2. In **Run Load Test**, select the target, choose GET, POST, PUT, PATCH, DELETE, HEAD, or OPTIONS, and enter a relative endpoint path such as `/v1/products`.
3. Add query parameters and headers. Query keys and values are URL encoded.
4. For POST, PUT, PATCH, or DELETE, choose JSON or raw text. JSON syntax is checked before sending.
5. Set the request timeout. Functional previews are limited to 30 seconds. Load-test requests use the configured timeout, bounded to 1–60 seconds.
6. Select **Send Request** for a single response preview or **Queue & Launch Test** to run a k6 workload.

The response preview displays status, elapsed time, size, headers, and a body capped at 256 KB. Sensitive response headers are redacted. Redirects are returned but not followed.

## Load testing limits

Existing backend limits remain in force: 1–50 virtual users, 5–300 seconds per test, and no more than two active runs per user. Workload profiles and SLA thresholds continue to use the existing k6 implementation. Tests should target services the user owns or is authorized to test.

## Current scope

Sensitive target and load-test headers, request bodies, and credential-like query values are encrypted in MongoDB with AES-256-GCM. API responses and exports redact sensitive headers/query values and omit stored request bodies. On server startup, legacy plaintext credentials are migrated. Set `CREDENTIAL_ENCRYPTION_KEY` to a separate random key of at least 32 characters; if omitted, APIForge derives the key from `JWT_SECRET`. Keep the key outside MongoDB and backups. Rotating the active encryption key requires re-encrypting stored values first. Reusable multi-request scenarios and direct API-specific signing (including Amazon SP-API / AWS Signature Version 4) are not implemented. No browser-based OAuth flow is available.
The request builder supports JSON, raw text, form URL-encoded bodies, and multipart text fields. Form fields are encoded before preview or load-test execution; multipart boundaries are generated and included in the content type. File uploads are not supported. Load tests support response checks for expected status, maximum response time, body text, JSON field equality using dot paths, and response-header text. k6 records aggregate check pass/fail counts separately from HTTP request failures. Authentication supports per-test No Authentication, Bearer Token, API Key in a header or query parameter, Basic Authentication, and a custom authorization header. Values are held in the form until a request is sent, then stored encrypted for load-test execution. Reusable auth profiles, OAuth 2.0 flows, multi-request scenarios, and provider-specific signing (including Amazon SP-API / AWS Signature Version 4) are not implemented.

Before a k6 run, APIForge resolves the target again, rejects the request if any DNS answer is private, and pins k6 to one of the validated addresses using k6's `hosts` option. Functional requests and target health checks use a custom Node HTTP(S) lookup pinned to the validated address. External ports are restricted to 80 and 443; the built-in Demo API remains the controlled exception.

External targets are checked with the existing SSRF URL validator before a request. Network-level egress restrictions should also be applied to the server deployment. Production load testing requires explicit authorization from the API owner and provider.
