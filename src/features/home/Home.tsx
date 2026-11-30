import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router';
import { ROLE_LABEL } from '../../domain/labels';
import { JUG_NUMBER } from '../../domain/process';
import { db } from '../../infrastructure/db';
import { healthOf } from '../chemistry/BatchPanel';
import { FilmList } from '../history/FilmList';
import { useFilms } from '../history/useFilms';

export function Home() {
  const rows = useFilms();
  const jugs = useLiveQuery(async () => {
    const chemicals = await db.chemicals.filter((c) => c.reuse === 'reusable' && c.active).toArray();
    const batches = await db.batches.where('status').equals('active').toArray();
    return chemicals
      .sort((a, b) => JUG_NUMBER[a.role]! - JUG_NUMBER[b.role]!)
      .map((chemical) => ({ chemical, batch: batches.find((b) => b.chemicalId === chemical.id) }));
  });

  return (
    <>
      <p className="tagline">Développer. Révéler. Archiver.</p>
      <Link to="/films" className="btn primary huge">Nouveau développement</Link>
      <section className="card">
        <h2>État des bains</h2>
        {jugs?.map(({ chemical, batch }) => {
          const health = batch && healthOf(batch, chemical);
          const state = !health ? 'aucun bidon enregistré'
            : health.blocking.length ? 'à remplacer'
              : health.warnings.length ? 'à contrôler' : 'prêt, contrôle visuel avant usage';
          return (
            <p key={chemical.id}>
              <strong>Bidon {JUG_NUMBER[chemical.role]} · {ROLE_LABEL[chemical.role]}</strong> : {state}
              {batch ? ` (${batch.filmCount} film${batch.filmCount > 1 ? 's' : ''})` : ''}
            </p>
          );
        })}
        <Link to="/chimie">Gérer les bidons</Link>
      </section>
      <section className="stack">
        <h2>Derniers films</h2>
        {rows && rows.length > 0 ? <FilmList rows={rows.slice(0, 5)} /> : <p className="muted">Aucun film archivé.</p>}
      </section>
    </>
  );
}
