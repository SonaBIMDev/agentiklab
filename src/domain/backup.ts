/** Format de sauvegarde JSON (cahier des charges §11) : lecture et validation, sans aucune écriture. */
import { z } from 'zod';
import type {
  ArchiveNamespace, Chemical, ChemicalBatch, ChemicalUsage, DevelopmentEvaluation, DevelopmentSession,
  EquipmentProfile, Film, FilmRun, Recipe, Settings, StepRun,
} from './types';
import { FONT_SCALE } from './appearance';

export const BACKUP_APP = 'argentiklab';
/**
 * 2 : films saisis après coup (séances sans consignes). 3 : produits ajoutés (durée de bain, limites, 1+0).
 * Les fichiers des versions précédentes restent lisibles.
 */
export const SCHEMA_VERSION = 3;
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024;

export type BackupScope = 'full' | 'reference';

export interface ReferenceData {
  films: Film[];
  chemicals: Chemical[];
  recipes: Recipe[];
  equipment: EquipmentProfile[];
}

export interface HistoryData {
  batches: ChemicalBatch[];
  batchUsages: ChemicalUsage[];
  sessions: DevelopmentSession[];
  filmRuns: FilmRun[];
  stepRuns: StepRun[];
  evaluations: DevelopmentEvaluation[];
}

export interface BackupData extends ReferenceData, HistoryData {
  archiveNamespaces: ArchiveNamespace[];
  settings?: Settings;
}

export interface BackupFile {
  app: typeof BACKUP_APP;
  schemaVersion: number;
  exportedAt: string;
  scope: BackupScope;
  data: BackupData;
}

const id = z.string().min(1).max(200);
const text = z.string().max(10_000);
const instant = z.string().max(40).refine((v) => !Number.isNaN(Date.parse(v)), 'horodatage illisible');
const civilDate = z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, 'date attendue au format AAAA-MM-JJ');
const num = z.number();
const positive = z.number().positive();
const natural = z.number().int().nonnegative();
/** N d'une dilution 1+N ; 0 : produit employé pur. */
const parts = z.number().nonnegative();
const format = z.enum(['135', '120']);
const formats = z.array(format).min(1);
const role = z.enum(['developer', 'stop', 'fixer', 'wetting']);
const stepId = z.enum(['load', 'prewash', 'develop', 'stop', 'fix', 'rinse1', 'rinse2', 'rinse3', 'wetting', 'drying']);
const list = <T extends z.ZodType>(item: T) => z.array(item).max(50_000);

