import type { IncomingHttpHeaders } from 'node:http';
import type { FinalStatus } from '../features/tips/tips.domain';

export type Simulate = 'succeed' | 'fail' | 'random';

export type Payment = {
  id: string;
  status: 'pending' | 'succeeded' | 'failed';
  amountCents: number;
  currency: string;
  reference: string;
  failureReason: string | null;
  createdAt: string;
};

export type CreatePaymentInput = {
  idempotencyKey: string;
  reference: string;
  amountCents: number;
  currency: string;
  paymentMethod?: string;
  simulate?: Simulate;
  requestId?: string;
};

export type PaymentEvent = {
  eventId: string;
  type: string;
  to: FinalStatus;
  paymentId: string;
  reference: string;
  amountCents: number;
  currency: string;
  failureReason: string | null;
};

export type ParsedWebhook =
  | { kind: 'invalid_signature' }
  | { kind: 'invalid_body' }
  | { kind: 'ignored'; eventId: string; type: string }
  | { kind: 'payment'; event: PaymentEvent };

export interface PaymentProvider {
  createPayment(input: CreatePaymentInput): Promise<Payment>;
  getPayment(paymentId: string): Promise<Payment | null>;
  findPaymentByReference(reference: string): Promise<Payment | null>;
  parseWebhook(rawBody: Buffer, headers: IncomingHttpHeaders, nowMs: number): ParsedWebhook;
}

export type PaymentProviderErrorKind = 'unreachable' | 'timeout' | 'server_error' | 'rejected';

export class PaymentProviderError extends Error {
  constructor(
    readonly kind: PaymentProviderErrorKind,
    message: string,
    readonly httpStatus?: number,
  ) {
    super(message);
    this.name = 'PaymentProviderError';
  }
}
