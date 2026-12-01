import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { applyImport, buildBackup, previewImport } from '../application/backup';
import { createBatch, recordCheck } from '../application/batches';
import {
  deleteChemical, deleteRecipe, removeFilm, saveChemical, saveFilm, saveRecipe, selectBathChemical,
  type ChemicalInput, type RecipeInput,
} from '../application/catalog';
import { saveManualFilm } from '../application/history';
import { createSession } from '../application/session';
import { parseBackup, type BackupFile } from '../domain/backup';
import { batchHealth } from '../domain/batches';
import { bathChemical } from '../domain/chemicals';
import type { ImportOptions } from '../domain/importPlan';
import { compatibleRecipes } from '../domain/recipes';
import type { Chemical, Recipe } from '../domain/types';
import { ArgentikDb, seedDatabase } from '../infrastructure/db';
import { IDS, RETIRED, SEED_CHEMICALS, SEED_RECIPES } from '../seed/catalog';

const t0 = new Date('2026-12-01T10:00:00Z');
const options: ImportOptions = { reference: 'merge', history: 'merge', settings: false, choices: {} };
let n = 0;
let db: ArgentikDb;
const open = async () => {
  const x = new ArgentikDb(`catalog-${n++}`);
  await seedDatabase(x);
  return x;
};
beforeEach(async () => { db = await open(); });

const reread = (file: BackupFile) => {
  const result = parseBackup(JSON.stringify(file));
  if (!result.ok) throw new Error(result.errors.join(' '));
  return result.file;
};

/** Le produit et les recettes tels que la version 0.4.0 les livrait. */
const oldDeveloper: Chemical = {
  id: RETIRED.developerId, role: 'developer', brand: 'ILFORD', name: 'DD-X', dilutionParts: 4, reuse: 'singleUse', active: true,
};
const oldRecipes: Recipe[] = RETIRED.recipeIds.map((id, i) => ({
  ...SEED_RECIPES[i]!, id, developerId: RETIRED.developerId, dilutionParts: 4, testedFormats: undefined,
}));

const fixer = (extra: Partial<ChemicalInput> = {}): ChemicalInput => ({
  role: 'fixer', brand: 'Marque', name: 'Fix', dilutionParts: 4, bathSeconds: 240, ...extra,
});
const recipe = (filmId: string, developerId: string, extra: Partial<RecipeInput> = {}): RecipeInput => ({
  filmId, developerId, formats: ['135'], ei: 100, dilutionParts: 0, tempC: 21, durationSec: 420,
  inversions: 4, windowSec: 10, intervalSec: 60, sourceType: 'personal', ...extra,
});

describe('retrait du DD-X', () => {
  it('n’est plus livré', () => {
    expect(SEED_CHEMICALS.map((c) => c.id)).not.toContain(IDS.ddx);
    expect(SEED_RECIPES.map((r) => r.developerId)).toEqual([IDS.adonal, IDS.adonal]);
  });

  it('disparaît d’une base existante où il n’a pas servi', async () => {
    await db.chemicals.add(oldDeveloper);
    await db.recipes.bulkAdd(oldRecipes);
    await seedDatabase(db);
    expect(await db.chemicals.get(IDS.ddx)).toBeUndefined();
    expect(await db.recipes.count()).toBe(2);
  });

  it('est seulement masqué s’il figure dans l’historique', async () => {
    await db.chemicals.add(oldDeveloper);
    await db.recipes.bulkAdd(oldRecipes);
    await saveManualFilm({
      filmId: IDS.pan200, format: '135', ei: 200, developedOn: '2026-11-01', developer: { developerId: IDS.ddx },
    }, undefined, t0, db);
    await seedDatabase(db);
    expect((await db.chemicals.get(IDS.ddx))!.active).toBe(false);
    expect((await db.recipes.where('developerId').equals(IDS.ddx).toArray()).every((r) => !r.active)).toBe(true);
    // La sauvegarde reste lisible et le restitue sur un autre appareil.
    const other = await open();
    await applyImport(reread(await buildBackup('full', t0, db)), options, other);
    expect((await other.chemicals.get(IDS.ddx))!.active).toBe(false);
  });

  it('ne revient pas à l’import d’une sauvegarde antérieure', async () => {
    const file = await buildBackup('full', t0, db);
    file.schemaVersion = 2;
    file.data.chemicals.push(oldDeveloper);
    file.data.recipes.push(...oldRecipes);
    const plan = await previewImport(reread(file), options, db);
    expect(plan.counts.reference.added).toBe(0);
    await applyImport(reread(file), options, db);
    expect(await db.chemicals.get(IDS.ddx)).toBeUndefined();
    expect(await db.recipes.count()).toBe(2);
  });

  it('migre une base de la version 3 sans perte', async () => {
    const old = new Dexie('v3-publiee');
    const stores = {
      films: 'id, brand', chemicals: 'id, role', recipes: 'id, filmId, developerId, parentRecipeId', equipment: 'id',
      batches: 'id, chemicalId, status', batchUsages: 'id, sessionId, batchId, &[sessionId+stepId+batchId]',
      sessions: 'id, status, developedAt', filmRuns: 'id, sessionId, &archiveCode, captureDate',
      stepRuns: 'id, sessionId, &[sessionId+stepId]', evaluations: 'id, filmRunId', archiveNamespaces: 'id',
      settings: 'id',
    };
    old.version(1).stores(stores);
    old.version(2).stores({});
    old.version(3).stores({});
    await old.table('chemicals').add(oldDeveloper);
    await old.table('recipes').bulkAdd(oldRecipes);
    old.close();
    const upgraded = new ArgentikDb('v3-publiee');
    await seedDatabase(upgraded);
    expect(await upgraded.chemicals.get(IDS.ddx)).toBeUndefined();
    expect(await upgraded.feedback.count()).toBe(0);
  });
});

