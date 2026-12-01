import { useState } from 'react';
import { discardBatch, reconcileBatch, recordCheck } from '../../application/batches';
import { useAction } from '../../components/useAction';
import { batchHealth, type BatchHealth } from '../../domain/batches';
import { bathSecondsOf, hasColorIndicator } from '../../domain/chemicals';
import { formatMl } from '../../domain/dilution';
import { JUG_NUMBER } from '../../domain/process';
import type { Chemical, ChemicalBatch } from '../../domain/types';
import { BatchForm } from './BatchForm';
import { ClearingHelp } from './ClearingHelp';

export const frDate = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString('fr-FR');

export function healthOf(batch: ChemicalBatch, chemical: Chemical, neededMl = 500): BatchHealth {
  return batchHealth(batch, chemical, { now: new Date(), neededMl, films: 1, fixSeconds: bathSecondsOf(chemical) });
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
            {hasColorIndicator(chemical) ? 'Couleur jaune : efficace' : 'Contrôlé : efficace'}
          </button>
          <button type="button" className="btn danger" disabled={busy}
            onClick={() => void run(() => recordCheck(batch.id, { at: at(), kind: 'color', ok: false }))}>
            {hasColorIndicator(chemical) ? 'Virage vert ou bleu : épuisé' : 'Contrôlé : épuisé'}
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
          <ClearingHelp chemical={chemical} />
        </form>
      )}
      {error && <p className="notice danger" role="alert">{error}</p>}
    </div>
  );
}

export function BatchPanel({ chemical, batches }: { chemical: Chemical; batches: ChemicalBatch[] }) {
  const batch = batches.find((b) => b.status === 'active');
  const imported = batches.filter((b) => b.status === 'checkRequired');
  const former = batches.filter((b) => b.status !== 'active' && b.status !== 'checkRequired').sort((a, b) => b.preparedAt.localeCompare(a.preparedAt));
  const [adding, setAdding] = useState(false);
  const { run, busy } = useAction();

  return (
    <div className="stack">
      <h2>Bidon {JUG_NUMBER[chemical.role]}</h2>
      {imported.map((b) => <Reconcile key={b.id} batch={b} />)}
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

/** Lot venu d'un fichier : rien ne prouve que c'est le bidon présent sur l'étagère. */
function Reconcile({ batch }: { batch: ChemicalBatch }) {
  const [volume, setVolume] = useState(String(batch.availableVolumeMl));
  const { run, error, busy } = useAction();
  return (
    <form className="notice warn" onSubmit={(e) => {
      e.preventDefault();
      void run(() => reconcileBatch(batch.id, volume.trim() === '' ? NaN : Number(volume.replace(',', '.'))));
    }}>
      <strong>Lot importé à confirmer</strong>
      <p>Préparé le {frDate(batch.preparedAt)} · {batch.filmCount} film(s). Est-ce le bidon présent à l'atelier ?</p>
      <label className="field"><span>Volume dans le bidon aujourd'hui (ml)</span>
        <input type="text" inputMode="decimal" value={volume} onChange={(e) => setVolume(e.target.value)} />
      </label>
      <button type="submit" className="btn" disabled={busy}>Oui, c'est ce bidon</button>
      <button type="button" className="btn danger" disabled={busy}
        onClick={() => void run(() => discardBatch(batch.id, 'Lot importé non retrouvé à l’atelier.'))}>
        Non, l'écarter
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
