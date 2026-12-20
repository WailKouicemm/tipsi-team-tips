import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createMockPaymentProvider } from '../../src/payments/mockProvider/mockProvider.client';

type ReceivedRequest = { method?: string; url?: string; headers: IncomingMessage['headers']; body: string };
type Handler = (req: IncomingMessage, res: ServerResponse) => void;

const PAYMENT = {
  id: 'pay_123',
  status: 'pending',
  amountCents: 500,
  currency: 'EUR',
  reference: 'tip-1',
  failureReason: null,
  createdAt: '2026-12-20T13:00:00.000Z',
};

const INPUT = {
  idempotencyKey: 'tip-1',
  reference: 'tip-1',
  amountCents: 500,
  currency: 'EUR',
  paymentMethod: 'tok_abc123',
  requestId: 'req-42',
};

let server: Server | undefined;

afterEach(() => {
  server?.close();
  server = undefined;
});

async function startFakeProvider(
  handler: Handler,
): Promise<{ baseUrl: string; received: ReceivedRequest[] }> {
  const received: ReceivedRequest[] = [];
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      received.push({ method: req.method, url: req.url, headers: req.headers, body });
      handler(req, res);
    });
  });
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  const { port } = server!.address() as AddressInfo;
  return { baseUrl: `http://127.0.0.1:${port}`, received };
}

function answer(status: number, body: unknown): Handler {
  return (_req, res) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
}

function providerAt(baseUrl: string, timeoutMs = 500) {
  return createMockPaymentProvider({ baseUrl, timeoutMs, webhookSecret: 'whsec_test' });
}

describe('mock provider adapter: createPayment', () => {
  it('sends POST /v1/payments with the idempotency key, the request id and the card token', async () => {
    const { baseUrl, received } = await startFakeProvider(answer(201, PAYMENT));

    await providerAt(baseUrl).createPayment(INPUT);

    expect(received).toHaveLength(1);
    expect(received[0].method).toBe('POST');
    expect(received[0].url).toBe('/v1/payments');
    expect(received[0].headers['idempotency-key']).toBe('tip-1');
    expect(received[0].headers['x-request-id']).toBe('req-42');
    expect(JSON.parse(received[0].body)).toEqual({
      amountCents: 500,
      currency: 'EUR',
      reference: 'tip-1',
      paymentMethod: 'tok_abc123',
    });
  });

  it('returns the payment created by the provider', async () => {
    const { baseUrl } = await startFakeProvider(answer(201, PAYMENT));

    expect(await providerAt(baseUrl).createPayment(INPUT)).toEqual(PAYMENT);
  });
});