describe('produits ajoutés', () => {
  it('impose le mode d’emploi selon l’usage et exige les valeurs nécessaires', async () => {
    await expect(saveChemical(fixer({ bathSeconds: undefined }), undefined, db)).rejects.toThrow('durée du bain');
    await expect(saveChemical(fixer({ dilutionParts: undefined }), undefined, db)).rejects.toThrow('dilution');
    await expect(saveChemical(fixer({ dilutionParts: NaN }), undefined, db)).rejects.toThrow('dilution');
    await expect(saveChemical(fixer({ limits: { replaceDays: NaN } }), undefined, db)).rejects.toThrow('capacité');
    await expect(saveChemical(fixer({ brand: ' ' }), undefined, db)).rejects.toThrow('marque');
    const id = await saveChemical(
      { role: 'developer', brand: 'Marque', name: 'Rev', dilutionParts: 0, bathSeconds: 99, limits: { replaceDays: 3 } },
      undefined, db,
    );
    const developer = (await db.chemicals.get(id))!;
    expect(developer).toMatchObject({ reuse: 'singleUse', active: true, dilutionParts: 0 });
    expect(developer.bathSeconds).toBeUndefined();
    expect(developer.limits).toBeUndefined();
    await expect(saveChemical({ role: 'developer', brand: 'marque', name: 'REV', dilutionParts: 1 }, undefined, db))
      .rejects.toThrow('existe déjà');
    await expect(saveChemical(fixer(), IDS.rapidFixer, db)).rejects.toThrow('ne se modifie pas');
  });

  it('n’emploie qu’un produit à la fois pour un bain', async () => {
    const id = await saveChemical(fixer(), undefined, db);
    expect(bathChemical(await db.chemicals.toArray(), 'fixer')!.id).toBe(IDS.rapidFixer);
    await selectBathChemical(id, db);
    const all = await db.chemicals.toArray();
    expect(bathChemical(all, 'fixer')!.id).toBe(id);
    expect(all.filter((c) => c.role === 'fixer' && c.active)).toHaveLength(1);
    await expect(deleteChemical(id, db)).rejects.toThrow('en choisir un autre');
    await selectBathChemical(IDS.rapidFixer, db);
    await deleteChemical(id, db);
    expect(await db.chemicals.get(id)).toBeUndefined();
  });

  it('n’applique pas les limites d’un autre fabricant', async () => {
    const id = await saveChemical(fixer(), undefined, db);
    const batchId = await createBatch({
      chemicalId: id, preparedAt: '2025-01-01', initialVolumeMl: 1000, availableVolumeMl: 1000, initialFilmCount: 40,
    }, db);
    const context = { now: t0, neededMl: 500, films: 1, fixSeconds: 240 };
    const read = async () => batchHealth((await db.batches.get(batchId))!, (await db.chemicals.get(id))!, context);
    expect((await read()).blocking).toEqual([]);
    expect((await read()).warnings.join(' ')).toMatch(/conservation non renseignée.*Capacité non renseignée/is);
    await saveChemical(fixer({ limits: { replaceDays: 30, filmsPerLitre: 10 } }), id, db);
    expect((await read()).blocking.join(' ')).toMatch(/Capacité atteinte \(10 films\).*à remplacer/s);
  });
});

