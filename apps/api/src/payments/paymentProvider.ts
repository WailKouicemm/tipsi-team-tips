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

export interface PaymentProvider {
  createPayment(input: CreatePaymentInput): Promise<Payment>;
  getPayment(paymentId: string): Promise<Payment | null>;
  findPaymentByReference(reference: string): Promise<Payment | null>;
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
