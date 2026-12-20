import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import type { WebhookEvent } from '../src/shared/types';
import { deliverWebhook } from '../src/features/webhooks/webhooks.sender';
import { silentLogger } from './helpers';

const SECRET = 'whsec_test';
const SHORT_DELAYS = [5, 5, 5, 5, 5];

const event: WebhookEvent = {
  id: 'evt_0123456789abcdef',
  type: 'payment.succeeded',
  created: 1766152800,
  data: {
    paymentId: 'pay_0123456789abcdef',
    reference: 'tip-1',
    amountCents: 500,
    currency: 'EUR',
    failureReason: null,
  },
};

type Received = { signature: string; body: string };

let server: Server | undefined;

afterEach(() => {
  server?.closeAllConnections();
  server?.close();
  server = undefined;
});

async function startReceiver(respond: (attempt: number, res: ServerResponse) => void) {
  const received: Received[] = [];
  server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    received.push({ signature: String(req.headers['webhook-signature']), body });
    respond(received.length, res);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/api/webhooks/payment-provider`, received };
}

function isValidSignature({ signature, body }: Received): boolean {
  const [tPart, v1Part] = signature.split(',');
  const t = tPart.replace('t=', '');
  const expected = createHmac('sha256', SECRET).update(`${t}.${body}`).digest('hex');
  return v1Part === `v1=${expected}`;
}

describe('deliverWebhook', () => {
  it('retries after a 500 and finally delivers: same body, same id, every send signed', async () => {
    const receiver = await startReceiver((attempt, res) => {
      res.statusCode = attempt === 1 ? 500 : 200;
      res.end();
    });

    const delivered = await deliverWebhook(event, {
      url: receiver.url,
      secret: SECRET,
      timeoutMs: 1000,
      retryDelaysMs: SHORT_DELAYS,
      logger: silentLogger,
    });

    expect(delivered).toBe(true);
    expect(receiver.received).toHaveLength(2);
    expect(receiver.received[0].body).toBe(JSON.stringify(event));
    expect(receiver.received[1].body).toBe(receiver.received[0].body);
    expect(JSON.parse(receiver.received[1].body).id).toBe(event.id);
    expect(receiver.received.every(isValidSignature)).toBe(true);
  });

  it('gives up after 1 attempt and 5 retries if the API always answers 500', async () => {
    const receiver = await startReceiver((_attempt, res) => {
      res.statusCode = 500;
      res.end();
    });

    const delivered = await deliverWebhook(event, {
      url: receiver.url,
      secret: SECRET,
      timeoutMs: 1000,
      retryDelaysMs: SHORT_DELAYS,
      logger: silentLogger,
    });

    expect(delivered).toBe(false);
    expect(receiver.received).toHaveLength(6);
  });

  it('aborts the call after the timeout if the API does not answer', async () => {
    const receiver = await startReceiver(() => {});

    const delivered = await deliverWebhook(event, {
      url: receiver.url,
      secret: SECRET,
      timeoutMs: 50,
      retryDelaysMs: [],
      logger: silentLogger,
    });

    expect(delivered).toBe(false);
    expect(receiver.received).toHaveLength(1);
  });
});
