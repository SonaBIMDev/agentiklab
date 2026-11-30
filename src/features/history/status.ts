import type { DevelopmentSession, SessionStatus } from '../../domain/types';

export const SESSION_LABEL: Record<SessionStatus, string> = {
  draft: 'Brouillon', inProgress: 'En cours', drying: 'Séchage', completed: 'Terminé', aborted: 'Abandonné',
};

export const sessionLabel = (s: DevelopmentSession) => (s.manual ? 'Saisi après coup' : SESSION_LABEL[s.status]);
