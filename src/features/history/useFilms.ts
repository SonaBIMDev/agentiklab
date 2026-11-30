import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../infrastructure/db';
import type { FilmRow } from './FilmList';

/** Pellicules, de la plus récente à la plus ancienne. */
export function useFilms(): FilmRow[] | undefined {
  return useLiveQuery(async () => {
    const films = await db.filmRuns.toArray();
    const sessions = await db.sessions.bulkGet(films.map((f) => f.sessionId));
    return films
      .flatMap((film, i) => (sessions[i] ? [{ film, session: sessions[i] }] : []))
      .sort((a, b) => b.session.createdAt.localeCompare(a.session.createdAt));
  });
}
