import { z } from 'zod';

export const dashboardQuery = z.object({ date: z.iso.date().optional() });
