import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { correctMeasure, createVariant, markTested, saveEvaluation } from '../application/evaluation';
import { createBatch } from '../application/batches';
import { applyImport, buildBackup } from '../application/backup';
import { completeManualStep, createSession, finishStep, startDrain, startStep, updateFilmInfo } from '../application/session';
import { clampFontScale, paletteCss, PALETTES } from '../domain/appearance';
import { parseBackup } from '../domain/backup';
import { filterHistory, NO_FILTER, type HistoryRow } from '../domain/history';
import { labelContent, labelLayout, paginate } from '../domain/label';
import { developSeconds, temperatureC } from '../domain/measures';
import { validationBadges } from '../domain/recipes';
import { ArgentikDb, seedDatabase } from '../infrastructure/db';
import { IDS, SEED_RECIPES } from '../seed/catalog';

const PAN200 = SEED_RECIPES[0]!.id;
const PAN400 = SEED_RECIPES[1]!.id;
const t0 = new Date('2026-11-30T15:00:00Z');
const at = (s: number) => new Date(t0.getTime() + s * 1000);

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x! + 0.05) / (y! + 0.05);
};
// Valeurs de texte définies dans app.css.
const TEXT = { light: ['#18181b', '#55545b'], dark: ['#f5f3ed', '#b7b4ac'] };

describe('apparence', () => {
  it.each(PALETTES.flatMap((p) => (['light', 'dark'] as const).map((mode) => [p.id, mode, p[mode]] as const)))(
    'palette %s %s : contraste AA', (_id, mode, c) => {
      expect(contrast(c.onAccent, c.accent)).toBeGreaterThanOrEqual(4.5);
      for (const background of [c.surface, c.raised]) {
        expect(contrast(c.link, background)).toBeGreaterThanOrEqual(4.5);
        for (const text of TEXT[mode]) expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
      }
    });

  it('propose au moins les palettes du cahier des charges et borne la taille', () => {
    expect(PALETTES.map((p) => p.id)).toEqual(expect.arrayContaining(['amber', 'blue', 'sage', 'mono']));
    expect(paletteCss()).toContain(":root[data-theme='dark'][data-palette='blue']");
    expect([clampFontScale(0.2), clampFontScale(3), clampFontScale(Number.NaN)]).toEqual([0.85, 1.5, 1]);
  });
});

describe('recettes essayées', () => {
  it('PAN 200 testée en 135, PAN 400 en 120, l’autre format à valider', () => {
    const labels = (i: number, f: '135' | '120') => validationBadges(SEED_RECIPES[i]!, f).map((b) => b.label);
    expect(labels(0, '135')).toEqual(['Testée en 135']);
    expect(labels(0, '120')).toEqual(['À valider en 120']);
    expect(labels(1, '120')).toEqual(['Testée en 120']);
    const never = { ...SEED_RECIPES[0]!, testedFormats: undefined };
    expect(validationBadges(never, '135').map((b) => b.label)).toEqual(['À valider']);
  });

  it('complète une base créée avec la version précédente', async () => {
    const old = new Dexie('v2');
    old.version(1).stores({
      films: 'id, brand', chemicals: 'id, role', recipes: 'id, filmId, developerId, parentRecipeId',
      equipment: 'id', batches: 'id, chemicalId, status',
      batchUsages: 'id, sessionId, batchId, &[sessionId+stepId+batchId]', sessions: 'id, status, developedAt',
      filmRuns: 'id, sessionId, &archiveCode, captureDate', stepRuns: 'id, sessionId, &[sessionId+stepId]',
      evaluations: 'id, filmRunId', archiveNamespaces: 'id', settings: 'id',
    });
    old.version(2).stores({});
    await old.table('recipes').bulkAdd(SEED_RECIPES.map(({ testedFormats: _t, ...r }) => r));
    old.close();
    const db = new ArgentikDb('v2');
    expect((await db.recipes.get(PAN200))!.testedFormats).toEqual(['135']);
    expect((await db.recipes.get(PAN400))!.testedFormats).toEqual(['120']);
  });
});

