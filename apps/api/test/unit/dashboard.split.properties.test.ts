import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { splitEqually } from '../../src/features/dashboard/dashboard.domain';

const total = fc.integer({ min: 0, max: 10_000_000 });
const memberIds = fc.uniqueArray(fc.uuid(), { minLength: 1, maxLength: 30 });
const sumOf = (shares: Map<string, number>) => [...shares.values()].reduce((sum, cents) => sum + cents, 0);

describe('splitEqually, for any total and any team', () => {
  it('the shares add up exactly to the total: no cent lost or created', () => {
    fc.assert(fc.property(total, memberIds, (cents, ids) => sumOf(splitEqually(cents, ids)) === cents));
  });

  it('two shares never differ by more than one cent', () => {
    fc.assert(
      fc.property(total, memberIds, (cents, ids) => {
        const shares = [...splitEqually(cents, ids).values()];
        return Math.max(...shares) - Math.min(...shares) <= 1;
      }),
    );
  });

  it('everyone present gets a whole number of cents', () => {
    fc.assert(
      fc.property(total, memberIds, (cents, ids) => {
        const shares = splitEqually(cents, ids);
        return ids.every((id) => Number.isInteger(shares.get(id)));
      }),
    );
  });

  it('the result does not depend on the order of the team', () => {
    fc.assert(
      fc.property(total, memberIds, (cents, ids) => {
        expect(splitEqually(cents, [...ids].reverse())).toEqual(splitEqually(cents, ids));
      }),
    );
  });
});
