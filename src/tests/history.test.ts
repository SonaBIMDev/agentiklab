import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { applyImport, buildBackup } from '../application/backup';
import { createBatch } from '../application/batches';
import { correctMeasure, createVariant, saveEvaluation } from '../application/evaluation';
import { deleteFilm, saveManualFilm, type ManualFilmInput } from '../application/history';
import { completeManualStep, createSession, finishStep, startDrain, startStep } from '../application/session';
import { parseBackup } from '../domain/backup';
import { filterHistory, NO_FILTER } from '../domain/history';
import { labelContent } from '../domain/label';
import { ArgentikDb, seedDatabase } from '../infrastructure/db';
import { IDS } from '../seed/catalog';

const PAN400 = 'a1000000-0000-4000-8000-000000000302';
const t0 = new Date('2026-11-30T15:00:00Z');
const at = (s: number) => new Date(t0.getTime() + s * 1000);
let n = 0;
let db: ArgentikDb;

const fresh = async () => {
  const d = new ArgentikDb(`history-${n++}`);
  await seedDatabase(d);
  return d;
};
beforeEach(async () => { db = await fresh(); });

const jug = (chemicalId: string, preparedAt = '2026-11-20') => createBatch(
  { chemicalId, preparedAt, initialVolumeMl: 1000, availableVolumeMl: 1000, initialFilmCount: 2 }, db,
);
const manual = (extra: Partial<ManualFilmInput> = {}): ManualFilmInput => ({
  filmId: IDS.pan200, format: '135', ei: 200, developedOn: '2026-11-22', ...extra,
});
const full = (extra: Partial<ManualFilmInput> = {}) => manual({
  developer: { developerId: IDS.adonal, dilutionParts: 25 }, durationSec: 600, tempC: 20,
  info: { description: 'Marché', camera: '', captureDate: '2026-11-15' }, ...extra,
});

async function content(id: string) {
  const film = (await db.filmRuns.get(id))!;
  const session = (await db.sessions.get(film.sessionId))!;
  const develop = (await db.stepRuns.where('sessionId').equals(session.id).toArray()).find((r) => r.stepId === 'develop');
  return { film, session, develop, label: labelContent(film, session, develop) };
}

/** Séance guidée jusqu'à la fixation comprise, puis abandon impossible : menée au séchage. */
async function guided() {
  await jug(IDS.adostop, '2026-11-28');
  await jug(IDS.rapidFixer, '2026-11-28');
  const id = await createSession({
    recipeId: PAN400, format: '120', targetSeconds: 690, prewash: false,
    checkedChemicalIds: [IDS.adostop, IDS.rapidFixer],
  }, t0, db);
  await completeManualStep(id, 'load', at(0), db);
  let clock = 10;
  for (const [step, seconds] of [['develop', 690], ['stop', 30], ['fix', 300]] as const) {
    await startStep(id, step, at(clock), db);
    await startDrain(id, step, at(clock + seconds), db);
    await finishStep(id, step, step === 'develop' ? undefined : { type: 'return', returnedMl: 400 }, at(clock + seconds + 5), db);
    clock += seconds + 20;
  }
  for (const step of ['rinse1', 'rinse2', 'rinse3'] as const) await completeManualStep(id, step, at(clock++), db);
  await startStep(id, 'wetting', at(clock), db);
  await startDrain(id, 'wetting', at(clock + 30), db);
  await finishStep(id, 'wetting', undefined, at(clock + 35), db);
  await completeManualStep(id, 'drying', at(clock + 40), db);
  return (await db.filmRuns.where('sessionId').equals(id).first())!;
}

