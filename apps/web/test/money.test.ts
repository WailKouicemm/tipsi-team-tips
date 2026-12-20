import { describe, expect, it } from 'vitest';
import { formatCents, formatCentsShort, parseEurosToCents } from '../src/shared/money';

const plain = (text: string) => text.replace(/\s/g, ' ');

describe('formatCents', () => {
  it('formats euros the French way', () => {
    expect(plain(formatCents(500))).toBe('5,00 €');
    expect(plain(formatCents(1))).toBe('0,01 €');
    expect(plain(formatCents(123456))).toBe('1 234,56 €');
  });
});

describe('formatCentsShort', () => {
  it('omits cents when the amount is round', () => {
    expect(plain(formatCentsShort(200))).toBe('2 €');
    expect(plain(formatCentsShort(20000))).toBe('200 €');
    expect(plain(formatCentsShort(350))).toBe('3,50 €');
  });
});

describe('parseEurosToCents', () => {
  it('accepts the comma and the dot', () => {
    expect(parseEurosToCents('3,50')).toBe(350);
    expect(parseEurosToCents('3.5')).toBe(350);
    expect(parseEurosToCents('10')).toBe(1000);
    expect(parseEurosToCents(' 7,05 ')).toBe(705);
  });

  it('computes with integers, without float errors', () => {
    expect(parseEurosToCents('0,29')).toBe(29);
    expect(parseEurosToCents('1,10')).toBe(110);
  });

  it('rejects more than two decimals', () => {
    expect(parseEurosToCents('3,505')).toBeNull();
  });

  it('rejects what is not an amount', () => {
    for (const input of ['', 'abc', '-5', '+5', '5€', '3,', ',50', '1e3', '1 000', '3,5,0']) {
      expect(parseEurosToCents(input)).toBeNull();
    }
  });

  it('leaves bounds to the form: 0 is a readable amount', () => {
    expect(parseEurosToCents('0')).toBe(0);
  });
});
