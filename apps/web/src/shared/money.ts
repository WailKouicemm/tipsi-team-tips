const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const wholeEuros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

export function formatCents(cents: number): string {
  return euros.format(cents / 100);
}

export function formatCentsShort(cents: number): string {
  return cents % 100 === 0 ? wholeEuros.format(cents / 100) : formatCents(cents);
}

const EUROS_PATTERN = /^(\d+)(?:[.,](\d{1,2}))?$/;

export function parseEurosToCents(input: string): number | null {
  const match = EUROS_PATTERN.exec(input.trim());
  if (!match) return null;

  const wholePart = Number(match[1]);
  const centsPart = Number((match[2] ?? '').padEnd(2, '0'));
  const cents = wholePart * 100 + centsPart;
  return Number.isSafeInteger(cents) ? cents : null;
}