describe('film saisi après coup', () => {
  it('reprend les informations déclarées sur la fiche et l’étiquette', async () => {
    const id = await saveManualFilm(full(), undefined, t0, db);
    const { film, session, label } = await content(id);
    expect(film.archiveCode).toMatch(/^AL-2026-\w{4}-0001$/);
    expect(film.camera).toBeUndefined();
    expect(session.status).toBe('completed');
    expect(session.recipeSnapshot).toBeUndefined();
    expect(label.lines).toEqual([
      ['Film', 'Kentmere PAN 200 | 135 | ISO 200'], ['Prise de vue', '15/11/2026'], ['Développement', '22/11/2026'],
      ['Révélateur', 'ADOX Adonal / Rodinal 1+25'], ['Temp.', '20 °C'], ['Durée réelle', '10:00'],
    ]);
  });

  it('n’invente rien quand seuls la pellicule et la date sont connus', async () => {
    const id = await saveManualFilm(manual(), undefined, t0, db);
    const { label, develop } = await content(id);
    expect(develop).toBeUndefined();
    expect(label.lines.slice(3).map(([, v]) => v)).toEqual(['non renseigné', 'non renseigné', 'non renseigné']);
  });

  it('accepte une pellicule et un révélateur hors catalogue, sans enrichir le catalogue', async () => {
    const id = await saveManualFilm(manual({
      filmId: undefined, otherFilm: { brand: 'Foma', name: 'Fomapan 100', nominalIso: 100 }, format: '120', ei: 100,
      developer: { developerName: ' ID-11 ', dilutionParts: 1 },
    }), undefined, t0, db);
    const { label } = await content(id);
    expect(label.lines[0]![1]).toBe('Foma Fomapan 100 | 120 | ISO 100');
    expect(label.lines[3]![1]).toBe('ID-11 1+1');
    expect(await db.films.count()).toBe(2);
  });

  it('refuse une saisie incohérente sans consommer de numéro', async () => {
    const bad: [Partial<ManualFilmInput>, RegExp][] = [
      [{ developedOn: '' }, /date de développement/],
      [{ developedOn: '2027-01-01' }, /date de développement/],
      [{ developer: { dilutionParts: 25 } }, /révélateur/],
      [{ filmId: undefined, otherFilm: { brand: '', name: 'x', nominalIso: 100 } }, /marque/],
      [{ durationSec: 0 }, /Durée/],
      [{ tempC: 200 }, /Température/],
      [{ countInBatchIds: ['absent'] }, /Bidon introuvable/],
    ];
    for (const [extra, message] of bad) await expect(saveManualFilm(manual(extra), undefined, t0, db)).rejects.toThrow(message);
    expect(await db.filmRuns.count()).toBe(0);
    expect(await db.sessions.count()).toBe(0);
    expect((await db.archiveNamespaces.get('default'))!.counter).toBe(0);
  });

  it('se modifie sans changer de numéro et efface les champs vidés', async () => {
    const id = await saveManualFilm(full(), undefined, t0, db);
    const before = await content(id);
    await saveManualFilm(manual({ info: { description: '' }, developedOn: '2026-11-23' }), id, at(60), db);
    const after = await content(id);
    expect(after.film.archiveCode).toBe(before.film.archiveCode);
    expect(after.film.description).toBeUndefined();
    expect(after.develop).toBeUndefined();
    expect(after.session.createdAt).toBe(before.session.createdAt);
    expect(after.label.lines[2]![1]).toBe('23/11/2026');
    expect(await db.sessions.count()).toBe(1);
  });

  it('s’évalue, mais ne définit ni recette ni correction', async () => {
    const id = await saveManualFilm(full(), undefined, t0, db);
    await saveEvaluation(id, { evaluatedAt: t0.toISOString(), rating: 4 }, t0, db);
    await expect(createVariant(id, db)).rejects.toThrow('recette');
    const { session } = await content(id);
    await expect(correctMeasure(session.id, 'tempC', 21, 'x', t0, db)).rejects.toThrow('saisie');
  });

  it('ne peut pas réécrire une séance conduite avec l’application', async () => {
    const film = await guided();
    await expect(saveManualFilm(manual(), film.id, t0, db)).rejects.toThrow('saisi après coup');
  });

  it('compte le film dans les bidons cochés, sans toucher au volume', async () => {
    const fix = await jug(IDS.rapidFixer);
    await saveManualFilm(manual({ countInBatchIds: [fix] }), undefined, t0, db);
    expect(await db.batches.get(fix)).toMatchObject({ filmCount: 3, initialFilmCount: 2, availableVolumeMl: 1000 });
  });

  it('refuse un bidon préparé après le développement', async () => {
    const fix = await jug(IDS.rapidFixer, '2026-11-25');
    await expect(saveManualFilm(manual({ countInBatchIds: [fix] }), undefined, t0, db)).rejects.toThrow('après la date');
    expect(await db.filmRuns.count()).toBe(0);
  });

  it('est classé selon sa date de développement', async () => {
    const recent = await saveManualFilm(manual({ developedOn: '2026-11-29' }), undefined, t0, db);
    await saveManualFilm(manual({ developedOn: '2026-10-01' }), undefined, at(5), db);
    const films = await db.filmRuns.toArray();
    const rows = await Promise.all(films.map(async (film) => ({ film, session: (await db.sessions.get(film.sessionId))! })));
    const found = filterHistory(rows, { ...NO_FILTER, from: '2026-11-01' });
    expect(found.map((r) => r.film.id)).toEqual([recent]);
  });

  it('passe par la sauvegarde et se réimporte ailleurs', async () => {
    const id = await saveManualFilm(full(), undefined, t0, db);
    const parsed = parseBackup(JSON.stringify(await buildBackup('full', t0, db)));
    if (!parsed.ok) throw new Error(parsed.errors.join(' '));
    const other = await fresh();
    await applyImport(parsed.file, { reference: 'merge', history: 'merge', settings: false, choices: {} }, other);
    expect((await other.filmRuns.get(id))?.description).toBe('Marché');
    expect((await other.sessions.toArray())[0]!.manual).toEqual({ developerId: IDS.adonal, dilutionParts: 25 });
  });

  it('reste lisible : une sauvegarde de version 1 est acceptée, une séance guidée incomplète refusée', async () => {
    await guided();
    const file = await buildBackup('full', t0, db);
    expect(parseBackup(JSON.stringify({ ...file, schemaVersion: 1 })).ok).toBe(true);
    const broken = structuredClone(file);
    delete broken.data.sessions[0]!.targetSeconds;
    const result = parseBackup(JSON.stringify(broken));
    expect(result.ok === false && result.errors.join(' ')).toMatch(/incomplètes/);
  });
});

