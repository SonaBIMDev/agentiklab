import type { DevelopmentEvaluation, ExpectedRender } from '../../domain/types';

type Choices<K extends keyof DevelopmentEvaluation> = Record<NonNullable<DevelopmentEvaluation[K]> & string, string>;

export const CONTRAST: Choices<'contrast'> = { tooSoft: 'Trop doux', balanced: 'Équilibré', tooContrasty: 'Trop contrasté' };
export const DENSITY: Choices<'density'> = { low: 'Trop faible', correct: 'Correcte', high: 'Trop forte' };
export const DETAIL: Choices<'shadowDetail'> = { weak: 'Faibles', satisfactory: 'Satisfaisants', good: 'Bons' };
export const GRAIN: Choices<'grain'> = { fine: 'Fin', moderate: 'Modéré', pronounced: 'Marqué' };
export const EXPECTED: Record<ExpectedRender, string> = {
  softer: 'Plus doux', reference: 'Référence', contrastier: 'Plus contrasté',
};

export function observedLines(e: DevelopmentEvaluation): [string, string][] {
  const lines: [string, string | undefined][] = [
    ['Contraste', e.contrast && CONTRAST[e.contrast]],
    ['Densité', e.density && DENSITY[e.density]],
    ['Détails ombres', e.shadowDetail && DETAIL[e.shadowDetail]],
    ['Hautes lumières', e.highlightDetail && DETAIL[e.highlightDetail]],
    ['Grain', e.grain && GRAIN[e.grain]],
    ['Netteté', e.sharpness],
    ['Défauts', e.defects],
    ['Note', e.rating ? `${e.rating} / 5` : undefined],
    ['Observations', e.observations],
  ];
  return lines.filter((l): l is [string, string] => Boolean(l[1]));
}
