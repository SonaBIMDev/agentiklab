import Dexie, { type EntityTable } from 'dexie';
import type {
  ArchiveNamespace, Chemical, ChemicalBatch, ChemicalUsage, DevelopmentEvaluation, DevelopmentSession,
  EquipmentProfile, Feedback, Film, FilmRun, Recipe, Settings, StepRun,
} from '../domain/types';
import { randomSegment } from '../domain/archive';
import { retiredInUse } from '../domain/retired';
import {
  ATELIER_TESTS, FOTONAL_NOTE, IDS, PAN200_COMMENT, PAN200_COMMENT_V1, RETIRED, SEED_CHEMICALS, SEED_EQUIPMENT,
  SEED_FILMS, SEED_RECIPES,
} from '../seed/catalog';

export class ArgentikDb extends Dexie {
  films!: EntityTable<Film, 'id'>;
  chemicals!: EntityTable<Chemical, 'id'>;
  recipes!: EntityTable<Recipe, 'id'>;
  equipment!: EntityTable<EquipmentProfile, 'id'>;
  batches!: EntityTable<ChemicalBatch, 'id'>;
  batchUsages!: EntityTable<ChemicalUsage, 'id'>;
  sessions!: EntityTable<DevelopmentSession, 'id'>;
  filmRuns!: EntityTable<FilmRun, 'id'>;
  stepRuns!: EntityTable<StepRun, 'id'>;
  evaluations!: EntityTable<DevelopmentEvaluation, 'id'>;
  archiveNamespaces!: EntityTable<ArchiveNamespace, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  feedback!: EntityTable<Feedback, 'id'>;

  constructor(name = 'argentiklab') {
    super(name);
    // Ne jamais modifier une version publiée : ajouter version(2), version(3)… avec leur migration.
    this.version(1).stores({
      films: 'id, brand',
      chemicals: 'id, role',
      recipes: 'id, filmId, developerId, parentRecipeId',
      equipment: 'id',
      batches: 'id, chemicalId, status',
      batchUsages: 'id, sessionId, batchId, &[sessionId+stepId+batchId]',
      sessions: 'id, status, developedAt',
      filmRuns: 'id, sessionId, &archiveCode, captureDate',
      stepRuns: 'id, sessionId, &[sessionId+stepId]',
      evaluations: 'id, filmRunId',
      archiveNamespaces: 'id',
      settings: 'id',
    });
    // Version 2 : mêmes index ; précisions de la fiche atelier pour les bases déjà créées.
    this.version(2).stores({}).upgrade(async (tx) => {
      await tx.table<Chemical>('chemicals').where('id').equals(IDS.fotonal).modify((c) => {
        c.notes ??= FOTONAL_NOTE;
      });
      await tx.table<Recipe>('recipes').toCollection().modify((r) => {
        if (r.comment === PAN200_COMMENT_V1) r.comment = PAN200_COMMENT;
      });
    });
    // Version 3 : mêmes index ; essais réalisés à l'atelier sur les recettes initiales.
    this.version(3).stores({}).upgrade(async (tx) => {
      await tx.table<Recipe>('recipes').toCollection().modify((r) => {
        const tested = ATELIER_TESTS[r.id];
        if (tested) r.testedFormats ??= tested;
      });
    });
    // Version 4 : signalements (problèmes et idées).
    this.version(4).stores({ feedback: 'id, createdAt' });
  }
}

export const db = new ArgentikDb();

/** Ajoute les données initiales manquantes sans jamais écraser une donnée existante. Rejouable sans doublon. */
export async function seedDatabase(target: ArgentikDb = db): Promise<void> {
  await target.transaction(
    'rw',
    [target.films, target.chemicals, target.recipes, target.equipment, target.settings, target.archiveNamespaces,
      target.sessions, target.batches],
    async () => {
      const addMissing = async <T extends { id: string }>(
        table: { bulkGet(keys: string[]): PromiseLike<(T | undefined)[]>; bulkAdd(items: T[]): PromiseLike<unknown> },
        items: T[],
      ) => {
        const existing = await table.bulkGet(items.map((i) => i.id));
        const missing = items.filter((_, index) => !existing[index]);
        if (missing.length) await table.bulkAdd(missing);
      };
      await addMissing<Film>(target.films as never, SEED_FILMS);
      await addMissing<Chemical>(target.chemicals as never, SEED_CHEMICALS);
      await addMissing<Recipe>(target.recipes as never, SEED_RECIPES);
      await addMissing<EquipmentProfile>(target.equipment as never, [SEED_EQUIPMENT]);
      // Premier profil livré sans capacité (et avec deux films) : remplacé par le profil relevé sur la cuve.
      if ((await target.equipment.get(SEED_EQUIPMENT.id))?.capacityMl === null) {
        await target.equipment.put(SEED_EQUIPMENT);
      }
      await retireExamples(target);
      if (!(await target.settings.get('app'))) await target.settings.add({ id: 'app', theme: 'system' });
      if (!(await target.archiveNamespaces.get('default'))) {
        await target.archiveNamespaces.add({ id: 'default', prefix: 'AL', segment: randomSegment(), counter: 0 });
      }
    },
  );
}

/** Retire les exemples abandonnés des bases existantes ; s'ils ont servi, ils sont masqués. */
async function retireExamples(target: ArgentikDb): Promise<void> {
  const developer = await target.chemicals.get(RETIRED.developerId);
  if (!developer) return;
  const used = retiredInUse({
    sessions: await target.sessions.toArray(),
    batches: await target.batches.toArray(),
    recipes: await target.recipes.toArray(),
  });
  if (!used) {
    await target.recipes.bulkDelete(RETIRED.recipeIds);
    await target.chemicals.delete(developer.id);
    return;
  }
  await target.chemicals.update(developer.id, { active: false });
  await target.recipes.where('id').anyOf(RETIRED.recipeIds).modify({ active: false });
}
