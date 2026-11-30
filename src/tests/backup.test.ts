import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { applyImport, backupFileName, buildBackup, markBackup, previewImport } from '../application/backup';
import { activeBatch, createBatch, reconcileBatch } from '../application/batches';
import { completeManualStep, createSession, finishStep, startDrain, startStep } from '../application/session';
import { parseBackup, type BackupFile, type BackupScope } from '../domain/backup';
import type { ImportOptions } from '../domain/importPlan';
import type { StepId } from '../domain/types';
import { ArgentikDb, seedDatabase } from '../infrastructure/db';
import { IDS } from '../seed/catalog';

const PAN400 = 'a1000000-0000-4000-8000-000000000302';
const t0 = new Date('2026-11-30T15:00:00Z');
const at = (s: number) => new Date(t0.getTime() + s * 1000);
const options = (extra: Partial<ImportOptions> = {}): ImportOptions =>
  ({ reference: 'merge', history: 'merge', settings: false, choices: {}, ...extra });

let n = 0;
const open = async () => {
  const db = new ArgentikDb(`backup-${n++}`);
  await seedDatabase(db);
  return db;
};
let a: ArgentikDb;
beforeEach(async () => { a = await open(); });

const jugs = async (db: ArgentikDb) => {
  for (const chemicalId of [IDS.adostop, IDS.rapidFixer]) {
    await createBatch({ chemicalId, preparedAt: '2026-11-28', initialVolumeMl: 1000, availableVolumeMl: 1000, initialFilmCount: 2 }, db);
  }
};

/** Un cycle complet jusqu'au séchage. */
async function develop(db: ArgentikDb, description = 'Nantes') {
  const id = await createSession({
    recipeId: PAN400, format: '120', targetSeconds: 690, prewash: false, measuredTempC: 20,
    film: { description, captureDate: '', captureDateEnd: '' }, checkedChemicalIds: [IDS.adostop, IDS.rapidFixer],
  }, t0, db);
  const session = (await db.sessions.get(id))!;
  let clock = 0;
  for (const step of session.steps) {
    if (step.mode === 'manual') {
      await completeManualStep(id, step.id, at(clock += 10), db);
    } else {
      const stepId: StepId = step.id;
      await startStep(id, stepId, at(clock += 10), db);
      await startDrain(id, stepId, at(clock += step.durationSec!), db);
      await finishStep(id, stepId, step.role === 'stop' || step.role === 'fixer' ? { type: 'return', returnedMl: 500 } : undefined, at(clock += 5), db);
    }
  }
  return id;
}

async function exported(db: ArgentikDb, scope: BackupScope = 'full'): Promise<BackupFile> {
  const text = JSON.stringify(await buildBackup(scope, at(10_000), db));
  const result = parseBackup(text);
  if (!result.ok) throw new Error(result.errors.join(' '));
  return result.file;
}

const dump = async (db: ArgentikDb) => (await buildBackup('full', at(0), db)).data;
const edit = (file: BackupFile, change: (f: BackupFile) => void) => {
  const copy = structuredClone(file);
  change(copy);
  return copy;
};

describe('lecture d’une sauvegarde', () => {
  it('relit sans perte tout ce que l’application écrit', async () => {
    await jugs(a);
    await develop(a);
    const raw = JSON.parse(JSON.stringify(await buildBackup('full', at(10_000), a)));
    expect(JSON.parse(JSON.stringify(await exported(a)))).toEqual(raw);
    expect(raw.data.filmRuns).toHaveLength(1);
    expect(raw.data.batchUsages).toHaveLength(2);
  });

  it('refuse un fichier illisible, étranger, plus récent, incomplet ou incohérent', async () => {
    await jugs(a);
    await develop(a);
    const good = await buildBackup('full', t0, a);
    const refuse = (value: unknown, message: RegExp) => {
      const r = parseBackup(typeof value === 'string' ? value : JSON.stringify(value));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.join(' ')).toMatch(message);
    };
    refuse('{', /JSON lisible/);
    refuse({ app: 'autre' }, /pas une sauvegarde/);
    refuse({ ...good, schemaVersion: 3 }, /plus récente/);
    refuse({ ...good, data: { ...good.data, sessions: undefined } }, /sessions/);
    refuse({ ...good, data: { ...good.data, sessions: [] } }, /référence introuvable/);
    refuse({ ...good, data: { ...good.data, filmRuns: [...good.data.filmRuns, ...good.data.filmRuns] } }, /double/);
    refuse(edit(good, (f) => { f.data.films[0]!.source!.url = 'javascript:alert(1)'; }), /adresse de source/);
    refuse(edit(good, (f) => { f.data.recipes[0]!.durationSec = -1; }), /durationSec/);
  });

  it('exporte les données de référence sans activité', async () => {
    await jugs(a);
    await develop(a);
    const file = await exported(a, 'reference');
    expect(file.data.sessions).toEqual([]);
    expect(file.data.batches).toEqual([]);
    expect(file.data.recipes.length).toBe(4);
  });

  it('date le nom de fichier et garde la date de sauvegarde sur l’appareil', async () => {
    expect(backupFileName('sauvegarde', new Date(2026, 10, 30, 9, 5))).toBe('argentiklab-sauvegarde-2026-11-30-0905.json');
    await markBackup(t0, a);
    expect((await a.settings.get('app'))!.lastBackupAt).toBe(t0.toISOString());
    expect((await exported(a)).data.settings!.lastBackupAt).toBeUndefined();
  });
});

