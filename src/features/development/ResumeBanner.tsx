import { Link } from 'react-router';
import { formatDuration } from '../../domain/time';
import { type ActiveSession, useNow } from './useActiveSession';

export function ResumeBanner({ active }: { active: ActiveSession }) {
  const now = useNow(500);
  const { step, run } = active;
  if (!step) return null;
  const remaining = run?.status === 'running' ? Math.ceil((Date.parse(run.targetEndAt!) - now) / 1000) : null;
  const state = remaining === null ? (run?.status === 'awaitingDrain' ? 'vidange à terminer' : 'en attente')
    : remaining > 0 ? formatDuration(remaining) : 'VIDER MAINTENANT';
  return (
    <Link to="/developpement" className={`resume ${remaining !== null && remaining <= 0 ? 'alarm' : ''}`}>
      <span><strong>Séance en cours</strong> · {step.title} · {state}</span>
      <span>Reprendre ›</span>
    </Link>
  );
}
