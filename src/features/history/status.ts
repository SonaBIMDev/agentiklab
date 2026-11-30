import type { SessionStatus } from '../../domain/types';

export const SESSION_LABEL: Record<SessionStatus, string> = {
  draft: 'Brouillon', inProgress: 'En cours', drying: 'Séchage', completed: 'Terminé', aborted: 'Abandonné',
};
