import { useLiveQuery } from 'dexie-react-hooks';
import type { HistoryRow } from '../../domain/history';
import { db } from '../../infrastructure/db';

/** Pellicules, de la plus récente à la plus ancienne. */
export function useFilms(): HistoryRow[] | undefined {
  return useLiveQuery(async () => {
    const films = await db.filmRuns.toArray();
    const sessions = await db.sessions.bulkGet(films.map((f) => f.sessionId));
    const evaluations = await db.evaluations.toArray();
    return films
      .flatMap((film, i) => (sessions[i]
        ? [{ film, session: sessions[i], evaluation: evaluations.find((e) => e.filmRunId === film.id) }] : []))
      .sort((a, b) => b.session.createdAt.localeCompare(a.session.createdAt));
  });
}
