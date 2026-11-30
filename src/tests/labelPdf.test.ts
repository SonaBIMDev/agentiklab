import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { labelLayout, paginate, pdfNaming, type LabelContent } from '../domain/label';
import { buildLabelPdf } from '../infrastructure/labelPdf';

const content: LabelContent = {
  code: 'AL-2026-7K3M-0001',
  lines: [['Film', 'Kentmere PAN 400 | 120 | ISO 400'], ['Révélateur', 'ADOX Adonal / Rodinal 1+25'], ['Temp.', '20 °C']],
  description: 'Port de Saint-Nazaire',
  truncated: false,
};

describe('PDF d’étiquettes', () => {
  it('produit des pages A4, une par planche', async () => {
    const layout = labelLayout();
    const bytes = await buildLabelPdf(paginate(Array(layout.perPage + 1).fill(content), layout.perPage), layout, 'Test');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
    const { width, height } = doc.getPage(0).getSize();
    expect([Math.round((width * 25.4) / 72), Math.round((height * 25.4) / 72)]).toEqual([210, 297]);
    expect(doc.getTitle()).toBe('Test');
  });

  it('accepte des caractères hors de la police et des textes très longs', async () => {
    const odd: LabelContent = {
      ...content, lines: [['Film', `${'Très long '.repeat(40)} 📷 東京 Łódź`]], description: `📷\n${'mot'.repeat(200)}`,
    };
    const layout = labelLayout(70, 50);
    await expect(buildLabelPdf(paginate([odd], layout.perPage, 3), layout, 'Test')).resolves.toBeInstanceOf(Uint8Array);
  });

  it('nomme le fichier d’après les numéros', () => {
    expect(pdfNaming(['AL-2026-7K3M-0001']).name).toBe('argentiklab-etiquette-AL-2026-7K3M-0001');
    expect(pdfNaming(['a', 'b'])).toEqual({ name: 'argentiklab-etiquettes-2-films', subject: 'Étiquettes de 2 films' });
  });
});
