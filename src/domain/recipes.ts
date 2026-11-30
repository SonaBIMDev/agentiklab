import type { FilmFormat, Recipe } from './types';

export const REFERENCE_TEMP_C = 20;

export interface RecipeCriteria {
  filmId: string;
  format: FilmFormat;
  ei: number;
  developerId?: string;
  tempC?: number;
}

/**
 * Seules les recettes exactement compatibles sont proposées : aucun temps n'est extrapolé
 * d'un autre film, EI, révélateur ou d'une autre température (cahier des charges §3).
 */
export function compatibleRecipes(recipes: Recipe[], c: RecipeCriteria): Recipe[] {
  return recipes.filter(
    (r) =>
      r.active &&
      r.filmId === c.filmId &&
      r.formats.includes(c.format) &&
      r.ei === c.ei &&
      (c.developerId === undefined || r.developerId === c.developerId) &&
      (c.tempC === undefined || r.tempC === c.tempC),
  );
}
