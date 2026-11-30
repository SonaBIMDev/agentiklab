/** Retour d'expérience différé (§9.2–9.3). Rien ici ne réécrit les paramètres enregistrés d'une séance. */
import { developSeconds, temperatureC } from '../domain/measures';
import { isGuided, type Correction, type DevelopmentEvaluation, type FilmFormat } from '../domain/types';
import { db as defaultDb, type ArgentikDb } from '../infrastructure/db';

export type EvaluationInput = Omit<DevelopmentEvaluation, 'id' | 'filmRunId' | 'updatedAt'>;

export async function saveEvaluation(
  filmRunId: string, input: EvaluationInput, now = new Date(), db: ArgentikDb = defaultDb,
): Promise<void> {
  const result = Object.fromEntries(
    Object.entries(input)
      .map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])
      .filter(([, v]) => v !== undefined && v !== ''),
  ) as unknown as EvaluationInput;
  if (Object.keys(result).every((k) => k === 'evaluatedAt')) throw new Error('Renseigner au moins un résultat.');
  if (!result.evaluatedAt) throw new Error('Date d’évaluation manquante.');
  await db.transaction('rw', [db.evaluations, db.filmRuns, db.sessions], async () => {
    const film = await db.filmRuns.get(filmRunId);
    const session = film && (await db.sessions.get(film.sessionId));
    if (!session || session.status === 'inProgress') throw new Error('Évaluation possible après la séance.');
    const existing = await db.evaluations.where('filmRunId').equals(filmRunId).first();
    await db.evaluations.put({
      ...result, id: existing?.id ?? filmRunId, filmRunId, updatedAt: now.toISOString(),
    });
  });
}

export async function correctMeasure(
  sessionId: string, field: Correction['field'], to: number, reason: string, now = new Date(),
  db: ArgentikDb = defaultDb,
): Promise<void> {
  if (!reason.trim()) throw new Error('Indiquer le motif de la correction.');
  if (field === 'developSec' && !(Number.isInteger(to) && to > 0)) throw new Error('Durée incorrecte.');
  if (field === 'tempC' && !(to > 0 && to < 60)) throw new Error('Température incorrecte.');
  await db.transaction('rw', [db.sessions, db.stepRuns], async () => {
    const session = await db.sessions.get(sessionId);
    if (!session || session.status === 'inProgress') throw new Error('Correction possible après la séance.');
    if (session.manual) throw new Error('Un film saisi après coup se modifie depuis sa saisie.');
    const develop = await db.stepRuns.where('sessionId').equals(sessionId).filter((r) => r.stepId === 'develop').first();
    if (field === 'developSec' && !develop) throw new Error('La révélation n’a pas eu lieu.');
    const from = field === 'developSec' ? developSeconds(session, develop) : temperatureC(session);
    if (from === to) throw new Error('La valeur est inchangée.');
    await db.sessions.update(sessionId, {
      corrections: [...(session.corrections ?? []), { at: now.toISOString(), field, from, to, reason: reason.trim() }],
    });
  });
}

/**
 * Variante personnelle reprenant le temps visé de ce film. Renvoie la recette d'origine ou une variante
 * identique si elle existe déjà. La séance d'origine n'est pas modifiée.
 */
export async function createVariant(filmRunId: string, db: ArgentikDb = defaultDb): Promise<string> {
  return db.transaction('rw', [db.recipes, db.filmRuns, db.sessions], async () => {
    const film = await db.filmRuns.get(filmRunId);
    const session = film && (await db.sessions.get(film.sessionId));
    if (!film || !session) throw new Error('Film introuvable.');
    if (!isGuided(session)) throw new Error('Un film saisi après coup ne définit pas de recette.');
    const base = session.recipeSnapshot;
    const identical = await db.recipes.filter((r) =>
      r.active && r.filmId === base.filmId && r.ei === film.ei && r.developerId === base.developerId
      && r.dilutionParts === base.dilutionParts && r.tempC === base.tempC && r.durationSec === session.targetSeconds
      && r.formats.includes(film.format) && (r.id === base.id || r.parentRecipeId === base.id)).first();
    if (identical) return identical.id;
    const id = crypto.randomUUID();
    const { source: _source, testedFormats: _tested, comment: _comment, ...kept } = base;
    await db.recipes.add({
      ...kept, id, version: 1, formats: [film.format], ei: film.ei, durationSec: session.targetSeconds,
      sourceType: 'personal', validation: 'untested', active: true,
      parentRecipeId: (await db.recipes.get(base.id)) ? base.id : undefined,
      comment: `Variante personnelle d’après le film ${film.archiveCode}.`,
    });
    return id;
  });
}

/** Déclare une recette essayée dans un format. */
export async function markTested(recipeId: string, format: FilmFormat, db: ArgentikDb = defaultDb): Promise<void> {
  await db.recipes.where('id').equals(recipeId).modify((r) => {
    if (!r.testedFormats?.includes(format)) r.testedFormats = [...(r.testedFormats ?? []), format];
  });
}
