import { BACKUP_APP, checkRelations, SCHEMA_VERSION, type BackupData, type BackupFile, type BackupScope } from '../domain/backup';
import { planImport, type ImportOptions, type ImportPlan, type TableName } from '../domain/importPlan';
import { db as defaultDb, seedDatabase, type ArgentikDb } from '../infrastructure/db';

const allTables = (db: ArgentikDb) => [
  db.films, db.chemicals, db.recipes, db.equipment, db.batches, db.batchUsages, db.sessions, db.filmRuns,
  db.stepRuns, db.evaluations, db.archiveNamespaces, db.settings,
];

async function readAll(db: ArgentikDb): Promise<BackupData> {
  return {
    films: await db.films.toArray(),
    chemicals: await db.chemicals.toArray(),
    recipes: await db.recipes.toArray(),
    equipment: await db.equipment.toArray(),
    batches: await db.batches.toArray(),
    batchUsages: await db.batchUsages.toArray(),
    sessions: await db.sessions.toArray(),
    filmRuns: await db.filmRuns.toArray(),
    stepRuns: await db.stepRuns.toArray(),
    evaluations: await db.evaluations.toArray(),
    archiveNamespaces: await db.archiveNamespaces.toArray(),
    settings: await db.settings.get('app'),
  };
}

/** Lecture cohérente de la base, dans une seule transaction. */
export async function buildBackup(
  scope: BackupScope, now = new Date(), db: ArgentikDb = defaultDb,
): Promise<BackupFile> {
  const data = await db.transaction('r', allTables(db), () => readAll(db));
  const settings = data.settings && { ...data.settings, lastBackupAt: undefined };
  const reference = {
    films: data.films, chemicals: data.chemicals, recipes: data.recipes, equipment: data.equipment, settings,
  };
  return {
    app: BACKUP_APP, schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), scope,
    data: (scope === 'full' ? { ...data, ...reference } : reference) as BackupData,
  };
}

export function backupFileName(kind: 'sauvegarde' | 'reference' | 'avant-import', now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  return `argentiklab-${kind}-${date}-${two(now.getHours())}${two(now.getMinutes())}.json`;
}

export const markBackup = (now = new Date(), db: ArgentikDb = defaultDb) =>
  db.settings.update('app', { lastBackupAt: now.toISOString() });

/** Aperçu : aucune écriture. */
export async function previewImport(
  file: BackupFile, options: ImportOptions, db: ArgentikDb = defaultDb,
): Promise<ImportPlan> {
  return planImport(await db.transaction('r', allTables(db), () => readAll(db)), file, options);
}

/** Applique l'import en une transaction : tout est écrit, ou rien. */
export async function applyImport(
  file: BackupFile, options: ImportOptions, db: ArgentikDb = defaultDb,
): Promise<ImportPlan> {
  const invalid = checkRelations(file.data);
  if (invalid.length) throw new Error(invalid[0]);
  return db.transaction('rw', allTables(db), async () => {
    const plan = planImport(await readAll(db), file, options);
    if (plan.blocked.length) throw new Error(plan.blocked.join(' '));
    const table = (name: TableName) => db.table(name);
    for (const name of plan.clear) await table(name).clear();
    for (const [name, ids] of Object.entries(plan.remove) as [TableName, string[]][]) {
      if (ids.length) await table(name).bulkDelete(ids);
    }
    for (const [name, rows] of Object.entries(plan.put) as [TableName, unknown[]][]) {
      if (rows.length) await table(name).bulkPut(rows);
    }
    if (plan.settings) await db.settings.put(plan.settings);
    await seedDatabase(db);
    return plan;
  });
}
