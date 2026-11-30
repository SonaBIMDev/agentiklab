import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router';
import { ROLE_LABEL } from '../../domain/labels';
import { db } from '../../infrastructure/db';
import { BatchPanel } from './BatchPanel';

const ORDER = { developer: 0, stop: 1, fixer: 2, wetting: 3 };

export function Chemistry() {
  const chemicals = useLiveQuery(() => db.chemicals.toArray());
  const batches = useLiveQuery(() => db.batches.toArray());
  if (!chemicals || !batches) return <p>Chargement…</p>;
  return (
    <>
      <h1>Chimie</h1>
      <Link to="/calculateur" className="btn">Calculateur de dilution</Link>
      <ul className="list">
        {[...chemicals].sort((a, b) => ORDER[a.role] - ORDER[b.role]).map((c) => (
          <li key={c.id} className="card">
            <strong>{c.brand} {c.name}</strong>
            <span className="muted">{ROLE_LABEL[c.role]} · 1+{c.dilutionParts}</span>
            <span className={`badge ${c.reuse === 'singleUse' ? 'lost' : 'reusable'}`}>
              {c.reuse === 'singleUse' ? 'Bain perdu' : 'Réutilisable sous réserve de contrôle'}
            </span>
            {c.notes && <span>{c.notes}</span>}
            {c.source && <a href={c.source.url} target="_blank" rel="noreferrer">[{c.source.code}] {c.source.label}</a>}
            {c.reuse === 'reusable' && <BatchPanel chemical={c} batches={batches.filter((b) => b.chemicalId === c.id)} />}
          </li>
        ))}
      </ul>
      <p className="muted">Collecter la chimie usagée séparément, notamment le fixateur chargé en argent.</p>
    </>
  );
}
