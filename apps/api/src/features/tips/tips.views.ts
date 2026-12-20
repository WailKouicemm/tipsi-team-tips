import type { Tip } from './tips.repository';

export type TipPublic = {
  tipId: string;
  status: Tip['status'];
  amountCents: number;
  currency: string;
  failureReason: string | null;
};

export function toTipPublic(tip: Tip): TipPublic {
  return {
    tipId: tip.id,
    status: tip.status,
    amountCents: tip.amountCents,
    currency: tip.currency,
    failureReason: tip.failureReason,
  };
}

export function toTipDetails(tip: Tip) {
  return {
    id: tip.id,
    amountCents: tip.amountCents,
    currency: tip.currency,
    status: tip.status,
    failureReason: tip.failureReason,
    providerPaymentId: tip.providerPaymentId,
    createdAt: tip.createdAt,
    updatedAt: tip.updatedAt,
  };
}
