/** Données initiales de l'atelier. Identifiants fixes : ils permettent des imports sans doublons. */
import type { Chemical, EquipmentProfile, Film, Recipe } from '../domain/types';
import { SOURCES } from './sources';

const uid = (n: number) => `a1000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const IDS = {
  pan200: uid(101), pan400: uid(102),
  adonal: uid(201), ddx: uid(202), adostop: uid(203), rapidFixer: uid(204), fotonal: uid(205),
  tank: uid(401),
} as const;

export const FOTONAL_NOTE = 'Eau déminéralisée. Vérifier le dosage 1+200 sur le flacon (fiche atelier).';
export const PAN200_COMMENT_V1 =
  "Choix d'atelier. La table communautaire donne aussi 6 min pour PAN 200 en 120 (non retenu, non moyenné).";
export const PAN200_COMMENT = `${PAN200_COMMENT_V1} En 120 : à valider (fiche atelier).`;

/** Essais réalisés à l'atelier : PAN 200 en 135 et PAN 400 en 120. */
export const ATELIER_TESTS: Record<string, Recipe['formats']> = { [uid(301)]: ['135'], [uid(302)]: ['120'] };

export const SEED_FILMS: Film[] = [
  {
    id: IDS.pan200, brand: 'Kentmere', name: 'PAN 200', nominalIso: 200, formats: ['135', '120'],
    process: 'Noir et blanc', character: 'Contraste naturellement plus prononcé.',
    source: SOURCES.S1, favorite: true, active: true,
  },
  {
    id: IDS.pan400, brand: 'Kentmere', name: 'PAN 400', nominalIso: 400, formats: ['135', '120'],
    process: 'Noir et blanc', character: "Large gamme tonale et latitude d'exposition.",
    source: SOURCES.S2, favorite: true, active: true,
  },
];

export const SEED_CHEMICALS: Chemical[] = [
  {
    id: IDS.adonal, role: 'developer', brand: 'ADOX', name: 'Adonal / Rodinal', dilutionParts: 25,
    reuse: 'singleUse', minConcentrateMlPerFilm: 5, source: SOURCES.S4, active: true,
  },
  {
    id: IDS.ddx, role: 'developer', brand: 'ILFORD', name: 'DD-X', dilutionParts: 4,
    reuse: 'singleUse', notes: 'Exemple de recettes constructeur : produit non détenu actuellement.', active: true,
  },
  { id: IDS.adostop, role: 'stop', brand: 'ADOX', name: 'Adostop Eco', dilutionParts: 19, reuse: 'reusable', source: SOURCES.S5, active: true },
  { id: IDS.rapidFixer, role: 'fixer', brand: 'ILFORD', name: 'Rapid Fixer', dilutionParts: 4, reuse: 'reusable', source: SOURCES.S6, active: true },
  { id: IDS.fotonal, role: 'wetting', brand: 'FOMA', name: 'Fotonal', dilutionParts: 200, reuse: 'singleUse', notes: FOTONAL_NOTE, source: SOURCES.S7, active: true },
];

const common = {
  version: 1,
  formats: ['135', '120'] as Recipe['formats'],
  tempC: 20,
  method: 'inversion' as const,
  agitation: { inversions: 4, windowSec: 10, intervalSec: 60 },
  prewash: false,
  validation: 'untested' as const,
  active: true,
};

export const SEED_RECIPES: Recipe[] = [
  {
    ...common, id: uid(301), filmId: IDS.pan200, ei: 200, developerId: IDS.adonal, dilutionParts: 25,
    durationSec: 600, sourceType: 'community', source: SOURCES.S3,
    comment: PAN200_COMMENT, testedFormats: ['135'],
  },
  {
    ...common, id: uid(302), filmId: IDS.pan400, ei: 400, developerId: IDS.adonal, dilutionParts: 25,
    durationSec: 690, sourceType: 'community', source: SOURCES.S3, testedFormats: ['120'],
    comment: "Choix d'atelier. La table communautaire donne aussi 7 min 30 pour PAN 400 (non retenu, non moyenné).",
  },
  {
    ...common, id: uid(303), filmId: IDS.pan200, ei: 200, developerId: IDS.ddx, dilutionParts: 4,
    durationSec: 540, sourceType: 'manufacturer', source: SOURCES.S1,
    comment: 'Exemple de recette constructeur.',
  },
  {
    ...common, id: uid(304), filmId: IDS.pan400, ei: 400, developerId: IDS.ddx, dilutionParts: 4,
    durationSec: 690, sourceType: 'manufacturer', source: SOURCES.S2,
    comment: 'Exemple de recette constructeur.',
  },
];

export const SEED_EQUIPMENT: EquipmentProfile = {
  id: IDS.tank,
  tankName: 'Paterson Universal PTP115',
  capacityMl: 500,
  configurations: [
    { id: '135x1', label: '1 film 135', format: '135', filmCount: 1, minVolumeMl: 290, developerVolumeMl: 300, bathVolumeMl: 500 },
    { id: '120x1', label: '1 film 120', format: '120', filmCount: 1, minVolumeMl: 500, developerVolumeMl: 500, bathVolumeMl: 500 },
  ],
};
