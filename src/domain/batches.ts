/** Contrôle des bains réutilisables (§8). `blocking` interdit de démarrer un cycle ; `warnings` demande attention. */
import type { ChemicalBatch, ChemicalRole } from './types';

export const STOP_WARN_DAYS = 7;
export const STOP_REPLACE_DAYS = 14;
export const FIXER_WARN_DAYS = 30;
export const FIXER_REPLACE_DAYS = 180;
/** ILFORD Rapid Fixer : 24 films 135-36 par litre sans renouvellement ; un film 120 compte pour un (estimation). */
export const FIXER_FILMS_PER_LITRE = 24;

export interface BatchHealth {
  blocking: string[];
  warnings: string[];
  ageDays: number;
  capacityFilms?: number;
}

/** Date civile locale YYYY-MM-DD. */
export function localDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function daysSince(date: string, now: Date): number {
  const day = (s: string) => Date.parse(`${s}T00:00:00Z`);
  return Math.round((day(localDate(now)) - day(date.slice(0, 10))) / 86_400_000);
}

export interface HealthContext {
  now: Date;
  /** Volume à prélever pour le cycle. */
  neededMl: number;
  films: number;
  fixSeconds: number;
}

export function batchHealth(batch: ChemicalBatch, role: ChemicalRole, c: HealthContext): BatchHealth {
  const blocking: string[] = [];
  const warnings: string[] = [];
  const ageDays = daysSince(batch.preparedAt, c.now);
  let capacityFilms: number | undefined;

  if (batch.status === 'checkRequired') blocking.push('Lot importé : à confirmer dans l’écran Chimie.');
  else if (batch.status !== 'active') blocking.push('Bidon écarté ou épuisé : en préparer un nouveau.');
  if (batch.availableVolumeMl < c.neededMl) {
    blocking.push(`Volume insuffisant : ${batch.availableVolumeMl} ml disponibles pour ${c.neededMl} ml.`);
  }

  if (role === 'stop') {
    if (ageDays >= STOP_REPLACE_DAYS) blocking.push(`Bain préparé il y a ${ageDays} jours : à remplacer.`);
    else if (ageDays >= STOP_WARN_DAYS) warnings.push(`Bain préparé il y a ${ageDays} jours : vérifier la couleur.`);
  }

  if (role === 'fixer') {
    capacityFilms = Math.floor((FIXER_FILMS_PER_LITRE * batch.initialVolumeMl) / 1000);
    if (batch.filmCount + c.films > capacityFilms) blocking.push(`Capacité atteinte (${capacityFilms} films).`);
    if (ageDays > FIXER_REPLACE_DAYS) blocking.push(`Bain préparé il y a ${ageDays} jours : à remplacer.`);
    else if (ageDays > FIXER_WARN_DAYS) {
      warnings.push(`Bain préparé il y a ${ageDays} jours : conservation réduite si le bidon n'est pas plein.`);
    }
    const last = [...batch.checks].reverse().find((k) => k.kind === 'clearing')?.clearingSec;
    if (last === undefined) {
      warnings.push('Contrôle requis : aucun test de clarification enregistré.');
    } else {
      if (batch.freshClearingSec && last > 2 * batch.freshClearingSec) {
        blocking.push('Clarification plus de deux fois plus lente que sur le bain neuf : à remplacer.');
      }
      if (2 * last > c.fixSeconds) {
        blocking.push(`Clarification en ${last} s : la fixation prévue de ${c.fixSeconds} s est insuffisante.`);
      }
    }
  }

  return { blocking, warnings, ageDays, capacityFilms };
}
