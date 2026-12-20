import type { FailureReason, Simulate } from '../../shared/types';

export type Decision = {
  status: 'succeeded' | 'failed';
  failureReason: FailureReason | null;
};

export function decide(simulate: Simulate | undefined, failureRate: number, random: number): Decision {
  if (simulate === 'succeed') return { status: 'succeeded', failureReason: null };
  if (simulate === 'fail') return { status: 'failed', failureReason: 'card_declined' };

  if (random < failureRate) return { status: 'failed', failureReason: 'card_declined' };
  return { status: 'succeeded', failureReason: null };
}
