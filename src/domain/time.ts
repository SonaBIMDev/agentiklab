/** Format min:s, ex. 759 → « 12:39 ». */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Combine les saisies « minutes » et « secondes » (deux champs : le clavier numérique d'un téléphone n'a pas
 * de « : »). Renvoie null si la saisie n'est pas un temps strictement positif.
 */
export function toSeconds(minutes: string, seconds: string): number | null {
  if (!/^\d{1,3}$/.test(minutes) || !/^\d{1,2}$/.test(seconds) || Number(seconds) > 59) return null;
  const total = Number(minutes) * 60 + Number(seconds);
  return total > 0 ? total : null;
}
