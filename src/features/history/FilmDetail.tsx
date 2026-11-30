import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { confirmDry, type FilmInfo, updateFilmInfo } from '../../application/session';
import { FilmInfoFields } from '../../components/FilmInfoFields';
import { useAction } from '../../components/useAction';
import { formatMl } from '../../domain/dilution';
import { RENDER_LABEL, SOURCE_TYPE_LABEL } from '../../domain/labels';
import { developSeconds, temperatureC } from '../../domain/measures';
import { withDefaults } from '../../domain/settings';
import { formatDuration } from '../../domain/time';
import type { ChemicalUsage, FilmRun, StepRun } from '../../domain/types';
import { db } from '../../infrastructure/db';
import { Corrections } from './Corrections';
import { EvaluationSection } from './EvaluationSection';
import { LabelCard } from './LabelCard';
import { RecipeActions } from './RecipeActions';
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
      evaluation: await db.evaluations.where('filmRunId').equals(film.id).first(),
    };
  }, [filmRunId]);
  const { run, error, busy } = useAction();
  const [copied, setCopied] = useState<string | null>(null);
  const settings = withDefaults(useLiveQuery(() => db.settings.get('app')));

  if (data === undefined) return <p>Chargement…</p>;
  if (!data) return <p>Film introuvable. <Link to="/historique">Retour à l'historique</Link></p>;
  const { film, session, runs, usages, evaluation } = data;
  const recipe = session.recipeSnapshot;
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

      <LabelCard film={film} session={session} develop={develop}
        widthMm={settings.labelWidthMm} heightMm={settings.labelHeightMm} />

      <InfoForm key={film.id} film={film} />

      {finished && (
        <>
          <EvaluationSection key={`evaluation-${film.id}`} film={film} session={session} evaluation={evaluation} actual={seconds} />
          <RecipeActions film={film} session={session} />
        </>
      )}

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
          <div><dt>Dilution et agitation</dt><dd>1+{recipe.dilutionParts} · {recipe.agitation.inversions} retournements toutes les {recipe.agitation.intervalSec} s</dd></div>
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
