import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { ArgentikDb, seedDatabase } from '../infrastructure/db';
import { IDS, SEED_EQUIPMENT } from '../seed/catalog';

describe('base locale', () => {
  const db = new ArgentikDb('test');
  afterEach(async () => { await db.delete(); await db.open(); });

  it('s’initialise sans doublon quand on rejoue le seed', async () => {
    await seedDatabase(db);
    await seedDatabase(db);
    expect(await db.films.count()).toBe(2);
    expect(await db.recipes.count()).toBe(2);
    expect(await db.archiveNamespaces.count()).toBe(1);
  });

  it('n’écrase pas une donnée modifiée', async () => {
    await seedDatabase(db);
    await db.films.update(IDS.pan200, { favorite: false });
    await seedDatabase(db);
    expect((await db.films.get(IDS.pan200))?.favorite).toBe(false);
  });

  it('met à niveau le premier profil de cuve, sans capacité', async () => {
    await db.equipment.add({ ...SEED_EQUIPMENT, capacityMl: null });
    await seedDatabase(db);
    expect((await db.equipment.get(IDS.tank))?.capacityMl).toBe(500);
  });

  it('interdit deux pellicules avec le même code d’archive', async () => {
    const run = { sessionId: 's', archiveCode: 'AL-2026-TEST-0001' } as never as Parameters<typeof db.filmRuns.add>[0];
    await db.filmRuns.add({ ...run, id: '1' });
    await expect(db.filmRuns.add({ ...run, id: '2' })).rejects.toThrow();
  });
});
