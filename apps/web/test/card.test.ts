import { describe, expect, it } from 'vitest';
import { amountError, formatCardNumber, readCard } from '../src/features/tip/card';

describe('card fields', () => {
  it('groups the digits by 4, as printed on the card', () => {
    expect(formatCardNumber('4242424242424242')).toBe('4242 4242 4242 4242');
    expect(formatCardNumber('4242 42ab42')).toBe('4242 4242');
  });

  it('reads a complete card: number without spaces, MM/AA expiry, CVC', () => {
    expect(readCard({ number: '4242 4242 4242 4242', expiry: '12/30', cvc: '123' })).toEqual({
      number: '4242424242424242',
      expMonth: 12,
      expYear: 2030,
      cvc: '123',
    });
  });

  it.each([
    ['a short number', { number: '4242', expiry: '12/30', cvc: '123' }],
    ['month 13', { number: '4242424242424242', expiry: '13/30', cvc: '123' }],
    ['an expiry without slash', { number: '4242424242424242', expiry: '1230', cvc: '123' }],
    ['a 2-digit code', { number: '4242424242424242', expiry: '12/30', cvc: '12' }],
  ])('an incomplete card is not sent: %s', (_case, fields) => {
    expect(readCard(fields)).toBeNull();
  });
});

const plain = (text: string | null) => text?.replace(/\s/g, ' ');

describe('amount check before paying', () => {
  const limits = { minAmountCents: 100, maxAmountCents: 20000 };

  it('accepts an amount between 1 € and 200 €', () => {
    expect(amountError(500, limits)).toBeNull();
  });

  it('explains the limits otherwise', () => {
    expect(plain(amountError(null, limits))).toBe('Choisissez un montant entre 1 € et 200 €.');
    expect(plain(amountError(50, limits))).toBe('Choisissez un montant entre 1 € et 200 €.');
    expect(plain(amountError(20001, limits))).toBe('Choisissez un montant entre 1 € et 200 €.');
  });
});
