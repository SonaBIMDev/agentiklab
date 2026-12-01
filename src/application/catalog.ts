/** Pellicules, produits et recettes ajoutés par l'utilisateur. Rien n'est complété à sa place. */
import { isJugRole } from '../domain/chemicals';
import { localDate } from '../domain/batches';
import type { BathLimits, ChemicalRole, FilmFormat, Recipe, SourceType } from '../domain/types';
import { db as defaultDb, type ArgentikDb } from '../infrastructure/db';
import { SEED_IDS } from '../seed/catalog';

const clean = (s: string | undefined) => s?.trim() ?? '';
const fold = (s: string) => clean(s).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const positive = (n: number | undefined): n is number => n !== undefined && Number.isFinite(n) && n > 0;
const wholePositive = (n: number | undefined): n is number => positive(n) && Number.isInteger(n);

function ownOnly(id: string) {
  if (SEED_IDS.has(id)) throw new Error('Un élément livré avec l’application ne se modifie pas.');
}

function requireDilution(parts: number | undefined): number {
  if (parts === undefined || !Number.isFinite(parts) || parts < 0) {
    throw new Error('Indiquer la dilution 1 + N (0 pour un produit employé pur).');
  }
  return parts;
}

/* ---------- Produits ---------- */

export interface ChemicalInput {
  role: ChemicalRole;
  brand: string;
  name: string;
  dilutionParts?: number;
  /** Révélateur : concentré minimal par film. */
  minConcentrateMlPerFilm?: number;
  /** Arrêt et fixation : durée du bain, obligatoire. */
  bathSeconds?: number;
  limits?: BathLimits;
  notes?: string;
  /** Arrêt, fixation, mouillant : utiliser ce produit pour les prochains développements. */
  use?: boolean;
}

export async function saveChemical(input: ChemicalInput, id?: string, db: ArgentikDb = defaultDb): Promise<string> {
  const brand = clean(input.brand);
  const name = clean(input.name);
  if (!brand || !name) throw new Error('Indiquer la marque et le nom du produit.');
  const dilutionParts = requireDilution(input.dilutionParts);

  return db.transaction('rw', db.chemicals, async () => {
    const existing = id ? await db.chemicals.get(id) : undefined;
    if (id) {
      ownOnly(id);
      if (!existing) throw new Error('Produit introuvable.');
    }
    const role = existing?.role ?? input.role;
    const twin = await db.chemicals
      .filter((c) => c.id !== id && c.role === role && fold(c.brand) === fold(brand) && fold(c.name) === fold(name))
      .first();
    if (twin) throw new Error('Ce produit existe déjà.');

    const jug = isJugRole(role);
    if (jug && !wholePositive(input.bathSeconds)) throw new Error('Indiquer la durée du bain, d’après sa notice.');
    const { minConcentrateMlPerFilm: minimum } = input;
    if (role === 'developer' && minimum !== undefined && !positive(minimum)) {
      throw new Error('Concentré minimal incorrect.');
    }
    const limits: BathLimits = {};
    if (jug) {
      for (const key of ['replaceDays', 'filmsPerLitre'] as const) {
        const value = input.limits?.[key];
        if (value === undefined || (key === 'filmsPerLitre' && role !== 'fixer')) continue;
        if (!positive(value)) throw new Error('Conservation ou capacité incorrecte.');
        limits[key] = value;
      }
    }

    const chemicalId = existing?.id ?? crypto.randomUUID();
    const active = existing?.active ?? role === 'developer';
    await db.chemicals.put({
      id: chemicalId, role, brand, name, dilutionParts, reuse: jug ? 'reusable' : 'singleUse', active,
      ...(role === 'developer' && minimum !== undefined ? { minConcentrateMlPerFilm: minimum } : {}),
      ...(jug ? { bathSeconds: input.bathSeconds, ...(Object.keys(limits).length ? { limits } : {}) } : {}),
      ...(clean(input.notes) ? { notes: clean(input.notes) } : {}),
    });
    if (input.use && role !== 'developer') await selectBathChemical(chemicalId, db);
    return chemicalId;
  });
}

