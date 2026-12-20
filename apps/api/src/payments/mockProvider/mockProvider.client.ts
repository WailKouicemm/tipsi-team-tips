import { z } from 'zod';
import { parseMockProviderWebhook } from './mockProvider.webhook';
import {
  PaymentProviderError,
  type CreatePaymentInput,
  type Payment,
  type PaymentProvider,
} from '../paymentProvider';

const paymentSchema = z.object({
  id: z.string().min(1),
  status: z.enum(['pending', 'succeeded', 'failed']),
  amountCents: z.number().int(),
  currency: z.string(),
  reference: z.string(),
  failureReason: z.string().nullable(),
  createdAt: z.string(),
});

const NEVER_SENT_CODES = ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN'];

export function createMockPaymentProvider(options: {
  baseUrl: string;
  timeoutMs: number;
  webhookSecret: string;
}): PaymentProvider {
  async function send(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) {
    try {
      const response = await fetch(new URL(path, options.baseUrl), {
        method,
        headers: { 'content-type': 'application/json', ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(options.timeoutMs),
      });
      return { status: response.status, text: await response.text() };
    } catch (err) {
      throw classifyNetworkError(err);
    }
  }

  async function postPayment(input: CreatePaymentInput): Promise<Payment> {
    const headers: Record<string, string> = { 'Idempotency-Key': input.idempotencyKey };
    if (input.requestId) headers['X-Request-Id'] = input.requestId;
    const body = {
      amountCents: input.amountCents,
      currency: input.currency,
      reference: input.reference,
      paymentMethod: input.paymentMethod,
      simulate: input.simulate,
    };
    const { status, text } = await send('POST', '/v1/payments', body, headers);
    return readPayment(status, text);
  }

  async function getOrNull(path: string): Promise<Payment | null> {
    const { status, text } = await send('GET', path);
    return status === 404 ? null : readPayment(status, text);
  }

  return {
    async createPayment(input) {
      try {
        return await postPayment(input);
      } catch (firstError) {
        if (!isAmbiguous(firstError)) throw firstError;
        try {
          return await postPayment(input);
        } catch {
          // in case the first request arrived: we still do not know if the payment exists
          throw firstError;
        }
      }
    },
    getPayment: (paymentId) => getOrNull(`/v1/payments/${encodeURIComponent(paymentId)}`),
    parseWebhook: (rawBody, headers, nowMs) => {
      const signature = headers['webhook-signature'];
      return parseMockProviderWebhook(
        rawBody,
        typeof signature === 'string' ? signature : undefined,
        options.webhookSecret,
        nowMs,
      );
    },
    findPaymentByReference: (reference) =>
      getOrNull(`/v1/payments?reference=${encodeURIComponent(reference)}`),
  };
}

function isAmbiguous(err: unknown): boolean {
  return err instanceof PaymentProviderError && (err.kind === 'timeout' || err.kind === 'server_error');
}

function readPayment(status: number, text: string): Payment {
  if (status >= 500)
    throw new PaymentProviderError('server_error', `The provider answered ${status}.`, status);
  if (status >= 400) {
    throw new PaymentProviderError('rejected', `The provider rejected the request (${status}).`, status);
  }
  const parsed = paymentSchema.safeParse(parseJson(text));
  if (!parsed.success)
    throw new PaymentProviderError('server_error', 'Unreadable provider response.', status);
  return parsed.data;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function classifyNetworkError(err: unknown): PaymentProviderError {
  if ((err as { name?: string } | null)?.name === 'TimeoutError') {
    return new PaymentProviderError('timeout', 'The provider did not answer in time.');
  }
  const code = (err as { cause?: { code?: string } } | null)?.cause?.code;
  if (code && NEVER_SENT_CODES.includes(code)) {
    return new PaymentProviderError('unreachable', `Provider unreachable (${code}).`);
  }
  // in case the connection was cut midway: the request may have arrived
  return new PaymentProviderError('timeout', `Network error to the provider (${code ?? 'unknown'}).`);
}
