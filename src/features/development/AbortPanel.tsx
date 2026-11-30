import { useState } from 'react';
import { abortSession, type Destination } from '../../application/session';
import { useAction } from '../../components/useAction';
import { JUG_NUMBER } from '../../domain/process';
import type { ActiveSession } from './useActiveSession';

export function AbortPanel({ active, onDone }: { active: ActiveSession; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const [choices, setChoices] = useState<Record<string, Destination['type']>>({});
  const { run, error, busy } = useAction();
  const complete = reason.trim() !== '' && active.pending.every((p) => choices[p.usage.id]);

  const confirm = async () => {
    const destinations = Object.fromEntries(active.pending.map(({ usage }) => {
      const type = choices[usage.id]!;
      const destination: Destination = type === 'return' ? { type, returnedMl: usage.withdrawnMl }
        : type === 'discardBatch' ? { type, reason } : { type };
      return [usage.id, destination];
    }));
    if (await run(() => abortSession(active.session.id, reason, destinations))) onDone();
  };

  return (
    <details className="abort">
      <summary>Abandonner la séance</summary>
      <div className="stack">
        <p>
          Le chrono s'arrête dans l'application, pas la chimie dans la cuve. La durée écoulée, les films comptés dans les
          bains et le numéro d'archive sont conservés.
        </p>
        <label className="field">
          <span>Motif (obligatoire)</span>
          <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        {active.pending.map(({ usage, batch, step }) => (
          <label key={usage.id} className="field">
            <span>{step.title} : destination du bain prélevé</span>
            <select value={choices[usage.id] ?? ''}
              onChange={(e) => setChoices({ ...choices, [usage.id]: e.target.value as Destination['type'] })}>
              <option value="" disabled>Choisir</option>
              {batch?.status === 'active' && <option value="return">Remis dans le bidon {JUG_NUMBER[step.role!]}</option>}
              <option value="discardFraction">Fraction éliminée</option>
              <option value="discardBatch">Tout le bidon écarté</option>
            </select>
          </label>
        ))}
        {error && <p className="notice danger" role="alert">{error}</p>}
        <button type="button" className="btn danger" disabled={!complete || busy} onClick={() => void confirm()}>
          Confirmer l'abandon
        </button>
      </div>
    </details>
  );
}
