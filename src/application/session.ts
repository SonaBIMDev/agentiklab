/**
 * Cas d'usage d'une séance. Chaque transition est une transaction : double START, deux onglets ou
 * rechargement ne peuvent ni relancer un chrono ni compter deux fois un film dans un bain.
 */
import { batchHealth } from '../domain/batches';
import { formatArchiveCode } from '../domain/archive';
import { buildProcessPlan, FIX_SECONDS } from '../domain/process';
import { expectedRender, percentFromSeconds } from '../domain/simulation';
import { withDefaults } from '../domain/settings';
import { checkVolume, findConfiguration } from '../domain/tank';
import type {
  ChemicalUsage, DevelopmentSession, FilmFormat, FilmRun, ProcessStep, StepEvent, StepId, StepRun,
} from '../domain/types';
import { db as defaultDb, type ArgentikDb } from '../infrastructure/db';

export interface FilmInfo {
  camera?: string;
  captureDate?: string;
  captureDateEnd?: string;
  description?: string;
  /** Emplacement de rangement des négatifs. */
  location?: string;
}

export interface NewSession {
  recipeId: string;
  format: FilmFormat;
  targetSeconds: number;
  prewash: boolean;
  measuredTempC?: number;
  film?: FilmInfo;
  /** Produits réutilisables dont l'utilisateur a confirmé le contrôle. */
  checkedChemicalIds: string[];
}

export type Destination =
  | { type: 'return'; returnedMl: number }
  | { type: 'discardFraction' }
  | { type: 'discardBatch'; reason: string };

export const runId = (sessionId: string, stepId: StepId) => `${sessionId}:${stepId}`;

export async function createSession(input: NewSession, now = new Date(), db: ArgentikDb = defaultDb): Promise<string> {
  const tables = [db.sessions, db.filmRuns, db.recipes, db.films, db.chemicals, db.equipment, db.batches,
    db.settings, db.archiveNamespaces];
  return db.transaction('rw', tables, async () => {
    if (await db.sessions.where('status').equals('inProgress').count()) {
      throw new Error('Une séance est déjà en cours : la reprendre ou l’abandonner.');
    }
    const recipe = await db.recipes.get(input.recipeId);
    const film = recipe && (await db.films.get(recipe.filmId));
    const equipment = (await db.equipment.toArray())[0];
    const config = equipment && findConfiguration(equipment, input.format, 1);
    const namespace = await db.archiveNamespaces.get('default');
    if (!recipe || !film || !equipment || !config || !namespace || !recipe.formats.includes(input.format)) {
      throw new Error('Sélection invalide.');
    }
    if (!Number.isInteger(input.targetSeconds) || input.targetSeconds <= 0) throw new Error('Temps invalide.');
    if (checkVolume(equipment, config, config.developerVolumeMl) !== 'ok'
      || checkVolume(equipment, config, config.bathVolumeMl) !== 'ok') {
      throw new Error('Volume hors des limites de la cuve.');
    }

    const chemicals = await db.chemicals.toArray();
    const settings = withDefaults(await db.settings.get('app'));
    const steps = buildProcessPlan({
      recipe, chemicals, config, targetSeconds: input.targetSeconds, prewash: input.prewash,
      wettingSec: settings.wettingSec, filmBrand: film.brand,
    });

    for (const step of steps) {
      if (step.role !== 'stop' && step.role !== 'fixer') continue;
      const batch = await db.batches.where('chemicalId').equals(step.chemicalId!)
        .filter((b) => b.status === 'active').first();
      if (!batch) {
        const imported = await db.batches.where('chemicalId').equals(step.chemicalId!)
          .filter((b) => b.status === 'checkRequired').count();
        throw new Error(imported
          ? `Bidon importé à confirmer dans l'écran Chimie : ${step.product}.`
          : `Aucun bidon enregistré pour ${step.product}.`);
      }
      const chemical = chemicals.find((c) => c.id === step.chemicalId)!;
      const health = batchHealth(batch, chemical, {
        now, neededMl: step.volumeMl!, films: 1, fixSeconds: step.durationSec ?? FIX_SECONDS,
      });
      if (health.blocking.length) throw new Error(`${step.title} : ${health.blocking.join(' ')}`);
      if (!input.checkedChemicalIds.includes(step.chemicalId!)) throw new Error(`${step.title} : contrôle à confirmer.`);
      await db.batches.update(batch.id, {
        checks: [...batch.checks, { at: now.toISOString(), kind: 'confirmation', ok: true }],
      });
    }

    const id = crypto.randomUUID();
    const percent = percentFromSeconds(recipe.durationSec, input.targetSeconds);
    await db.sessions.add({
      id, status: 'inProgress', createdAt: now.toISOString(), recipeSnapshot: recipe, equipmentSnapshot: equipment,
      baseSeconds: recipe.durationSec, adjustmentPercent: percent, expectedRender: expectedRender(percent),
      targetSeconds: input.targetSeconds, steps, prewash: input.prewash, measuredTempC: input.measuredTempC,
    });
    const counter = namespace.counter + 1;
    await db.archiveNamespaces.update(namespace.id, { counter });
    await db.filmRuns.add({
      ...input.film, id: crypto.randomUUID(), sessionId: id, filmSnapshot: film, format: input.format, ei: recipe.ei,
      archiveCode: formatArchiveCode(namespace.prefix, now.getFullYear(), namespace.segment, counter),
    });
    return id;
  });
}

