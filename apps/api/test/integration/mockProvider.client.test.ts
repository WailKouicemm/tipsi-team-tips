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
  server?.closeAllConnections();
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

async function closedPortUrl(): Promise<string> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return `http://127.0.0.1:${port}`;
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

describe('mock provider adapter: clear errors', () => {
  it('nobody listening: unreachable, the request never left', async () => {
    const provider = providerAt(await closedPortUrl());

    await expect(provider.createPayment(INPUT)).rejects.toMatchObject({
      name: 'PaymentProviderError',
      kind: 'unreachable',
    });
  });

  it('a 4xx answer: rejected, with the HTTP status', async () => {
    const { baseUrl } = await startFakeProvider(answer(422, { error: 'invalid amount' }));

    await expect(providerAt(baseUrl).createPayment(INPUT)).rejects.toMatchObject({
      kind: 'rejected',
      httpStatus: 422,
    });
  });

  it('an answer that is not a payment: server_error', async () => {
    const { baseUrl } = await startFakeProvider(answer(201, { hello: 'world' }));

    await expect(providerAt(baseUrl).createPayment(INPUT)).rejects.toMatchObject({ kind: 'server_error' });
  });
});

function answersInTurn(...handlers: Handler[]): Handler {
  let call = 0;
  return (req, res) => handlers[Math.min(call++, handlers.length - 1)](req, res);
}

const neverAnswer: Handler = () => {};

describe('mock provider adapter: one safe retry', () => {
  it('a timeout is retried once, with the same idempotency key', async () => {
    const { baseUrl, received } = await startFakeProvider(answersInTurn(neverAnswer, answer(201, PAYMENT)));

    expect(await providerAt(baseUrl, 200).createPayment(INPUT)).toEqual(PAYMENT);
    expect(received).toHaveLength(2);
    expect(received.map((request) => request.headers['idempotency-key'])).toEqual(['tip-1', 'tip-1']);
  });

  it('a 5xx is retried once too: the provider may have created the payment', async () => {
    const { baseUrl, received } = await startFakeProvider(
      answersInTurn(answer(503, {}), answer(201, PAYMENT)),
    );

    expect(await providerAt(baseUrl).createPayment(INPUT)).toEqual(PAYMENT);
    expect(received).toHaveLength(2);
  });

  it('two timeouts: gives up after the retry, with a timeout error', async () => {
    const { baseUrl, received } = await startFakeProvider(neverAnswer);

    await expect(providerAt(baseUrl, 200).createPayment(INPUT)).rejects.toMatchObject({ kind: 'timeout' });
    expect(received).toHaveLength(2);
  });

  it('a timeout then a 4xx: keeps the first error, as the first request may have arrived', async () => {
    const { baseUrl } = await startFakeProvider(answersInTurn(neverAnswer, answer(409, {})));

    await expect(providerAt(baseUrl, 200).createPayment(INPUT)).rejects.toMatchObject({ kind: 'timeout' });
  });

  it('a 4xx is never retried: the request itself is wrong', async () => {
    const { baseUrl, received } = await startFakeProvider(answer(422, {}));

    await expect(providerAt(baseUrl).createPayment(INPUT)).rejects.toMatchObject({ kind: 'rejected' });
    expect(received).toHaveLength(1);
  });
});

describe('mock provider adapter: read payments', () => {
  it('getPayment reads GET /v1/payments/:id', async () => {
    const { baseUrl, received } = await startFakeProvider(answer(200, PAYMENT));

    expect(await providerAt(baseUrl).getPayment('pay_123')).toEqual(PAYMENT);
    expect(received[0]).toMatchObject({ method: 'GET', url: '/v1/payments/pay_123' });
  });

  it('findPaymentByReference reads GET /v1/payments?reference=…', async () => {
    const { baseUrl, received } = await startFakeProvider(answer(200, PAYMENT));

    expect(await providerAt(baseUrl).findPaymentByReference('tip-1')).toEqual(PAYMENT);
    expect(received[0]).toMatchObject({ method: 'GET', url: '/v1/payments?reference=tip-1' });
  });

  it('a payment unknown to the provider (404) gives null, not an error', async () => {
    const { baseUrl } = await startFakeProvider(answer(404, { error: 'not found' }));
    const provider = providerAt(baseUrl);

    expect(await provider.getPayment('pay_unknown')).toBeNull();
    expect(await provider.findPaymentByReference('tip-unknown')).toBeNull();
  });

  it('a reference with special characters is encoded in the URL', async () => {
    const { baseUrl, received } = await startFakeProvider(answer(404, {}));

    await providerAt(baseUrl).findPaymentByReference('a&b=c');
    expect(received[0].url).toBe('/v1/payments?reference=a%26b%3Dc');
  });
});
