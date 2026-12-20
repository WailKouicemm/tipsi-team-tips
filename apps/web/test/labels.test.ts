import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError } from '../src/shared/api';
import { errorLabel, failureLabel, STATUS_LABELS, timelineSteps } from '../src/shared/labels';

const TECHNICAL_WORDS = /webhook|provider|prestataire|token|idempot|_|[A-Z]{3,}/;

describe('business labels: the UI never shows a technical trace', () => {
  it('statuses in French', () => {
    expect(STATUS_LABELS).toEqual({ pending: 'En attente', succeeded: 'Confirmé', failed: 'Refusé' });
  });

  it('a declined card, or any other failure, in plain words', () => {
    expect(failureLabel('card_declined')).toBe('Paiement refusé par la banque');
    for (const reason of [
      'provider_unavailable',
      'provider_rejected',
      'provider_lost',
      'not_submitted',
      'new_code',
    ]) {
      expect(failureLabel(reason)).toBe('Le paiement n’a pas abouti');
    }
  });

  it('every API error becomes a French sentence, never the code or the English message', () => {
    for (const code of [
      'VALIDATION_ERROR',
      'INVALID_CREDENTIALS',
      'UNAUTHORIZED',
      'RATE_LIMITED',
      'SOMETHING_NEW',
    ]) {
      const label = errorLabel(new ApiError(400, code, 'English message for developers'));
      expect(label).not.toMatch(TECHNICAL_WORDS);
      expect(label).not.toContain('English');
    }
    expect(errorLabel(new NetworkError())).toBe('Connexion perdue. Vérifiez votre réseau, puis réessayez.');
  });

  it('the timeline keeps only business steps', () => {
    const events = [
      { type: 'created', data: { amountCents: 500 }, createdAt: '2026-12-20T13:03:00.000Z' },
      { type: 'provider_requested', data: {}, createdAt: '2026-12-20T13:03:00.000Z' },
      { type: 'provider_responded', data: { paymentId: 'pay_1' }, createdAt: '2026-12-20T13:03:01.000Z' },
      { type: 'webhook_received', data: {}, createdAt: '2026-12-20T13:03:04.000Z' },
      { type: 'status_changed', data: { to: 'succeeded' }, createdAt: '2026-12-20T13:03:04.000Z' },
      { type: 'webhook_duplicate_ignored', data: {}, createdAt: '2026-12-20T13:03:07.000Z' },
    ];

    const steps = timelineSteps(events, 'Europe/Paris');

    expect(steps).toEqual([
      { label: 'Pourboire reçu', time: '14:03' },
      { label: 'Paiement lancé', time: '14:03' },
      { label: 'Paiement confirmé', time: '14:03' },
    ]);
  });

  it('a payment confirmed later by the check, or refused, or slow to answer', () => {
    const steps = timelineSteps(
      [
        { type: 'provider_timeout', data: {}, createdAt: '2026-12-20T13:03:03.000Z' },
        { type: 'reconciled', data: { to: 'failed' }, createdAt: '2026-12-20T13:05:00.000Z' },
      ],
      'Europe/Paris',
    );

    expect(steps.map((step) => step.label)).toEqual(['Confirmation en attente', 'Paiement refusé']);
  });
});
