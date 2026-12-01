import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { createBatch, recordCheck } from '../application/batches';
import {
  abortSession, completeManualStep, confirmDry, createSession, currentStep, finishStep, heartbeat, runId,
  startDrain, startStep, type NewSession,
} from '../application/session';
import { batchHealth } from '../domain/batches';
import { agitationSchedule } from '../domain/timer';
import type { StepId } from '../domain/types';
import { ArgentikDb, seedDatabase } from '../infrastructure/db';
import { FOTONAL_NOTE, IDS, PAN200_COMMENT, PAN200_COMMENT_V1 } from '../seed/catalog';

const PAN400 = 'a1000000-0000-4000-8000-000000000302';
const PAN200 = 'a1000000-0000-4000-8000-000000000301';
const t0 = new Date('2026-11-30T15:00:00Z');
const at = (s: number) => new Date(t0.getTime() + s * 1000);
let n = 0;
let db: ArgentikDb;

const jug = (chemicalId: string, extra = {}) => createBatch(
  { chemicalId, preparedAt: '2026-11-28', initialVolumeMl: 1000, availableVolumeMl: 1000, initialFilmCount: 0, ...extra },
  db,
);
const input = (extra: Partial<NewSession> = {}): NewSession => ({
  recipeId: PAN400, format: '120', targetSeconds: 690, prewash: false,
  checkedChemicalIds: [IDS.adostop, IDS.rapidFixer], ...extra,
});

beforeEach(async () => {
  db = new ArgentikDb(`session-${n++}`);
  await seedDatabase(db);
});

async function ready() {
  const stop = await jug(IDS.adostop);
  const fix = await jug(IDS.rapidFixer);
  return { stop, fix };
}

/** Joue une étape chronométrée complète. */
async function timed(id: string, step: StepId, start: number, duration: number) {
  await startStep(id, step, at(start), db);
  await startDrain(id, step, at(start + duration), db);
  await finishStep(id, step, step === 'stop' || step === 'fix' ? { type: 'return', returnedMl: 500 } : undefined,
    at(start + duration + 20), db);
}

describe('création d’une séance', () => {
  it('exige un bidon enregistré et contrôlé', async () => {
    await expect(createSession(input(), t0, db)).rejects.toThrow('Aucun bidon');
    await ready();
    await expect(createSession(input({ checkedChemicalIds: [] }), t0, db)).rejects.toThrow('contrôle à confirmer');
    expect(await db.filmRuns.count()).toBe(0);
    expect((await db.archiveNamespaces.toArray())[0]!.counter).toBe(0);
  });

  it('prépare PAN 400/120 : 690 s, 500 ml, 19,23 + 480,77 ml, mouillant 30 s', async () => {
    await ready();
    const id = await createSession(input(), t0, db);
    const s = (await db.sessions.get(id))!;
    const dev = s.steps.find((x) => x.id === 'develop')!;
    expect(dev).toMatchObject({ durationSec: 690, volumeMl: 500 });
    expect(dev.concentrateMl).toBeCloseTo(19.23, 2);
    expect(dev.waterMl).toBeCloseTo(480.77, 2);
    expect(agitationSchedule(690, dev.agitation!)).toHaveLength(12);
    expect(s.steps.map((x) => x.durationSec).filter(Boolean)).toEqual([690, 30, 300, 30]);
    expect(s.steps.map((x) => x.id)).not.toContain('prewash');
    expect((await db.filmRuns.toArray())[0]!.archiveCode).toMatch(/^AL-2026-\w{4}-0001$/);
  });

  it('refuse une seconde séance active et ne recycle jamais un code', async () => {
    await ready();
    const first = await createSession(input(), t0, db);
    await expect(createSession(input(), t0, db)).rejects.toThrow('déjà en cours');
    await abortSession(first, 'essai', {}, at(1), db);
    await createSession(input(), at(2), db);
    expect((await db.filmRuns.toArray()).map((f) => f.archiveCode.slice(-4)).sort()).toEqual(['0001', '0002']);
  });
});

