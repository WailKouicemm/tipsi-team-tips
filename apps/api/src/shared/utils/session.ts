import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

const SESSION_DURATION_MS = 8 * 3_600_000;

const payloadSchema = z.object({ managerId: z.string(), restaurantId: z.string(), exp: z.number() });

export type ManagerSession = { managerId: string; restaurantId: string };

function sign(encodedPayload: string, secret: string): string {
  return createHmac('sha256', secret).update(encodedPayload).digest('base64url');
}

export function createSessionToken(
  session: ManagerSession,
  secret: string,
  now: Date,
): { token: string; expiresAt: Date } {
  const expiresAt = new Date(now.getTime() + SESSION_DURATION_MS);
  const payload = {
    managerId: session.managerId,
    restaurantId: session.restaurantId,
    exp: expiresAt.getTime(),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return { token: `${encodedPayload}.${sign(encodedPayload, secret)}`, expiresAt };
}

export function readSessionToken(token: string, secret: string, now: Date): ManagerSession | null {
  const [encodedPayload, signature, ...rest] = token.split('.');
  if (!encodedPayload || !signature || rest.length > 0) return null;

  const expected = Buffer.from(sign(encodedPayload, secret));
  const received = Buffer.from(signature);
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;

  const payload = payloadSchema.safeParse(
    parseJson(Buffer.from(encodedPayload, 'base64url').toString('utf8')),
  );
  if (!payload.success || payload.data.exp <= now.getTime()) return null;
  return { managerId: payload.data.managerId, restaurantId: payload.data.restaurantId };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
