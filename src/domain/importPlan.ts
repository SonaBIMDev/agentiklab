/**
 * Calcul d'un import (§11) : fonction pure qui compare le fichier aux données locales et décrit les écritures.
 * Elle sert à la fois à l'aperçu et à l'application, dans une seule transaction.
 */
import { RETIRED } from '../seed/catalog';
import type { BackupData, BackupFile } from './backup';
import { retiredInUse } from './retired';
import type {
  ArchiveNamespace, ChemicalBatch, ChemicalUsage, DevelopmentSession, FilmRun, Settings, StepRun,
} from './types';

export type Choice = 'local' | 'file';

export interface ImportOptions {
  reference: 'merge' | 'replace';
  history: 'merge' | 'keep' | 'replace';
  settings: boolean;
  /** Choix par conflit ; à défaut la version locale est conservée. */
  choices: Record<string, Choice>;
}

export interface Conflict {
  key: string;
  label: string;
}

export type TableName =
  | 'films' | 'chemicals' | 'recipes' | 'equipment' | 'batches' | 'batchUsages' | 'sessions' | 'filmRuns'
  | 'stepRuns' | 'evaluations' | 'archiveNamespaces';

export interface Counts {
  added: number;
  updated: number;
  ignored: number;
}

export interface ImportPlan {
  /** Motifs interdisant l'import avec ces options. */
  blocked: string[];
  conflicts: Conflict[];
  counts: Record<'reference' | 'history', Counts>;
  /** Éléments de référence archivés (non supprimés) par un remplacement. */
  archived: number;
  /** Séances locales supprimées par un remplacement de l'historique. */
  removedSessions: number;
  notes: string[];
  clear: TableName[];
  put: Partial<{ [K in TableName]: BackupData[K] }>;
  remove: Partial<Record<TableName, string[]>>;
  settings?: Settings;
}

/** Représentation canonique : l'ordre des clés ne compte pas. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);
const byId = <T extends { id: string }>(items: T[]) => new Map(items.map((i) => [i.id, i]));
const sorted = <T extends { id: string }>(items: T[]) => [...items].sort((a, b) => a.id.localeCompare(b.id));
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

const INTERRUPTED = 'Séance en cours au moment de la sauvegarde : importée comme interrompue.';

/** Une séance humide ne se reprend pas depuis un fichier. Résultat identique à chaque import du même fichier. */
function interrupt(data: BackupData, exportedAt: string) {
  const ids = new Set(data.sessions.filter((s) => s.status === 'inProgress').map((s) => s.id));
  return {
    count: ids.size,
    sessions: data.sessions.map((s): DevelopmentSession =>
      ids.has(s.id) ? { ...s, status: 'aborted', abortedAt: exportedAt, abortReason: INTERRUPTED } : s),
    stepRuns: data.stepRuns.map((r): StepRun =>
      ids.has(r.sessionId) && r.status !== 'done'
        ? { ...r, status: 'interrupted', events: [...r.events, { type: 'interrupted', at: exportedAt, note: INTERRUPTED }] }
        : r),
  };
}

interface Bundle {
  session: DevelopmentSession;
  filmRuns: FilmRun[];
  stepRuns: StepRun[];
  batchUsages: ChemicalUsage[];
}

function bundles(d: { sessions: DevelopmentSession[]; filmRuns: FilmRun[]; stepRuns: StepRun[]; batchUsages: ChemicalUsage[] }) {
  const map = new Map<string, Bundle>(
    d.sessions.map((session) => [session.id, { session, filmRuns: [], stepRuns: [], batchUsages: [] }]),
  );
  for (const f of d.filmRuns) map.get(f.sessionId)?.filmRuns.push(f);
  for (const r of d.stepRuns) map.get(r.sessionId)?.stepRuns.push(r);
  for (const u of d.batchUsages) map.get(u.sessionId)?.batchUsages.push(u);
  for (const b of map.values()) {
    b.filmRuns = sorted(b.filmRuns);
    b.stepRuns = sorted(b.stepRuns);
    b.batchUsages = sorted(b.batchUsages);
  }
  return map;
}

