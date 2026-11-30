import { useState } from 'react';
import { backupFileName, buildBackup, markBackup } from '../../application/backup';
import { useAction } from '../../components/useAction';
import type { FilmRun } from '../../domain/types';
import { downloadJson } from '../../infrastructure/download';

interface Props {
  film: FilmRun;
  /** Des bidons ont compté ce film. */
  usedBatches: boolean;
  onDelete: (undoBatches: boolean) => Promise<void>;
}

/** Suppression en deux temps : elle est définitive. */
export function DeleteFilm({ film, usedBatches, onDelete }: Props) {
  const [asking, setAsking] = useState(false);
  const [undoBatches, setUndoBatches] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const { run, error, busy } = useAction();

  if (!asking) {
    return (
      <button type="button" className="btn danger" onClick={() => setAsking(true)}>
        Supprimer ce film de l'historique
      </button>
    );
  }

  const backup = () => run(async () => {
    const now = new Date();
    const name = backupFileName('sauvegarde', now);
    downloadJson(name, await buildBackup('full', now));
    await markBackup(now);
    setSaved(name);
  });

  return (
    <section className="card" aria-label="Confirmer la suppression">
      <h2>Supprimer {film.archiveCode} ?</h2>
      <p>
        La fiche, l'évaluation et le déroulé seront effacés de cet appareil. <strong>C'est définitif.</strong> Le numéro
        ne sera pas réattribué : détruire ou rayer l'étiquette déjà imprimée.
      </p>
      <p className="muted">Une sauvegarde faite avant la suppression contient encore ce film : l'importer le ferait revenir.</p>
      {usedBatches && (
        <label className="check">
          <input type="checkbox" checked={undoBatches} onChange={(e) => setUndoBatches(e.target.checked)} />
          <span>
            Ce film n'est pas passé dans les bains (essai ou erreur) : le retirer aussi des compteurs des bidons et
            rétablir les volumes
          </span>
        </label>
      )}
      <button type="button" className="btn" disabled={busy} onClick={() => void backup()}>
        Télécharger d'abord une sauvegarde
      </button>
      {saved && <p role="status">Fichier créé : {saved}</p>}
      {error && <p className="notice danger" role="alert">{error}</p>}
      <button type="button" className="btn danger" disabled={busy}
        onClick={() => void run(() => onDelete(undoBatches))}>
        Supprimer définitivement
      </button>
      <button type="button" className="btn ghost" onClick={() => setAsking(false)}>Annuler</button>
    </section>
  );
}
