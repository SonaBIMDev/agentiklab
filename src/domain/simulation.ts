import type { ExpectedRender } from './types';

export const ADJUSTMENT_MIN = -20;
export const ADJUSTMENT_MAX = 20;
export const ADJUSTMENT_STEP = 5;

/** Correction expérimentale relative (§4.3). Multiplication avant division pour éviter les erreurs d'arrondi. */
export function adjustSeconds(baseSeconds: number, adjustmentPercent: number): number {
  return Math.round((baseSeconds * (100 + adjustmentPercent)) / 100);
}

/** Écart d'un temps saisi par rapport à la référence, en %, arrondi au dixième. */
export function percentFromSeconds(baseSeconds: number, seconds: number): number {
  return Math.round(((seconds - baseSeconds) / baseSeconds) * 1000) / 10;
}

export function expectedRender(adjustmentPercent: number): ExpectedRender {
  if (adjustmentPercent < 0) return 'softer';
  if (adjustmentPercent > 0) return 'contrastier';
  return 'reference';
}

export function isOutsideRange(adjustmentPercent: number): boolean {
  return adjustmentPercent < ADJUSTMENT_MIN || adjustmentPercent > ADJUSTMENT_MAX;
}

/**
 * Courbe SCHÉMATIQUE densité / log exposition, normalisée entre 0 et 1.
 * Elle illustre un sens de variation (surtout dans les hautes lumières) et ne prédit aucune densité.
 */
export function schematicDensity(logExposure: number, adjustmentPercent: number): number {
  const x = Math.min(1, Math.max(0, logExposure));
  const reference = 0.06 + 0.7 * x * x * (3 - 2 * x);
  const highlightEffect = (adjustmentPercent / 100) * 0.9 * x * x;
  return Math.min(1, Math.max(0, reference + highlightEffect * reference));
}
