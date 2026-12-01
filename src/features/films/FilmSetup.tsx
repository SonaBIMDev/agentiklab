import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useParams, useSearchParams } from 'react-router';
import { Segmented } from '../../components/Segmented';
import { SourceLine } from '../../components/SourceLine';
import { compatibleRecipes } from '../../domain/recipes';
import { findConfiguration } from '../../domain/tank';
import { formatDuration } from '../../domain/time';
import type { FilmFormat } from '../../domain/types';
import { db } from '../../infrastructure/db';
import { SEED_IDS } from '../../seed/catalog';
import { formatDilution, formatTemp } from '../../domain/dilution';

export function FilmSetup() {
  const { filmId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const data = useLiveQuery(async () => ({
    film: await db.films.get(filmId),
    recipes: await db.recipes.where('filmId').equals(filmId).toArray(),
    chemicals: await db.chemicals.toArray(),
    equipment: (await db.equipment.toArray())[0],
  }), [filmId]);

  if (!data) return <p>Chargement…</p>;
  const { film, recipes, chemicals, equipment } = data;
  if (!film || !equipment) return <p>Pellicule introuvable. <Link to="/films">Retour au catalogue</Link></p>;

  const format = film.formats.find((f) => f === params.get('format')) ?? film.formats[0]!;
  const counts = equipment.configurations.filter((c) => c.format === format).map((c) => c.filmCount);
  const asked = Number(params.get('qty'));
  const qty = findConfiguration(equipment, format, asked) ? asked : (counts[0] ?? 1);
  const eiText = params.get('ei') ?? String(film.nominalIso);
  const ei = Number(eiText);

  const set = (key: string, value: string) =>
    setParams((prev) => { prev.set(key, value); return prev; }, { replace: true });

  const found = compatibleRecipes(recipes, { filmId, format, ei });

  return (
    <>
      <p><Link to="/films">‹ Pellicules</Link></p>
      <h1>{film.brand} {film.name}</h1>
      <p className="muted">ISO nominal {film.nominalIso}. {film.character}</p>
      {!SEED_IDS.has(film.id) && <p><Link to={`/films/${film.id}/modifier`}>Modifier cette pellicule</Link></p>}

      <Segmented<FilmFormat> legend="Format" value={format} onChange={(v) => set('format', v)}
        options={film.formats.map((f) => ({ value: f, label: f }))} />
      {counts.length > 1 ? (
        <Segmented<number> legend="Films dans la cuve" value={qty} onChange={(v) => set('qty', String(v))}
          options={counts.map((c) => ({ value: c, label: String(c) }))} />
      ) : (
        <p className="muted">Un seul film par développement dans la cuve {equipment.tankName}.</p>
      )}
      <label className="field">
        <span>Indice d'exposition (EI)</span>
        <input type="number" inputMode="numeric" min="1" step="1" value={eiText} onChange={(e) => set('ei', e.target.value)} />
      </label>

      <h2>Recettes compatibles</h2>
      {found.length === 0 && (
        <div className="notice warn" role="status">
          <strong>Recette non disponible</strong>
          <p>
            Aucune recette enregistrée pour ce format et cet EI. Aucun temps n'est extrapolé : en ajouter une depuis
            une notice, une table ou un essai.
          </p>
        </div>
      )}
      <ul className="list">
        {found.map((r) => {
          const dev = chemicals.find((c) => c.id === r.developerId);
          return (
            <li key={r.id} className="card">
              <div className="recipe-head">
                <div>
                  <strong>{dev?.brand} {dev?.name}</strong>
                  <span className="muted">{formatDilution(r.dilutionParts)} · {formatTemp(r.tempC)} · EI {r.ei}</span>
                </div>
                <span className="time">{formatDuration(r.durationSec)}</span>
              </div>
              {dev?.notes && <p className="muted">{dev.notes}</p>}
              <SourceLine recipe={r} format={format} />
              <Link className="btn primary" to={`/recettes/${r.id}?format=${format}&qty=${qty}`}>Simuler le rendu</Link>
              {!SEED_IDS.has(r.id) && <Link to={`/recettes/${r.id}/modifier`}>Modifier la recette</Link>}
            </li>
          );
        })}
      </ul>
      <Link className="btn" to={`/films/${film.id}/recettes/nouvelle?format=${format}&ei=${Number.isInteger(ei) ? ei : ''}`}>
        Ajouter une recette
      </Link>
    </>
  );
}