/** Première étape non terminée. */
export function currentStep(session: DevelopmentSession, runs: StepRun[]): ProcessStep | undefined {
  return session.steps.find((s) => runs.find((r) => r.stepId === s.id)?.status !== 'done');
}

async function requireCurrent(db: ArgentikDb, sessionId: string, stepId: StepId) {
  const session = await db.sessions.get(sessionId);
  if (!session || session.status !== 'inProgress') throw new Error('Cette séance n’est plus en cours.');
  const runs = await db.stepRuns.where('sessionId').equals(sessionId).toArray();
  const step = currentStep(session, runs);
  return { session, step: step?.id === stepId ? step : undefined, run: runs.find((r) => r.stepId === stepId) };
}

/** START. Sans effet si l'étape tourne déjà. Ne refuse jamais un bain pour son état : le film est dans la cuve. */
export async function startStep(sessionId: string, stepId: StepId, now = new Date(), db: ArgentikDb = defaultDb) {
  await db.transaction('rw', [db.sessions, db.stepRuns, db.batches, db.batchUsages, db.filmRuns], async () => {
    const { session, step, run } = await requireCurrent(db, sessionId, stepId);
    if (run) return;
    if (!step || step.mode !== 'timed') throw new Error('Cette étape ne peut pas être démarrée.');
    const at = now.toISOString();
    const events: StepEvent[] = [];

    if (step.role === 'stop' || step.role === 'fixer') {
      const batch = await db.batches.where('chemicalId').equals(step.chemicalId!)
        .filter((b) => b.status === 'active').first();
      if (batch) {
        const films = await db.filmRuns.where('sessionId').equals(sessionId).count();
        const withdrawnMl = Math.min(step.volumeMl!, batch.availableVolumeMl);
        await db.batchUsages.add({
          id: `${sessionId}:${stepId}:${batch.id}`, sessionId, stepId, batchId: batch.id, films,
          filmEquivalents: films, withdrawnMl, returnedMl: 0, destination: 'pending', at,
        });
        await db.batches.update(batch.id, {
          filmCount: batch.filmCount + films,
          availableVolumeMl: batch.availableVolumeMl - withdrawnMl,
          lastUsedAt: at,
        });
      } else {
        events.push({ type: 'noBatch', at, note: 'Aucun bidon actif : prélèvement non suivi.' });
      }
    }

    await db.stepRuns.add({
      id: runId(sessionId, stepId), sessionId, stepId, status: 'running', plannedSec: step.durationSec,
      startedAt: at, targetEndAt: new Date(now.getTime() + step.durationSec! * 1000).toISOString(),
      lastSeenAt: at, events,
    });
    if (stepId === 'develop') await db.sessions.update(session.id, { developedAt: at });
  });
}

/** « Vider maintenant ». Convention : la durée réelle va de START au début de la vidange. */
export async function startDrain(sessionId: string, stepId: StepId, now = new Date(), db: ArgentikDb = defaultDb) {
  await db.transaction('rw', [db.sessions, db.stepRuns], async () => {
    const { run } = await requireCurrent(db, sessionId, stepId);
    if (!run || run.status !== 'running') return;
    if (now.getTime() < Date.parse(run.targetEndAt!)) throw new Error('Le bain n’est pas terminé.');
    await db.stepRuns.update(run.id, {
      status: 'awaitingDrain', drainStartedAt: now.toISOString(),
      actualDurationSec: Math.round((now.getTime() - Date.parse(run.startedAt!)) / 1000),
    });
  });
}

async function applyDestination(db: ArgentikDb, usage: ChemicalUsage, d: Destination) {
  const batch = await db.batches.get(usage.batchId);
  if (!batch) throw new Error('Bidon introuvable.');
  if (d.type === 'return') {
    if (batch.status !== 'active') throw new Error('Ce bidon est écarté : le bain ne peut pas y être reversé.');
    if (!(d.returnedMl >= 0) || d.returnedMl > usage.withdrawnMl) {
      throw new Error(`Volume restitué attendu entre 0 et ${usage.withdrawnMl} ml.`);
    }
    await db.batches.update(batch.id, { availableVolumeMl: batch.availableVolumeMl + d.returnedMl });
    await db.batchUsages.update(usage.id, {
      returnedMl: d.returnedMl,
      destination: d.returnedMl === usage.withdrawnMl ? 'returned' : 'partiallyDiscarded',
    });
  } else if (d.type === 'discardFraction') {
    await db.batchUsages.update(usage.id, { destination: 'partiallyDiscarded' });
  } else {
    if (!d.reason.trim()) throw new Error('Indiquer pourquoi le lot entier est écarté.');
    await db.batches.update(batch.id, { status: 'discarded', notes: d.reason.trim() });
    await db.batchUsages.update(usage.id, { destination: 'batchDiscarded', reason: d.reason.trim() });
  }
}

