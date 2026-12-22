import { describe, expect, it } from 'vitest';
import { isTrackingSlow, nextPollDelayMs } from '../src/features/tip/tipPolling';

describe('tip status polling', () => {
  it('checks every second during the first minute', () => {
    expect(nextPollDelayMs(0)).toBe(1_000);
    expect(nextPollDelayMs(59_999)).toBe(1_000);
  });

  it('checks every 10 seconds after one minute, without stopping', () => {
    expect(nextPollDelayMs(60_001)).toBe(10_000);
    expect(nextPollDelayMs(3_600_000)).toBe(10_000);
  });

  it('tells the customer it is slow only after one minute', () => {
    expect(isTrackingSlow(60_000)).toBe(false);
    expect(isTrackingSlow(60_001)).toBe(true);
  });
});
