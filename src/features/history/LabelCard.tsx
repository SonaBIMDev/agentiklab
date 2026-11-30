import { Link } from 'react-router';
import { useWidth } from '../../components/useWidth';
import { labelContent, labelLayout, paginate, pdfNaming } from '../../domain/label';
import type { DevelopmentSession, FilmRun, StepRun } from '../../domain/types';
import { LabelView, MM_TO_PX } from '../labels/LabelView';
import { ShareLabels } from '../labels/ShareLabels';

interface Props {
  film: FilmRun;
  session: DevelopmentSession;
  develop?: StepRun;
  widthMm: number;
  heightMm: number;
}

/** Aperçu de l'étiquette et liste des informations à recopier à la main. */
export function LabelCard({ film, session, develop, widthMm, heightMm }: Props) {
  const [ref, width] = useWidth();
  const layout = labelLayout(widthMm, heightMm);
  const preview = labelContent(film, session, develop, layout.descriptionMax);
  const full = labelContent(film, session, develop);
  const to = `/etiquettes?ids=${film.id}`;
  return (
    <section className="card">
      <h2>Étiquette</h2>
      <div ref={ref} className="label-preview">
        <div style={{ zoom: width ? Math.min(1.4, width / (layout.widthMm * MM_TO_PX)) : 0.8 }}>
          <LabelView content={preview} widthMm={layout.widthMm} heightMm={layout.heightMm} fontPt={layout.fontPt} />
        </div>
      </div>
      {preview.truncated && <p className="notice warn">Description abrégée sur l'étiquette ; elle reste entière ici.</p>}
      {session.status !== 'inProgress' && (
        <>
          <ShareLabels pages={paginate([preview], layout.perPage)} layout={layout} {...pdfNaming([film.archiveCode])} />
          <div className="row">
            <Link className="btn" to={to}>Imprimer depuis cet appareil</Link>
            <Link className="btn" to={`${to}&copies=${layout.perPage}`}>Planche A4 de {layout.perPage}</Link>
          </div>
        </>
      )}
      <details>
        <summary>À recopier à la main (modèle Word)</summary>
        <dl className="facts">
          <div><dt>N°</dt><dd>{full.code}</dd></div>
          {full.lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          <div><dt>Description</dt><dd>{full.description || '—'}</dd></div>
        </dl>
      </details>
      <p className="muted">Coller sur la pochette d'archivage, jamais sur les négatifs.</p>
    </section>
  );
}
