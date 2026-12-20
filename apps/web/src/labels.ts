import { ApiError, NetworkError } from './api';
import type { TipEvent, TipStatus } from './types';

export const STATUS_LABELS: Record<TipStatus, string> = {
  pending: 'En attente',
  succeeded: 'Confirmé',
  failed: 'Refusé',
};

export function failureLabel(reason: string | null): string {
  return reason === 'card_declined' ? 'Paiement refusé par la banque' : 'Le paiement n’a pas abouti';
}

const ERROR_LABELS: Record<string, string> = {
  VALIDATION_ERROR: 'Vérifiez les informations saisies.',
  INVALID_CREDENTIALS: 'Identifiant ou mot de passe incorrect.',
  UNAUTHORIZED: 'Votre session a expiré. Reconnectez-vous.',
  NOT_FOUND: 'Page introuvable.',
  RATE_LIMITED: 'Trop de tentatives. Patientez une minute, puis réessayez.',
  CARD_EXPIRED: 'Cette carte a expiré.',
  CARD_NOT_SUPPORTED: 'Cette carte n’est pas acceptée.',
};
const GENERIC_ERROR = 'Le service est momentanément indisponible. Réessayez dans un instant.';

export function errorLabel(error: unknown): string {
  if (error instanceof NetworkError) return 'Connexion perdue. Vérifiez votre réseau, puis réessayez.';
  if (error instanceof ApiError) return ERROR_LABELS[error.code] ?? GENERIC_ERROR;
  return GENERIC_ERROR;
}

export function formatTime(isoDate: string, timeZone: string): string {
  return new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short', timeZone }).format(new Date(isoDate));
}

export function formatDate(isoDay: string): string {
  return isoDay.split('-').reverse().join('/');
}

function stepLabel(event: TipEvent): string | null {
  switch (event.type) {
    case 'created':
      return 'Pourboire reçu';
    case 'provider_requested':
      return 'Paiement lancé';
    case 'provider_timeout':
    case 'provider_error':
      return 'Confirmation en attente';
    case 'status_changed':
    case 'reconciled':
      return event.data?.to === 'succeeded' ? 'Paiement confirmé' : 'Paiement refusé';
    default:
      return null;
  }
}

export function timelineSteps(events: TipEvent[], timeZone: string): { label: string; time: string }[] {
  return events.flatMap((event) => {
    const label = stepLabel(event);
    return label ? [{ label, time: formatTime(event.createdAt, timeZone) }] : [];
  });
}
