import { formatCentsShort } from '../../shared/money';

export type CardFields = { number: string; expiry: string; cvc: string };

export type CardDetails = { number: string; expMonth: number; expYear: number; cvc: string };

export const DEMO_CARDS = [
  { label: 'Carte acceptée', number: '4242 4242 4242 4242' },
  { label: 'Carte refusée', number: '4000 0000 0000 0002' },
];

export function formatCardNumber(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function readCard(fields: CardFields): CardDetails | null {
  const number = fields.number.replace(/\s/g, '');
  const expiry = /^(\d{2})\/(\d{2})$/.exec(fields.expiry.trim());
  if (!/^\d{12,19}$/.test(number) || !expiry || !/^\d{3,4}$/.test(fields.cvc)) return null;

  const expMonth = Number(expiry[1]);
  if (expMonth < 1 || expMonth > 12) return null;
  return { number, expMonth, expYear: 2000 + Number(expiry[2]), cvc: fields.cvc };
}

export function amountError(
  amountCents: number | null,
  limits: { minAmountCents: number; maxAmountCents: number },
): string | null {
  if (amountCents !== null && amountCents >= limits.minAmountCents && amountCents <= limits.maxAmountCents) {
    return null;
  }
  return `Choisissez un montant entre ${formatCentsShort(limits.minAmountCents)} et ${formatCentsShort(limits.maxAmountCents)}.`;
}
