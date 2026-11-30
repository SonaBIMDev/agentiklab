import { Link } from 'react-router';
import { evaluationStatus, type HistoryRow } from '../../domain/history';
import { frDate } from '../chemistry/BatchPanel';
import { SESSION_LABEL } from './status';

export function FilmList({ rows }: { rows: HistoryRow[] }) {
  return (
    <ul className="list">
      {rows.map((row) => {
        const { film, session, evaluation } = row;
        const status = evaluationStatus(row);
        return (
          <li key={film.id} className="card film">
            <Link to={`/historique/${film.id}`}>
              <strong>{film.archiveCode}</strong>
              <span>{film.filmSnapshot.brand} {film.filmSnapshot.name} · {film.format} · EI {film.ei}</span>
              <span className="muted">
                {frDate(session.developedAt ?? session.createdAt)} · {SESSION_LABEL[session.status]}
                {film.description ? ` · ${film.description}` : ''}
              </span>
              {status !== 'none' && (
                <span className={status === 'evaluated' ? 'badge reusable' : 'badge'}>
                  {status === 'toEvaluate' ? 'À évaluer'
                    : `Évalué${evaluation?.rating ? ` · ${evaluation.rating}/5` : ''}`}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
