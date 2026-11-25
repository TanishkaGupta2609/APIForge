import { describe, expect, it } from 'vitest';
import {
  protectHeaderValue,
  protectHeaders,
  protectSensitiveQuery,
  redactSensitiveQuery,
  revealHeaders,
  revealSecret,
  revealSensitiveQuery,
} from '../../shared/utils/secretVault.js';

describe('Credential encryption vault', () => {
  it('encrypts sensitive headers and can decrypt them for execution', () => {
    const protectedValue = protectHeaderValue('Authorization', 'Bearer secret-value');
    expect(protectedValue).not.toContain('secret-value');
    expect(protectedValue.startsWith('enc:v1:')).toBe(true);
    expect(revealSecret(protectedValue)).toBe('Bearer secret-value');
  });

  it('encrypts sensitive map entries while retaining ordinary headers', () => {
    const protectedHeaders = protectHeaders({
      Authorization: 'Bearer token',
      'X-Api-Key': 'api-secret',
      Accept: 'application/json',
    });
    expect(protectedHeaders.Authorization).not.toContain('Bearer token');
    expect(protectedHeaders['X-Api-Key']).not.toContain('api-secret');
    expect(protectedHeaders.Accept).toBe('application/json');
    expect(revealHeaders(protectedHeaders)).toEqual({
      Authorization: 'Bearer token',
      'X-Api-Key': 'api-secret',
      Accept: 'application/json',
    });
  });

  it('continues to read legacy plaintext header values', () => {
    expect(revealSecret('legacy-token')).toBe('legacy-token');
  });

  it('encrypts sensitive query values at rest and redacts them in reports', () => {
    const stored = protectSensitiveQuery('/items?api_key=secret-query&limit=5&token=second-secret');
    expect(stored).not.toContain('secret-query');
    expect(stored).not.toContain('second-secret');
    expect(stored).toContain('limit=5');
    expect(revealSensitiveQuery(stored)).toBe('/items?api_key=secret-query&limit=5&token=second-secret');
    expect(redactSensitiveQuery(stored)).toBe('/items?api_key=%5BREDACTED%5D&limit=5&token=%5BREDACTED%5D');
  });

  it('supports caller-defined sensitive query keys', () => {
    const protectedEndpoint = protectSensitiveQuery('/resource?subscription=private', ['subscription']);
    expect(protectedEndpoint).not.toContain('private');
    expect(revealSensitiveQuery(protectedEndpoint)).toBe('/resource?subscription=private');
    expect(redactSensitiveQuery(protectedEndpoint)).toBe('/resource?subscription=%5BREDACTED%5D');
  });
});
