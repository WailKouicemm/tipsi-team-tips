import { z } from 'zod';

export const createPaymentBody = z.object({
  amountCents: z.number().int().positive(),
  currency: z.literal('EUR'),
  reference: z.string().min(1).max(200),
  simulate: z.enum(['succeed', 'fail', 'random']).optional(),
  paymentMethod: z.string().startsWith('tok_').optional(),
});
