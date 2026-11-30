import { clampFontScale, FONTS, paletteCss, PALETTES } from '../domain/appearance';
import type { Appearance } from '../domain/types';

const CACHE_KEY = 'argentiklab.appearance';

export function applyAppearance(a: Appearance): void {
  const root = document.documentElement;
  root.dataset.theme = a.theme;
  root.dataset.palette = PALETTES.some((p) => p.id === a.palette) ? a.palette : 'amber';
  root.style.setProperty('--font-scale', String(clampFontScale(a.fontScale)));
  root.style.setProperty('--font-family', (FONTS[a.fontFamily] ?? FONTS.system).stack);
  // Copie locale pour éviter un flash au prochain démarrage ; la base reste la référence.
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(a));
  } catch {
    // Stockage indisponible : sans conséquence.
  }
}

/** Installe les palettes et réapplique la dernière apparence connue avant l'ouverture de la base. */
export function installAppearance(): void {
  const style = document.createElement('style');
  style.textContent = paletteCss();
  document.head.append(style);
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) applyAppearance(JSON.parse(cached) as Appearance);
  } catch {
    // Copie illisible : les valeurs de la base seront appliquées.
  }
}
