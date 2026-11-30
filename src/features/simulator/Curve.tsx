import { schematicDensity } from '../../domain/simulation';

const path = (percent: number) =>
  Array.from({ length: 41 }, (_, i) => {
    const x = i / 40;
    return `${i ? 'L' : 'M'}${(30 + x * 280).toFixed(1)} ${(170 - schematicDensity(x, percent) * 155).toFixed(1)}`;
  }).join(' ');

export function Curve({ percent }: { percent: number }) {
  return (
    <figure className="curve">
      <svg viewBox="0 0 320 200" role="img"
        aria-label="Courbe schématique densité en fonction de l'exposition : référence en pointillés, temps choisi en trait plein">
        <path d="M30 10V170H312" className="axis" />
        <path d={path(0)} className="reference" />
        <path d={path(percent)} className="chosen" />
        <text x="30" y="188">Ombres</text>
        <text x="310" y="188" textAnchor="end">Hautes lumières</text>
        <text x="12" y="90" transform="rotate(-90 12 90)" textAnchor="middle">Densité</text>
      </svg>
      <figcaption>
        Schéma illustratif, non prédictif. Pointillés : référence. Trait plein : temps choisi.
      </figcaption>
    </figure>
  );
}