/** Choisit le produit employé pour l'arrêt, la fixation ou le mouillage : un seul à la fois. */
export async function selectBathChemical(id: string, db: ArgentikDb = defaultDb): Promise<void> {
  await db.transaction('rw', db.chemicals, async () => {
    const chosen = await db.chemicals.get(id);
    if (!chosen || chosen.role === 'developer') throw new Error('Produit introuvable.');
    await db.chemicals.where('role').equals(chosen.role).modify((c) => { c.active = c.id === id; });
  });
}

export async function deleteChemical(id: string, db: ArgentikDb = defaultDb): Promise<void> {
  ownOnly(id);
  await db.transaction('rw', [db.chemicals, db.recipes, db.batches, db.sessions], async () => {
    const chemical = await db.chemicals.get(id);
    if (!chemical) return;
    if (chemical.role !== 'developer' && chemical.active) {
      throw new Error('Ce produit est utilisé pour les développements : en choisir un autre d’abord.');
    }
    const recipes = await db.recipes.where('developerId').equals(id).count();
    if (recipes) throw new Error(`Suppression impossible : ${recipes} recette(s) utilisent ce révélateur.`);
    if (await db.batches.where('chemicalId').equals(id).count()) {
      throw new Error('Suppression impossible : un bidon de ce produit est enregistré.');
    }
    const used = await db.sessions.filter((s) =>
      s.manual?.developerId === id || s.recipeSnapshot?.developerId === id || s.steps.some((x) => x.chemicalId === id),
    ).count();
    if (used) throw new Error('Suppression impossible : ce produit figure dans l’historique.');
    await db.chemicals.delete(id);
  });
}

/* ---------- Pellicules ---------- */

export interface FilmInput {
  brand: string;
  name: string;
  nominalIso?: number;
  formats: FilmFormat[];
  process?: string;
  character?: string;
}

export async function saveFilm(input: FilmInput, id?: string, db: ArgentikDb = defaultDb): Promise<string> {
  const brand = clean(input.brand);
  const name = clean(input.name);
  if (!brand || !name) throw new Error('Indiquer la marque et le modèle.');
  const { nominalIso } = input;
  if (!wholePositive(nominalIso)) throw new Error('Indiquer la sensibilité ISO.');
  const formats = (['135', '120'] as const).filter((f) => input.formats.includes(f));
  if (!formats.length) throw new Error('Choisir au moins un format.');

  return db.transaction('rw', db.films, async () => {
    const existing = id ? await db.films.get(id) : undefined;
    if (id) {
      ownOnly(id);
      if (!existing) throw new Error('Pellicule introuvable.');
    }
    const twin = await db.films
      .filter((f) => f.id !== id && f.active && fold(f.brand) === fold(brand) && fold(f.name) === fold(name))
      .first();
    if (twin) throw new Error('Cette pellicule existe déjà.');
    const filmId = existing?.id ?? crypto.randomUUID();
    await db.films.put({
      id: filmId, brand, name, nominalIso, formats, process: clean(input.process) || 'Noir et blanc',
      character: clean(input.character), favorite: existing?.favorite ?? false, active: true,
    });
    return filmId;
  });
}

/** Supprime une pellicule ajoutée et ses recettes. Refusé si elle figure dans l'historique. */
export async function removeFilm(id: string, db: ArgentikDb = defaultDb): Promise<void> {
  ownOnly(id);
  await db.transaction('rw', [db.films, db.recipes, db.filmRuns], async () => {
    if (await db.filmRuns.filter((r) => r.filmSnapshot.id === id).count()) {
      throw new Error('Suppression impossible : cette pellicule figure dans l’historique.');
    }
    await db.recipes.where('filmId').equals(id).delete();
    await db.films.delete(id);
  });
}

/* ---------- Recettes ---------- */

export interface RecipeInput {
  filmId: string;
  developerId: string;
  formats: FilmFormat[];
  ei?: number;
  dilutionParts?: number;
  tempC?: number;
  durationSec?: number | null;
  inversions?: number;
  windowSec?: number;
  intervalSec?: number;
  sourceType?: SourceType;
  url?: string;
  comment?: string;
}

