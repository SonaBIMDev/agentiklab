/** Particularités des produits : durées, limites et produit utilisé pour chaque bain. */
import { IDS } from '../seed/catalog';
import type { BathLimits, Chemical, ChemicalRole } from './types';

/** Durées de la fiche atelier, pour un produit qui n'en précise pas. */
export const STOP_SECONDS = 30;
export const FIX_SECONDS = 300;

export const STOP_WARN_DAYS = 7;
export const STOP_REPLACE_DAYS = 14;
export const FIXER_WARN_DAYS = 30;
export const FIXER_REPLACE_DAYS = 180;
/** ILFORD Rapid Fixer : 24 films 135-36 par litre sans renouvellement ; un film 120 compte pour un (estimation). */
export const FIXER_FILMS_PER_LITRE = 24;

/** Limites propres aux produits de l'atelier. Elles ne s'appliquent à aucun autre produit. */
const KNOWN_LIMITS: Record<string, BathLimits> = {
  [IDS.adostop]: { warnDays: STOP_WARN_DAYS, replaceDays: STOP_REPLACE_DAYS },
  [IDS.rapidFixer]: { warnDays: FIXER_WARN_DAYS, replaceDays: FIXER_REPLACE_DAYS, filmsPerLitre: FIXER_FILMS_PER_LITRE },
};

export const limitsFor = (c: Pick<Chemical, 'id' | 'limits'>): BathLimits => c.limits ?? KNOWN_LIMITS[c.id] ?? {};

/** Bain d'arrêt dont la couleur indique l'épuisement. */
export const hasColorIndicator = (c: Pick<Chemical, 'id'>) => c.id === IDS.adostop;

export const bathSecondsOf = (c: Pick<Chemical, 'role' | 'bathSeconds'>): number =>
  c.bathSeconds ?? (c.role === 'stop' ? STOP_SECONDS : FIX_SECONDS);

/** Arrêt et fixation sont gérés en bidons ; révélateur et mouillant sont préparés neufs. */
export const isJugRole = (role: ChemicalRole) => role === 'stop' || role === 'fixer';

/** Produit utilisé pour les développements (arrêt, fixation, mouillant). */
export const bathChemical = (chemicals: Chemical[], role: Exclude<ChemicalRole, 'developer'>): Chemical | undefined =>
  chemicals.find((c) => c.role === role && c.active);