const source = z.object({
  code: text, label: text,
  url: z.string().max(2000).refine((v) => /^https?:\/\//i.test(v) && URL.canParse(v), 'adresse de source non autorisée (http ou https)'),
  edition: text.optional(), page: text.optional(), verifiedAt: civilDate,
});

const film: z.ZodType<Film> = z.object({
  id, brand: text, name: text, nominalIso: positive, formats, process: text, character: text,
  source: source.optional(), favorite: z.boolean(), active: z.boolean(),
});

const limits = z.object({
  warnDays: positive.optional(), replaceDays: positive.optional(), filmsPerLitre: positive.optional(),
});

const chemical: z.ZodType<Chemical> = z.object({
  id, role, brand: text, name: text, dilutionParts: parts, reuse: z.enum(['singleUse', 'reusable']),
  minConcentrateMlPerFilm: positive.optional(), bathSeconds: positive.optional(), limits: limits.optional(),
  notes: text.optional(), source: source.optional(), active: z.boolean(),
});

const agitation = z.object({ inversions: natural, windowSec: num.nonnegative(), intervalSec: positive });

const recipe: z.ZodType<Recipe> = z.object({
  id, version: natural, filmId: id, formats, ei: positive, developerId: id, dilutionParts: parts, tempC: num,
  method: z.literal('inversion'), durationSec: z.number().int().positive(), agitation, prewash: z.boolean(),
  sourceType: z.enum(['manufacturer', 'community', 'personal', 'manual']), source: source.optional(),
  validation: z.enum(['untested', 'tested', 'validated']), testedFormats: z.array(format).optional(),
  comment: text.optional(), parentRecipeId: id.optional(), active: z.boolean(),
});

const equipment: z.ZodType<EquipmentProfile> = z.object({
  id, tankName: text, capacityMl: positive.nullable(),
  configurations: z.array(z.object({
    id, label: text, format, filmCount: z.number().int().positive(), minVolumeMl: positive,
    developerVolumeMl: positive, bathVolumeMl: positive,
  })).min(1),
});

const batch: z.ZodType<ChemicalBatch> = z.object({
  id, chemicalId: id, dilutionParts: parts, preparedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
  initialVolumeMl: positive, availableVolumeMl: num.nonnegative(), lastUsedAt: instant.optional(),
  initialFilmCount: natural, filmCount: natural, freshClearingSec: positive.optional(),
  checks: list(z.object({
    at: instant, kind: z.enum(['confirmation', 'color', 'clearing']), ok: z.boolean(), clearingSec: num.optional(),
  })),
  status: z.enum(['active', 'checkRequired', 'expired', 'exhausted', 'discarded']), notes: text.optional(),
});

const usage: z.ZodType<ChemicalUsage> = z.object({
  id, sessionId: id, stepId: id, batchId: id, films: natural, filmEquivalents: num.nonnegative(),
  withdrawnMl: num.nonnegative(), returnedMl: num.nonnegative(),
  destination: z.enum(['pending', 'returned', 'partiallyDiscarded', 'batchDiscarded']), reason: text.optional(),
  at: instant,
});

const step = z.object({
  id: stepId, number: natural, title: text, mode: z.enum(['timed', 'manual']), instructions: text,
  durationSec: positive.optional(), agitation: agitation.optional(), agitationText: text.optional(),
  role: role.optional(), chemicalId: id.optional(), product: text.optional(), volumeMl: num.optional(),
  concentrateMl: num.optional(), waterMl: num.optional(), bathStatus: text.optional(), destination: text.optional(),
  note: text.optional(), confirmLabel: text.optional(),
});

const session: z.ZodType<DevelopmentSession> = z.object({
  id, status: z.enum(['draft', 'inProgress', 'drying', 'completed', 'aborted']), createdAt: instant,
  developedAt: instant.optional(),
  manual: z.object({
    developerId: id.optional(), developerName: text.optional(), dilutionParts: parts.optional(),
  }).optional(),
  recipeSnapshot: recipe.optional(), equipmentSnapshot: equipment.optional(), baseSeconds: positive.optional(),
  adjustmentPercent: num.optional(), expectedRender: z.enum(['softer', 'reference', 'contrastier']).optional(),
  targetSeconds: positive.optional(),
  steps: z.array(step).min(1), prewash: z.boolean(), measuredTempC: num.optional(), completedAt: instant.optional(),
  abortedAt: instant.optional(), abortReason: text.optional(),
  corrections: list(z.object({
    at: instant, field: z.enum(['developSec', 'tempC']), from: num.optional(), to: num, reason: text.min(1),
  })).optional(),
}).refine(
  (s) => s.manual !== undefined || [s.recipeSnapshot, s.equipmentSnapshot, s.baseSeconds, s.adjustmentPercent,
    s.expectedRender, s.targetSeconds].every((v) => v !== undefined),
  'consignes de la séance incomplètes',
);

const filmRun: z.ZodType<FilmRun> = z.object({
  id, sessionId: id, archiveCode: z.string().min(1).max(60), filmSnapshot: film, format, ei: positive,
  camera: text.optional(), captureDate: civilDate.optional(), captureDateEnd: civilDate.optional(),
  description: text.optional(), location: text.optional(),
});

const stepRun: z.ZodType<StepRun> = z.object({
  id, sessionId: id, stepId: id, status: z.enum(['ready', 'running', 'elapsed', 'awaitingDrain', 'done', 'interrupted']),
  plannedSec: num.optional(), startedAt: instant.optional(), targetEndAt: instant.optional(),
  drainStartedAt: instant.optional(), drainCompletedAt: instant.optional(), actualDurationSec: num.optional(),
  lastSeenAt: instant.optional(),
  events: list(z.object({
    type: z.enum(['agitationConfirmed', 'agitationMissed', 'clockChange', 'noBatch', 'interrupted']), at: instant,
    atSec: num.optional(), note: text.optional(),
  })),
});

const evaluation: z.ZodType<DevelopmentEvaluation> = z.object({
  id, filmRunId: id, contrast: z.enum(['tooSoft', 'balanced', 'tooContrasty']).optional(),
  density: z.enum(['low', 'correct', 'high']).optional(),
  shadowDetail: z.enum(['weak', 'satisfactory', 'good']).optional(),
  highlightDetail: z.enum(['weak', 'satisfactory', 'good']).optional(),
  grain: z.enum(['fine', 'moderate', 'pronounced']).optional(), sharpness: text.optional(), defects: text.optional(),
  rating: z.number().int().min(1).max(5).optional(), observations: text.optional(), evaluatedAt: instant,
  updatedAt: instant,
});

const namespace: z.ZodType<ArchiveNamespace> = z.object({
  id, prefix: z.string().min(1).max(12), segment: z.string().min(1).max(12), counter: natural,
});

const settings: z.ZodType<Settings> = z.object({
  id: z.literal('app'), theme: z.enum(['light', 'dark', 'system']), sound: z.boolean().optional(),
  volume: z.number().min(0).max(1).optional(), vibration: z.boolean().optional(), preAlert: z.boolean().optional(),
  keepAwake: z.boolean().optional(), wettingSec: z.number().int().positive().max(600).optional(),
  prewashDefault: z.boolean().optional(),
  palette: z.enum(['amber', 'blue', 'sage', 'teal', 'plum', 'mono']).optional(),
  fontScale: z.number().min(FONT_SCALE.min).max(FONT_SCALE.max).optional(), fontFamily: z.enum(['system', 'sans', 'serif', 'mono']).optional(),
  labelWidthMm: z.number().min(40).max(200).optional(), labelHeightMm: z.number().min(30).max(287).optional(),
});

const reference = {
  films: list(film), chemicals: list(chemical), recipes: list(recipe), equipment: list(equipment),
  settings: settings.optional(),
};
const history = {
  batches: list(batch), batchUsages: list(usage), sessions: list(session), filmRuns: list(filmRun),
  stepRuns: list(stepRun), evaluations: list(evaluation), archiveNamespaces: list(namespace),
};

const head = { app: z.literal(BACKUP_APP), schemaVersion: z.number().int().min(1).max(SCHEMA_VERSION), exportedAt: instant };
const fullFile = z.object({ ...head, scope: z.literal('full'), data: z.object({ ...reference, ...history }) });
const referenceFile = z.object({ ...head, scope: z.literal('reference'), data: z.object(reference) });

const EMPTY_HISTORY = {
  batches: [], batchUsages: [], sessions: [], filmRuns: [], stepRuns: [], evaluations: [], archiveNamespaces: [],
};

export type ParseResult = { ok: true; file: BackupFile } | { ok: false; errors: string[] };

const fail = (...errors: string[]): ParseResult => ({ ok: false, errors });

export function parseBackup(content: string): ParseResult {
  if (new TextEncoder().encode(content).length > MAX_BACKUP_BYTES) return fail('Fichier trop volumineux (10 Mo au maximum).');
  let raw: unknown;
  try {
    raw = JSON.parse(content.replace(/^﻿/, ''));
  } catch {
    return fail("Ce fichier n'est pas un JSON lisible.");
  }
  const meta = raw as { app?: unknown; schemaVersion?: unknown; scope?: unknown } | null;
  if (!meta || typeof meta !== 'object' || meta.app !== BACKUP_APP) return fail("Ce fichier n'est pas une sauvegarde ARGENTIKLAB.");
  if (typeof meta.schemaVersion === 'number' && meta.schemaVersion > SCHEMA_VERSION) {
    return fail("Sauvegarde créée par une version plus récente de l'application : la mettre à jour avant d'importer.");
  }
  if (meta.scope !== 'full' && meta.scope !== 'reference') return fail('Portée de sauvegarde inconnue.');
  const parsed = (meta.scope === 'full' ? fullFile : referenceFile).safeParse(raw);
  if (!parsed.success) {
    return fail(...parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.') || 'fichier'} : ${i.message}`));
  }
  const file: BackupFile = { ...parsed.data, data: { ...EMPTY_HISTORY, ...parsed.data.data } };
  const errors = checkRelations(file.data);
  return errors.length ? fail(...errors.slice(0, 8)) : { ok: true, file };
}

/** Identifiants uniques et références résolues à l'intérieur du fichier. */
export function checkRelations(d: BackupData): string[] {
  const errors: string[] = [];
  const unique = <T>(items: T[], key: (item: T) => string, what: string) => {
    const seen = new Set<string>();
    for (const item of items) {
      const k = key(item);
      if (seen.has(k)) errors.push(`${what} en double : ${k}.`);
      seen.add(k);
    }
    return seen;
  };
  const byId = <T extends { id: string }>(items: T[], what: string) => unique(items, (i) => i.id, what);

  const films = byId(d.films, 'Pellicule');
  const chemicals = byId(d.chemicals, 'Produit');
  const recipes = byId(d.recipes, 'Recette');
  byId(d.equipment, 'Matériel');
  const batches = byId(d.batches, 'Bidon');
  const sessions = byId(d.sessions, 'Séance');
  const filmRuns = byId(d.filmRuns, 'Film développé');
  byId(d.batchUsages, 'Usage de bain');
  byId(d.stepRuns, 'Étape');
  byId(d.evaluations, 'Évaluation');
  byId(d.archiveNamespaces, "Série de numéros");
  unique(d.archiveNamespaces, (n) => n.segment, 'Segment de numérotation');
  unique(d.filmRuns, (f) => f.archiveCode.toUpperCase(), "Code d'archive");
  unique(d.batchUsages, (u) => `${u.sessionId}/${u.stepId}/${u.batchId}`, 'Usage de bain');
  unique(d.stepRuns, (r) => `${r.sessionId}/${r.stepId}`, 'Étape');
  unique(d.evaluations, (e) => e.filmRunId, "Évaluation d'un même film");

  const need = (set: Set<string>, ref: string, what: string) => {
    if (!set.has(ref)) errors.push(`${what} : référence introuvable (${ref}).`);
  };
  for (const r of d.recipes) {
    need(films, r.filmId, 'Pellicule d’une recette');
    need(chemicals, r.developerId, 'Révélateur d’une recette');
    if (r.parentRecipeId) need(recipes, r.parentRecipeId, 'Recette d’origine');
  }
  for (const b of d.batches) need(chemicals, b.chemicalId, 'Produit d’un bidon');
  for (const u of d.batchUsages) {
    need(sessions, u.sessionId, 'Séance d’un usage de bain');
    need(batches, u.batchId, 'Bidon d’un usage de bain');
  }
  for (const f of d.filmRuns) need(sessions, f.sessionId, 'Séance d’un film');
  for (const r of d.stepRuns) need(sessions, r.sessionId, 'Séance d’une étape');
  for (const e of d.evaluations) need(filmRuns, e.filmRunId, 'Film d’une évaluation');
  const withFilm = new Set(d.filmRuns.map((f) => f.sessionId));
  for (const s of d.sessions) if (!withFilm.has(s.id)) errors.push(`Séance sans film : ${s.id}.`);
  return errors;
}