export function planImport(local: BackupData, file: BackupFile, options: ImportOptions): ImportPlan {
  const incoming = file.data;
  const plan: ImportPlan = {
    blocked: [], conflicts: [], archived: 0, removedSessions: 0, notes: [], clear: [], put: {}, remove: {},
    counts: { reference: { added: 0, updated: 0, ignored: 0 }, history: { added: 0, updated: 0, ignored: 0 } },
  };
  if (local.sessions.some((s) => s.status === 'inProgress')) {
    plan.blocked.push('Une séance est en cours : la terminer ou l’abandonner avant d’importer.');
  }
  const take = (key: string, label: string) => {
    plan.conflicts.push({ key, label });
    return options.choices[key] === 'file';
  };

  planReference(local, withoutRetired(local, incoming), options, plan, take);
  if (options.history === 'merge') mergeHistory(local, file, plan, take);
  if (options.history === 'replace') replaceHistory(local, file, plan);
  planNamespaces(local, incoming, plan);

  if (options.settings && incoming.settings) {
    // La date de dernière sauvegarde est propre à cet appareil.
    plan.settings = { ...incoming.settings, lastBackupAt: local.settings?.lastBackupAt };
  }
  return plan;
}

/** Une sauvegarde antérieure ne fait pas revenir les exemples retirés, sauf s'ils ont servi. */
function withoutRetired(local: BackupData, incoming: BackupData): BackupData {
  if (retiredInUse(local) || retiredInUse(incoming)) return incoming;
  return {
    ...incoming,
    chemicals: incoming.chemicals.filter((c) => c.id !== RETIRED.developerId),
    recipes: incoming.recipes.filter((r) => !RETIRED.recipeIds.includes(r.id)),
  };
}

function planReference(
  local: BackupData, incoming: BackupData, options: ImportOptions, plan: ImportPlan,
  take: (key: string, label: string) => boolean,
) {
  const counts = plan.counts.reference;
  const merge = <K extends 'films' | 'chemicals' | 'recipes' | 'equipment'>(
    table: K, label: (item: BackupData[K][number]) => string,
  ) => {
    const mine = byId<BackupData[K][number]>(local[table]);
    const writes: BackupData[K][number][] = [];
    for (const item of incoming[table] as BackupData[K][number][]) {
      const existing = mine.get(item.id);
      if (!existing) {
        writes.push(item);
        counts.added++;
      } else if (same(existing, item)) {
        counts.ignored++;
      } else if (options.reference === 'replace' || take(`${table}:${item.id}`, label(item))) {
        writes.push(item);
        counts.updated++;
      } else {
        counts.ignored++;
      }
    }
    if (options.reference === 'replace') {
      const theirs = byId<BackupData[K][number]>(incoming[table]);
      for (const item of local[table] as BackupData[K][number][]) {
        if (theirs.has(item.id)) continue;
        if (table === 'equipment') {
          if (theirs.size) (plan.remove.equipment ??= []).push(item.id);
        } else if ('active' in item && item.active) {
          // Archivé plutôt que supprimé : l'historique et les bidons y font encore référence.
          writes.push({ ...item, active: false });
          plan.archived++;
        }
      }
    }
    if (writes.length) plan.put[table] = writes as never;
  };

  const filmName = (id: string) => {
    const f = [...incoming.films, ...local.films].find((x) => x.id === id);
    return f ? `${f.brand} ${f.name}` : 'pellicule';
  };
  merge('films', (f) => `Pellicule ${f.brand} ${f.name}`);
  merge('chemicals', (c) => `Produit ${c.brand} ${c.name}`);
  merge('recipes', (r) => `Recette ${filmName(r.filmId)} · EI ${r.ei} · 1+${r.dilutionParts}`);
  merge('equipment', (e) => `Cuve ${e.tankName}`);
}

/** Un lot venu d'un fichier ne prouve pas l'état du bidon : il reste à rapprocher avant usage. */
const unverified = (b: ChemicalBatch): ChemicalBatch => (b.status === 'active' ? { ...b, status: 'checkRequired' } : b);

/** Identique au lot local, à la seule attente de rapprochement près. */
const sameBatch = (mine: ChemicalBatch, theirs: ChemicalBatch) =>
  same(mine, theirs) || (mine.status === 'checkRequired' && same(mine, unverified(theirs)));

function interruptedNote(plan: ImportPlan, count: number) {
  if (count) plan.notes.push(`${plural(count, 'séance en cours importée comme interrompue', 'séances en cours importées comme interrompues')}.`);
}