describe('pellicules et recettes ajoutées', () => {
  it('valide la saisie, puis conduit une séance complète avec des produits ajoutés', async () => {
    await expect(saveFilm({ brand: 'M', name: 'F', nominalIso: undefined, formats: ['135'] }, undefined, db))
      .rejects.toThrow('ISO');
    await expect(saveFilm({ brand: 'M', name: 'F', nominalIso: 100, formats: [] }, undefined, db)).rejects.toThrow('format');
    await expect(saveFilm({ brand: 'kentmere', name: 'pan 200', nominalIso: 200, formats: ['135'] }, undefined, db))
      .rejects.toThrow('existe déjà');
    const filmId = await saveFilm({ brand: 'Marque', name: 'Film', nominalIso: 100, formats: ['135'] }, undefined, db);
    const developerId = await saveChemical(
      { role: 'developer', brand: 'Marque', name: 'Rev', dilutionParts: 0 }, undefined, db);
    for (const [bad, message] of [
      [{ durationSec: null }, 'temps'], [{ ei: undefined }, 'exposition'], [{ sourceType: undefined }, 'origine'],
      [{ windowSec: 90 }, 'Agitation'], [{ url: 'javascript:alert(1)' }, 'Adresse'], [{ developerId: IDS.adostop }, 'Révélateur'],
      [{ formats: ['120'] }, 'format'],
    ] as const) {
      await expect(saveRecipe(recipe(filmId, developerId, bad as never), undefined, t0, db)).rejects.toThrow(message);
    }
    const recipeId = await saveRecipe(
      recipe(filmId, developerId, { url: 'https://exemple.fr/notice.pdf' }), undefined, t0, db);
    expect(compatibleRecipes(await db.recipes.toArray(), { filmId, format: '135', ei: 100 })).toHaveLength(1);

    const fixerId = await saveChemical(fixer({ use: true }), undefined, db);
    const jug = (chemicalId: string) => createBatch(
      { chemicalId, preparedAt: '2026-12-01', initialVolumeMl: 1000, availableVolumeMl: 1000, initialFilmCount: 0 }, db);
    await jug(IDS.adostop);
    const fixBatch = await jug(fixerId);
    // 130 s : plus de la moitié des 240 s de ce fixateur, alors que 300 s l'auraient accepté.
    await recordCheck(fixBatch, { at: t0.toISOString(), kind: 'clearing', ok: true, clearingSec: 130 }, db);
    const input = {
      recipeId, format: '135' as const, targetSeconds: 420, prewash: true, checkedChemicalIds: [IDS.adostop, fixerId],
    };
    await expect(createSession(input, t0, db)).rejects.toThrow('240 s');
    await recordCheck(fixBatch, { at: t0.toISOString(), kind: 'clearing', ok: true, clearingSec: 60 }, db);
    const sessionId = await createSession(input, t0, db);
    const { steps } = (await db.sessions.get(sessionId))!;
    expect(steps.find((s) => s.id === 'fix')).toMatchObject({ chemicalId: fixerId, durationSec: 240 });
    expect(steps.find((s) => s.id === 'develop')).toMatchObject({ product: 'Marque Rev 1+0', waterMl: 0 });
    expect(steps.find((s) => s.id === 'prewash')!.note).toBeUndefined();

    // L'historique protège ce qu'il cite, et la sauvegarde restitue les ajouts.
    await expect(removeFilm(filmId, db)).rejects.toThrow('historique');
    await expect(deleteChemical(developerId, db)).rejects.toThrow('recette');
    await deleteRecipe(recipeId, db);
    await expect(deleteChemical(developerId, db)).rejects.toThrow('historique');
    const other = await open();
    await applyImport(reread(await buildBackup('full', t0, db)), options, other);
    expect((await other.chemicals.get(fixerId))!.bathSeconds).toBe(240);
    expect((await other.films.get(filmId))!.name).toBe('Film');
  });

  it('remet « à valider » une recette dont les consignes changent', async () => {
    const id = await saveRecipe(recipe(IDS.pan200, IDS.adonal), undefined, t0, db);
    await db.recipes.update(id, { testedFormats: ['135'] });
    await saveRecipe(recipe(IDS.pan200, IDS.adonal, { comment: 'Note' }), id, t0, db);
    expect(await db.recipes.get(id)).toMatchObject({ version: 1, testedFormats: ['135'] });
    await saveRecipe(recipe(IDS.pan200, IDS.adonal, { durationSec: 450 }), id, t0, db);
    const changed = (await db.recipes.get(id))!;
    expect(changed).toMatchObject({ version: 2, validation: 'untested' });
    expect(changed.testedFormats).toBeUndefined();
    await expect(saveRecipe(recipe(IDS.pan200, IDS.adonal), SEED_RECIPES[0]!.id, t0, db)).rejects.toThrow('ne se modifie pas');
  });

  it('supprime une pellicule jamais développée avec ses recettes', async () => {
    const filmId = await saveFilm({ brand: 'M', name: 'F', nominalIso: 100, formats: ['135'] }, undefined, db);
    await saveRecipe(recipe(filmId, IDS.adonal), undefined, t0, db);
    await removeFilm(filmId, db);
    expect(await db.recipes.where('filmId').equals(filmId).count()).toBe(0);
    await expect(removeFilm(IDS.pan200, db)).rejects.toThrow('ne se modifie pas');
  });
});
