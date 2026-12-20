import { describe, expect, it } from 'vitest';
import { shiftDay } from '../src/features/manager/days';

describe('day navigation', () => {
  it('goes to the previous and the next day, across months and years', () => {
    expect(shiftDay('2026-12-20', -1)).toBe('2026-12-19');
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('is not fooled by the switch to summer time', () => {
    expect(shiftDay('2026-03-29', 1)).toBe('2026-03-30');
  });
});
