import { apiFetch, providerFetch } from '../../shared/api';
import type { TipPublic } from '../../shared/types';
import type { CardDetails } from './card';

export function createCardToken(card: CardDetails): Promise<string> {
  return providerFetch<{ id: string }>('/tokens', card).then((token) => token.id);
}

export function createTip(slug: string, amountCents: number, cardToken: string, idempotencyKey: string) {
  return apiFetch<TipPublic>(`/public/restaurants/${encodeURIComponent(slug)}/tips`, {
    method: 'POST',
    body: { amountCents, paymentMethod: cardToken },
    idempotencyKey,
  });
}
