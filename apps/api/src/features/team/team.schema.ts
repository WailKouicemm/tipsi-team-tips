import { z } from 'zod';

export const newMemberBody = z.object({ displayName: z.string().trim().min(1).max(50) });

export const memberPatchBody = z.object({ active: z.boolean() });

export const shiftParams = z.object({ date: z.iso.date() });

export const shiftBody = z.object({ memberIds: z.array(z.string()).max(200) });
