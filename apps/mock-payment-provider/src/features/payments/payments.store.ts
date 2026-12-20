import type { Payment, WebhookEvent } from '../../shared/types';

export type Store = {
  add(payment: Payment, idempotencyKey: string): void;
  findById(id: string): Payment | undefined;
  findByIdempotencyKey(key: string): Payment | undefined;
  findLatestByReference(reference: string): Payment | undefined;
  saveLastEvent(event: WebhookEvent): void;
  findLastEvent(paymentId: string): WebhookEvent | undefined;
};

export function createStore(): Store {
  const paymentsById = new Map<string, Payment>();
  const paymentIdByIdempotencyKey = new Map<string, string>();
  const lastEventByPaymentId = new Map<string, WebhookEvent>();

  return {
    add(payment, idempotencyKey) {
      paymentsById.set(payment.id, payment);
      paymentIdByIdempotencyKey.set(idempotencyKey, payment.id);
    },

    findById(id) {
      return paymentsById.get(id);
    },

    findByIdempotencyKey(key) {
      const id = paymentIdByIdempotencyKey.get(key);
      return id === undefined ? undefined : paymentsById.get(id);
    },

    findLatestByReference(reference) {
      let latest: Payment | undefined;
      for (const payment of paymentsById.values()) {
        if (payment.reference === reference) latest = payment;
      }
      return latest;
    },

    saveLastEvent(event) {
      lastEventByPaymentId.set(event.data.paymentId, event);
    },

    findLastEvent(paymentId) {
      return lastEventByPaymentId.get(paymentId);
    },
  };
}