describe('import', () => {
  it('restaure sur un appareil neuf, puis reste sans effet à la réimportation', async () => {
    await jugs(a);
    await develop(a);
    const file = await exported(a);
    const b = await open();
    const localSegment = (await b.archiveNamespaces.get('default'))!.segment;
    await applyImport(file, options(), b);
    expect(await b.sessions.count()).toBe(1);
    expect((await b.filmRuns.toArray())[0]!.archiveCode).toBe(file.data.filmRuns[0]!.archiveCode);
    // La série locale ne change pas, celle du fichier est conservée avec son compteur.
    expect((await b.archiveNamespaces.get('default'))!.segment).toBe(localSegment);
    expect((await b.archiveNamespaces.get(file.data.archiveNamespaces[0]!.segment))!.counter).toBe(1);
    expect((await b.batches.toArray()).map((x) => x.status)).toEqual(['checkRequired', 'checkRequired']);

    const before = await dump(b);
    const again = await applyImport(file, options(), b);
    expect(again.conflicts).toEqual([]);
    expect(again.counts.history.added + again.counts.history.updated).toBe(0);
    expect(await dump(b)).toEqual(before);
  });

  it('un bidon importé doit être rapproché avant un cycle', async () => {
    await jugs(a);
    const b = await open();
    await applyImport(await exported(a), options(), b);
    await expect(develop(b)).rejects.toThrow('à confirmer');
    for (const batch of await b.batches.toArray()) await reconcileBatch(batch.id, 900, at(20), b);
    expect((await activeBatch(IDS.rapidFixer, b))!.availableVolumeMl).toBe(900);
    await develop(b);
  });

  it('l’aperçu n’écrit rien', async () => {
    await jugs(a);
    await develop(a);
    const b = await open();
    const before = await dump(b);
    const plan = await previewImport(await exported(a), options(), b);
    expect(plan.counts.history.added).toBeGreaterThan(0);
    expect(await dump(b)).toEqual(before);
  });

  it('garde la version locale d’un conflit, sauf choix explicite', async () => {
    await jugs(a);
    await develop(a);
    const file = edit(await exported(a), (f) => {
      f.data.filmRuns[0]!.description = 'Version du fichier';
      f.data.recipes[0]!.comment = 'Autre commentaire';
    });
    const plan = await applyImport(file, options(), a);
    expect(plan.conflicts).toHaveLength(2);
    expect((await a.filmRuns.toArray())[0]!.description).toBe('Nantes');
    const choices = Object.fromEntries(plan.conflicts.map((c) => [c.key, 'file' as const]));
    await applyImport(file, options({ choices }), a);
    expect((await a.filmRuns.toArray())[0]!.description).toBe('Version du fichier');
    expect((await a.recipes.get(file.data.recipes[0]!.id))!.comment).toBe('Autre commentaire');
  });

  it('signale la collision de numéro et n’écrit rien', async () => {
    await jugs(a);
    await develop(a);
    const file = edit(await exported(a), (f) => {
      const [session, film] = [f.data.sessions[0]!, f.data.filmRuns[0]!];
      session.id = 'autre-seance';
      film.id = 'autre-film';
      film.sessionId = session.id;
      f.data.stepRuns = [];
      f.data.batchUsages = [];
    });
    const before = await dump(a);
    const plan = await previewImport(file, options(), a);
    expect(plan.blocked.join(' ')).toContain(file.data.filmRuns[0]!.archiveCode);
    await expect(applyImport(file, options(), a)).rejects.toThrow('deux films différents');
    expect(await dump(a)).toEqual(before);
    // Sans l'historique du fichier, l'import reste possible.
    await applyImport(file, options({ history: 'keep' }), a);
  });

  it('annule tout si une écriture échoue', async () => {
    await jugs(a);
    await develop(a);
    const file = edit(await exported(a), (f) => { f.data.films[0]!.character = 'Modifié'; });
    const b = await open();
    const before = await dump(b);
    const fail = () => { throw new Error('panne'); };
    b.evaluations.hook('creating', fail);
    file.data.evaluations = [{ id: 'e', filmRunId: file.data.filmRuns[0]!.id, evaluatedAt: t0.toISOString(), updatedAt: t0.toISOString() }];
    await expect(applyImport(file, options({ reference: 'replace' }), b)).rejects.toThrow();
    b.evaluations.hook('creating').unsubscribe(fail);
    expect(await dump(b)).toEqual(before);
  });

  it('conserve l’historique local quand seul le catalogue est importé', async () => {
    await jugs(a);
    await develop(a);
    const b = await open();
    await jugs(b);
    await develop(b, 'Local');
    await applyImport(await exported(a), options({ history: 'keep', reference: 'replace' }), b);
    expect((await b.filmRuns.toArray()).map((f) => f.description)).toEqual(['Local']);
    expect((await b.batches.toArray()).every((x) => x.status === 'active')).toBe(true);
  });

  it('remplace l’historique sans recycler les numéros déjà attribués', async () => {
    await jugs(a);
    await develop(a);
    const reference = await exported(a, 'reference');
    const plan = await previewImport(reference, options({ history: 'replace' }), a);
    expect(plan.removedSessions).toBe(1);
    await applyImport(reference, options({ history: 'replace' }), a);
    expect(await a.sessions.count()).toBe(0);
    expect(await a.filmRuns.count()).toBe(0);
    expect((await a.archiveNamespaces.get('default'))!.counter).toBe(1);
    await jugs(a);
    await develop(a);
    expect((await a.filmRuns.toArray())[0]!.archiveCode).toMatch(/-0002$/);
  });

  it('importe une séance en cours comme interrompue, de façon répétable', async () => {
    await jugs(a);
    await createSession({ recipeId: PAN400, format: '120', targetSeconds: 690, prewash: false, checkedChemicalIds: [IDS.adostop, IDS.rapidFixer] }, t0, a);
    const file = await exported(a);
    await expect(applyImport(file, options(), a)).rejects.toThrow('séance est en cours');
    const b = await open();
    await applyImport(file, options(), b);
    expect((await b.sessions.toArray())[0]!.status).toBe('aborted');
    expect((await applyImport(file, options(), b)).conflicts).toEqual([]);
  });

  it('recalcule les compteurs d’un bidon partagé sans les additionner deux fois', async () => {
    await jugs(a);
    const b = await open();
    await applyImport(await exported(a), options(), b);
    for (const batch of await b.batches.toArray()) await reconcileBatch(batch.id, 1000, at(1), b);
    await develop(a);
    await develop(b);
    await applyImport(await exported(a), options(), b);
    const fix = (await b.batches.toArray()).find((x) => x.chemicalId === IDS.rapidFixer)!;
    expect(fix.filmCount).toBe(4); // solde initial 2 + 2 films distincts
    expect(fix.status).toBe('checkRequired');
    await applyImport(await exported(a), options(), b);
    expect((await b.batches.get(fix.id))!.filmCount).toBe(4);
  });

  it('archive sans supprimer ce qui manque au fichier, et reprend les réglages sur demande', async () => {
    await a.settings.update('app', { palette: 'blue' });
    const file = edit(await exported(a, 'reference'), (f) => {
      f.data.recipes = f.data.recipes.filter((r) => r.developerId === IDS.adonal);
    });
    const b = await open();
    await applyImport(file, options({ reference: 'replace', history: 'keep' }), b);
    expect(await b.recipes.count()).toBe(4);
    expect((await b.recipes.filter((r) => !r.active).count())).toBe(2);
    expect((await b.settings.get('app'))!.palette).toBeUndefined();
    await applyImport(file, options({ settings: true }), b);
    expect((await b.settings.get('app'))!.palette).toBe('blue');
  });
});
