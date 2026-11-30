import { useState } from 'react';
import { discardBatch, recordCheck } from '../../application/batches';
import { useAction } from '../../components/useAction';
import { batchHealth, type BatchHealth } from '../../domain/batches';
import { formatMl } from '../../domain/dilution';
import { FIX_SECONDS, JUG_NUMBER } from '../../domain/process';
import type { Chemical, ChemicalBatch } from '../../domain/types';
import { BatchForm } from './BatchForm';

export const frDate = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString('fr-FR');

export function healthOf(batch: ChemicalBatch, chemical: Chemical, neededMl = 500): BatchHealth {
  return batchHealth(batch, chemical.role, { now: new Date(), neededMl, films: 1, fixSeconds: FIX_SECONDS });
}

export function BatchSummary({ batch, health }: { batch: ChemicalBatch; health: BatchHealth }) {
  const clearing = [...batch.checks].reverse().find((c) => c.kind === 'clearing');
  return (
    <>
      <p>
        Préparé le {frDate(batch.preparedAt)} ({health.ageDays} j) · {formatMl(batch.availableVolumeMl)} ·{' '}
        {batch.filmCount}{health.capacityFilms ? ` / ${health.capacityFilms}` : ''} film{batch.filmCount > 1 ? 's' : ''}
      </p>
      {clearing && <p>Dernière clarification : {clearing.clearingSec} s ({frDate(clearing.at)})</p>}
      {health.blocking.map((m) => <p key={m} className="notice danger" role="alert">{m}</p>)}
      {health.warnings.map((m) => <p key={m} className="notice warn">{m}</p>)}
    </>
  );
}

export function BatchChecks({ batch, chemical }: { batch: ChemicalBatch; chemical: Chemical }) {
  const [seconds, setSeconds] = useState('');
  const { run, error, busy } = useAction();
  const at = () => new Date().toISOString();

  return (
    <div className="stack">
      {chemical.role === 'stop' ? (
        <div className="row">
          <button type="button" className="btn" disabled={busy}
            onClick={() => void run(() => recordCheck(batch.id, { at: at(), kind: 'color', ok: true }))}>
            Couleur jaune : efficace
          </button>
          <button type="button" className="btn danger" disabled={busy}
            onClick={() => void run(() => recordCheck(batch.id, { at: at(), kind: 'color', ok: false }))}>
            Virage vert ou bleu : épuisé
          </button>
        </div>
      ) : (
        <form className="stack" onSubmit={(e) => {
          e.preventDefault();
          void run(() => recordCheck(batch.id, { at: at(), kind: 'clearing', ok: true, clearingSec: Number(seconds) }))
            .then((ok) => { if (ok) setSeconds(''); });
        }}>
          <label className="field"><span>Test de clarification : temps mesuré (s)</span>
            <input type="text" inputMode="numeric" value={seconds}
              onChange={(e) => setSeconds(e.target.value.replace(/\D/g, ''))} />
          </label>
          <button type="submit" className="btn" disabled={busy || !(Number(seconds) > 0)}>Enregistrer le test</button>
        </form>
      )}
      {error && <p className="notice danger" role="alert">{error}</p>}
    </div>
  );
}

export function BatchPanel({ chemical, batches }: { chemical: Chemical; batches: ChemicalBatch[] }) {
  const batch = batches.find((b) => b.status === 'active');
  const former = batches.filter((b) => b.status !== 'active').sort((a, b) => b.preparedAt.localeCompare(a.preparedAt));
  const [adding, setAdding] = useState(false);
  const { run, busy } = useAction();

  return (
    <div className="stack">
      <h2>Bidon {JUG_NUMBER[chemical.role]}</h2>
      {batch ? (
        <>
          <BatchSummary batch={batch} health={healthOf(batch, chemical)} />
          <BatchChecks batch={batch} chemical={chemical} />
          <details>
            <summary>Écarter ce bidon</summary>
            <button type="button" className="btn danger" disabled={busy}
              onClick={() => void run(() => discardBatch(batch.id, 'Écarté depuis l’écran Chimie.'))}>
              Confirmer : écarter le lot
            </button>
          </details>
        </>
      ) : <p className="muted">Aucun bidon actif.</p>}
      <button type="button" className="btn" aria-expanded={adding} onClick={() => setAdding(!adding)}>
        {batch ? 'Remplacer par un autre bidon' : 'Enregistrer un bidon'}
      </button>
      {adding && <BatchForm chemical={chemical} onSaved={() => setAdding(false)} />}
      {former.length > 0 && (
        <details>
          <summary>Anciens lots ({former.length})</summary>
          <ul>
            {former.map((b) => (
              <li key={b.id}>{frDate(b.preparedAt)} · {b.filmCount} film(s) · {b.status === 'exhausted' ? 'épuisé' : 'écarté'}{b.notes ? ` · ${b.notes}` : ''}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
