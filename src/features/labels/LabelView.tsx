import type { LabelContent } from '../../domain/label';

/** Étiquette en noir sur blanc : indépendante du thème et de la taille de texte de l'application. */
export function LabelView({ content, widthMm, heightMm, fontPt }: {
  content: LabelContent; widthMm: number; heightMm: number; fontPt: number;
}) {
  return (
    <div className="label" style={{ width: `${widthMm}mm`, height: `${heightMm}mm`, fontSize: `${fontPt}pt` }}>
      <div className="label-head">
        <img src="/logo-mono.svg" alt="" />
        <strong>ARGENTIKLAB — ARCHIVES</strong>
      </div>
      <div className="label-code">N° {content.code}</div>
      <dl>
        {content.lines.map(([k, v]) => <div key={k}><dt>{k} :</dt> <dd>{v}</dd></div>)}
      </dl>
      <div className="label-description"><span>Description :</span> {content.description}</div>
    </div>
  );
}

/** Réduit des dimensions réelles à la largeur disponible à l'écran. */
export const MM_TO_PX = 96 / 25.4;
