import { useState } from 'react';
import { normalizeArchiveCode } from '../../domain/archive';
import { FilmList } from './FilmList';
import { useFilms } from './useFilms';

export function History() {
  const [query, setQuery] = useState('');
  const rows = useFilms();
  if (!rows) return <p>Chargement…</p>;
  const q = normalizeArchiveCode(query);
  const visible = rows.filter(({ film }) =>
    `${film.archiveCode} ${film.filmSnapshot.brand} ${film.filmSnapshot.name} ${film.description ?? ''} ${film.camera ?? ''}`
      .toUpperCase().includes(q));

  return (
    <>
      <h1>Historique</h1>
      <label className="field">
        <span>Rechercher un numéro, un film, une description</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="AL-2026-…" />
      </label>
      {rows.length === 0 ? <p className="muted">Aucune séance enregistrée.</p>
        : visible.length === 0 ? <p className="muted">Aucun résultat.</p> : <FilmList rows={visible} />}
    </>
  );
}
