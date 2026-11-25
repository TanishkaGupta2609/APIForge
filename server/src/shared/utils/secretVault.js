import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { URLSearchParams } from 'node:url';
import env from '../../config/env.js';

const ENCRYPTED_PREFIX = 'enc:v1:';
const SECRET_HEADER_NAME = /(auth|cookie|api[-_]key|secret|token|password)/i;
const SECRET_QUERY_NAME = /((api|access|client|private|secret)[-_]?key|token|secret|password|auth|signature)/i;

// A dedicated key is recommended. JWT_SECRET is the backwards-compatible fallback;
// changing whichever key is active requires re-encrypting stored values first.
const encryptionKey = createHash('sha256')
  .update(env.CREDENTIAL_ENCRYPTION_KEY || env.JWT_SECRET)
  .digest();

export function isSensitiveHeader(key, isSecret = false) {
  return Boolean(isSecret || SECRET_HEADER_NAME.test(String(key || '').trim()));
}

export function isEncryptedSecret(value) {
  if (typeof value !== 'string' || !value.startsWith(ENCRYPTED_PREFIX)) return false;
  const parts = value.slice(ENCRYPTED_PREFIX.length).split(':');
  return parts.length === 3 && parts[0].length === 16 && parts[1].length === 24 &&
    /^[A-Za-z0-9+/]*={0,2}$/.test(parts[0]) &&
    /^[A-Za-z0-9+/]*={0,2}$/.test(parts[1]) &&
    /^[A-Za-z0-9+/]*={0,2}$/.test(parts[2]);
}

export function protectSecret(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey, iv);
  const encrypted = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENCRYPTED_PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function revealSecret(value) {
  if (!isEncryptedSecret(value)) return value;
  const [ivText, tagText, dataText] = value.slice(ENCRYPTED_PREFIX.length).split(':');
  if (!ivText || !tagText || dataText === undefined) throw new Error('Stored credential has an invalid encrypted format.');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey, Buffer.from(ivText, 'base64'));
  decipher.setAuthTag(Buffer.from(tagText, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataText, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

export function protectRequestBody(value) {
  if (value == null || value === '' || isEncryptedSecret(value)) return value;
  return protectSecret(value);
}

export function protectHeaderValue(key, value, isSecret = false) {
  if (!isSensitiveHeader(key, isSecret) || isEncryptedSecret(value)) return value;
  return protectSecret(value);
}

export function revealHeaderValue(value) {
  return revealSecret(value);
}

export function protectHeaders(headers, sensitiveNames = []) {
  const raw = headers instanceof Map ? Object.fromEntries(headers) : headers || {};
  const sensitiveSet = new Set(sensitiveNames.map((name) => String(name).toLowerCase()));
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => [
    key,
    protectHeaderValue(key, value, sensitiveSet.has(key.toLowerCase())),
  ]));
}

export function revealHeaders(headers) {
  const raw = headers instanceof Map ? Object.fromEntries(headers) : headers || {};
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => [
    key,
    revealHeaderValue(value),
  ]));
}

function transformSensitiveQuery(endpoint, transform, sensitiveNames = []) {
  if (typeof endpoint !== 'string' || !endpoint.includes('?')) return endpoint;
  const queryAt = endpoint.indexOf('?');
  const path = endpoint.slice(0, queryAt);
  const queryAndFragment = endpoint.slice(queryAt + 1);
  const fragmentAt = queryAndFragment.indexOf('#');
  const query = fragmentAt < 0 ? queryAndFragment : queryAndFragment.slice(0, fragmentAt);
  const fragment = fragmentAt < 0 ? '' : queryAndFragment.slice(fragmentAt);
  const transformed = new URLSearchParams();
  const sensitiveSet = new Set(sensitiveNames.map((name) => String(name).toLowerCase()));
  for (const [key, value] of new URLSearchParams(query).entries()) {
    transformed.append(key, SECRET_QUERY_NAME.test(key) || sensitiveSet.has(key.toLowerCase()) || isEncryptedSecret(value)
      ? transform(value)
      : value);
  }
  return `${path}?${transformed.toString()}${fragment}`;
}

export function protectSensitiveQuery(endpoint, sensitiveNames = []) {
  return transformSensitiveQuery(endpoint, (value) => isEncryptedSecret(value) ? value : protectSecret(value), sensitiveNames);
}

export function revealSensitiveQuery(endpoint) {
  return transformSensitiveQuery(endpoint, revealSecret);
}

export function redactSensitiveQuery(endpoint) {
  return transformSensitiveQuery(endpoint, () => '[REDACTED]');
}
