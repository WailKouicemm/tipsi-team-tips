import type { Simulate } from '../../shared/types';

export const TEST_CARDS: Record<string, { brand: string; outcome: Simulate }> = {
  '4242424242424242': { brand: 'visa', outcome: 'succeed' },
  '5555555555554444': { brand: 'mastercard', outcome: 'succeed' },
  '4000000000000002': { brand: 'visa', outcome: 'fail' },
};

export function isExpired(expMonth: number, expYear: number, now: Date): boolean {
  const currentMonth = now.getFullYear() * 12 + now.getMonth();
  return expYear * 12 + (expMonth - 1) < currentMonth;
}
