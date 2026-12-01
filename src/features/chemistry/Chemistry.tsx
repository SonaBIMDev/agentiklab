import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router';
import { selectBathChemical } from '../../application/catalog';
import { useAction } from '../../components/useAction';
import { bathChemical, isJugRole } from '../../domain/chemicals';
import { ROLE_LABEL } from '../../domain/labels';
import { db } from '../../infrastructure/db';
import { SEED_IDS } from '../../seed/catalog';
import { BatchPanel } from './BatchPanel';
import { formatDilution } from '../../domain/dilution';

const ORDER = { developer: 0, stop: 1, fixer: 2, wetting: 3 };

export function Chemistry() {
  const chemicals = useLiveQuery(() => db.chemicals.toArray());
  const batches = useLiveQuery(() => db.batches.toArray());
  const { run, error, busy } = useAction();
  if (!chemicals || !batches) return <p>Chargement…</p>;
  // Un révélateur masqué (retiré du catalogue) reste en base pour l'historique, sans être affiché.
  const shown = chemicals.filter((c) => c.role !== 'developer' || c.active)
    .sort((a, b) => ORDER[a.role] - ORDER[b.role]);
  return (
    <>
      <h1>Chimie</h1>
      <div className="row">
        <Link to="/chimie/nouveau" className="btn">Ajouter un produit</Link>
        <Link to="/calculateur" className="btn">Calculateur de dilution</Link>
      </div>
      {error && <p className="notice danger" role="alert">{error}</p>}
      <ul className="list">
        {shown.map((c) => {
          const used = c.role !== 'developer' && bathChemical(chemicals, c.role)?.id === c.id;
          return (
            <li key={c.id} className="card">
              <strong>{c.brand} {c.name}</strong>
              <span className="muted">{ROLE_LABEL[c.role]} · {formatDilution(c.dilutionParts)}</span>
              <span className={`badge ${c.reuse === 'singleUse' ? 'lost' : 'reusable'}`}>
                {c.reuse === 'singleUse' ? 'Bain perdu' : 'Réutilisable sous réserve de contrôle'}
              </span>
              {c.notes && <span>{c.notes}</span>}
              {c.source && <a href={c.source.url} target="_blank" rel="noreferrer">[{c.source.code}] {c.source.label}</a>}
              {!SEED_IDS.has(c.id) && <Link to={`/chimie/${c.id}/modifier`}>Modifier ou supprimer</Link>}
              {used && <span className="badge">Utilisé pour les développements</span>}
              {c.role !== 'developer' && !used && (
                <button type="button" className="btn" disabled={busy}
                  onClick={() => void run(() => selectBathChemical(c.id))}>
                  Utiliser pour les développements
                </button>
              )}
              {isJugRole(c.role) && used && <BatchPanel chemical={c} batches={batches.filter((b) => b.chemicalId === c.id)} />}
            </li>
          );
        })}
      </ul>
      <p className="muted">Collecter la chimie usagée séparément, notamment le fixateur chargé en argent.</p>
    </>
  );
}
