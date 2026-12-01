import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { deleteFilm } from '../../application/history';
import { confirmDry, type FilmInfo, updateFilmInfo } from '../../application/session';
import { FilmInfoFields } from '../../components/FilmInfoFields';
import { useAction } from '../../components/useAction';
import { formatMl, formatDilution } from '../../domain/dilution';
import { RENDER_LABEL, SOURCE_TYPE_LABEL } from '../../domain/labels';
import { developSeconds, temperatureC } from '../../domain/measures';
import { withDefaults } from '../../domain/settings';
import { formatDuration } from '../../domain/time';
import { isGuided, type ChemicalUsage, type FilmRun, type StepRun } from '../../domain/types';
import { db } from '../../infrastructure/db';
import { frDate } from '../chemistry/BatchPanel';
import { Corrections } from './Corrections';
import { DeleteFilm } from './DeleteFilm';
import { EvaluationSection } from './EvaluationSection';
import { LabelCard } from './LabelCard';
import { RecipeActions } from './RecipeActions';
import { sessionLabel } from './status';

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
  const navigate = useNavigate();
  const data = useLiveQuery(async () => {
    const film = await db.filmRuns.get(filmRunId);
    const session = film && (await db.sessions.get(film.sessionId));
    if (!film || !session) return null;
    return {
      film, session,
      runs: await db.stepRuns.where('sessionId').equals(session.id).toArray(),
      usages: await db.batchUsages.where('sessionId').equals(session.id).toArray(),
      evaluation: await db.evaluations.where('filmRunId').equals(film.id).first(),
    };
  }, [filmRunId]);
  const { run, error, busy } = useAction();
  const [copied, setCopied] = useState<string | null>(null);
  const settings = withDefaults(useLiveQuery(() => db.settings.get('app')));

  if (data === undefined) return <p>Chargement…</p>;
  if (!data) return <p>Film introuvable. <Link to="/historique">Retour à l'historique</Link></p>;
  const { film, session, runs, usages, evaluation } = data;
  const guided = isGuided(session) ? session : null;
  const recipe = guided?.recipeSnapshot;
  const develop = runs.find((r) => r.stepId === 'develop');
  const seconds = developSeconds(session, develop);
  const temp = temperatureC(session);
  const corrected = (field: 'developSec' | 'tempC') => (session.corrections?.some((c) => c.field === field) ? ' (corrigé)' : '');
  const actual = seconds === undefined ? 'non renseigné' : `${formatDuration(seconds)}${corrected('developSec')}`;
  const temperature = temp === undefined ? 'non renseigné' : `${temp.toLocaleString('fr-FR')} °C${corrected('tempC')}`;
  const finished = session.status !== 'inProgress';

  const copy = () => navigator.clipboard.writeText(film.archiveCode)
    .then(() => setCopied('Numéro copié.'), () => setCopied('Copie impossible : recopier le numéro.'));

  return (
    <>
      <p><Link to="/historique">‹ Historique</Link></p>
      <h1>{params.has('archivage') ? 'Archivage et étiquette' : 'Fiche du film'}</h1>

      <section className="card hero">
        <span className="code">{film.archiveCode}</span>
        <span className="muted">{film.filmSnapshot.brand} {film.filmSnapshot.name} · {film.format} · EI {film.ei}</span>
        <span className="badge">{sessionLabel(session)}</span>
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
      {session.status === 'completed' && guided && <p className="muted">Découper le film sec et le ranger dans sa pochette.</p>}
      {session.status === 'aborted' && <p className="notice danger">Séance abandonnée : {session.abortReason}</p>}
      {error && <p className="notice danger" role="alert">{error}</p>}

      <LabelCard film={film} session={session} develop={develop}
        widthMm={settings.labelWidthMm} heightMm={settings.labelHeightMm} />

      {guided && <InfoForm key={film.id} film={film} />}

      {finished && (
        <>
          <EvaluationSection key={`evaluation-${film.id}`} film={film} session={session} evaluation={evaluation} actual={seconds} />
          {guided && <RecipeActions film={film} session={guided} />}
        </>
      )}

      {session.manual && (
        <section className="card">
          <h2>Développement déclaré</h2>
          <dl className="facts">
            <div><dt>Date</dt><dd>{session.developedAt ? frDate(session.developedAt) : 'non renseigné'}</dd></div>
            <div><dt>Révélateur</dt><dd>{session.steps.find((s) => s.id === 'develop')?.product ?? 'non renseigné'}</dd></div>
            <div><dt>Durée</dt><dd>{actual}</dd></div>
            <div><dt>Température</dt><dd>{temperature}</dd></div>
            {film.description && <div><dt>Description</dt><dd>{film.description}</dd></div>}
            {film.camera && <div><dt>Appareil</dt><dd>{film.camera}</dd></div>}
            {film.location && <div><dt>Rangement</dt><dd>{film.location}</dd></div>}
          </dl>
          <Link className="btn" to={`/historique/${film.id}/modifier`}>Modifier la saisie</Link>
        </section>
      )}

      {guided && recipe && (
        <>
          <section className="card">
            <h2>Paramètres enregistrés</h2>
            <dl className="facts">
              <div><dt>Recette</dt><dd>{SOURCE_TYPE_LABEL[recipe.sourceType]}{recipe.source ? ` [${recipe.source.code}]` : ''}, version {recipe.version}</dd></div>
              <div><dt>Référence</dt><dd>{formatDuration(guided.baseSeconds)}</dd></div>
              <div><dt>Correction</dt><dd>{guided.adjustmentPercent > 0 ? '+' : ''}{guided.adjustmentPercent.toLocaleString('fr-FR')} % ({RENDER_LABEL[guided.expectedRender]})</dd></div>
              <div><dt>Cible</dt><dd>{formatDuration(guided.targetSeconds)}</dd></div>
              <div><dt>Réel</dt><dd>{actual}</dd></div>
              <div><dt>Température mesurée</dt><dd>{temperature}</dd></div>
              <div><dt>Pré-mouillage</dt><dd>{session.prewash ? 'oui' : 'non'}</dd></div>
              <div><dt>Dilution et agitation</dt><dd>{formatDilution(recipe.dilutionParts)} · {recipe.agitation.inversions} retournements toutes les {recipe.agitation.intervalSec} s</dd></div>
            </dl>
            {recipe.source && <a href={recipe.source.url} target="_blank" rel="noreferrer">[{recipe.source.code}] {recipe.source.label}</a>}
          </section>

          {finished && <Corrections session={session} developed={Boolean(develop)} />}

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
      )}

      {finished && (
        <DeleteFilm key={`delete-${film.id}`} film={film} usedBatches={usages.length > 0}
          onDelete={async (undoBatches) => {
            await deleteFilm(film.id, { undoBatches });
            navigate('/historique', { replace: true, state: { deleted: film.archiveCode } });
          }} />
      )}
    </>
  );
}

function InfoForm({ film }: { film: FilmRun }) {
  const [info, setInfo] = useState<FilmInfo>({
    description: film.description, captureDate: film.captureDate, captureDateEnd: film.captureDateEnd, camera: film.camera,
    location: film.location,
  });
  const [saved, setSaved] = useState(false);
  const { run, error, busy } = useAction();
  return (
    <details className="card">
      <summary>Modifier description, dates, appareil et rangement</summary>
      <form className="stack" onSubmit={(e) => {
        e.preventDefault();
        void run(() => updateFilmInfo(film.id, info)).then(setSaved);
      }}>
        <FilmInfoFields value={info} onChange={(v) => { setInfo(v); setSaved(false); }} archive />
        <button type="submit" className="btn" disabled={busy}>Enregistrer</button>
        {saved && <p role="status">Enregistré.</p>}
        {error && <p className="notice danger" role="alert">{error}</p>}
      </form>
    </details>
  );
}
