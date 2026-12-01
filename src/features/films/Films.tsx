import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router';
import { db } from '../../infrastructure/db';

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function Films() {
  const [query, setQuery] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const films = useLiveQuery(() => db.films.toArray());
  if (!films) return <p>Chargement…</p>;

  const visible = films
    .filter((f) => f.active && (!favoritesOnly || f.favorite))
    .filter((f) => fold(`${f.brand} ${f.name} ${f.nominalIso}`).includes(fold(query.trim())))
    .sort((a, b) => a.brand.localeCompare(b.brand) || a.nominalIso - b.nominalIso);

  return (
    <>
      <h1>Choisir une pellicule</h1>
      <Link to="/films/nouvelle" className="btn">Ajouter une pellicule</Link>
      <label className="field">
        <span>Rechercher</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Marque, modèle, ISO" />
      </label>
      <label className="check">
        <input type="checkbox" checked={favoritesOnly} onChange={(e) => setFavoritesOnly(e.target.checked)} />
        <span>Favoris uniquement</span>
      </label>
      {visible.length === 0 && <p className="muted">Aucune pellicule ne correspond.</p>}
      <ul className="list">
        {visible.map((f) => (
          <li key={f.id} className="card film">
            <Link to={`/films/${f.id}`}>
              <strong>{f.brand} {f.name}</strong>
              <span className="muted">ISO {f.nominalIso} · {f.formats.join(' / ')}</span>
              {f.character && <span>{f.character}</span>}
            </Link>
            <button className="star" aria-pressed={f.favorite} aria-label={`Favori : ${f.brand} ${f.name}`}
              onClick={() => void db.films.update(f.id, { favorite: !f.favorite })}>
              {f.favorite ? '★' : '☆'}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