const pendingUsages = (db: ArgentikDb, sessionId: string) =>
  db.batchUsages.where('sessionId').equals(sessionId).filter((u) => u.destination === 'pending').toArray();

/** « Bain vidé », avec la destination réellement choisie pour un bain réutilisable. */
export async function finishStep(
  sessionId: string, stepId: StepId, destination?: Destination, now = new Date(), db: ArgentikDb = defaultDb,
) {
  await db.transaction('rw', [db.sessions, db.stepRuns, db.batches, db.batchUsages], async () => {
    const { run } = await requireCurrent(db, sessionId, stepId);
    if (!run || run.status !== 'awaitingDrain') return;
    const usage = (await pendingUsages(db, sessionId)).find((u) => u.stepId === stepId);
    if (usage) {
      if (!destination) throw new Error('Choisir la destination du bain.');
      await applyDestination(db, usage, destination);
    }
    await db.stepRuns.update(run.id, { status: 'done', drainCompletedAt: now.toISOString() });
  });
}

/** Valide une manipulation. La mise en séchage fait passer la séance au statut « séchage ». */
export async function completeManualStep(
  sessionId: string, stepId: StepId, now = new Date(), db: ArgentikDb = defaultDb,
) {
  await db.transaction('rw', [db.sessions, db.stepRuns], async () => {
    const { step, run } = await requireCurrent(db, sessionId, stepId);
    if (run) return;
    if (!step || step.mode !== 'manual') throw new Error('Cette étape ne peut pas être validée.');
    const at = now.toISOString();
    await db.stepRuns.add({
      id: runId(sessionId, stepId), sessionId, stepId, status: 'done', drainCompletedAt: at, events: [],
    });
    if (stepId === 'drying') await db.sessions.update(sessionId, { status: 'drying' });
  });
}

export async function confirmDry(sessionId: string, now = new Date(), db: ArgentikDb = defaultDb) {
  await db.sessions.where('id').equals(sessionId).filter((s) => s.status === 'drying')
    .modify({ status: 'completed', completedAt: now.toISOString() });
}

/** Abandon explicite et documenté. Les codes d'archive et les compteurs de bains sont conservés. */
export async function abortSession(
  sessionId: string, reason: string, destinations: Record<string, Destination> = {}, now = new Date(),
  db: ArgentikDb = defaultDb,
) {
  if (!reason.trim()) throw new Error('Indiquer le motif de l’abandon.');
  await db.transaction('rw', [db.sessions, db.stepRuns, db.batches, db.batchUsages], async () => {
    const session = await db.sessions.get(sessionId);
    if (!session || session.status !== 'inProgress') return;
    for (const usage of await pendingUsages(db, sessionId)) {
      const destination = destinations[usage.id];
      if (!destination) throw new Error('Indiquer la destination du bain prélevé.');
      await applyDestination(db, usage, destination);
    }
    const at = now.toISOString();
    await db.stepRuns.where('sessionId').equals(sessionId).filter((r) => r.status !== 'done').modify((r) => {
      r.status = 'interrupted';
      r.actualDurationSec ??= Math.round((now.getTime() - Date.parse(r.startedAt!)) / 1000);
      r.events.push({ type: 'interrupted', at, note: reason.trim() });
    });
    await db.sessions.update(sessionId, { status: 'aborted', abortedAt: at, abortReason: reason.trim() });
  });
}

/** Mémorise que le chrono a été observé, avec les événements constatés (sans doublon). */
export async function heartbeat(id: string, now: Date, events: StepEvent[] = [], db: ArgentikDb = defaultDb) {
  await db.stepRuns.where('id').equals(id).filter((r) => r.status === 'running').modify((r) => {
    r.lastSeenAt = now.toISOString();
    for (const e of events) {
      if (e.atSec === undefined || !r.events.some((x) => x.type === e.type && x.atSec === e.atSec)) r.events.push(e);
    }
  });
}

export async function updateFilmInfo(filmRunId: string, info: FilmInfo, db: ArgentikDb = defaultDb) {
  await db.filmRuns.where('id').equals(filmRunId).modify((f: FilmRun) => { Object.assign(f, info); });
}
