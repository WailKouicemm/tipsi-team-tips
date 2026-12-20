import { describe, expect, it } from 'vitest';
import { newIdempotencyKey } from '../src/shared/idempotencyKey';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const CONTRACT_FORMAT = /^[A-Za-z0-9_-]{8,128}$/;

describe('newIdempotencyKey', () => {
  it('returns a UUID v4 accepted by the API', () => {
    const key = newIdempotencyKey();
    expect(key).toMatch(UUID_V4);
    expect(key).toMatch(CONTRACT_FORMAT);
  });

  it('returns a different key for each attempt', () => {
    const keys = new Set(Array.from({ length: 1000 }, () => newIdempotencyKey()));
    expect(keys.size).toBe(1000);
  });
});
