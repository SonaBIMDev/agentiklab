/** Entrées de l'historique : saisie après coup d'un film déjà développé, et suppression. */
import { formatArchiveCode } from '../domain/archive';
import { localDate } from '../domain/batches';
import type {
  Film, FilmFormat, FilmRun, ManualDevelopment, ProcessStep,
} from '../domain/types';
import { db as defaultDb, type ArgentikDb } from '../infrastructure/db';
import { runId, type FilmInfo } from './session';
import { formatDilution } from '../domain/dilution';

export interface ManualFilmInput {
  /** Pellicule du catalogue ; vide pour une autre pellicule. */
  filmId?: string;
  otherFilm?: { brand: string; name: string; nominalIso: number };
  format: FilmFormat;
  ei: number;
  /** Date civile YYYY-MM-DD. */
  developedOn: string;
  developer?: ManualDevelopment;
  durationSec?: number;
  tempC?: number;
  info?: FilmInfo;
  /** Bidons à compter comme ayant traité ce film (à la création seulement). */
  countInBatchIds?: string[];
}

const trimmed = <T extends object>(value: T): Partial<T> => Object.fromEntries(
  Object.entries(value)
    .map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])
    .filter(([, v]) => v !== undefined && v !== ''),
) as Partial<T>;

const positive = (n: number) => Number.isFinite(n) && n > 0;

/**
 * Crée un film saisi après coup, ou remplace la saisie de `filmRunId`. Rien n'est déduit : une information
 * non fournie reste absente. Renvoie l'identifiant du film.
 */
export async function saveManualFilm(
  input: ManualFilmInput, filmRunId?: string, now = new Date(), db: ArgentikDb = defaultDb,
): Promise<string> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.developedOn) || input.developedOn > localDate(now)) {
    throw new Error('Indiquer la date de développement (pas dans le futur).');
  }
  if (!positive(input.ei)) throw new Error('Indice d’exposition incorrect.');
  const { durationSec, tempC } = input;
  if (durationSec !== undefined && !(Number.isInteger(durationSec) && durationSec > 0)) throw new Error('Durée incorrecte.');
  if (tempC !== undefined && !(tempC > 0 && tempC < 60)) throw new Error('Température incorrecte.');
  const developer = trimmed(input.developer ?? {}) as ManualDevelopment;
  if (developer.dilutionParts !== undefined && !(Number.isFinite(developer.dilutionParts) && developer.dilutionParts >= 0)) {
    throw new Error('Dilution incorrecte.');
  }
  if (developer.dilutionParts !== undefined && !developer.developerId && !developer.developerName) {
    throw new Error('Indiquer le révélateur, ou laisser la dilution vide.');
  }
  if (developer.developerId) delete developer.developerName;

  const tables = [db.sessions, db.filmRuns, db.stepRuns, db.films, db.chemicals, db.batches, db.batchUsages,
    db.archiveNamespaces];
  return db.transaction('rw', tables, async () => {
    const existing = filmRunId ? await db.filmRuns.get(filmRunId) : undefined;
    const previous = existing && (await db.sessions.get(existing.sessionId));
    if (filmRunId && !previous?.manual) throw new Error('Seul un film saisi après coup peut être modifié ainsi.');

    const film = await resolveFilm(db, input, existing?.filmSnapshot);
    const chemical = developer.developerId ? await db.chemicals.get(developer.developerId) : undefined;
    if (developer.developerId && chemical?.role !== 'developer') throw new Error('Révélateur introuvable.');
    const name = chemical ? `${chemical.brand} ${chemical.name}` : developer.developerName;
    const product = name && (developer.dilutionParts === undefined ? name : `${name} ${formatDilution(developer.dilutionParts)}`);

    const sessionId = previous?.id ?? crypto.randomUUID();
    const sameDay = previous?.developedAt && localDate(new Date(previous.developedAt)) === input.developedOn;
    // Midi local : l'heure n'est pas demandée.
    const developedAt = sameDay ? previous.developedAt! : new Date(`${input.developedOn}T12:00:00`).toISOString();
    const step: ProcessStep = {
      id: 'develop', number: 3, title: 'Révélation', mode: durationSec ? 'timed' : 'manual',
      instructions: 'Saisie après coup.', durationSec, product, chemicalId: developer.developerId,
    };
    await db.sessions.put({
      id: sessionId, status: 'completed', createdAt: previous?.createdAt ?? now.toISOString(), developedAt,
      completedAt: developedAt, manual: developer, steps: [step], prewash: false, measuredTempC: tempC,
    });
    if (durationSec) {
      await db.stepRuns.put({
        id: runId(sessionId, 'develop'), sessionId, stepId: 'develop', status: 'done', actualDurationSec: durationSec,
        events: [],
      });
    } else {
      await db.stepRuns.delete(runId(sessionId, 'develop'));
    }

    let archiveCode = existing?.archiveCode;
    if (!archiveCode) {
      const namespace = await db.archiveNamespaces.get('default');
      if (!namespace) throw new Error('Numérotation indisponible.');
      const counter = namespace.counter + 1;
      await db.archiveNamespaces.update(namespace.id, { counter });
      archiveCode = formatArchiveCode(namespace.prefix, Number(input.developedOn.slice(0, 4)), namespace.segment, counter);
    }
    const id = existing?.id ?? crypto.randomUUID();
    const run: FilmRun = {
      ...trimmed(input.info ?? {}), id, sessionId, archiveCode, filmSnapshot: film, format: input.format, ei: input.ei,
    };
    await db.filmRuns.put(run);

    if (!existing) {
      for (const batchId of input.countInBatchIds ?? []) {
        await countInBatch(db, batchId, sessionId, input.developedOn, developedAt);
      }
    }
    return id;
  });
}

