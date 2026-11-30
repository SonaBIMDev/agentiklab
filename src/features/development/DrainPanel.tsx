import { useState } from 'react';
import type { Destination } from '../../application/session';
import { ActionButton } from '../../components/ActionButton';
import { formatMl } from '../../domain/dilution';
import { JUG_NUMBER } from '../../domain/process';
import type { ActiveSession } from './useActiveSession';

/** Destination réellement choisie pour un bain réutilisable (§6.2). */
export function DrainPanel({ pending, armKey, busy, onChoose }: {
  pending: ActiveSession['pending'][number];
  armKey: string;
  busy: boolean;
  onChoose: (destination: Destination) => void;
}) {
  const { usage, batch, step } = pending;
  const jug = JUG_NUMBER[step.role!];
  const [volume, setVolume] = useState(String(usage.withdrawnMl));
  const [lost, setLost] = useState(false);
  const [reason, setReason] = useState('');
  const canReturn = batch?.status === 'active';
  const returned = Number(volume.replace(',', '.'));
  const valid = volume.trim() !== '' && returned >= 0 && returned <= usage.withdrawnMl;

  return (
    <div className="stack">
      <p><strong>Où va le bain {step.title === 'Fixation' ? 'de fixation' : "d'arrêt"} ?</strong></p>
      {canReturn ? (
        <>
          <ActionButton armKey={armKey} className="btn primary huge" disabled={busy || !valid}
            onClick={() => onChoose({ type: 'return', returnedMl: returned })}>
            Remis dans le bidon {jug} ({valid ? formatMl(returned) : '—'})
          </ActionButton>
          <details>
            <summary>Volume reversé différent</summary>
            <label className="field">
              <span>Volume reversé (ml), au plus {usage.withdrawnMl}</span>
              <input type="text" inputMode="decimal" value={volume} onChange={(e) => setVolume(e.target.value)} />
            </label>
          </details>
        </>
      ) : (
        <p className="notice warn">Ce bidon est écarté : le bain ne peut pas y être reversé.</p>
      )}
      <ActionButton armKey={armKey} className="btn" aria-expanded={lost} onClick={() => setLost(!lost)}>
        Non récupéré / à éliminer
      </ActionButton>
      {lost && (
        <div className="card">
          <ActionButton armKey={armKey} className="btn" disabled={busy} onClick={() => onChoose({ type: 'discardFraction' })}>
            Éliminer cette fraction seulement
          </ActionButton>
          <label className="field">
            <span>Motif pour écarter tout le bidon (virage, contrôle défavorable, contamination)</span>
            <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <ActionButton armKey={armKey} className="btn danger" disabled={busy || !reason.trim()}
            onClick={() => onChoose({ type: 'discardBatch', reason })}>
            Écarter tout le bidon {jug}
          </ActionButton>
        </div>
      )}
    </div>
  );
}
