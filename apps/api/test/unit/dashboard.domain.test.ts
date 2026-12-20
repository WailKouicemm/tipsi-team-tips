import { describe, expect, it } from 'vitest';
import { splitEqually } from '../../src/features/dashboard/dashboard.domain';

describe('splitEqually', () => {
  it('€10 for 3 present: €3.34, €3.33 and €3.33', () => {
    expect(splitEqually(1000, ['a', 'b', 'c'])).toEqual(
      new Map([
        ['a', 334],
        ['b', 333],
        ['c', 333],
      ]),
    );
  });

  it('€15 for 4 present: €3.75 each', () => {
    expect([...splitEqually(1500, ['a', 'b', 'c', 'd']).values()]).toEqual([375, 375, 375, 375]);
  });

  it('the extra cents go to the smallest ids, whatever the input order', () => {
    const shares = splitEqually(1001, ['c', 'a', 'b']);

    expect(shares.get('a')).toBe(334);
    expect(shares.get('b')).toBe(334);
    expect(shares.get('c')).toBe(333);
  });

  it('nobody present: no share, and no division by zero', () => {
    expect(splitEqually(1000, []).size).toBe(0);
  });

  it('nothing to share: everyone gets 0', () => {
    expect([...splitEqually(0, ['a', 'b']).values()]).toEqual([0, 0]);
  });
});
