import type { CreatePaymentInput, Payment, PaymentProvider } from '../paymentProvider';

export function createMockPaymentProvider(options: {
  baseUrl: string;
  timeoutMs: number;
  webhookSecret: string;
}): PaymentProvider {
  async function postPayment(input: CreatePaymentInput): Promise<Payment> {
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      'Idempotency-Key': input.idempotencyKey,
    };
    if (input.requestId) headers['X-Request-Id'] = input.requestId;

    const response = await fetch(new URL('/v1/payments', options.baseUrl), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        amountCents: input.amountCents,
        currency: input.currency,
        reference: input.reference,
        paymentMethod: input.paymentMethod,
        simulate: input.simulate,
      }),
      signal: AbortSignal.timeout(options.timeoutMs),
    });
    return (await response.json()) as Payment;
  }

  return { createPayment: postPayment };
}
