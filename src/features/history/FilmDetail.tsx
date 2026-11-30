import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { confirmDry, type FilmInfo, updateFilmInfo } from '../../application/session';
import { FilmInfoFields } from '../../components/FilmInfoFields';
import { useAction } from '../../components/useAction';
import { formatMl } from '../../domain/dilution';
import { RENDER_LABEL, SOURCE_TYPE_LABEL } from '../../domain/labels';
import { formatDuration } from '../../domain/time';
import type { ChemicalUsage, FilmRun, StepRun } from '../../domain/types';
import { db } from '../../infrastructure/db';
import { frDate } from '../chemistry/BatchPanel';
import { SESSION_LABEL } from './status';

const DESTINATION: Record<ChemicalUsage['destination'], string> = {
  pending: 'destination à renseigner', returned: 'remis dans le bidon', partiallyDiscarded: 'fraction éliminée',
  batchDiscarded: 'lot entier écarté',
};

function describeEvents(run: StepRun): string[] {
  return run.events.flatMap((e) => {
    if (e.type === 'agitationMissed') return [`agitation manquée à ${formatDuration(e.atSec!)}`];
    if (e.type === 'agitationConfirmed') return [];
    return [e.note ?? e.type];
  });
}

export function FilmDetail() {
  const { filmRunId = '' } = useParams();
  const [params] = useSearchParams();
  const data = useLiveQuery(async () => {
    const film = await db.filmRuns.get(filmRunId);
    const session = film && (await db.sessions.get(film.sessionId));
    if (!film || !session) return null;
    return {
      film, session,
      runs: await db.stepRuns.where('sessionId').equals(session.id).toArray(),
      usages: await db.batchUsages.where('sessionId').equals(session.id).toArray(),
    };
  }, [filmRunId]);
  const { run, error, busy } = useAction();
  const [copied, setCopied] = useState<string | null>(null);

  if (data === undefined) return <p>Chargement…</p>;
  if (!data) return <p>Film introuvable. <Link to="/historique">Retour à l'historique</Link></p>;
  const { film, session, runs, usages } = data;
  const recipe = session.recipeSnapshot;
  const develop = runs.find((r) => r.stepId === 'develop');
  const product = session.steps.find((s) => s.id === 'develop')?.product;
  const actual = develop?.actualDurationSec !== undefined ? formatDuration(develop.actualDurationSec) : 'non renseigné';
  const temperature = session.measuredTempC !== undefined
    ? `${session.measuredTempC.toLocaleString('fr-FR')} °C` : 'non renseigné';
  const capture = film.captureDate
    ? `${frDate(film.captureDate)}${film.captureDateEnd ? ` au ${frDate(film.captureDateEnd)}` : ''}` : '';
  const label: [string, string][] = [
    ['Film', `${film.filmSnapshot.brand} ${film.filmSnapshot.name} | ${film.format} | ISO ${film.filmSnapshot.nominalIso}${film.ei !== film.filmSnapshot.nominalIso ? ` | EI ${film.ei}` : ''}`],
    ['Prise de vue', capture],
    ['Développement', session.developedAt ? frDate(session.developedAt) : 'non renseigné'],
    ['Révélateur', product ?? 'non renseigné'],
    ['Temp. / durée réelle', `${temperature} | ${actual}`],
    ['Description', film.description ?? ''],
  ];

  const copy = () => navigator.clipboard.writeText(film.archiveCode)
    .then(() => setCopied('Numéro copié.'), () => setCopied('Copie impossible : recopier le numéro.'));

  return (
    <>
      <p><Link to="/historique">‹ Historique</Link></p>
      <h1>{params.has('archivage') ? 'Archivage et étiquette' : 'Fiche du film'}</h1>

      <section className="card hero">
        <span className="code">{film.archiveCode}</span>
        <span className="badge">{SESSION_LABEL[session.status]}</span>
        <button type="button" className="btn" onClick={() => void copy()}>Copier le numéro</button>
        {copied && <p role="status">{copied}</p>}
      </section>

      {session.status === 'drying' && (
        <>
          <p className="notice">Séchage indicatif 2 à 4 h. Vous pouvez fermer l'application et confirmer plus tard.</p>
          <button type="button" className="btn primary huge" disabled={busy}
            onClick={() => void run(() => confirmDry(session.id))}>
            Confirmer : film sec
          </button>
        </>
      )}
      {session.status === 'completed' && <p className="muted">Découper le film sec et le ranger dans sa pochette.</p>}
      {session.status === 'aborted' && <p className="notice danger">Séance abandonnée : {session.abortReason}</p>}
      {error && <p className="notice danger" role="alert">{error}</p>}

      <section className="card">
        <h2>À recopier sur l'étiquette</h2>
        <dl className="facts">
          {label.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || '—'}</dd></div>)}
        </dl>
        <p className="muted">
          L'impression arrive au prochain lot. Remplir à la main le modèle Word ; ne rien coller sur les négatifs.
        </p>
      </section>

      <InfoForm key={film.id} film={film} />

      <section className="card">
        <h2>Paramètres enregistrés</h2>
        <dl className="facts">
          <div><dt>Recette</dt><dd>{SOURCE_TYPE_LABEL[recipe.sourceType]}{recipe.source ? ` [${recipe.source.code}]` : ''}, version {recipe.version}</dd></div>
          <div><dt>Référence</dt><dd>{formatDuration(session.baseSeconds)}</dd></div>
          <div><dt>Correction</dt><dd>{session.adjustmentPercent > 0 ? '+' : ''}{session.adjustmentPercent.toLocaleString('fr-FR')} % ({RENDER_LABEL[session.expectedRender]})</dd></div>
          <div><dt>Cible</dt><dd>{formatDuration(session.targetSeconds)}</dd></div>
          <div><dt>Réel</dt><dd>{actual}</dd></div>
          <div><dt>Température mesurée</dt><dd>{temperature}</dd></div>
          <div><dt>Pré-mouillage</dt><dd>{session.prewash ? 'oui' : 'non'}</dd></div>
        </dl>
      </section>

      <section className="card">
        <h2>Déroulé</h2>
        <ol className="plan">
          {session.steps.map((s) => {
            const r = runs.find((x) => x.stepId === s.id);
            const usage = usages.find((u) => u.stepId === s.id);
            return (
              <li key={s.id}>
                <strong>{s.title}</strong> · {!r ? 'non réalisé' : r.status === 'interrupted' ? 'interrompu' : r.status === 'done' ? 'fait' : 'en cours'}
                {r?.actualDurationSec !== undefined && ` · ${formatDuration(r.actualDurationSec)} / ${formatDuration(r.plannedSec!)}`}
                {usage && <div>Bain : {formatMl(usage.withdrawnMl)} prélevés, {formatMl(usage.returnedMl)} rendus, {DESTINATION[usage.destination]}{usage.reason ? ` (${usage.reason})` : ''}</div>}
                {r && describeEvents(r).length > 0 && <div className="error">{describeEvents(r).join(' ; ')}</div>}
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}

function InfoForm({ film }: { film: FilmRun }) {
  const [info, setInfo] = useState<FilmInfo>({
    description: film.description, captureDate: film.captureDate, captureDateEnd: film.captureDateEnd, camera: film.camera,
  });
  const [saved, setSaved] = useState(false);
  const { run, error, busy } = useAction();
  return (
    <details className="card">
      <summary>Modifier description, dates et appareil</summary>
      <form className="stack" onSubmit={(e) => {
        e.preventDefault();
        void run(() => updateFilmInfo(film.id, info)).then(setSaved);
      }}>
        <FilmInfoFields value={info} onChange={(v) => { setInfo(v); setSaved(false); }} />
        <button type="submit" className="btn" disabled={busy}>Enregistrer</button>
        {saved && <p role="status">Enregistré.</p>}
        {error && <p className="notice danger" role="alert">{error}</p>}
      </form>
    </details>
  );
}
