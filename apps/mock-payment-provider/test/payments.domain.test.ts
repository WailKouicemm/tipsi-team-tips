import { describe, expect, it } from 'vitest';
import { decide } from '../src/features/payments/payments.domain';

describe('decide', () => {
  it('simulate succeed: always accepted, whatever the draw', () => {
    expect(decide('succeed', 1, 0)).toEqual({ status: 'succeeded', failureReason: null });
  });

  it('simulate fail: always declined (card_declined)', () => {
    expect(decide('fail', 0, 0.99)).toEqual({ status: 'failed', failureReason: 'card_declined' });
  });

  it('simulate random: declined if the draw is below the failure rate, accepted otherwise', () => {
    expect(decide('random', 0.2, 0.1)).toEqual({ status: 'failed', failureReason: 'card_declined' });
    expect(decide('random', 0.2, 0.2)).toEqual({ status: 'succeeded', failureReason: null });
    expect(decide('random', 0.2, 0.9)).toEqual({ status: 'succeeded', failureReason: null });
  });

  it('simulate missing: same rule as random', () => {
    expect(decide(undefined, 0.2, 0.1).status).toBe('failed');
    expect(decide(undefined, 0.2, 0.5).status).toBe('succeeded');
  });

  it('rate 0: never declined; rate 1: always declined', () => {
    expect(decide('random', 0, 0).status).toBe('succeeded');
    expect(decide('random', 1, 0.999).status).toBe('failed');
  });
});
