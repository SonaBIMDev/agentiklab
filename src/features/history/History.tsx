import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Segmented } from '../../components/Segmented';
import { filterHistory, NO_FILTER, type HistoryFilter } from '../../domain/history';
import { observedLines } from './evaluationLabels';
import { FilmList } from './FilmList';
import { useFilms } from './useFilms';

export function History() {
  const [filter, setFilter] = useState<HistoryFilter>(NO_FILTER);
  const rows = useFilms();
  const navigate = useNavigate();
  const deleted = (useLocation().state as { deleted?: string } | null)?.deleted;
  if (!rows) return <p>Chargement…</p>;
  const set = (next: Partial<HistoryFilter>) => setFilter((f) => ({ ...f, ...next }));
  const visible = filterHistory(rows, filter, (e) => observedLines(e).map(([k, v]) => `${k} ${v}`).join(' '));

  return (
    <>
      <h1>Historique</h1>
      {deleted && <p className="notice" role="status">Film {deleted} supprimé.</p>}
      <Link className="btn" to="/historique/saisie">Saisir un film déjà développé</Link>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (visible.length === 1) navigate(`/historique/${visible[0]!.film.id}`);
      }}>
        <label className="field">
          <span>Rechercher un numéro de pochette, un film, un mot</span>
          <input type="search" value={filter.query} onChange={(e) => set({ query: e.target.value })} placeholder="AL-2026-…" />
        </label>
      </form>
      <Segmented<HistoryFilter['status']> legend="Résultat" value={filter.status} onChange={(status) => set({ status })}
        options={[{ value: 'all', label: 'Tous' }, { value: 'toEvaluate', label: 'À évaluer' }, { value: 'evaluated', label: 'Évalués' }]} />
      <details className="card">
        <summary>Format et dates</summary>
        <div className="stack">
          <Segmented<HistoryFilter['format']> legend="Format" value={filter.format} onChange={(format) => set({ format })}
            options={[{ value: 'all', label: 'Tous' }, { value: '135', label: '135' }, { value: '120', label: '120' }]} />
          <Segmented<HistoryFilter['dateKind']> legend="Date filtrée" value={filter.dateKind} onChange={(dateKind) => set({ dateKind })}
            options={[{ value: 'developed', label: 'Développement' }, { value: 'captured', label: 'Prise de vue' }]} />
          <label className="field"><span>Du</span>
            <input type="date" value={filter.from} onChange={(e) => set({ from: e.target.value })} />
          </label>
          <label className="field"><span>Au</span>
            <input type="date" value={filter.to} onChange={(e) => set({ to: e.target.value })} />
          </label>
          <button type="button" className="btn ghost" onClick={() => setFilter(NO_FILTER)}>Effacer les filtres</button>
        </div>
      </details>
      {rows.length > 0 && <Link className="btn" to="/etiquettes">Étiquettes : envoyer ou imprimer</Link>}
      {rows.length === 0 ? <p className="muted">Aucune séance enregistrée.</p>
        : visible.length === 0 ? <p className="muted">Aucun résultat.</p> : <FilmList rows={visible} />}
    </>
  );
}
