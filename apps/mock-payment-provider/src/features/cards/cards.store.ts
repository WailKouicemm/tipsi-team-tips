import type { Simulate } from '../../shared/types';

export type CardToken = {
  id: string;
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
  outcome: Simulate;
};

export type CardTokenStore = {
  add(token: CardToken): void;
  find(id: string): CardToken | undefined;
};

export function createCardTokenStore(): CardTokenStore {
  const tokensById = new Map<string, CardToken>();
  return {
    add(token) {
      tokensById.set(token.id, token);
    },
    find(id) {
      return tokensById.get(id);
    },
  };
}
