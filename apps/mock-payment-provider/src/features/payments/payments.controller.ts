import type { Request, Response } from 'express';
import { z } from 'zod';
import type { Deps } from '../../shared/deps';
import { sendError } from '../../shared/errors';
import { newId } from '../../shared/ids';
import type { Payment } from '../../shared/types';
import { createPaymentBody } from './payments.schema';
import { decideAndNotify } from './payments.service';

export function createPayment(deps: Deps, req: Request, res: Response): void {
  const { store, logger } = deps;
  const idempotencyKey = req.get('Idempotency-Key');
  if (!idempotencyKey) {
    return sendError(res, 400, 'IDEMPOTENCY_KEY_REQUIRED', 'The Idempotency-Key header is required.');
  }
  const parsed = createPaymentBody.safeParse(req.body);
  if (!parsed.success) {
    return sendError(
      res,
      400,
      'VALIDATION_ERROR',
      'Invalid request.',
      z.flattenError(parsed.error).fieldErrors,
    );
  }

  // no await between this lookup and store.add: two requests with the same key cannot interleave
  const existing = store.findByIdempotencyKey(idempotencyKey);
  if (existing) {
    req.log.info(
      { event: 'payment.replayed', paymentId: existing.id, reference: existing.reference },
      'Payment replayed',
    );
    res.status(200).json(existing);
    return;
  }

  const { amountCents, currency, reference, paymentMethod } = parsed.data;
  let simulate = parsed.data.simulate;
  // in case of a card token: the test card decides the result, like a real card
  if (paymentMethod) {
    const card = deps.cardTokens.find(paymentMethod);
    if (!card) return sendError(res, 400, 'INVALID_PAYMENT_METHOD', 'Unknown card token.');
    simulate = card.outcome;
  }
  const payment: Payment = {
    id: newId('pay'),
    status: 'pending',
    amountCents,
    currency,
    reference,
    failureReason: null,
    createdAt: new Date().toISOString(),
  };
  store.add(payment, idempotencyKey);
  req.log.info(
    { event: 'payment.created', paymentId: payment.id, reference, amountCents, simulate },
    'Payment created',
  );

  decideAndNotify(payment, simulate, deps).catch((err: unknown) => {
    logger.error(
      { err, event: 'payment.processing_failed', paymentId: payment.id, reference },
      'Unexpected error',
    );
  });
  res.status(202).json(payment);
}

export function findPaymentByReference(deps: Deps, req: Request, res: Response): void {
  const reference = req.query.reference;
  if (typeof reference !== 'string' || reference === '') {
    return sendError(res, 400, 'VALIDATION_ERROR', 'The reference parameter is required.');
  }
  const payment = deps.store.findLatestByReference(reference);
  if (!payment) return sendError(res, 404, 'NOT_FOUND', 'No payment for this reference.');
  res.json(payment);
}

export function getPayment(deps: Deps, req: Request, res: Response): void {
  const payment = deps.store.findById(String(req.params.id));
  if (!payment) return sendError(res, 404, 'NOT_FOUND', 'Payment not found.');
  res.json(payment);
}

export function resendWebhook(deps: Deps, req: Request, res: Response): void {
  const payment = deps.store.findById(String(req.params.id));
  if (!payment) return sendError(res, 404, 'NOT_FOUND', 'Payment not found.');
  const event = deps.store.findLastEvent(payment.id);
  if (!event) {
    return sendError(res, 409, 'PAYMENT_PENDING', 'The payment is not decided yet: no webhook to resend.');
  }

  req.log.info(
    {
      event: 'webhook.resend_requested',
      paymentId: payment.id,
      reference: payment.reference,
      eventId: event.id,
    },
    'Webhook resend requested',
  );
  deps.sendWebhook(event).catch((err: unknown) => {
    deps.logger.error(
      { err, event: 'webhook.resend_failed', reference: payment.reference },
      'Unexpected error',
    );
  });
  res.status(202).json({ eventId: event.id });
}