function replaceHistory(local: BackupData, file: BackupFile, plan: ImportPlan) {
  const incoming = file.data;
  const { sessions, stepRuns, count } = interrupt(incoming, file.exportedAt);
  const mine = byId(local.batches);
  const batches = incoming.batches.map((b) => {
    const existing = mine.get(b.id);
    return existing && sameBatch(existing, b) ? existing : unverified(b);
  });
  plan.clear = ['batches', 'batchUsages', 'sessions', 'filmRuns', 'stepRuns', 'evaluations'];
  Object.assign(plan.put, {
    batches, batchUsages: incoming.batchUsages, sessions, filmRuns: incoming.filmRuns, stepRuns,
    evaluations: incoming.evaluations,
  });
  const kept = new Set(incoming.sessions.map((s) => s.id));
  plan.removedSessions = local.sessions.filter((s) => !kept.has(s.id)).length;
  const tally = <T extends { id: string }>(mineList: T[], theirs: T[]) => {
    const index = byId(mineList);
    for (const item of theirs) {
      const existing = index.get(item.id);
      plan.counts.history[!existing ? 'added' : same(existing, item) ? 'ignored' : 'updated']++;
    }
  };
  tally(local.sessions, sessions);
  tally(local.batches, batches);
  tally(local.evaluations, incoming.evaluations);
  interruptedNote(plan, count);
  noteUnverified(plan, batches);
}

function noteUnverified(plan: ImportPlan, batches: ChemicalBatch[]) {
  const n = batches.filter((b) => b.status === 'checkRequired').length;
  if (n) plan.notes.push(`${plural(n, 'bidon à rapprocher', 'bidons à rapprocher')} dans l'écran Chimie avant tout usage.`);
}

