/**
 * Planche d'étiquettes en PDF, aux dimensions réelles, pour l'envoyer et l'imprimer depuis un autre appareil.
 * Même disposition que l'impression directe (print.css). Chargé à la demande : la bibliothèque PDF est lourde.
 */
import { PDFDocument, PrintScaling, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import { A4, type LabelContent, type LabelLayout } from '../domain/label';

const PT = 72 / 25.4;
const BLACK = rgb(0, 0, 0);
const GREY = rgb(0.6, 0.6, 0.6);
const HEAD = 'ARGENTIKLAB — ARCHIVES';

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  supported: Set<number>;
}

/** Les polices intégrées au PDF ne couvrent que l'alphabet latin : tout autre caractère devient « ? ». */
function printable(text: string, supported: Set<number>): string {
  return Array.from(text.normalize('NFC').replace(/\s/g, ' '), (c) => (supported.has(c.codePointAt(0)!) ? c : '?'))
    .join('');
}

/** Largeur telle que dessinée : le dessin n'applique pas le crénage que la mesure d'une chaîne inclut. */
const widthOf = (text: string, font: PDFFont, size: number) =>
  Array.from(text).reduce((sum, c) => sum + font.widthOfTextAtSize(c, size), 0);

function ellipsis(text: string, font: PDFFont, size: number, width: number): string {
  if (widthOf(text, font, size) <= width) return text;
  let cut = text;
  while (cut && widthOf(`${cut}…`, font, size) > width) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** Au plus deux lignes ; la première peut être plus courte à cause de son libellé. */
function twoLines(text: string, font: PDFFont, size: number, first: number, next: number): [string, string] {
  if (widthOf(text, font, size) <= first) return [text, ''];
  let end = text.length;
  while (end && widthOf(text.slice(0, end), font, size) > first) end--;
  const space = text.lastIndexOf(' ', end);
  if (space > 0) end = space;
  return [text.slice(0, end), ellipsis(text.slice(end).trimStart(), font, size, next)];
}

function drawLabel(
  page: PDFPage, content: LabelContent, layout: LabelLayout, x: number, top: number, fonts: Fonts, logo?: PDFImage,
) {
  const { regular, bold, supported } = fonts;
  const width = layout.widthMm * PT;
  const height = layout.heightMm * PT;
  page.drawRectangle({
    x, y: top - height, width, height, borderColor: GREY, borderWidth: 0.2 * PT, borderDashArray: [2, 2],
  });

  const left = x + 3.5 * PT;
  const inner = width - 7 * PT;
  const size = layout.fontPt;
  const line = size * 1.25;
  const gap = 0.35 * PT;
  let y = top - 3 * PT;
  const write = (text: string, atX: number, font: PDFFont, s: number) =>
    // Ligne de base placée pour un interligne de 1,25.
    page.drawText(text, { x: atX, y: y - s * 0.98, size: s, font, color: BLACK });

  const headHeight = Math.max(6 * PT, line);
  const logoWidth = logo ? 6 * PT : 0;
  if (logo) page.drawImage(logo, { x: left, y: y - headHeight, width: logoWidth, height: logoWidth });
  y -= (headHeight - line) / 2;
  write(HEAD, left + (logo ? logoWidth + 1.5 * PT : 0), bold, size);
  y -= (headHeight + line) / 2 + gap;

  const rule = () => {
    page.drawLine({ start: { x: left, y }, end: { x: left + inner, y }, thickness: 0.3 * PT, color: BLACK });
  };
  const code = printable(`N° ${content.code}`, supported);
  // Le numéro n'est jamais abrégé : le corps diminue si nécessaire.
  const codeSize = Math.min(size * 1.5, (size * 1.5 * inner) / widthOf(code, bold, size * 1.5));
  rule();
  y -= 0.5 * PT;
  write(code, left, bold, codeSize);
  y -= codeSize * 1.25 + 0.5 * PT;
  rule();
  y -= gap + 0.3 * PT;

  for (const [key, value] of content.lines) {
    const label = printable(`${key} : `, supported);
    const used = widthOf(label, bold, size);
    write(label, left, bold, size);
    write(ellipsis(printable(value, supported), regular, size, inner - used), left + used, regular, size);
    y -= line;
  }
  y -= gap;

  const label = 'Description : ';
  const used = widthOf(label, bold, size);
  write(label, left, bold, size);
  const [first, second] = twoLines(printable(content.description, supported), regular, size, inner - used, inner);
  write(first, left + used, regular, size);
  y -= line;
  if (second) write(second, left, regular, size);
}

export async function buildLabelPdf(
  pages: (LabelContent | null)[][], layout: LabelLayout, title: string, logoPng?: Uint8Array,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setCreator('ARGENTIKLAB');
  // Demande au lecteur PDF d'imprimer à l'échelle 100 %.
  doc.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fonts = { regular, bold, supported: new Set(regular.getCharacterSet()) };
  const logo = logoPng && (await doc.embedPng(logoPng));

  for (const cells of pages) {
    const page = doc.addPage([A4.widthMm * PT, A4.heightMm * PT]);
    cells.forEach((content, i) => {
      if (!content) return;
      const x = (layout.marginLeftMm + (i % layout.cols) * layout.widthMm) * PT;
      const top = (A4.heightMm - layout.marginTopMm - Math.floor(i / layout.cols) * layout.heightMm) * PT;
      drawLabel(page, content, layout, x, top, fonts, logo);
    });
  }
  return doc.save();
}

/** Logo monochrome converti en image par le navigateur. Absent en cas d'échec : l'étiquette reste complète. */
export async function loadLogoPng(url = '/logo-mono.svg', pixels = 300): Promise<Uint8Array | undefined> {
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: pixels, height: pixels });
    canvas.getContext('2d')!.drawImage(image, 0, 0, pixels, pixels);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    return blob ? new Uint8Array(await blob.arrayBuffer()) : undefined;
  } catch (e) {
    console.error(e);
    return undefined;
  }
}
