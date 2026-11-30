import { useState } from 'react';
import { Link } from 'react-router';
import { dilute, formatMl } from '../../domain/dilution';

const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));

export function Calculator() {
  const [volume, setVolume] = useState('300');
  const [parts, setParts] = useState('25');
  const v = num(volume);
  const p = num(parts);
  const dose = v > 0 && p >= 0 && Number.isFinite(v + p) ? dilute(v, p) : null;

  return (
    <>
      <p><Link to="/chimie">‹ Chimie</Link></p>
      <h1>Calculateur de dilution</h1>
      <label className="field">
        <span>Volume final (ml)</span>
        <input type="text" inputMode="decimal" value={volume} onChange={(e) => setVolume(e.target.value)} />
      </label>
      <label className="field">
        <span>Dilution 1 + N</span>
        <input type="text" inputMode="decimal" value={parts} onChange={(e) => setParts(e.target.value)} />
      </label>
      <section className="card hero" aria-live="polite">
        {dose ? (
          <>
            <span>Concentré</span><span className="bigtime">{formatMl(dose.concentrateMl)}</span>
            <span>Eau : <strong>{formatMl(dose.waterMl)}</strong></span>
          </>
        ) : <span>Saisir un volume et une dilution valides.</span>}
      </section>
    </>
  );
}
