import { useState } from 'react';
import { createBatch } from '../../application/batches';
import { useAction } from '../../components/useAction';
import { localDate } from '../../domain/batches';
import { dilute, formatMl, formatDilution } from '../../domain/dilution';
import type { Chemical } from '../../domain/types';
import { ClearingHelp } from './ClearingHelp';

const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));

/** Nouveau mélange, ou bidon déjà préparé (avec les films qui y sont déjà passés). */
export function BatchForm({ chemical, onSaved }: { chemical: Chemical; onSaved?: () => void }) {
  const today = localDate(new Date());
  const [preparedAt, setPreparedAt] = useState(today);
  const [initial, setInitial] = useState('1000');
  const [available, setAvailable] = useState('1000');
  const [films, setFilms] = useState('0');
  const [clearing, setClearing] = useState('');
  const { run, error, busy } = useAction();
  const dose = num(initial) > 0 ? dilute(num(initial), chemical.dilutionParts) : null;

  const save = async () => {
    const ok = await run(() => createBatch({
      chemicalId: chemical.id, preparedAt,
      initialVolumeMl: num(initial), availableVolumeMl: num(available), initialFilmCount: num(films),
      ...(num(clearing) > 0 ? { freshClearingSec: num(clearing) } : {}),
    }));
    if (ok) onSaved?.();
  };

  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {dose && <p>Mélange {formatDilution(chemical.dilutionParts)} : {formatMl(dose.concentrateMl)} concentré + {formatMl(dose.waterMl)} eau.</p>}
      <label className="field"><span>Date de préparation</span>
        <input type="date" max={today} value={preparedAt} onChange={(e) => setPreparedAt(e.target.value)} />
      </label>
      <label className="field"><span>Volume préparé (ml)</span>
        <input type="text" inputMode="decimal" value={initial} onChange={(e) => setInitial(e.target.value)} />
      </label>
      <label className="field"><span>Volume dans le bidon aujourd'hui (ml)</span>
        <input type="text" inputMode="decimal" value={available} onChange={(e) => setAvailable(e.target.value)} />
      </label>
      <label className="field"><span>Films déjà passés dans ce bain</span>
        <input type="text" inputMode="numeric" value={films} onChange={(e) => setFilms(e.target.value)} />
      </label>
      {chemical.role === 'fixer' && (
        <label className="field"><span>Clarification sur bain neuf, en secondes (si mesurée)</span>
          <input type="text" inputMode="numeric" value={clearing} onChange={(e) => setClearing(e.target.value)} />
        </label>
      )}
      {chemical.role === 'fixer' && <ClearingHelp chemical={chemical} />}
      {error && <p className="notice danger" role="alert">{error}</p>}
      <button type="submit" className="btn" disabled={busy}>Enregistrer le bidon</button>
    </form>
  );
}
