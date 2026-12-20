export const CURRENCY = 'EUR';
export const MIN_AMOUNT_CENTS = 100;
export const MAX_AMOUNT_CENTS = 20_000;
export const PRESET_AMOUNTS_CENTS = [200, 500, 1000];

export function amountMismatch(
  tip: { amountCents: number; currency: string },
  amountCents: number,
  currency: string,
): boolean {
  return tip.amountCents !== amountCents || tip.currency !== currency;
}
