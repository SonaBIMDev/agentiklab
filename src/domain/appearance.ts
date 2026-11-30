/** Palettes et typographie (cahier des charges §10). Pas de rouge : il est réservé aux alertes et aux dangers. */
import type { FontChoice, PaletteId } from './types';

export interface Colors {
  accent: string;
  /** Texte posé sur l'accent (boutons principaux, sélection). */
  onAccent: string;
  link: string;
  surface: string;
  raised: string;
  line: string;
}

export interface Palette {
  id: PaletteId;
  label: string;
  light: Colors;
  dark: Colors;
}

export const PALETTES: readonly Palette[] = [
  {
    id: 'amber', label: 'Ambre',
    light: { accent: '#d7a15b', onAccent: '#18181b', link: '#7a4c10', surface: '#f5f3ed', raised: '#fffefa', line: '#cfcbc0' },
    dark: { accent: '#d7a15b', onAccent: '#18181b', link: '#e6b877', surface: '#18181b', raised: '#232327', line: '#46454c' },
  },
  {
    id: 'blue', label: 'Bleu',
    light: { accent: '#1f5fae', onAccent: '#ffffff', link: '#14508f', surface: '#edf1f7', raised: '#fbfdff', line: '#c2ccda' },
    dark: { accent: '#82b4f2', onAccent: '#0c1a2c', link: '#a3c9f7', surface: '#141920', raised: '#1e2530', line: '#3c4757' },
  },
  {
    id: 'sage', label: 'Vert sauge',
    light: { accent: '#4d6b45', onAccent: '#ffffff', link: '#3a5733', surface: '#eef1e9', raised: '#fcfdf9', line: '#c5ccbc' },
    dark: { accent: '#a9c79f', onAccent: '#14200f', link: '#bcd8b2', surface: '#161a15', raised: '#212720', line: '#40493d' },
  },
  {
    id: 'teal', label: 'Turquoise',
    light: { accent: '#0f6b6b', onAccent: '#ffffff', link: '#0b5959', surface: '#eaf3f2', raised: '#fafefd', line: '#bcd1ce' },
    dark: { accent: '#6fd0c9', onAccent: '#062220', link: '#92ded8', surface: '#121a1a', raised: '#1b2727', line: '#384a49' },
  },
  {
    id: 'plum', label: 'Prune',
    light: { accent: '#70407f', onAccent: '#ffffff', link: '#613070', surface: '#f3eef5', raised: '#fefbff', line: '#d1c5d5' },
    dark: { accent: '#d0a2de', onAccent: '#22102a', link: '#ddb9e8', surface: '#1a151c', raised: '#261f29', line: '#493d4d' },
  },
  {
    id: 'mono', label: 'Monochrome',
    light: { accent: '#2c2c30', onAccent: '#ffffff', link: '#2c2c30', surface: '#f1f1f1', raised: '#ffffff', line: '#c8c8c8' },
    dark: { accent: '#e3e3e5', onAccent: '#161618', link: '#e3e3e5', surface: '#141414', raised: '#212121', line: '#454545' },
  },
];

const vars = (c: Colors) =>
  `--accent:${c.accent};--on-accent:${c.onAccent};--link:${c.link};--surface:${c.surface};--raised:${c.raised};--line:${c.line};`;

/** Feuille de style des palettes, selon les attributs `data-palette` et `data-theme` de la racine. */
export function paletteCss(palettes: readonly Palette[] = PALETTES): string {
  return palettes
    .map(({ id, light, dark }) => {
      const p = `[data-palette='${id}']`;
      return [
        `:root${p}{${vars(light)}}`,
        `:root[data-theme='dark']${p}{${vars(dark)}}`,
        `@media (prefers-color-scheme: dark){:root:not([data-theme='light'])${p}{${vars(dark)}}}`,
      ].join('\n');
    })
    .join('\n');
}

export const FONT_SCALE = { min: 0.85, max: 1.5, step: 0.05 } as const;

export const clampFontScale = (value: number): number =>
  Number.isFinite(value) ? Math.min(FONT_SCALE.max, Math.max(FONT_SCALE.min, value)) : 1;

export const FONTS: Record<FontChoice, { label: string; stack: string }> = {
  system: { label: 'Système', stack: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
  sans: { label: 'Sans', stack: "Arial, Helvetica, 'Liberation Sans', sans-serif" },
  serif: { label: 'Serif', stack: "Georgia, 'Times New Roman', serif" },
  mono: { label: 'Mono', stack: "ui-monospace, 'Cascadia Mono', Consolas, Menlo, monospace" },
};