describe('suppression d’un film', () => {
  const state = async () => [
    await db.filmRuns.count(), await db.sessions.count(), await db.stepRuns.count(), await db.evaluations.count(),
    await db.batchUsages.count(),
  ];

  it('efface le film et tout ce qui s’y rattache, sans réattribuer le numéro', async () => {
    const id = await saveManualFilm(full(), undefined, t0, db);
    await saveEvaluation(id, { evaluatedAt: t0.toISOString(), rating: 3 }, t0, db);
    await deleteFilm(id, {}, db);
    expect(await state()).toEqual([0, 0, 0, 0, 0]);
    const next = await saveManualFilm(manual(), undefined, t0, db);
    expect((await db.filmRuns.get(next))!.archiveCode).toMatch(/-0002$/);
  });

  it('conserve par défaut le passage compté dans les bidons', async () => {
    const film = await guided();
    const before = await db.batches.toArray();
    await deleteFilm(film.id, {}, db);
    expect(await state()).toEqual([0, 0, 0, 0, 0]);
    for (const batch of await db.batches.toArray()) {
      const old = before.find((b) => b.id === batch.id)!;
      expect(batch.filmCount).toBe(old.filmCount);
      expect(batch.availableVolumeMl).toBe(old.availableVolumeMl);
      // Invariant de l'import : solde initial + usages = compteur.
      expect(batch.initialFilmCount).toBe(batch.filmCount);
    }
  });

  it('rétablit compteurs et volumes pour un film qui n’est pas passé dans les bains', async () => {
    const film = await guided();
    await deleteFilm(film.id, { undoBatches: true }, db);
    for (const batch of await db.batches.toArray()) {
      expect(batch).toMatchObject({ filmCount: 2, initialFilmCount: 2, availableVolumeMl: 1000 });
    }
  });

  it('refuse la séance en cours', async () => {
    await jug(IDS.adostop, '2026-11-28');
    await jug(IDS.rapidFixer, '2026-11-28');
    await createSession({
      recipeId: PAN400, format: '120', targetSeconds: 690, prewash: false,
      checkedChemicalIds: [IDS.adostop, IDS.rapidFixer],
    }, t0, db);
    const film = (await db.filmRuns.toArray())[0]!;
    await expect(deleteFilm(film.id, {}, db)).rejects.toThrow('en cours');
    expect(await db.filmRuns.count()).toBe(1);
  });
});
