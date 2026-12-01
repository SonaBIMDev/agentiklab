/** Construction du déroulé d'une séance (§6, aligné sur la fiche atelier Kentmere 200 & 400). */
import { bathChemical, bathSecondsOf } from './chemicals';
import { dilute, formatDilution, formatTemp } from './dilution';
import type { Chemical, ChemicalRole, ProcessStep, Recipe, TankConfiguration } from './types';

export { FIX_SECONDS, STOP_SECONDS } from './chemicals';
export const TOTAL_STEPS = 11;

export const JUG_NUMBER: Partial<Record<ChemicalRole, number>> = { stop: 1, fixer: 2 };

export interface PlanInput {
  recipe: Recipe;
  chemicals: Chemical[];
  config: TankConfiguration;
  targetSeconds: number;
  prewash: boolean;
  wettingSec: number;
  filmBrand?: string;
}

export function buildProcessPlan(input: PlanInput): ProcessStep[] {
  const { recipe, chemicals, config, targetSeconds, prewash, wettingSec } = input;
  const find = (role: ChemicalRole) => {
    const found = role === 'developer'
      ? chemicals.find((c) => c.id === recipe.developerId)
      : bathChemical(chemicals, role);
    if (!found) throw new Error(`Produit manquant : ${role}`);
    return found;
  };
  const name = (c: Chemical, parts = c.dilutionParts) => `${c.brand} ${c.name} ${formatDilution(parts)}`;
  const developer = find('developer');
  const stop = find('stop');
  const fixer = find('fixer');
  const wetting = find('wetting');
  const dev = dilute(config.developerVolumeMl, recipe.dilutionParts);
  const wet = dilute(config.bathVolumeMl, wetting.dilutionParts);
  const { inversions, windowSec, intervalSec } = recipe.agitation;
  const periodic = `${inversions} inversions en ${windowSec} s au départ, puis toutes les ${intervalSec} s`;

  const rinse = (n: 1 | 2 | 3, count: number): ProcessStep => ({
    id: `rinse${n}`, number: 5 + n, title: `Rinçage ${n} / 3`, mode: 'manual',
    instructions: `Eau neuve à ${formatTemp(recipe.tempC)}, ${count} inversions, puis vider.`,
    bathStatus: 'Eau — non réutilisable', destination: 'Vidanger selon les consignes locales',
    ...(n === 1 ? { note: 'La cuve peut être ouverte : la fixation est terminée.' } : {}),
    confirmLabel: 'Rinçage vidé',
  });

  const steps: ProcessStep[] = [
    {
      id: 'load', number: 1, title: 'Mise en spire', mode: 'manual',
      instructions: 'Noir absolu. Spire parfaitement sèche. Fermer et verrouiller la cuve avant de rallumer.',
      confirmLabel: 'Cuve fermée',
    },
    ...(prewash
      ? [{
          id: 'prewash', number: 2, title: 'Pré-mouillage', mode: 'manual',
          instructions: `Eau à ${formatTemp(recipe.tempC)}, ${inversions} inversions, puis vider immédiatement.`,
          bathStatus: 'Eau — non réutilisable', destination: 'Vidanger selon les consignes locales',
          ...(input.filmBrand === 'Kentmere' ? { note: "Déconseillé par Kentmere : risque d'irrégularités." } : {}),
          confirmLabel: 'Eau vidée',
        } satisfies ProcessStep]
      : []),
    {
      id: 'develop', number: 3, title: 'Révélation', mode: 'timed', durationSec: targetSeconds,
      agitation: recipe.agitation, agitationText: periodic,
      instructions: 'Verser, appuyer sur START au début du versement, tapoter la cuve pour chasser les bulles.',
      role: 'developer', chemicalId: developer.id, product: name(developer, recipe.dilutionParts),
      volumeMl: dev.finalMl, concentrateMl: dev.concentrateMl, waterMl: dev.waterMl,
      bathStatus: 'BAIN PERDU — NE PAS RÉUTILISER', destination: 'Vider vers le récipient de déchets chimiques',
    },
    {
      id: 'stop', number: 4, title: "Bain d'arrêt", mode: 'timed', durationSec: bathSecondsOf(stop),
      agitationText: 'Agitation douce et continue', instructions: 'Verser le bain du bidon 1 et appuyer sur START.',
      role: 'stop', chemicalId: stop.id, product: name(stop), volumeMl: config.bathVolumeMl,
      bathStatus: 'Réutilisable sous réserve de contrôle', destination: 'Reverser dans le bidon 1 si efficace',
    },
    {
      id: 'fix', number: 5, title: 'Fixation', mode: 'timed', durationSec: bathSecondsOf(fixer),
      agitation: recipe.agitation, agitationText: periodic,
      instructions: 'Verser le bain du bidon 2 et appuyer sur START.',
      role: 'fixer', chemicalId: fixer.id, product: name(fixer), volumeMl: config.bathVolumeMl,
      bathStatus: 'Réutilisable sous réserve de contrôle', destination: 'Reverser dans le bidon 2 si efficace',
    },
    rinse(1, 5),
    rinse(2, 10),
    rinse(3, 20),
    {
      id: 'wetting', number: 9, title: 'Agent mouillant', mode: 'timed', durationSec: wettingSec,
      agitationText: 'Agitation douce', instructions: 'Verser, appuyer sur START. Ne pas rincer ensuite.',
      role: 'wetting', chemicalId: wetting.id, product: name(wetting), volumeMl: wet.finalMl,
      concentrateMl: wet.concentrateMl, waterMl: wet.waterMl,
      bathStatus: 'Bain neuf — non réutilisable', destination: 'Ne pas stocker ; élimination adaptée',
      note: wetting.notes,
    },
    {
      id: 'drying', number: 10, title: 'Séchage', mode: 'manual',
      instructions: 'Suspendre le film par les extrémités avec un lest léger, sans essuyer. Indicatif : 2 à 4 h.',
      confirmLabel: 'Film suspendu',
    },
  ];
  return steps;
}
