import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router';
import { bathChemical } from '../../domain/chemicals';
import { ROLE_LABEL } from '../../domain/labels';
import { JUG_NUMBER } from '../../domain/process';
import { db } from '../../infrastructure/db';
import { healthOf } from '../chemistry/BatchPanel';
import { FilmList } from '../history/FilmList';
import { useFilms } from '../history/useFilms';

export function Home() {
  const rows = useFilms();
  const settings = useLiveQuery(async () => (await db.settings.get('app')) ?? null);
  const lastBackupAt = settings?.lastBackupAt;
  const pending = settings === undefined ? 0
    : (rows ?? []).filter(({ session }) => !lastBackupAt || session.createdAt > lastBackupAt).length;
  const jugs = useLiveQuery(async () => {
    const all = await db.chemicals.toArray();
    const chemicals = (['stop', 'fixer'] as const).flatMap((role) => bathChemical(all, role) ?? []);
    const batches = await db.batches.where('status').anyOf('active', 'checkRequired').toArray();
    return chemicals.map((chemical) => {
        const mine = batches.filter((b) => b.chemicalId === chemical.id);
        return { chemical, batch: mine.find((b) => b.status === 'active') ?? mine[0] };
      });
  });

  return (
    <>
      <p className="tagline">Développer. Révéler. Archiver.</p>
      <Link to="/films" className="btn primary huge">Nouveau développement</Link>
      {pending > 0 && (
        <p className="notice warn">
          {lastBackupAt ? 'Films développés depuis la dernière sauvegarde' : 'Films jamais sauvegardés'} : {pending}.{' '}
          <Link to="/parametres#sauvegarde">Sauvegarder maintenant</Link>
        </p>
      )}
      <section className="card">
        <h2>État des bains</h2>
        {jugs?.map(({ chemical, batch }) => {
          const health = batch && healthOf(batch, chemical);
          const state = !health ? 'aucun bidon enregistré'
            : batch.status === 'checkRequired' ? 'lot importé à confirmer'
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
