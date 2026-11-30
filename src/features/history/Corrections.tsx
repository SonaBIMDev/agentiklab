import { useState } from 'react';
import { correctMeasure } from '../../application/evaluation';
import { useAction } from '../../components/useAction';
import { formatDuration, toSeconds } from '../../domain/time';
import type { Correction, DevelopmentSession } from '../../domain/types';
import { frDate } from '../chemistry/BatchPanel';

const NAME: Record<Correction['field'], string> = { developSec: 'Durée de révélation', tempC: 'Température' };

const show = (field: Correction['field'], v?: number) =>
  v === undefined ? 'non renseigné' : field === 'developSec' ? formatDuration(v) : `${v.toLocaleString('fr-FR')} °C`;

export function Corrections({ session, developed }: { session: DevelopmentSession; developed: boolean }) {
  const [field, setField] = useState<Correction['field']>('tempC');
  const [min, setMin] = useState('');
  const [sec, setSec] = useState('');
  const [temp, setTemp] = useState('');
  const [reason, setReason] = useState('');
  const { run, error, busy } = useAction();
  const value = field === 'tempC' ? (temp.trim() === '' ? NaN : Number(temp.replace(',', '.'))) : (toSeconds(min, sec) ?? NaN);

  return (
    <details className="card">
      <summary>Corriger une mesure{session.corrections?.length ? ` (${session.corrections.length} correction(s))` : ''}</summary>
      <div className="stack">
        {session.corrections?.map((c) => (
          <p key={`${c.at}-${c.field}`}>
            {frDate(c.at)} · {NAME[c.field]} : {show(c.field, c.from)} → <strong>{show(c.field, c.to)}</strong> ({c.reason})
          </p>
        ))}
        <form className="stack" onSubmit={(e) => {
          e.preventDefault();
          void run(() => correctMeasure(session.id, field, value, reason)).then((ok) => {
            if (ok) { setMin(''); setSec(''); setTemp(''); setReason(''); }
          });
        }}>
          <label className="field">
            <span>Mesure</span>
            <select value={field} onChange={(e) => setField(e.target.value as Correction['field'])}>
              <option value="tempC">{NAME.tempC}</option>
              {developed && <option value="developSec">{NAME.developSec}</option>}
            </select>
          </label>
          {field === 'tempC' ? (
            <label className="field"><span>Nouvelle température (°C)</span>
              <input type="text" inputMode="decimal" value={temp} onChange={(e) => setTemp(e.target.value)} />
            </label>
          ) : (
            <div className="row">
              <label className="field"><span>Minutes</span>
                <input type="text" inputMode="numeric" maxLength={3} value={min} onChange={(e) => setMin(e.target.value)} />
              </label>
              <label className="field"><span>Secondes</span>
                <input type="text" inputMode="numeric" maxLength={2} value={sec} onChange={(e) => setSec(e.target.value)} />
              </label>
            </div>
          )}
          <label className="field"><span>Motif de la correction</span>
            <input type="text" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          {error && <p className="notice danger" role="alert">{error}</p>}
          <button type="submit" className="btn" disabled={busy || Number.isNaN(value) || !reason.trim()}>
            Enregistrer la correction
          </button>
          <p className="muted">La valeur d'origine reste conservée.</p>
        </form>
      </div>
    </details>
  );
}