function mergeHistory(
  local: BackupData, file: BackupFile, plan: ImportPlan, take: (key: string, label: string) => boolean,
) {
  const counts = plan.counts.history;
  const incoming = file.data;
  const { sessions, stepRuns, count } = interrupt(incoming, file.exportedAt);

  // Deux films différents ne peuvent pas porter le même numéro, et un numéro imprimé ne change jamais.
  const codes = new Map(local.filmRuns.map((f) => [f.archiveCode.toUpperCase(), f.id]));
  for (const f of incoming.filmRuns) {
    const owner = codes.get(f.archiveCode.toUpperCase());
    if (owner && owner !== f.id) {
      plan.blocked.push(`Le numéro ${f.archiveCode} désigne deux films différents : fusion impossible sans le renuméroter.`);
    }
  }

  const mine = bundles(local);
  const writes = { sessions: [] as DevelopmentSession[], filmRuns: [] as FilmRun[], stepRuns: [] as StepRun[], batchUsages: [] as ChemicalUsage[] };
  const removedUsages: string[] = [];
  const removedRuns: string[] = [];
  let interrupted = 0;
  for (const [id, theirs] of bundles({ ...incoming, sessions, stepRuns })) {
    const existing = mine.get(id);
    if (existing && same(existing, theirs)) {
      counts.ignored++;
      continue;
    }
    if (existing) {
      const codeList = theirs.filmRuns.map((f) => f.archiveCode).join(', ');
      if (!take(`sessions:${id}`, `Séance ${codeList}`)) {
        counts.ignored++;
        continue;
      }
      counts.updated++;
      const keepRuns = new Set(theirs.stepRuns.map((r) => r.id));
      const keepUsages = new Set(theirs.batchUsages.map((u) => u.id));
      removedRuns.push(...existing.stepRuns.filter((r) => !keepRuns.has(r.id)).map((r) => r.id));
      removedUsages.push(...existing.batchUsages.filter((u) => !keepUsages.has(u.id)).map((u) => u.id));
    } else {
      counts.added++;
    }
    if (incoming.sessions.some((s) => s.id === id && s.status === 'inProgress')) interrupted++;
    writes.sessions.push(theirs.session);
    writes.filmRuns.push(...theirs.filmRuns);
    writes.stepRuns.push(...theirs.stepRuns);
    writes.batchUsages.push(...theirs.batchUsages);
  }
  if (count) interruptedNote(plan, interrupted);

  const myEvaluations = new Map(local.evaluations.map((e) => [e.filmRunId, e]));
  const evaluations: BackupData['evaluations'] = [];
  const removedEvaluations: string[] = [];
  for (const e of incoming.evaluations) {
    const existing = myEvaluations.get(e.filmRunId);
    if (!existing) {
      evaluations.push(e);
      counts.added++;
    } else if (same(existing, e)) {
      counts.ignored++;
    } else {
      const code = incoming.filmRuns.find((f) => f.id === e.filmRunId)?.archiveCode ?? '';
      if (take(`evaluations:${e.filmRunId}`, `Évaluation ${code}`)) {
        evaluations.push(e);
        if (existing.id !== e.id) removedEvaluations.push(existing.id);
        counts.updated++;
      } else {
        counts.ignored++;
      }
    }
  }

  const myBatches = byId(local.batches);
  const batchWrites = new Map<string, ChemicalBatch>();
  for (const b of incoming.batches) {
    const existing = myBatches.get(b.id);
    if (!existing) {
      batchWrites.set(b.id, unverified(b));
      counts.added++;
    } else if (sameBatch(existing, b)) {
      counts.ignored++;
    } else if (take(`batches:${b.id}`, `Bidon préparé le ${b.preparedAt.slice(0, 10).split('-').reverse().join('/')}`)) {
      batchWrites.set(b.id, unverified(b));
      counts.updated++;
    } else {
      counts.ignored++;
    }
  }

  // Compteurs recalculés depuis le solde initial et les usages uniques : jamais additionnés à l'aveugle.
  const usages = byId(local.batchUsages);
  for (const id of removedUsages) usages.delete(id);
  for (const u of writes.batchUsages) usages.set(u.id, u);
  const films = new Map<string, number>();
  for (const u of usages.values()) films.set(u.batchId, (films.get(u.batchId) ?? 0) + u.films);
  let recounted = 0;
  for (const id of new Set([...myBatches.keys(), ...batchWrites.keys()])) {
    const batch = batchWrites.get(id) ?? myBatches.get(id)!;
    const filmCount = batch.initialFilmCount + (films.get(id) ?? 0);
    if (filmCount === batch.filmCount) continue;
    // Le volume restant ne peut pas être déduit : à vérifier sur le bidon.
    batchWrites.set(id, { ...unverified(batch), filmCount });
    recounted++;
  }
  if (recounted) plan.notes.push(`${plural(recounted, 'compteur de bidon recalculé', 'compteurs de bidons recalculés')} depuis les usages.`);
  noteUnverified(plan, [...batchWrites.values()]);

  Object.assign(plan.put, { ...writes, evaluations, batches: [...batchWrites.values()] });
  plan.remove.stepRuns = removedRuns;
  plan.remove.batchUsages = removedUsages;
  plan.remove.evaluations = removedEvaluations;
}

/** Numéro de série et compteur d'un code « AL-2026-7K3M-0001 ». */
export function parseArchiveCode(code: string): { segment: string; counter: number } | null {
  const m = /-\d{4}-([^-]+)-(\d+)$/.exec(code.trim().toUpperCase());
  return m ? { segment: m[1]!, counter: Number(m[2]) } : null;
}

/**
 * La série locale « default » ne change jamais. Les autres séries sont conservées, et chaque compteur
 * prend le maximum connu : un numéro déjà attribué n'est jamais réutilisé, même après suppression.
 */
function planNamespaces(local: BackupData, incoming: BackupData, plan: ImportPlan) {
  const bySegment = new Map<string, ArchiveNamespace>(local.archiveNamespaces.map((n) => [n.segment, n]));
  const changed = new Set<string>();
  const raise = (segment: string, counter: number) => {
    const current = bySegment.get(segment);
    if (current && counter > current.counter) {
      bySegment.set(segment, { ...current, counter });
      changed.add(segment);
    }
  };
  for (const n of incoming.archiveNamespaces) {
    if (!bySegment.has(n.segment)) {
      bySegment.set(n.segment, { ...n, id: n.segment });
      changed.add(n.segment);
    } else {
      raise(n.segment, n.counter);
    }
  }
  for (const f of [...local.filmRuns, ...incoming.filmRuns]) {
    const code = parseArchiveCode(f.archiveCode);
    if (code) raise(code.segment, code.counter);
  }
  if (changed.size) plan.put.archiveNamespaces = [...changed].map((s) => bySegment.get(s)!);
}
