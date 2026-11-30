/** Recherche et filtres de l'historique (§9.2). */
import { normalizeArchiveCode } from './archive';
import type { DevelopmentEvaluation, DevelopmentSession, FilmFormat, FilmRun } from './types';

export interface HistoryRow {
  film: FilmRun;
  session: DevelopmentSession;
  evaluation?: DevelopmentEvaluation;
}

/** Tri de la plus récente à la plus ancienne date de développement. */
export const byDevelopment = (a: DevelopmentSession, b: DevelopmentSession) =>
  (b.developedAt ?? b.createdAt).localeCompare(a.developedAt ?? a.createdAt) || b.createdAt.localeCompare(a.createdAt);

export type EvaluationStatus = 'toEvaluate' | 'evaluated' | 'none';

export function evaluationStatus({ session, evaluation }: HistoryRow): EvaluationStatus {
  if (evaluation) return 'evaluated';
  return session.status === 'drying' || session.status === 'completed' ? 'toEvaluate' : 'none';
}

export interface HistoryFilter {
  query: string;
  status: 'all' | 'toEvaluate' | 'evaluated';
  format: 'all' | FilmFormat;
  dateKind: 'developed' | 'captured';
  /** Dates civiles YYYY-MM-DD ; vides : pas de borne. */
  from: string;
  to: string;
}

export const NO_FILTER: HistoryFilter = {
  query: '', status: 'all', format: 'all', dateKind: 'developed', from: '', to: '',
};

const civil = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase();

/** `words` : textes des résultats (contraste, densité…) à inclure dans la recherche. */
export function filterHistory<T extends HistoryRow>(
  rows: T[], f: HistoryFilter, words: (e: DevelopmentEvaluation) => string = () => '',
): T[] {
  const exact = normalizeArchiveCode(f.query);
  const hit = rows.find((r) => r.film.archiveCode.toUpperCase() === exact);
  // Un numéro complet saisi depuis la pochette désigne un seul film, quels que soient les filtres.
  if (hit) return [hit];
  const query = fold(f.query.trim());
  return rows.filter((row) => {
    const { film, session, evaluation } = row;
    if (f.status !== 'all' && evaluationStatus(row) !== f.status) return false;
    if (f.format !== 'all' && film.format !== f.format) return false;
    if (f.from || f.to) {
      const start = f.dateKind === 'developed'
        ? (session.developedAt ? civil(session.developedAt) : '')
        : film.captureDate || film.captureDateEnd || '';
      const end = f.dateKind === 'developed' ? start : film.captureDateEnd || start;
      if (!start || (f.from && end < f.from) || (f.to && start > f.to)) return false;
    }
    if (!query) return true;
    const developer = session.steps.find((s) => s.id === 'develop')?.product;
    return fold([
      film.archiveCode, film.filmSnapshot.brand, film.filmSnapshot.name, film.format, `EI ${film.ei}`,
      film.description, film.camera, film.location, developer, evaluation?.observations, evaluation?.defects,
      evaluation?.sharpness, evaluation && words(evaluation),
    ].filter(Boolean).join(' ')).includes(query);
  });
}
