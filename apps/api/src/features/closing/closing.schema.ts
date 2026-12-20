import { z } from 'zod';

export const closingParams = z.object({ date: z.iso.date() });