describe('étiquettes', () => {
  it('A4 : 8 étiquettes de 90 × 60 mm centrées', () => {
    expect(labelLayout(90, 60)).toMatchObject({ cols: 2, rows: 4, perPage: 8, marginLeftMm: 15, marginTopMm: 28.5 });
    expect(labelLayout(1000, 1)).toMatchObject({ widthMm: 200, heightMm: 50, cols: 1 });
  });

  it('saute les emplacements utilisés et pagine', () => {
    expect(paginate(['a', 'b'], 8, 8)).toEqual([[null, null, null, null, null, null, null, 'a'], ['b']]);
    expect(paginate([], 8)).toEqual([]);
  });
});

describe('retour d’expérience', () => {
  let db: ArgentikDb;
  let n = 0;
  let sessionId: string;
  let filmId: string;

  beforeEach(async () => {
    db = new ArgentikDb(`phase3-${n++}`);
    await seedDatabase(db);
    for (const chemicalId of [IDS.adostop, IDS.rapidFixer]) {
      await createBatch({ chemicalId, preparedAt: '2026-11-28', initialVolumeMl: 1000, availableVolumeMl: 1000, initialFilmCount: 0 }, db);
    }
    sessionId = await createSession({
      recipeId: PAN400, format: '120', targetSeconds: 759, prewash: false,
      checkedChemicalIds: [IDS.adostop, IDS.rapidFixer],
    }, t0, db);
    filmId = (await db.filmRuns.toArray())[0]!.id;
  });

  const run = async () => {
    let clock = 0;
    for (const step of (await db.sessions.get(sessionId))!.steps) {
      if (step.mode === 'manual') await completeManualStep(sessionId, step.id, at(clock += 10), db);
      else {
        await startStep(sessionId, step.id, at(clock += 10), db);
        await startDrain(sessionId, step.id, at(clock += step.durationSec!), db);
        await finishStep(sessionId, step.id, step.role === 'stop' || step.role === 'fixer' ? { type: 'return', returnedMl: 500 } : undefined, at(clock += 5), db);
      }
    }
  };
  const rows = async (): Promise<HistoryRow[]> => [{
    film: (await db.filmRuns.get(filmId))!, session: (await db.sessions.get(sessionId))!,
    evaluation: await db.evaluations.get(filmId),
  }];
  const develop = async () => (await db.stepRuns.get(`${sessionId}:develop`))!;

  it('refuse évaluation et correction pendant la séance', async () => {
    await expect(saveEvaluation(filmId, { rating: 4, evaluatedAt: t0.toISOString() }, t0, db)).rejects.toThrow('après la séance');
    await expect(correctMeasure(sessionId, 'tempC', 20, 'oubli', t0, db)).rejects.toThrow('après la séance');
  });

  it('enregistre puis modifie l’évaluation sans toucher aux mesures, et l’exporte avec le même code', async () => {
    await run();
    const before = [await db.sessions.get(sessionId), await develop()];
    await expect(saveEvaluation(filmId, { observations: '  ', evaluatedAt: t0.toISOString() }, t0, db)).rejects.toThrow('au moins un');
    await saveEvaluation(filmId, { contrast: 'tooContrasty', observations: 'Hautes lumières difficiles', evaluatedAt: at(1).toISOString() }, at(1), db);
    await saveEvaluation(filmId, { contrast: 'balanced', rating: 4, evaluatedAt: at(1).toISOString() }, at(2), db);
    expect(await db.evaluations.count()).toBe(1);
    const saved = (await db.evaluations.get(filmId))!;
    expect(saved).toMatchObject({ contrast: 'balanced', rating: 4, updatedAt: at(2).toISOString() });
    expect(saved.observations).toBeUndefined();
    expect([await db.sessions.get(sessionId), await develop()]).toEqual(before);

    const parsed = parseBackup(JSON.stringify(await buildBackup('full', at(3), db)));
    if (!parsed.ok) throw new Error(parsed.errors.join(' '));
    const other = new ArgentikDb(`phase3-other-${n}`);
    await seedDatabase(other);
    await applyImport(parsed.file, { reference: 'merge', history: 'merge', settings: false, choices: {} }, other);
    const code = (await db.filmRuns.get(filmId))!.archiveCode;
    const film = (await other.filmRuns.where('archiveCode').equals(code).first())!;
    expect((await other.evaluations.where('filmRunId').equals(film.id).first())!.rating).toBe(4);
  });

  it('trace une correction et conserve la valeur d’origine', async () => {
    await run();
    await expect(correctMeasure(sessionId, 'tempC', 21, ' ', at(1), db)).rejects.toThrow('motif');
    await correctMeasure(sessionId, 'tempC', 21, 'Thermomètre relu', at(1), db);
    await correctMeasure(sessionId, 'developSec', 770, 'Vidange tardive', at(2), db);
    const session = (await db.sessions.get(sessionId))!;
    expect(session.measuredTempC).toBeUndefined();
    expect((await develop()).actualDurationSec).toBe(759);
    expect([temperatureC(session), developSeconds(session, await develop())]).toEqual([21, 770]);
    expect(session.corrections!.map((c) => [c.from, c.to])).toEqual([[undefined, 21], [759, 770]]);
    expect(parseBackup(JSON.stringify(await buildBackup('full', at(3), db))).ok).toBe(true);
  });

  it('étiquette : valeurs réelles, inconnues non inventées, description abrégée', async () => {
    const film = (await db.filmRuns.get(filmId))!;
    const unknown = labelContent(film, (await db.sessions.get(sessionId))!, undefined);
    expect(Object.fromEntries(unknown.lines)).toMatchObject({
      'Prise de vue': 'non renseigné', Développement: 'non renseigné', 'Temp.': 'non renseigné', 'Durée réelle': 'non renseigné',
    });
    await run();
    await updateFilmInfo(filmId, { description: 'Portraits '.repeat(30), captureDate: '2026-11-24', location: 'Classeur 1' }, db);
    const label = labelContent((await db.filmRuns.get(filmId))!, (await db.sessions.get(sessionId))!, await develop(), 80);
    expect(Object.fromEntries(label.lines)).toMatchObject({
      Film: 'Kentmere PAN 400 | 120 | ISO 400', 'Prise de vue': '24/11/2026', 'Durée réelle': '12:39',
    });
    expect(label.truncated).toBe(true);
    expect(label.description.length).toBeLessThanOrEqual(80);
    expect(label.code).toBe(film.archiveCode);
  });

  it('crée une variante personnelle une seule fois, sans modifier la séance ni la recette', async () => {
    await run();
    const original = await db.recipes.get(PAN400);
    const id = await createVariant(filmId, db);
    expect(await createVariant(filmId, db)).toBe(id);
    const variant = (await db.recipes.get(id))!;
    expect(variant).toMatchObject({ durationSec: 759, sourceType: 'personal', parentRecipeId: PAN400, formats: ['120'], validation: 'untested' });
    expect(variant.source).toBeUndefined();
    expect(variant.testedFormats).toBeUndefined();
    expect(await db.recipes.get(PAN400)).toEqual(original);
    await markTested(id, '120', db);
    await markTested(id, '120', db);
    expect((await db.recipes.get(id))!.testedFormats).toEqual(['120']);
    expect(parseBackup(JSON.stringify(await buildBackup('full', at(3), db))).ok).toBe(true);
  });

  it('recherche par numéro de pochette et filtre l’historique', async () => {
    await run();
    await updateFilmInfo(filmId, { description: 'Été à Nantes', captureDate: '2026-11-20', captureDateEnd: '2026-11-24' }, db);
    const [row] = await rows();
    const find = async (f: Partial<typeof NO_FILTER>) => filterHistory(await rows(), { ...NO_FILTER, ...f }).length;
    expect(await find({ query: `  ${row!.film.archiveCode.toLowerCase()} `, format: '135' })).toBe(1);
    expect(await find({ query: 'ete' })).toBe(1);
    expect(await find({ format: '135' })).toBe(0);
    expect(await find({ status: 'toEvaluate' })).toBe(1);
    expect(await find({ status: 'evaluated' })).toBe(0);
    expect(await find({ dateKind: 'captured', from: '2026-11-23', to: '2026-11-30' })).toBe(1);
    expect(await find({ dateKind: 'captured', from: '2026-11-25' })).toBe(0);
    expect(await find({ from: '2026-12-01' })).toBe(0);
  });
});
