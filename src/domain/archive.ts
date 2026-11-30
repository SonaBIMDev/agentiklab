/** Codes d'archive « AL-2026-7K3M-0001 » (§9.1). Le compteur est monotone et n'est jamais recyclé. */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ'; // sans 0/O ni 1/I/L

export function randomSegment(random: () => number = Math.random, length = 4): string {
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[Math.floor(random() * ALPHABET.length)];
  return out;
}

export function formatArchiveCode(prefix: string, year: number, segment: string, counter: number): string {
  if (!Number.isInteger(counter) || counter < 1) throw new RangeError('Compteur invalide');
  return `${prefix}-${year}-${segment}-${String(counter).padStart(4, '0')}`;
}

/** Normalisation pour la recherche exacte : casse et espaces périphériques ignorés. */
export function normalizeArchiveCode(input: string): string {
  return input.trim().toUpperCase();
}