function readUrl(value: string): URL {
  try {
    const url = new URL(value);
    if (url.protocol === 'http:' || url.protocol === 'https:') return url;
  } catch { /* message commun ci-dessous */ }
  throw new Error('Adresse web incorrecte : elle commence par http:// ou https://.');
}

export async function saveRecipe(
  input: RecipeInput, id?: string, now = new Date(), db: ArgentikDb = defaultDb,
): Promise<string> {
  const { ei, tempC, durationSec, inversions, windowSec, intervalSec, sourceType } = input;
  if (!input.developerId) throw new Error('Choisir un révélateur.');
  if (!wholePositive(ei)) throw new Error('Indiquer l’indice d’exposition (EI).');
  const dilutionParts = requireDilution(input.dilutionParts);
  if (!positive(tempC) || tempC >= 60) throw new Error('Indiquer la température en °C.');
  if (!durationSec) throw new Error('Indiquer le temps de révélation : minutes et secondes (0 à 59).');
  if (inversions === undefined || !Number.isInteger(inversions) || inversions < 0
    || !wholePositive(windowSec) || !wholePositive(intervalSec) || windowSec > intervalSec) {
    throw new Error('Agitation incorrecte : la durée des inversions ne dépasse pas l’intervalle.');
  }
  if (!sourceType) throw new Error('Indiquer l’origine de ce temps.');
  const url = clean(input.url) ? readUrl(clean(input.url)) : undefined;

  return db.transaction('rw', [db.recipes, db.films, db.chemicals], async () => {
    const film = await db.films.get(input.filmId);
    if (!film) throw new Error('Pellicule introuvable.');
    if ((await db.chemicals.get(input.developerId))?.role !== 'developer') throw new Error('Révélateur introuvable.');
    const formats = film.formats.filter((f) => input.formats.includes(f));
    if (!formats.length) throw new Error('Choisir au moins un format.');
    const existing = id ? await db.recipes.get(id) : undefined;
    if (id) {
      ownOnly(id);
      if (!existing) throw new Error('Recette introuvable.');
    }
    const agitation = { inversions, windowSec, intervalSec };
    // Un essai ne vaut que pour les consignes essayées.
    const changed = existing !== undefined && (existing.developerId !== input.developerId || existing.ei !== ei
      || existing.dilutionParts !== dilutionParts || existing.tempC !== tempC || existing.durationSec !== durationSec
      || existing.agitation.inversions !== inversions || existing.agitation.windowSec !== windowSec
      || existing.agitation.intervalSec !== intervalSec);
    const source = url && (existing?.source?.url === url.href ? existing.source
      : { code: 'Réf', label: url.hostname, url: url.href, verifiedAt: localDate(now) });
    const recipeId = existing?.id ?? crypto.randomUUID();
    const recipe: Recipe = {
      id: recipeId, filmId: film.id, developerId: input.developerId, formats, ei, dilutionParts, tempC,
      method: 'inversion', durationSec, agitation, prewash: false, sourceType, active: true,
      version: existing ? existing.version + (changed ? 1 : 0) : 1,
      validation: !existing || changed ? 'untested' : existing.validation,
      ...(!changed && existing?.testedFormats ? { testedFormats: existing.testedFormats.filter((f) => formats.includes(f)) } : {}),
      ...(existing?.parentRecipeId ? { parentRecipeId: existing.parentRecipeId } : {}),
      ...(source ? { source } : {}),
      ...(clean(input.comment) ? { comment: clean(input.comment) } : {}),
    };
    await db.recipes.put(recipe);
    return recipeId;
  });
}

/** Les films déjà développés gardent leur copie de la recette. */
export async function deleteRecipe(id: string, db: ArgentikDb = defaultDb): Promise<void> {
  ownOnly(id);
  await db.transaction('rw', db.recipes, async () => {
    await db.recipes.where('parentRecipeId').equals(id).modify((r) => { delete r.parentRecipeId; });
    await db.recipes.delete(id);
  });
}
