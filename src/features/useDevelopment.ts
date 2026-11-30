import { useLiveQuery } from 'dexie-react-hooks';
import { useParams, useSearchParams } from 'react-router';
import { findConfiguration } from '../domain/tank';
import type { FilmFormat } from '../domain/types';
import { db } from '../infrastructure/db';

/** Lit et valide la sélection portée par l'adresse : recette, format, quantité et temps choisi. */
export function useDevelopment() {
  const { recipeId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const format = params.get('format') as FilmFormat;
  const qty = Number(params.get('qty'));

  const data = useLiveQuery(async () => {
    const recipe = await db.recipes.get(recipeId);
    if (!recipe) return { selection: null };
    const film = await db.films.get(recipe.filmId);
    const developer = await db.chemicals.get(recipe.developerId);
    const equipment = (await db.equipment.toArray())[0];
    const config = equipment && findConfiguration(equipment, format, qty);
    if (!film || !developer || !equipment || !config || !recipe.formats.includes(format)) return { selection: null };
    return { selection: { recipe, film, developer, equipment, config, chemicals: await db.chemicals.toArray() } };
  }, [recipeId, format, qty]);

  const t = Number(params.get('t'));
  const targetSeconds = Number.isInteger(t) && t > 0 ? t : null;
  const setTargetSeconds = (seconds: number) =>
    setParams((prev) => { prev.set('t', String(seconds)); return prev; }, { replace: true });

  return { data, format, qty, targetSeconds, setTargetSeconds };
}
