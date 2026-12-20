import { z } from 'zod';
import type { FinalStatus } from '../../features/tips/tips.domain';
import type { ParsedWebhook } from '../paymentProvider';
import { verifySignature } from '../webhookSignature';

const STATUS_BY_TYPE: Record<string, FinalStatus> = {
  'payment.succeeded': 'succeeded',
  'payment.failed': 'failed',
};

const envelopeSchema = z.object({
  id: z.string().min(1).max(255),
  type: z.string().min(1),
  created: z.number().int(),
  data: z.unknown(),
});

const paymentDataSchema = z.object({
  paymentId: z.string().min(1),
  reference: z.string().min(1),
  amountCents: z.number().int(),
  currency: z.string(),
  failureReason: z.string().nullish(),
});

export function parseMockProviderWebhook(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secret: string,
  nowMs: number,
): ParsedWebhook {
  if (!signatureHeader || !verifySignature(rawBody, signatureHeader, secret, nowMs)) {
    return { kind: 'invalid_signature' };
  }

  const envelope = envelopeSchema.safeParse(parseJson(rawBody));
  if (!envelope.success) return { kind: 'invalid_body' };
  const { id: eventId, type } = envelope.data;
  // in case of a type like "toString": it must not match a method inherited from Object
  if (!Object.hasOwn(STATUS_BY_TYPE, type)) return { kind: 'ignored', eventId, type };

  const data = paymentDataSchema.safeParse(envelope.data.data);
  if (!data.success) return { kind: 'invalid_body' };
  return {
    kind: 'payment',
    event: {
      eventId,
      type,
      to: STATUS_BY_TYPE[type],
      ...data.data,
      failureReason: data.data.failureReason ?? null,
    },
  };
}

function parseJson(rawBody: Buffer): unknown {
  try {
    return JSON.parse(rawBody.toString('utf8'));
  } catch {
    return undefined;
  }
}
