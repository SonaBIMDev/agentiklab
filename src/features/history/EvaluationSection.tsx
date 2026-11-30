import { useState } from 'react';
import { saveEvaluation, type EvaluationInput } from '../../application/evaluation';
import { useAction } from '../../components/useAction';
import { localDate } from '../../domain/batches';
import { formatDuration } from '../../domain/time';
import { isGuided, type DevelopmentEvaluation, type DevelopmentSession, type FilmRun } from '../../domain/types';
import { frDate } from '../chemistry/BatchPanel';
import { CONTRAST, DENSITY, DETAIL, EXPECTED, GRAIN, observedLines } from './evaluationLabels';

interface Props {
  film: FilmRun;
  session: DevelopmentSession;
  evaluation?: DevelopmentEvaluation;
  actual?: number;
}

/** Attendu et observé côte à côte, puis saisie ou modification du résultat. */
export function EvaluationSection({ film, session, evaluation, actual }: Props) {
  const [editing, setEditing] = useState(false);
  const guided = isGuided(session) ? session : null;
  const percent = guided?.adjustmentPercent ?? 0;
  return (
    <section className="card">
      <div className="recipe-head">
        <h2>Résultat</h2>
        <span className={evaluation ? 'badge reusable' : 'badge'}>{evaluation ? 'Évalué' : 'À évaluer'}</span>
      </div>
      <div className="compare">
        {guided && (
          <div>
            <h3>Attendu</h3>
            <p><strong>{EXPECTED[guided.expectedRender]}</strong></p>
            <p>Cible {formatDuration(guided.targetSeconds)} ({percent > 0 ? '+' : ''}{percent.toLocaleString('fr-FR')} %)</p>
            <p>Réel {actual === undefined ? 'non renseigné' : formatDuration(actual)}</p>
          </div>
        )}
        <div>
          <h3>Observé</h3>
          {evaluation ? (
            <>
              {observedLines(evaluation).map(([k, v]) => <p key={k}><span className="muted">{k} : </span>{v}</p>)}
              <p className="muted">
                Évalué le {frDate(evaluation.evaluatedAt)}, modifié le {frDate(evaluation.updatedAt)}
              </p>
            </>
          ) : <p className="muted">Pas encore renseigné. À faire après séchage ou numérisation.</p>}
        </div>
      </div>
      {editing ? (
        <EvaluationForm film={film} evaluation={evaluation} onClose={() => setEditing(false)} />
      ) : (
        <button type="button" className="btn" onClick={() => setEditing(true)}>
          {evaluation ? 'Modifier l’évaluation' : 'Renseigner le résultat'}
        </button>
      )}
    </section>
  );
}

function EvaluationForm({ film, evaluation, onClose }: { film: FilmRun; evaluation?: DevelopmentEvaluation; onClose: () => void }) {
  const today = localDate(new Date());
  const before = evaluation && localDate(new Date(evaluation.evaluatedAt));
  const [date, setDate] = useState(before ?? today);
  const [value, setValue] = useState<Partial<EvaluationInput>>(() => {
    if (!evaluation) return {};
    const { id: _id, filmRunId: _film, updatedAt: _updated, ...rest } = evaluation;
    return rest;
  });
  const { run, error, busy } = useAction();
  const set = <K extends keyof EvaluationInput>(key: K, v: EvaluationInput[K] | undefined) =>
    setValue((x) => ({ ...x, [key]: v }));

  const choice = <K extends 'contrast' | 'density' | 'shadowDetail' | 'highlightDetail' | 'grain'>(
    key: K, label: string, options: Record<string, string>,
  ) => (
    <label className="field">
      <span>{label}</span>
      <select value={value[key] ?? ''} onChange={(e) => set(key, (e.target.value || undefined) as EvaluationInput[K])}>
        <option value="">Non renseigné</option>
        {Object.entries(options).map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );
  const text = (key: 'sharpness' | 'defects' | 'observations', label: string) => (
    <label className="field">
      <span>{label}</span>
      <textarea rows={key === 'observations' ? 4 : 2} maxLength={5000} value={value[key] ?? ''}
        onChange={(e) => set(key, e.target.value)} />
    </label>
  );

  return (
    <form className="stack" onSubmit={(e) => {
      e.preventDefault();
      // Date inchangée : l'horodatage d'origine est conservé.
      const evaluatedAt = evaluation && date === before ? evaluation.evaluatedAt
        : date ? new Date(`${date}T12:00:00`).toISOString() : '';
      void run(() => saveEvaluation(film.id, { ...value, evaluatedAt })).then((ok) => { if (ok) onClose(); });
    }}>
      {choice('contrast', 'Contraste observé', CONTRAST)}
      {choice('density', 'Densité', DENSITY)}
      {choice('shadowDetail', 'Détails dans les ombres', DETAIL)}
      {choice('highlightDetail', 'Détails dans les hautes lumières', DETAIL)}
      {choice('grain', 'Grain', GRAIN)}
      {text('sharpness', 'Netteté')}
      {text('defects', 'Défauts éventuels')}
      <label className="field">
        <span>Note sur 5</span>
        <select value={value.rating ?? ''} onChange={(e) => set('rating', e.target.value ? Number(e.target.value) : undefined)}>
          <option value="">Sans note</option>
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}
        </select>
      </label>
      {text('observations', 'Observations')}
      <label className="field">
        <span>Date d'évaluation</span>
        <input type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      {error && <p className="notice danger" role="alert">{error}</p>}
      <button type="submit" className="btn primary" disabled={busy}>Enregistrer le résultat</button>
      <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
    </form>
  );
}