describe('cycle', () => {
  it('ignore un double START et ne compte le film qu’une fois', async () => {
    const { stop } = await ready();
    const id = await createSession(input(), t0, db);
    await completeManualStep(id, 'load', t0, db);
    await timed(id, 'develop', 0, 690);
    await Promise.all([startStep(id, 'stop', at(720), db), startStep(id, 'stop', at(721), db)]);
    await startStep(id, 'stop', at(725), db);
    expect((await db.stepRuns.get(runId(id, 'stop')))!.startedAt).toBe(at(720).toISOString());
    expect(await db.batchUsages.count()).toBe(1);
    expect(await db.batches.get(stop)).toMatchObject({ filmCount: 1, availableVolumeMl: 500 });
  });

  it('interdit de sauter une étape ou de vider avant la fin', async () => {
    await ready();
    const id = await createSession(input(), t0, db);
    await expect(startStep(id, 'develop', t0, db)).rejects.toThrow();
    await completeManualStep(id, 'load', t0, db);
    await startStep(id, 'develop', t0, db);
    await expect(startDrain(id, 'develop', at(689), db)).rejects.toThrow('pas terminé');
    await startDrain(id, 'develop', at(695), db);
    expect((await db.stepRuns.get(runId(id, 'develop')))!.actualDurationSec).toBe(695);
  });

  it('exige la destination d’un bain réutilisable et enregistre les choix', async () => {
    const { stop, fix } = await ready();
    const id = await createSession(input(), t0, db);
    await completeManualStep(id, 'load', t0, db);
    await timed(id, 'develop', 0, 690);
    await startStep(id, 'stop', at(800), db);
    await startDrain(id, 'stop', at(830), db);
    await expect(finishStep(id, 'stop', undefined, at(840), db)).rejects.toThrow('destination');
    await expect(finishStep(id, 'stop', { type: 'return', returnedMl: 600 }, at(840), db)).rejects.toThrow();
    await finishStep(id, 'stop', { type: 'return', returnedMl: 500 }, at(840), db);
    await startStep(id, 'fix', at(850), db);
    await startDrain(id, 'fix', at(1150), db);
    await finishStep(id, 'fix', { type: 'discardFraction' }, at(1160), db);
    expect(await db.batches.get(stop)).toMatchObject({ availableVolumeMl: 1000, filmCount: 1, status: 'active' });
    expect(await db.batches.get(fix)).toMatchObject({ availableVolumeMl: 500, filmCount: 1, status: 'active' });
    expect((await db.batchUsages.toArray()).map((u) => u.destination).sort()).toEqual(['partiallyDiscarded', 'returned']);
  });

  it('enchaîne PAN 400/120 puis PAN 200/135 sur les mêmes bidons, jusqu’au film sec', async () => {
    const { stop, fix } = await ready();
    for (const [k, extra] of [[0, {}], [1, { recipeId: PAN200, format: '135', targetSeconds: 600 }]] as const) {
      const base = k * 5000;
      const id = await createSession(input(extra), at(base), db);
      await completeManualStep(id, 'load', at(base), db);
      await timed(id, 'develop', base, k ? 600 : 690);
      await startStep(id, 'stop', at(base + 800), db);
      await startDrain(id, 'stop', at(base + 830), db);
      await finishStep(id, 'stop', { type: 'return', returnedMl: 500 }, at(base + 840), db);
      await timed(id, 'fix', base + 850, 300);
      for (const r of ['rinse1', 'rinse2', 'rinse3'] as const) await completeManualStep(id, r, at(base + 1200), db);
      await timed(id, 'wetting', base + 1300, 30);
      await completeManualStep(id, 'drying', at(base + 1400), db);
      expect((await db.sessions.get(id))!.status).toBe('drying');
      await confirmDry(id, at(base + 1500), db);
      const s = (await db.sessions.get(id))!;
      expect(s.status).toBe('completed');
      expect(currentStep(s, await db.stepRuns.where('sessionId').equals(id).toArray())).toBeUndefined();
    }
    for (const b of [stop, fix]) {
      expect(await db.batches.get(b)).toMatchObject({ filmCount: 2, availableVolumeMl: 1000 });
    }
  });

  it('à l’abandon, garde la durée écoulée, le compteur du bain et la destination', async () => {
    const { stop } = await ready();
    const id = await createSession(input(), t0, db);
    await completeManualStep(id, 'load', t0, db);
    await timed(id, 'develop', 0, 690);
    await startStep(id, 'stop', at(800), db);
    await expect(abortSession(id, 'cuve renversée', {}, at(812), db)).rejects.toThrow('destination');
    const usage = (await db.batchUsages.toArray())[0]!;
    await abortSession(id, 'cuve renversée', { [usage.id]: { type: 'discardBatch', reason: 'contaminé' } }, at(812), db);
    expect(await db.stepRuns.get(runId(id, 'stop'))).toMatchObject({ status: 'interrupted', actualDurationSec: 12 });
    expect(await db.batches.get(stop)).toMatchObject({ filmCount: 1, status: 'discarded' });
  });

  it('n’enregistre qu’une fois une agitation manquée', async () => {
    await ready();
    const id = await createSession(input(), t0, db);
    await completeManualStep(id, 'load', t0, db);
    await startStep(id, 'develop', t0, db);
    const event = { type: 'agitationMissed' as const, at: at(90).toISOString(), atSec: 60 };
    await heartbeat(runId(id, 'develop'), at(90), [event], db);
    await heartbeat(runId(id, 'develop'), at(91), [event], db);
    expect((await db.stepRuns.get(runId(id, 'develop')))!.events).toHaveLength(1);
  });
});

