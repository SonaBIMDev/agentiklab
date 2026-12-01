export interface Dose {
  finalMl: number;
  concentrateMl: number;
  waterMl: number;
}

/** Dilution 1+N : concentré = volume final / (1+N). La précision interne est conservée (arrondi à l'affichage). */
export function dilute(finalMl: number, parts: number): Dose {
  if (!Number.isFinite(finalMl) || finalMl <= 0) throw new RangeError('Volume final invalide');
  if (!Number.isFinite(parts) || parts < 0) throw new RangeError('Dilution invalide');
  const concentrateMl = finalMl / (1 + parts);
  return { finalMl, concentrateMl, waterMl: finalMl - concentrateMl };
}

/** Contrôle du minimum de concentré par film (ex. ADOX : 5 ml par film). */
export function hasEnoughConcentrate(dose: Dose, filmCount: number, minMlPerFilm = 0): boolean {
  return dose.concentrateMl >= filmCount * minMlPerFilm;
}

export function formatMl(ml: number): string {
  return `${ml.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ml`;
}

export const formatDilution = (parts: number) => `1+${parts.toLocaleString('fr-FR')}`;

export const formatTemp = (celsius: number) => `${celsius.toLocaleString('fr-FR')} °C`;
