import { randomBytes } from 'node:crypto';

export function newId(prefix: 'pay' | 'evt' | 'tok'): string {
  return `${prefix}_${randomBytes(8).toString('hex')}`;
}
