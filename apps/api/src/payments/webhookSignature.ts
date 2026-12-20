import { createHmac, timingSafeEqual } from 'node:crypto';

const MAX_AGE_SECONDS = 300;

export function verifySignature(rawBody: Buffer, header: string, secret: string, nowMs: number): boolean {
  const parts = new Map(header.split(',').map((part) => part.split('=') as [string, string]));
  const timestamp = Number(parts.get('t'));
  const receivedHex = parts.get('v1');
  if (!receivedHex || !Number.isInteger(timestamp)) return false;
  if (Math.abs(nowMs / 1000 - timestamp) > MAX_AGE_SECONDS) return false;

  const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest();
  const received = Buffer.from(receivedHex, 'hex');
  return received.length === expected.length && timingSafeEqual(received, expected);
}