describe('contrôle des bidons (§8)', () => {
  const ctx = { now: new Date('2026-11-30T12:00:00'), neededMl: 500, films: 1, fixSeconds: 300 };
  const health = async (chemical: string, role: 'stop' | 'fixer', extra = {}) =>
    batchHealth((await db.batches.get(await jug(chemical, extra)))!, { id: chemical, role }, ctx);

  it('avertit à 7 jours et bloque à 14 jours pour l’arrêt', async () => {
    expect((await health(IDS.adostop, 'stop', { preparedAt: '2026-11-28' })).warnings).toEqual([]);
    expect((await health(IDS.adostop, 'stop', { preparedAt: '2026-11-23' })).warnings).toHaveLength(1);
    expect((await health(IDS.adostop, 'stop', { preparedAt: '2026-11-16' })).blocking).toHaveLength(1);
  });

  it('bloque un volume insuffisant ou une capacité atteinte', async () => {
    expect((await health(IDS.rapidFixer, 'fixer', { availableVolumeMl: 400 })).blocking[0]).toContain('Volume');
    expect((await health(IDS.rapidFixer, 'fixer', { initialFilmCount: 23 })).blocking).toEqual([]);
    expect((await health(IDS.rapidFixer, 'fixer', { initialFilmCount: 24 })).blocking[0]).toContain('Capacité');
  });

  it('demande un contrôle, puis bloque une clarification trop lente', async () => {
    const id = await jug(IDS.rapidFixer, { freshClearingSec: 40, initialFilmCount: 3 });
    const read = async () => batchHealth((await db.batches.get(id))!, { id: IDS.rapidFixer, role: 'fixer' }, ctx);
    expect((await read()).warnings[0]).toContain('Contrôle requis');
    await recordCheck(id, { at: t0.toISOString(), kind: 'clearing', ok: true, clearingSec: 60 }, db);
    expect((await read()).blocking).toEqual([]);
    await recordCheck(id, { at: t0.toISOString(), kind: 'clearing', ok: true, clearingSec: 90 }, db);
    expect((await read()).blocking).toHaveLength(1);
  });

  it('un nouveau bidon écarte l’ancien sans l’effacer', async () => {
    const first = await jug(IDS.adostop);
    await jug(IDS.adostop);
    expect((await db.batches.get(first))!.status).toBe('discarded');
    expect(await db.batches.count()).toBe(2);
  });
});

describe('migration', () => {
  it('complète une base créée par la version précédente', async () => {
    const old = new Dexie('ancienne');
    old.version(1).stores({
      films: 'id, brand', chemicals: 'id, role', recipes: 'id, filmId, developerId, parentRecipeId', equipment: 'id',
      batches: 'id, chemicalId, status', batchUsages: 'id, sessionId, batchId, &[sessionId+stepId+batchId]',
      sessions: 'id, status, developedAt', filmRuns: 'id, sessionId, &archiveCode, captureDate',
      stepRuns: 'id, sessionId, &[sessionId+stepId]', evaluations: 'id, filmRunId', archiveNamespaces: 'id',
      settings: 'id',
    });
    await old.table('chemicals').add({ id: IDS.fotonal, role: 'wetting' });
    await old.table('recipes').add({ id: PAN200, comment: PAN200_COMMENT_V1 });
    old.close();
    const upgraded = new ArgentikDb('ancienne');
    expect((await upgraded.chemicals.get(IDS.fotonal))!.notes).toBe(FOTONAL_NOTE);
    expect((await upgraded.recipes.get(PAN200))!.comment).toBe(PAN200_COMMENT);
  });
});