async function resolveFilm(db: ArgentikDb, input: ManualFilmInput, previous?: Film): Promise<Film> {
  if (input.filmId) {
    // Saisie modifiée sans changer de pellicule : l'instantané d'origine est conservé.
    const film = previous?.id === input.filmId ? previous : await db.films.get(input.filmId);
    if (!film || !film.formats.includes(input.format)) throw new Error('Pellicule ou format incorrect.');
    return film;
  }
  const brand = input.otherFilm?.brand.trim() ?? '';
  const name = input.otherFilm?.name.trim() ?? '';
  const nominalIso = input.otherFilm?.nominalIso ?? 0;
  if (!brand || !name || !positive(nominalIso)) throw new Error('Indiquer la marque, le modèle et la sensibilité ISO.');
  const isCustom = previous && !(await db.films.get(previous.id));
  return {
    id: isCustom ? previous.id : crypto.randomUUID(), brand, name, nominalIso, formats: [input.format],
    process: 'Noir et blanc', character: '', favorite: false, active: false,
  };
}

async function countInBatch(db: ArgentikDb, batchId: string, sessionId: string, developedOn: string, at: string) {
  const batch = await db.batches.get(batchId);
  const role = batch && (await db.chemicals.get(batch.chemicalId))?.role;
  if (!batch || (role !== 'stop' && role !== 'fixer')) throw new Error('Bidon introuvable.');
  if (batch.preparedAt.slice(0, 10) > developedOn) {
    throw new Error('Ce bidon a été préparé après la date de développement.');
  }
  const stepId = role === 'stop' ? 'stop' : 'fix';
  // Aucun volume déduit : le volume restant saisi pour le bidon fait foi.
  await db.batchUsages.add({
    id: `${sessionId}:${stepId}:${batch.id}`, sessionId, stepId, batchId: batch.id, films: 1, filmEquivalents: 1,
    withdrawnMl: 0, returnedMl: 0, destination: 'returned', at,
  });
  await db.batches.update(batch.id, { filmCount: batch.filmCount + 1 });
}

/**
 * Supprime définitivement un film. La séance disparaît avec son dernier film. Le numéro d'archive n'est
 * jamais réattribué.
 *
 * `undoBatches` : le film n'est pas réellement passé dans les bains, les compteurs et volumes des bidons sont
 * rétablis. Sinon le passage reste compté dans le solde initial du bidon.
 */
export async function deleteFilm(
  filmRunId: string, { undoBatches = false } = {}, db: ArgentikDb = defaultDb,
): Promise<void> {
  const tables = [db.sessions, db.filmRuns, db.stepRuns, db.evaluations, db.batches, db.batchUsages];
  await db.transaction('rw', tables, async () => {
    const film = await db.filmRuns.get(filmRunId);
    if (!film) throw new Error('Film introuvable.');
    const session = await db.sessions.get(film.sessionId);
    if (session?.status === 'inProgress') {
      throw new Error('Séance en cours : la terminer ou l’abandonner avant de supprimer.');
    }
    await db.evaluations.where('filmRunId').equals(filmRunId).delete();
    await db.filmRuns.delete(filmRunId);
    if (await db.filmRuns.where('sessionId').equals(film.sessionId).count()) return;

    for (const usage of await db.batchUsages.where('sessionId').equals(film.sessionId).toArray()) {
      const batch = await db.batches.get(usage.batchId);
      if (!batch) continue;
      // Invariant utilisé à l'import : compteur = solde initial + usages enregistrés.
      await db.batches.update(batch.id, undoBatches ? {
        filmCount: Math.max(0, batch.filmCount - usage.films),
        availableVolumeMl: Math.min(
          batch.initialVolumeMl, batch.availableVolumeMl + usage.withdrawnMl - usage.returnedMl,
        ),
      } : { initialFilmCount: batch.initialFilmCount + usage.films });
    }
    await db.batchUsages.where('sessionId').equals(film.sessionId).delete();
    await db.stepRuns.where('sessionId').equals(film.sessionId).delete();
    await db.sessions.delete(film.sessionId);
  });
}
