/** Contrôle des bains réutilisables (§8). `blocking` interdit de démarrer un cycle ; `warnings` demande attention. */
import { limitsFor } from './chemicals';
import type { Chemical, ChemicalBatch } from './types';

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

export function batchHealth(
  batch: ChemicalBatch, chemical: Pick<Chemical, 'id' | 'role' | 'limits'>, c: HealthContext,
): BatchHealth {
  const blocking: string[] = [];
  const warnings: string[] = [];
  const ageDays = daysSince(batch.preparedAt, c.now);
  const { role } = chemical;
  const { warnDays, replaceDays, filmsPerLitre } = limitsFor(chemical);
  let capacityFilms: number | undefined;

  if (batch.status === 'checkRequired') blocking.push('Lot importé : à confirmer dans l’écran Chimie.');
  else if (batch.status !== 'active') blocking.push('Bidon écarté ou épuisé : en préparer un nouveau.');
  if (batch.availableVolumeMl < c.neededMl) {
    blocking.push(`Volume insuffisant : ${batch.availableVolumeMl} ml disponibles pour ${c.neededMl} ml.`);
  }

  if (role === 'stop' || role === 'fixer') {
    if (replaceDays === undefined) {
      warnings.push('Durée de conservation non renseignée pour ce produit : la vérifier sur sa notice.');
    }
  }

  if (role === 'stop') {
    if (replaceDays !== undefined && ageDays >= replaceDays) {
      blocking.push(`Bain préparé il y a ${ageDays} jours : à remplacer.`);
    } else if (warnDays !== undefined && ageDays >= warnDays) {
      warnings.push(`Bain préparé il y a ${ageDays} jours : vérifier la couleur.`);
    }
  }

  if (role === 'fixer') {
    if (filmsPerLitre === undefined) {
      warnings.push('Capacité non renseignée pour ce produit : la vérifier sur sa notice.');
    } else {
      capacityFilms = Math.floor((filmsPerLitre * batch.initialVolumeMl) / 1000);
      if (batch.filmCount + c.films > capacityFilms) blocking.push(`Capacité atteinte (${capacityFilms} films).`);
    }
    if (replaceDays !== undefined && ageDays > replaceDays) {
      blocking.push(`Bain préparé il y a ${ageDays} jours : à remplacer.`);
    } else if (warnDays !== undefined && ageDays > warnDays) {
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
