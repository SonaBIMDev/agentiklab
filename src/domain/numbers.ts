/** Saisie numérique française (virgule admise). Champ vide : absent ; saisie illisible : NaN, donc refusée. */
export function readNumber(text: string): number | undefined {
  return text.trim() === '' ? undefined : Number(text.trim().replace(',', '.'));
}
