import { useState, useEffect, useCallback } from 'react';
import { Play, Sliders, Plus, Trash2, Sparkles } from 'lucide-react';
import { Modal } from '../../components/ui/Modal.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import targetService from '../../services/targetService.js';
import testService from '../../services/testService.js';

export function CreateTestModal({ isOpen, onClose, onTestCreated }) {
  const [targets, setTargets] = useState([]);
  const [isLoadingTargets, setIsLoadingTargets] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);

  // Form states
  const [targetId, setTargetId] = useState('');
  const [name, setName] = useState('');
  const [method, setMethod] = useState('GET');
  const [endpoint, setEndpoint] = useState('/api/demo/ping');
  const [headers, setHeaders] = useState([{ key: 'Content-Type', value: 'application/json' }]);
  const [body, setBody] = useState('');
  const [bodyFormat, setBodyFormat] = useState('json');
  const [formBody, setFormBody] = useState([{ key: '', value: '' }]);
  const [multipartBoundary] = useState(() => `----ApiForge${globalThis.crypto?.randomUUID?.().replaceAll('-', '') || `${Date.now()}${Math.random().toString(16).slice(2)}`}`);
  const [queryParams, setQueryParams] = useState([{ key: '', value: '' }]);
  const [timeoutMs, setTimeoutMs] = useState(30000);
  const [authType, setAuthType] = useState('none');
  const [bearerToken, setBearerToken] = useState('');
  const [apiKeyName, setApiKeyName] = useState('X-API-Key');
  const [apiKeyValue, setApiKeyValue] = useState('');
  const [apiKeyLocation, setApiKeyLocation] = useState('header');
  const [basicUsername, setBasicUsername] = useState('');
  const [basicPassword, setBasicPassword] = useState('');
  const [customAuthName, setCustomAuthName] = useState('X-Authorization');
  const [customAuthValue, setCustomAuthValue] = useState('');
  const [vus, setVus] = useState(10);
  const [duration, setDuration] = useState(30);
  const [rampUpDuration, setRampUpDuration] = useState(5);
  const [workloadProfile, setWorkloadProfile] = useState('fixed');
  const [showThresholds, setShowThresholds] = useState(false);
  const [p95Threshold, setP95Threshold] = useState('');
  const [failedRateThreshold, setFailedRateThreshold] = useState('');
  const [responseChecks, setResponseChecks] = useState([]);

  const loadTargets = useCallback(async () => {
    setIsLoadingTargets(true);
    try {
      const data = await targetService.getTargets();
      setTargets(data);
      if (data.length > 0 && !targetId) {
        setTargetId(data[0]._id || data[0].id);
      }
    } catch {
      setError('Failed to load targets. Please ensure you have created an API target.');
    } finally {
      setIsLoadingTargets(false);
    }
  }, [targetId]);

  // Fetch targets on open
  useEffect(() => {
    if (isOpen) {
      loadTargets();
      setError(null);
    }
  }, [isOpen, loadTargets]);

  const handleAddHeader = () => {
    setHeaders([...headers, { key: '', value: '' }]);
  };

  const handleRemoveHeader = (index) => {
    setHeaders(headers.filter((_, i) => i !== index));
  };

  const handleHeaderChange = (index, field, value) => {
    const updated = [...headers];
    updated[index][field] = value;
    setHeaders(updated);
  };

  const updateQueryParam = (index, field, value) => {
    setQueryParams((current) => current.map((param, i) => i === index ? { ...param, [field]: value } : param));
  };

  const updateFormBody = (index, field, value) => {
    setFormBody((current) => current.map((param, i) => i === index ? { ...param, [field]: value } : param));
  };

  const updateResponseCheck = (index, field, value) => {
    setResponseChecks((current) => current.map((item, i) => i === index ? { ...item, [field]: value } : item));
  };

  const changeResponseCheckType = (index, type) => {
    const defaults = {
      status: { type, expectedStatus: 200 },
      duration: { type, maxDurationMs: 500 },
      body_contains: { type, value: '' },
      json_field_equals: { type, path: '', expectedValue: '' },
      header_contains: { type, headerName: '', value: '' },
    };
    setResponseChecks((current) => current.map((item, i) => i === index ? defaults[type] : item));
  };

  const makeRequestBody = () => {
    const fields = formBody.filter(({ key }) => key.trim());
    if (bodyFormat === 'form') {
      return new globalThis.URLSearchParams(fields.map(({ key, value }) => [key.trim(), value])).toString();
    }
    if (bodyFormat === 'multipart') {
      return fields.map(({ key, value }) => {
        const safeName = key.trim().replaceAll('\\', '\\\\').replaceAll('"', '\\"');
        return `--${multipartBoundary}\r\nContent-Disposition: form-data; name="${safeName}"\r\n\r\n${value}\r\n`;
      }).join('') + `--${multipartBoundary}--\r\n`;
    }
    return body;
  };

  const validateRequestBody = () => {
    if (bodyFormat === 'json' && body.trim()) {
      try { JSON.parse(body); } catch (parseError) { return `Invalid JSON body: ${parseError.message}`; }
    }
    if (bodyFormat === 'multipart' && formBody.some(({ key }) => /[\r\n]/.test(key))) {
      return 'Multipart field names cannot contain line breaks.';
    }
    return null;
  };

  const makeEndpoint = () => {
    const query = queryParams
      .filter(({ key }) => key.trim())
      .map(({ key, value }) => `${encodeURIComponent(key.trim())}=${encodeURIComponent(value)}`);
    if (authType === 'api_key' && apiKeyLocation === 'query' && apiKeyName.trim()) {
      query.push(`${encodeURIComponent(apiKeyName.trim())}=${encodeURIComponent(apiKeyValue)}`);
    }
    return query.length
      ? `${endpoint.trim()}${endpoint.includes('?') ? '&' : '?'}${query.join('&')}`
      : endpoint.trim();
  };

  const makeHeaders = () => {
    const result = {};
    headers.forEach(({ key, value }) => { if (key.trim()) result[key.trim()] = value; });
    if (authType === 'bearer' && bearerToken) result.Authorization = `Bearer ${bearerToken}`;
    if (authType === 'api_key' && apiKeyLocation === 'header' && apiKeyName.trim()) result[apiKeyName.trim()] = apiKeyValue;
    if (authType === 'basic' && (basicUsername || basicPassword)) {
      const bytes = new globalThis.TextEncoder().encode(`${basicUsername}:${basicPassword}`);
      const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
      result.Authorization = `Basic ${globalThis.btoa(binary)}`;
    }
    if (authType === 'custom_header' && customAuthName.trim()) result[customAuthName.trim()] = customAuthValue;
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      const contentType = Object.keys(result).find((key) => key.toLowerCase() === 'content-type');
      if (contentType && (['application/json', 'text/plain', 'application/x-www-form-urlencoded'].includes(result[contentType]) || result[contentType].toLowerCase().startsWith('multipart/form-data'))) {
        result[contentType] = bodyFormat === 'multipart' ? `multipart/form-data; boundary=${multipartBoundary}` : bodyFormat === 'form' ? 'application/x-www-form-urlencoded' : bodyFormat === 'raw' ? 'text/plain' : 'application/json';
      }
    }
    return result;
  };

  const makeSecretHeaders = () => {
    if (authType === 'bearer' || authType === 'basic') return ['Authorization'];
    if (authType === 'api_key' && apiKeyLocation === 'header' && apiKeyName.trim()) return [apiKeyName.trim()];
    if (authType === 'custom_header' && customAuthName.trim()) return [customAuthName.trim()];
    return [];
  };

  const makeSecretQueryNames = () => authType === 'api_key' && apiKeyLocation === 'query' && apiKeyName.trim()
    ? [apiKeyName.trim()]
    : [];

  const makeDisplayEndpoint = () => {
    if (authType !== 'api_key' || apiKeyLocation !== 'query' || !apiKeyName.trim()) return makeEndpoint();
    const actual = `${encodeURIComponent(apiKeyName.trim())}=${encodeURIComponent(apiKeyValue)}`;
    const masked = `${encodeURIComponent(apiKeyName.trim())}=%5BREDACTED%5D`;
    return makeEndpoint().replace(actual, masked);
  };

  const validateAuthentication = () => {
    if (authType === 'bearer' && !bearerToken.trim()) return 'Enter a bearer token or choose No Authentication.';
    if (authType === 'api_key' && (!apiKeyName.trim() || !apiKeyValue)) return 'Enter the API key name and value.';
    if (authType === 'basic' && (!basicUsername || !basicPassword)) return 'Enter both the Basic Auth username and password.';
    if (authType === 'custom_header' && (!customAuthName.trim() || !customAuthValue)) return 'Enter the custom auth header name and value.';
    return null;
  };

  const handleClose = () => {
    setBearerToken('');
    setApiKeyValue('');
    setBasicUsername('');
    setBasicPassword('');
    setCustomAuthValue('');
    setAuthType('none');
    setPreview(null);
    onClose();
  };

  const handleSendRequest = async () => {
    setError(null);
    setPreview(null);
    if (!targetId) return setError('Select a saved API target before sending a request.');
    const authError = validateAuthentication();
    if (authError) return setError(authError);
    if (!endpoint.startsWith('/') || endpoint.startsWith('//') || endpoint.includes('://')) {
      return setError('Endpoint must be a relative path beginning with a single slash.');
    }
    const bodyError = validateRequestBody();
    if (bodyError) return setError(bodyError);
    setIsSending(true);
    try {
      const result = await testService.executeApiRequest({
        targetId,
        method,
        endpoint: makeEndpoint(),
        headers: makeHeaders(),
        secretHeaders: makeSecretHeaders(),
        secretQueryNames: makeSecretQueryNames(),
        body: ['GET', 'HEAD'].includes(method) ? null : makeRequestBody() || null,
        timeoutMs: Math.min(30000, Math.max(1000, Number(timeoutMs))),
      });
      setPreview(result);
    } catch (requestError) {
      setError(requestError?.message || 'Request failed. Check the target and request configuration.');
    } finally {
      setIsSending(false);
    }
  };

  const fillDemoConfig = () => {
    setName('Demo Sandbox Baseline Benchmark');
    setMethod('GET');
    setEndpoint('/api/demo/ping');
    setVus(15);
    setDuration(30);
    setRampUpDuration(5);
    setP95Threshold('200');
    setFailedRateThreshold('0.01');
    setShowThresholds(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!targetId) {
      setError('Please select an API target for this load test.');
      return;
    }

    const authError = validateAuthentication();
    if (authError) {
      setError(authError);
      return;
    }

    if (!endpoint.startsWith('/')) {
      setError('Endpoint path must start with a forward slash (e.g. /api/users).');
      return;
    }

    if (rampUpDuration >= duration) {
      setError('Ramp-up duration must be strictly less than total duration.');
      return;
    }

    // Build headers object
    const headersMap = makeHeaders();

    // Build thresholds object
    const thresholds = {};
    if (p95Threshold && !isNaN(Number(p95Threshold))) {
      thresholds.httpReqDurationP95 = Number(p95Threshold);
    }
    if (failedRateThreshold && !isNaN(Number(failedRateThreshold))) {
      thresholds.httpReqFailedRate = Number(failedRateThreshold);
    }

    const requestEndpoint = makeEndpoint();

    const bodyError = validateRequestBody();
    if (bodyError) { setError(bodyError); return; }

    const payload = {
      targetId,
      name: name.trim() || `Test-${method}-${endpoint}`,
      method,
      endpoint: requestEndpoint,
      headers: headersMap,
      secretHeaders: makeSecretHeaders(),
      secretQueryNames: makeSecretQueryNames(),
      responseChecks,
      body: ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && makeRequestBody().trim() ? makeRequestBody() : null,
      timeoutMs: Number(timeoutMs),
      vus: Number(vus),
      duration: Number(duration),
      rampUpDuration: Number(rampUpDuration),
      workloadProfile,
      thresholds,
    };

    setIsSubmitting(true);
    try {
      const createdRun = await testService.createTestRun(payload);
      if (onTestCreated) onTestCreated(createdRun);
      handleClose();
    } catch (err) {
      setError(err?.message || 'Failed to create and queue test run.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedTarget = targets.find((t) => (t._id || t.id) === targetId);
  const estimatedRequests = Math.round(vus * duration * 3.5);

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="API Playground · Configure Load Test"
      description="Build an HTTP request, then run it with a controlled k6 workload"
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <Alert variant="danger" title="Validation Error">
            {error}
          </Alert>
        )}

        {/* Quick action: Fill Demo Config */}
        <div className="flex items-center justify-between p-3 rounded-lg bg-neutral-950/30 border border-neutral-800/40 text-xs">
          <div className="flex items-center gap-2 text-neutral-300">
            <Sparkles className="h-4 w-4 text-neutral-400 shrink-0" />
            <span>Need a quick test? Pre-fill verified parameters for built-in Demo API:</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={fillDemoConfig}
            className="text-xs shrink-0 ml-2"
          >
            Fill Demo Preset
          </Button>
        </div>

        {/* Test Name & Target Selection */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1.5">
              Target API <span className="text-neutral-400">*</span>
            </label>
            {isLoadingTargets ? (
              <div className="h-10 rounded-lg bg-neutral-800/60 animate-pulse border border-neutral-700" />
            ) : targets.length === 0 ? (
              <div className="text-xs text-neutral-400 p-2.5 rounded-lg bg-neutral-950/30 border border-neutral-800/40">
                No targets found. Please create an API Target first.
              </div>
            ) : (
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:ring-2 focus:ring-neutral-500"
                required
              >
                {targets.map((t) => (
                  <option key={t._id || t.id} value={t._id || t.id}>
                    {t.name} ({t.baseUrl})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1.5">
              Test Name <span className="text-neutral-400">*</span>
            </label>
            <Input
              placeholder="e.g. Checkout Peak Spike"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
        </div>

        {/* HTTP Method & Endpoint */}
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-1">
            <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1.5">
              Method
            </label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="w-full rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 text-sm font-semibold text-neutral-100 focus:outline-none focus:ring-2 focus:ring-neutral-500"
            >
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
              <option value="PATCH">PATCH</option>
              <option value="DELETE">DELETE</option>
              <option value="HEAD">HEAD</option>
              <option value="OPTIONS">OPTIONS</option>
            </select>
          </div>

          <div className="col-span-2">
            <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1.5">
              Endpoint Path <span className="text-neutral-400">*</span>
            </label>
            <Input
              placeholder="/api/v1/resource"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              required
            />
          </div>
        </div>

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">Query Parameters</label>
            <button type="button" onClick={() => setQueryParams([...queryParams, { key: '', value: '' }])} className="text-xs text-neutral-400">+ Add parameter</button>
          </div>
          {queryParams.map((param, index) => (
            <div key={index} className="flex gap-2">
              <input aria-label={`Query parameter name ${index + 1}`} placeholder="Name" value={param.key} onChange={(e) => updateQueryParam(index, 'key', e.target.value)} className="flex-1 rounded-md bg-neutral-800 border border-neutral-700 px-2.5 py-1.5 text-xs text-neutral-100" />
              <input aria-label={`Query parameter value ${index + 1}`} placeholder="Value" value={param.value} onChange={(e) => updateQueryParam(index, 'value', e.target.value)} className="flex-1 rounded-md bg-neutral-800 border border-neutral-700 px-2.5 py-1.5 text-xs text-neutral-100" />
              {queryParams.length > 1 && <button type="button" aria-label="Remove query parameter" onClick={() => setQueryParams(queryParams.filter((_, i) => i !== index))} className="text-neutral-400 hover:text-neutral-400">×</button>}
            </div>
          ))}
        </section>

        {/* Request Headers */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
              Headers
            </label>
            <button
              type="button"
              onClick={handleAddHeader}
              className="text-xs text-neutral-400 hover:text-neutral-300 flex items-center gap-1 font-medium"
            >
              <Plus className="h-3 w-3" /> Add Header
            </button>
          </div>
          <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
            {headers.map((hdr, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Key (e.g. Authorization)"
                  value={hdr.key}
                  onChange={(e) => handleHeaderChange(idx, 'key', e.target.value)}
                  className="flex-1 rounded-md bg-neutral-800 border border-neutral-700 px-2.5 py-1.5 text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-500"
                />
                <input
                  type={/(auth|cookie|api[-_]key|secret|token|password)/i.test(hdr.key) ? 'password' : 'text'}
                  autoComplete="new-password"
                  placeholder="Value (e.g. Bearer token)"
                  value={hdr.value}
                  onChange={(e) => handleHeaderChange(idx, 'value', e.target.value)}
                  className="flex-1 rounded-md bg-neutral-800 border border-neutral-700 px-2.5 py-1.5 text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:ring-1 focus:ring-neutral-500"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveHeader(idx)}
                  className="p-1.5 text-neutral-400 hover:text-neutral-400 transition"
                  aria-label="Remove header"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <section className="space-y-3 rounded-lg border border-neutral-800 bg-neutral-950/50 p-3">
          <div>
            <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1.5" htmlFor="auth-type">Authentication</label>
            <select id="auth-type" value={authType} onChange={(e) => setAuthType(e.target.value)} className="w-full rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 text-sm text-neutral-100">
              <option value="none">No Authentication</option>
              <option value="bearer">Bearer Token</option>
              <option value="api_key">API Key</option>
              <option value="basic">Basic Authentication</option>
              <option value="custom_header">Custom Authorization Header</option>
            </select>
          </div>

          {authType === 'bearer' && <Input label="Bearer token" type="password" autoComplete="new-password" value={bearerToken} onChange={(e) => setBearerToken(e.target.value)} />}

          {authType === 'api_key' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <Input label="Key name" value={apiKeyName} onChange={(e) => setApiKeyName(e.target.value)} />
              <Input label="Key value" type="password" autoComplete="new-password" value={apiKeyValue} onChange={(e) => setApiKeyValue(e.target.value)} />
              <div>
                <label className="block text-xs font-medium text-neutral-300 mb-1.5" htmlFor="api-key-location">Location</label>
                <select id="api-key-location" value={apiKeyLocation} onChange={(e) => setApiKeyLocation(e.target.value)} className="w-full rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 text-sm text-neutral-100">
                  <option value="header">Header</option><option value="query">Query parameter</option>
                </select>
              </div>
            </div>
          )}

          {authType === 'basic' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <Input label="Username" autoComplete="username" value={basicUsername} onChange={(e) => setBasicUsername(e.target.value)} />
              <Input label="Password" type="password" autoComplete="new-password" value={basicPassword} onChange={(e) => setBasicPassword(e.target.value)} />
            </div>
          )}

          {authType === 'custom_header' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <Input label="Header name" value={customAuthName} onChange={(e) => setCustomAuthName(e.target.value)} />
              <Input label="Header value" type="password" autoComplete="new-password" value={customAuthValue} onChange={(e) => setCustomAuthValue(e.target.value)} />
            </div>
          )}
          <p className="text-[10px] text-neutral-500">Auth values stay in this form, are encrypted before load-test storage, and are masked in history. OAuth 2.0 is not available yet.</p>
        </section>

        {/* Request Body (For POST, PUT, PATCH) */}
        {['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">Request Body</label>
              <select aria-label="Request body format" value={bodyFormat} onChange={(e) => setBodyFormat(e.target.value)} className="rounded bg-neutral-800 border border-neutral-700 px-2 py-1 text-xs text-neutral-100">
                <option value="json">JSON</option><option value="raw">Raw text</option><option value="form">Form URL-encoded</option><option value="multipart">Multipart form data</option>
              </select>
            </div>
            {['form', 'multipart'].includes(bodyFormat) ? (
              <div className="space-y-2">
                {formBody.map((param, index) => (
                  <div key={index} className="flex gap-2">
                    <input aria-label={`Form field name ${index + 1}`} placeholder="Name" value={param.key} onChange={(e) => updateFormBody(index, 'key', e.target.value)} className="flex-1 rounded-md bg-neutral-800 border border-neutral-700 px-2.5 py-1.5 text-xs text-neutral-100" />
                    <input aria-label={`Form field value ${index + 1}`} placeholder="Value" value={param.value} onChange={(e) => updateFormBody(index, 'value', e.target.value)} className="flex-1 rounded-md bg-neutral-800 border border-neutral-700 px-2.5 py-1.5 text-xs text-neutral-100" />
                    {formBody.length > 1 && <button type="button" aria-label="Remove form field" onClick={() => setFormBody(formBody.filter((_, i) => i !== index))} className="text-neutral-400 hover:text-neutral-400">×</button>}
                  </div>
                ))}
                <button type="button" onClick={() => setFormBody([...formBody, { key: '', value: '' }])} className="text-xs text-neutral-400">+ Add form field</button>
                {bodyFormat === 'multipart' && <p className="text-[10px] text-neutral-500">Text fields only; file uploads are not supported. The multipart boundary is generated automatically.</p>}
              </div>
            ) : <textarea
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={bodyFormat === 'json' ? '{ "userId": "123", "action": "test" }' : 'Enter raw request text'}
              className="w-full rounded-lg bg-neutral-800 border border-neutral-700 p-2.5 font-mono text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-500"
            />}
          </div>
        )}

        <div className="max-w-xs">
          <label className="block text-xs font-semibold text-neutral-300 mb-1.5" htmlFor="request-timeout">Request timeout (seconds)</label>
          <Input id="request-timeout" type="number" min="1" max="60" value={timeoutMs / 1000} onChange={(e) => setTimeoutMs(Number(e.target.value) * 1000)} />
          <p className="text-[10px] text-neutral-500 mt-1">Preview requests are capped at 30 seconds; load-test requests allow up to 60 seconds.</p>
        </div>

        {/* Workload Sliders (VUs, Duration, Ramp-up) */}
        <div className="p-4 rounded-xl bg-neutral-950/60 border border-neutral-800 space-y-4">
          <div className="flex items-center justify-between text-xs font-semibold text-neutral-300 uppercase tracking-wider">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-neutral-400" />
              <span>Workload Profile & Simulation Model</span>
            </div>
            <span className="text-[10px] text-neutral-500 font-mono">Max 50 VUs • 300s</span>
          </div>

          {/* Profile Preset Selector */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: 'fixed', label: 'Constant Load', desc: 'Steady sustained VUs' },
              { id: 'ramping', label: 'Ramping', desc: 'Ramp-up, hold & down' },
              { id: 'spike', label: 'Spike Test', desc: 'Sudden high surge' },
              { id: 'stress', label: 'Stress Test', desc: 'Stepped capacity curve' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setWorkloadProfile(p.id)}
                className={`p-2 rounded-lg border text-left transition-all ${
                  workloadProfile === p.id
                    ? 'bg-neutral-950/70 border-neutral-500 text-white shadow-sm shadow-neutral-900/50'
                    : 'bg-neutral-900/50 border-neutral-800 text-neutral-400 hover:border-neutral-700'
                }`}
              >
                <div className="text-xs font-semibold">{p.label}</div>
                <div className="text-[10px] text-neutral-500">{p.desc}</div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* VUs Slider */}
            <div>
              <div className="flex justify-between text-xs text-neutral-300 mb-1">
                <span>Virtual Users (VUs)</span>
                <span className="font-mono font-bold text-neutral-400">{vus} VUs</span>
              </div>
              <input
                type="range"
                min="1"
                max="50"
                value={vus}
                onChange={(e) => setVus(e.target.value)}
                className="w-full accent-neutral-500 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-neutral-500 mt-0.5">
                <span>1 VU</span>
                <span>Max 50 VUs</span>
              </div>
            </div>

            {/* Total Duration Slider */}
            <div>
              <div className="flex justify-between text-xs text-neutral-300 mb-1">
                <span>Total Duration</span>
                <span className="font-mono font-bold text-neutral-400">{duration}s</span>
              </div>
              <input
                type="range"
                min="5"
                max="300"
                step="5"
                value={duration}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setDuration(val);
                  if (rampUpDuration >= val) {
                    setRampUpDuration(Math.max(0, val - 5));
                  }
                }}
                className="w-full accent-neutral-500 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-neutral-500 mt-0.5">
                <span>5s</span>
                <span>Max 300s</span>
              </div>
            </div>

            {/* Ramp-Up Slider */}
            <div>
              <div className="flex justify-between text-xs text-neutral-300 mb-1">
                <span>Ramp-up Time</span>
                <span className="font-mono font-bold text-neutral-400">{rampUpDuration}s</span>
              </div>
              <input
                type="range"
                min="0"
                max={Math.max(0, duration - 1)}
                value={rampUpDuration}
                onChange={(e) => setRampUpDuration(e.target.value)}
                className="w-full accent-neutral-500 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-neutral-500 mt-0.5">
                <span>0s (Instant)</span>
                <span>&lt; {duration}s</span>
              </div>
            </div>
          </div>
        </div>

        {/* Optional Thresholds Accordion */}
        <div className="border border-neutral-800 rounded-lg p-3 bg-neutral-900/40">
          <button
            type="button"
            onClick={() => setShowThresholds(!showThresholds)}
            className="flex items-center justify-between w-full text-xs font-semibold text-neutral-300 uppercase tracking-wider text-left"
          >
            <span>Pass / Fail Thresholds (Optional)</span>
            <span className="text-neutral-400">{showThresholds ? '▲ Hide' : '▼ Configure'}</span>
          </button>

          {showThresholds && (
            <div className="grid grid-cols-2 gap-3 mt-3 pt-3 border-t border-neutral-800/80">
              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  p95 Latency Cap (ms)
                </label>
                <Input
                  type="number"
                  placeholder="e.g. 500"
                  value={p95Threshold}
                  onChange={(e) => setP95Threshold(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  Max Failure Rate (0.0 to 1.0)
                </label>
                <Input
                  type="number"
                  step="0.01"
                  placeholder="e.g. 0.05 (5%)"
                  value={failedRateThreshold}
                  onChange={(e) => setFailedRateThreshold(e.target.value)}
                />
              </div>
            </div>
          )}
        </div>

        <section className="border border-neutral-800 rounded-lg p-3 bg-neutral-900/40 space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">Response checks</h3>
              <p className="text-[10px] text-neutral-500 mt-1">Checks run against every k6 response; request and HTTP failures remain separate metrics.</p>
            </div>
            <button type="button" onClick={() => setResponseChecks([...responseChecks, { type: 'status', expectedStatus: 200 }])} className="text-xs text-neutral-400">+ Add check</button>
          </div>
          {responseChecks.map((criterion, index) => (
            <div key={index} className="grid grid-cols-1 md:grid-cols-[1fr_1.5fr_auto] gap-2 items-center">
              <select aria-label={`Response check type ${index + 1}`} value={criterion.type} onChange={(e) => changeResponseCheckType(index, e.target.value)} className="rounded bg-neutral-800 border border-neutral-700 px-2 py-1.5 text-xs text-neutral-100">
                <option value="status">Expected status</option><option value="duration">Max response time</option><option value="body_contains">Body contains</option><option value="json_field_equals">JSON field equals</option><option value="header_contains">Header contains</option>
              </select>
              {criterion.type === 'status' && <Input aria-label={`Expected status ${index + 1}`} type="number" min="100" max="599" value={criterion.expectedStatus} onChange={(e) => updateResponseCheck(index, 'expectedStatus', Number(e.target.value))} />}
              {criterion.type === 'duration' && <Input aria-label={`Maximum response time ${index + 1}`} type="number" min="1" max="60000" value={criterion.maxDurationMs} onChange={(e) => updateResponseCheck(index, 'maxDurationMs', Number(e.target.value))} />}
              {criterion.type === 'body_contains' && <Input aria-label={`Expected body text ${index + 1}`} value={criterion.value} onChange={(e) => updateResponseCheck(index, 'value', e.target.value)} />}
              {criterion.type === 'json_field_equals' && <div className="grid grid-cols-2 gap-2"><Input aria-label={`JSON field path ${index + 1}`} placeholder="field.path" value={criterion.path} onChange={(e) => updateResponseCheck(index, 'path', e.target.value)} /><Input aria-label={`Expected JSON value ${index + 1}`} value={criterion.expectedValue} onChange={(e) => updateResponseCheck(index, 'expectedValue', e.target.value)} /></div>}
              {criterion.type === 'header_contains' && <div className="grid grid-cols-2 gap-2"><Input aria-label={`Response header name ${index + 1}`} placeholder="Header name" value={criterion.headerName} onChange={(e) => updateResponseCheck(index, 'headerName', e.target.value)} /><Input aria-label={`Expected header value ${index + 1}`} value={criterion.value} onChange={(e) => updateResponseCheck(index, 'value', e.target.value)} /></div>}
              <button type="button" aria-label={`Remove response check ${index + 1}`} onClick={() => setResponseChecks(responseChecks.filter((_, i) => i !== index))} className="text-xs text-neutral-400 hover:text-neutral-400">Remove</button>
            </div>
          ))}
        </section>

        {/* Workload Summary Banner */}
        <div className="p-3 rounded-lg bg-neutral-800/60 border border-neutral-700/60 flex items-center justify-between text-xs">
          <div>
            <span className="text-neutral-400">Target Full URL:</span>{' '}
            <code className="text-neutral-200 font-mono">
              {selectedTarget ? `${selectedTarget.baseUrl}${makeDisplayEndpoint()}` : makeDisplayEndpoint()}
            </code>
          </div>
          <div className="text-right">
            <span className="text-neutral-400">Est. Traffic:</span>{' '}
            <span className="text-neutral-300 font-bold font-mono">~{estimatedRequests} requests</span>
          </div>
        </div>

        {preview && (
          <section className="rounded-lg border border-neutral-700 bg-neutral-950/70 p-3 space-y-2" aria-label="Response preview">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <strong className="text-white">Response · HTTP {preview.status} {preview.statusText}</strong>
              <span className="text-neutral-400">{preview.durationMs} ms · {preview.sizeBytes} bytes</span>
            </div>
            {preview.redirected && <p className="text-neutral-300 text-xs">Redirect received; it was not followed. Review the Location header before retrying.</p>}
            <div className="max-h-20 overflow-auto text-[10px] text-neutral-400">
              {Object.entries(preview.headers || {}).map(([key, value]) => <div key={key}><span className="text-neutral-300">{key}:</span> {value}</div>)}
            </div>
            <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all rounded bg-neutral-900 p-2 text-xs text-neutral-200">{preview.body || '(empty response body)'}</pre>
          </section>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-neutral-800 sticky bottom-0 bg-neutral-900/95 backdrop-blur-sm -mx-5 px-5 -mb-5 pb-5 z-10 rounded-b-xl">
          <Button type="button" variant="outline" onClick={handleClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="button" variant="secondary" onClick={handleSendRequest} isLoading={isSending} disabled={isSubmitting || isSending}>
            Send Request
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            leftIcon={<Play className="h-4 w-4" />}
          >
            Queue & Launch Test
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default CreateTestModal;
