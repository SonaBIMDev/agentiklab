import { Link } from 'react-router';
import type { DevelopmentSession, FilmRun } from '../../domain/types';
import { frDate } from '../chemistry/BatchPanel';
import { SESSION_LABEL } from './status';

export interface FilmRow {
  film: FilmRun;
  session: DevelopmentSession;
}

export function FilmList({ rows }: { rows: FilmRow[] }) {
  return (
    <ul className="list">
      {rows.map(({ film, session }) => (
        <li key={film.id} className="card film">
          <Link to={`/historique/${film.id}`}>
            <strong>{film.archiveCode}</strong>
            <span>{film.filmSnapshot.brand} {film.filmSnapshot.name} · {film.format} · EI {film.ei}</span>
            <span className="muted">
              {frDate(session.developedAt ?? session.createdAt)} · {SESSION_LABEL[session.status]}
              {film.description ? ` · ${film.description}` : ''}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
