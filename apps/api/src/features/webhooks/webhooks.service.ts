import type { IncomingHttpHeaders } from 'node:http';
import type { AppDeps } from '../../shared/deps';
import { invalidSignature, validationError } from '../../shared/errors';
import { applyPaymentEvent } from './paymentEvents.service';

export type WebhookResult = { received: true; ignored?: true };

export async function handlePaymentWebhook(
  deps: AppDeps,
  rawBody: Buffer,
  headers: IncomingHttpHeaders,
): Promise<WebhookResult> {
  const { paymentProvider, clock, logger } = deps;
  const parsed = paymentProvider.parseWebhook(rawBody, headers, clock.now().getTime());

  if (parsed.kind === 'invalid_signature') {
    logger.warn({ event: 'webhook.invalid_signature' }, 'Invalid webhook signature');
    throw invalidSignature();
  }
  if (parsed.kind === 'invalid_body') {
    logger.warn({ event: 'webhook.invalid_body' }, 'Unreadable webhook body');
    throw validationError('Unreadable event.');
  }
  if (parsed.kind === 'ignored') {
    logger.info(
      { event: 'webhook.ignored', eventId: parsed.eventId, type: parsed.type },
      'Webhook type ignored',
    );
    return { received: true, ignored: true };
  }
  await deps.db.$transaction((tx) => applyPaymentEvent(tx, deps, parsed.event));
  return { received: true };
}
