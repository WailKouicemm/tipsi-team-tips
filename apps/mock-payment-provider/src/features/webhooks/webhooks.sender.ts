import { setTimeout as sleep } from 'node:timers/promises';
import type { Logger } from '../../shared/logger';
import { signPayload } from './webhookSignature';
import type { WebhookEvent } from '../../shared/types';

export const WEBHOOK_TIMEOUT_MS = 5000;
export const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 16000];

export type DeliveryOptions = {
  url: string;
  secret: string;
  timeoutMs: number;
  retryDelaysMs: number[];
  logger: Logger;
};

export async function deliverWebhook(event: WebhookEvent, options: DeliveryOptions): Promise<boolean> {
  const log = options.logger.child({
    eventId: event.id,
    paymentId: event.data.paymentId,
    reference: event.data.reference,
  });
  // serialized once: every attempt sends the same bytes and the same event id
  const rawBody = JSON.stringify(event);
  const maxAttempts = options.retryDelaysMs.length + 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const signature = signPayload(rawBody, options.secret, Date.now());
    const result = await postOnce(options.url, rawBody, signature, options.timeoutMs);

    if (result.ok) {
      log.info({ event: 'webhook.sent', attempt, status: result.status }, 'Webhook delivered');
      return true;
    }
    log.warn(
      { event: 'webhook.failed_attempt', attempt, status: result.status, error: result.error },
      'Webhook delivery failed',
    );

    if (attempt < maxAttempts) {
      const delayMs = options.retryDelaysMs[attempt - 1];
      log.info({ event: 'webhook.retry_scheduled', nextAttempt: attempt + 1, delayMs }, 'Retry scheduled');
      await sleep(delayMs);
    }
  }

  log.error(
    { event: 'webhook.abandoned', attempts: maxAttempts },
    'Webhook abandoned: the API reconciliation will take over',
  );
  return false;
}

type AttemptResult = { ok: boolean; status?: number; error?: string };

async function postOnce(
  url: string,
  rawBody: string,
  signature: string,
  timeoutMs: number,
): Promise<AttemptResult> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Webhook-Signature': signature },
      body: rawBody,
      signal: AbortSignal.timeout(timeoutMs),
    });
    await response.text();
    return { ok: response.ok, status: response.status };
  } catch (err) {
    return { ok: false, error: describeError(err) };
  }
}

function describeError(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  return err.cause instanceof Error ? err.cause.message : err.message;
}
