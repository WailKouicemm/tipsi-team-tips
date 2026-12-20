export type PaymentStatus = 'pending' | 'succeeded' | 'failed';

export type FailureReason = 'card_declined';

export type Simulate = 'succeed' | 'fail' | 'random';

export type Payment = {
  id: string;
  status: PaymentStatus;
  amountCents: number;
  currency: 'EUR';
  reference: string;
  failureReason: FailureReason | null;
  createdAt: string;
};

export type WebhookEvent = {
  id: string;
  type: 'payment.succeeded' | 'payment.failed';
  created: number;
  data: {
    paymentId: string;
    reference: string;
    amountCents: number;
    currency: 'EUR';
    failureReason: FailureReason | null;
  };
};
