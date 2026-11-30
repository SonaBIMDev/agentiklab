import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router';
import { createVariant, markTested } from '../../application/evaluation';
import { useAction } from '../../components/useAction';
import { formatDuration } from '../../domain/time';
import type { DevelopmentSession, FilmRun } from '../../domain/types';
import { db } from '../../infrastructure/db';

/** Repartir de ce développement pour un prochain film. */
export function RecipeActions({ film, session }: { film: FilmRun; session: DevelopmentSession }) {
  const recipe = useLiveQuery(async () => (await db.recipes.get(session.recipeSnapshot.id)) ?? null, [session.recipeSnapshot.id]);
  const navigate = useNavigate();
  const { run, error, busy } = useAction();
  if (recipe === undefined) return null;

  const open = (recipeId: string, seconds: number) =>
    navigate(`/recettes/${recipeId}?format=${film.format}&qty=1&t=${seconds}`);
  const changed = session.targetSeconds !== session.baseSeconds;
  const toMark = recipe && !changed && session.status !== 'aborted' && recipe.validation !== 'validated'
    && recipe.durationSec === session.targetSeconds && !recipe.testedFormats?.includes(film.format);

  return (
    <section className="card">
      <h2>Prochain film</h2>
      {recipe?.active && (
        <button type="button" className="btn" onClick={() => open(recipe.id, session.targetSeconds)}>
          Réutiliser cette recette · {formatDuration(session.targetSeconds)}
        </button>
      )}
      {changed && (
        <button type="button" className="btn" disabled={busy}
          onClick={() => void run(async () => open(await createVariant(film.id), session.targetSeconds))}>
          Créer une variante personnelle · {formatDuration(session.targetSeconds)}
        </button>
      )}
      {toMark && (
        <button type="button" className="btn" disabled={busy} onClick={() => void run(() => markTested(recipe.id, film.format))}>
          Marquer la recette comme testée en {film.format}
        </button>
      )}
      <p className="muted">La séance d'origine n'est pas modifiée et aucun temps constructeur n'en est déduit.</p>
      {error && <p className="notice danger" role="alert">{error}</p>}
    </section>
  );
}
