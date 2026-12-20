export type TipStatus = 'pending' | 'succeeded' | 'failed';

export type Restaurant = {
  slug: string;
  name: string;
  currency: 'EUR';
  presetAmountsCents: number[];
  minAmountCents: number;
  maxAmountCents: number;
  demoMode: boolean;
};

export type TipPublic = {
  tipId: string;
  status: TipStatus;
  amountCents: number;
  currency: 'EUR';
  failureReason: string | null;
};

export type Tip = {
  id: string;
  amountCents: number;
  currency: 'EUR';
  status: TipStatus;
  failureReason: string | null;
  createdAt: string;
};

export type StatusTotal = { count: number; amountCents: number };

export type DashboardMember = { id: string; displayName: string; active: boolean; present: boolean };

export type Share = { memberId: string; displayName: string; amountCents: number };

export type Dashboard = {
  restaurant: { slug: string; name: string; timezone: string };
  date: string;
  totals: Record<TipStatus, StatusTotal>;
  tips: Tip[];
  members: DashboardMember[];
  shares: Share[];
  unallocatedCents: number;
  closing: { closedAt: string; totalCents: number } | null;
  confirmedAfterClosingCents: number;
};

export type TipEvent = { type: string; data: Record<string, unknown> | null; createdAt: string };

export type Session = { token: string; expiresAt: string; restaurant: { slug: string; name: string } };
