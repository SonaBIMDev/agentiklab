import type { BatchCheck, ChemicalBatch } from '../domain/types';
import { db as defaultDb, type ArgentikDb } from '../infrastructure/db';

export interface NewBatch {
  chemicalId: string;
  preparedAt: string; // YYYY-MM-DD
  initialVolumeMl: number;
  availableVolumeMl: number;
  initialFilmCount: number;
  freshClearingSec?: number;
}

/** Enregistre un nouveau bidon. Le précédent lot actif du même produit est écarté mais reste consultable. */
export async function createBatch(input: NewBatch, db: ArgentikDb = defaultDb): Promise<string> {
  const { initialVolumeMl: initial, availableVolumeMl: available, initialFilmCount: films } = input;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.preparedAt)) throw new Error('Date de préparation manquante.');
  if (!(initial > 0) || !(available >= 0) || available > initial) throw new Error('Volumes incohérents.');
  if (!Number.isInteger(films) || films < 0) throw new Error('Nombre de films incorrect.');

  return db.transaction('rw', [db.batches, db.chemicals], async () => {
    const chemical = await db.chemicals.get(input.chemicalId);
    if (!chemical || chemical.reuse !== 'reusable') throw new Error('Ce produit ne se conserve pas en bidon.');
    await db.batches.where('chemicalId').equals(input.chemicalId)
      .filter((b) => b.status === 'active')
      .modify((b) => { b.status = 'discarded'; b.notes = 'Remplacé par un nouveau lot.'; });
    const id = crypto.randomUUID();
    await db.batches.add({
      ...input, id, dilutionParts: chemical.dilutionParts, filmCount: films, checks: [], status: 'active',
    });
    return id;
  });
}

export async function activeBatch(chemicalId: string, db: ArgentikDb = defaultDb): Promise<ChemicalBatch | undefined> {
  return db.batches.where('chemicalId').equals(chemicalId).filter((b) => b.status === 'active').first();
}

export async function recordCheck(batchId: string, check: BatchCheck, db: ArgentikDb = defaultDb): Promise<void> {
  await db.batches.where('id').equals(batchId).modify((b) => {
    b.checks.push(check);
    if (!check.ok) b.status = 'exhausted';
    // Un test réalisé avant tout usage sert de référence « bain neuf ».
    if (check.kind === 'clearing' && b.freshClearingSec === undefined && b.filmCount === 0) {
      b.freshClearingSec = check.clearingSec;
    }
  });
}

/**
 * Rapprochement d'un lot importé : l'utilisateur confirme que c'est le bidon présent et relève son volume.
 * Un autre lot actif du même produit est alors écarté.
 */
export async function reconcileBatch(
  batchId: string, availableVolumeMl: number, now = new Date(), db: ArgentikDb = defaultDb,
): Promise<void> {
  await db.transaction('rw', db.batches, async () => {
    const batch = await db.batches.get(batchId);
    if (!batch || batch.status !== 'checkRequired') throw new Error('Ce lot n’est plus à rapprocher.');
    if (!(availableVolumeMl >= 0) || availableVolumeMl > batch.initialVolumeMl) {
      throw new Error(`Volume attendu entre 0 et ${batch.initialVolumeMl} ml.`);
    }
    await db.batches.where('chemicalId').equals(batch.chemicalId).filter((b) => b.status === 'active')
      .modify((b) => { b.status = 'discarded'; b.notes = 'Remplacé par un lot importé confirmé.'; });
    await db.batches.update(batchId, {
      status: 'active', availableVolumeMl,
      checks: [...batch.checks, { at: now.toISOString(), kind: 'confirmation', ok: true }],
    });
  });
}

export async function discardBatch(batchId: string, reason: string, db: ArgentikDb = defaultDb): Promise<void> {
  await db.batches.update(batchId, { status: 'discarded', notes: reason });
}
