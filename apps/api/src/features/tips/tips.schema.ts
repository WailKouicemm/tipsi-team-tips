import { z } from 'zod';
import { MAX_AMOUNT_CENTS, MIN_AMOUNT_CENTS } from '../../shared/utils/money';

export const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

const AMOUNT_MESSAGE = 'Amount must be between €1 and €200.';

export const createTipBody = z.object({
  amountCents: z
    .number({ error: AMOUNT_MESSAGE })
    .int({ error: 'Amount must be a whole number of cents.' })
    .min(MIN_AMOUNT_CENTS, { error: AMOUNT_MESSAGE })
    .max(MAX_AMOUNT_CENTS, { error: AMOUNT_MESSAGE }),
  paymentMethod: z
    .string()
    .regex(/^tok_[A-Za-z0-9]{1,64}$/, { error: 'paymentMethod must be a card token (tok_…).' })
    .optional(),
});
