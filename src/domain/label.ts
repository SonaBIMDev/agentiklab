/** Contenu et mise en page des étiquettes de pochette (§9.1). Une valeur inconnue n'est jamais inventée. */
import { developSeconds, temperatureC } from './measures';
import { formatDuration } from './time';
import type { DevelopmentSession, FilmRun, StepRun } from './types';

export const A4 = { widthMm: 210, heightMm: 297 } as const;
export const LABEL_LIMITS = { width: { min: 70, max: 200 }, height: { min: 50, max: 140 } } as const;
/** Marge minimale de la feuille, de chaque côté. */
const MARGIN_MM = 5;
const UNKNOWN = 'non renseigné';

export interface LabelLayout {
  widthMm: number;
  heightMm: number;
  cols: number;
  rows: number;
  perPage: number;
  marginLeftMm: number;
  marginTopMm: number;
  fontPt: number;
  /** Longueur de description tenant sur l'étiquette. */
  descriptionMax: number;
}

const clamp = (v: number, { min, max }: { min: number; max: number }, fallback: number) =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

export function labelLayout(width = 90, height = 60): LabelLayout {
  const widthMm = clamp(width, LABEL_LIMITS.width, 90);
  const heightMm = clamp(height, LABEL_LIMITS.height, 60);
  const cols = Math.floor((A4.widthMm - 2 * MARGIN_MM) / widthMm);
  const rows = Math.floor((A4.heightMm - 2 * MARGIN_MM) / heightMm);
  const scale = Math.min(widthMm / 90, heightMm / 60);
  const fontPt = Math.round(Math.min(11, Math.max(6.5, 8 * scale)) * 10) / 10;
  // Deux lignes ; largeur moyenne d'un caractère ≈ 0,19 mm par point de corps.
  const descriptionMax = Math.floor((widthMm - 8) / (0.19 * fontPt)) * 2 - 4;
  return {
    widthMm, heightMm, cols, rows, perPage: cols * rows,
    marginLeftMm: (A4.widthMm - cols * widthMm) / 2, marginTopMm: (A4.heightMm - rows * heightMm) / 2,
    fontPt, descriptionMax,
  };
}

/** Pages d'une planche ; `start` (à partir de 1) saute les emplacements déjà utilisés de la première feuille. */
export function paginate<T>(items: T[], perPage: number, start = 1): (T | null)[][] {
  if (!items.length || perPage < 1) return [];
  const skip = Math.min(perPage, Math.max(1, Math.trunc(start) || 1)) - 1;
  const cells: (T | null)[] = [...Array<null>(skip).fill(null), ...items];
  const pages: (T | null)[][] = [];
  for (let i = 0; i < cells.length; i += perPage) pages.push(cells.slice(i, i + perPage));
  return pages;
}

/** Nom (sans extension) et objet du PDF envoyé. */
export function pdfNaming(codes: string[]): { name: string; subject: string } {
  return codes.length === 1
    ? { name: `argentiklab-etiquette-${codes[0]}`, subject: `Étiquette ${codes[0]}` }
    : { name: `argentiklab-etiquettes-${codes.length}-films`, subject: `Étiquettes de ${codes.length} films` };
}

export const frCivil = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split('-').reverse().join('/') : d);

export function capturePeriod(film: FilmRun): string {
  const { captureDate: from, captureDateEnd: to } = film;
  if (from && to && from !== to) return `${frCivil(from)} au ${frCivil(to)}`;
  return from || to ? frCivil((from || to)!) : UNKNOWN;
}

export interface LabelContent {
  code: string;
  lines: [string, string][];
  description: string;
  truncated: boolean;
}

export function labelContent(
  film: FilmRun, session: DevelopmentSession, develop: StepRun | undefined, descriptionMax = Number.MAX_SAFE_INTEGER,
): LabelContent {
  const { brand, name, nominalIso } = film.filmSnapshot;
  const iso = film.ei === nominalIso ? `ISO ${nominalIso}` : `ISO ${nominalIso} · EI ${film.ei}`;
  const seconds = developSeconds(session, develop);
  const temp = temperatureC(session);
  const product = session.steps.find((s) => s.id === 'develop')?.product ?? UNKNOWN;
  const developed = session.developedAt ? new Date(session.developedAt).toLocaleDateString('fr-FR') : UNKNOWN;
  const full = (film.description ?? '').trim().replace(/\s+/g, ' ');
  const truncated = full.length > descriptionMax;
  return {
    code: film.archiveCode,
    lines: [
      ['Film', `${brand} ${name} | ${film.format} | ${iso}`],
      ['Prise de vue', capturePeriod(film)],
      ['Développement', developed],
      ['Révélateur', product],
      ['Temp.', temp === undefined ? UNKNOWN : `${temp.toLocaleString('fr-FR')} °C`],
      ['Durée réelle', seconds === undefined ? UNKNOWN : formatDuration(seconds)],
    ],
    description: truncated ? `${full.slice(0, descriptionMax - 1).trimEnd()}…` : full,
    truncated,
  };
}
