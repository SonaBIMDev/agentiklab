import type { ChemicalRole, ExpectedRender, SourceType, ValidationStatus } from './types';

export const SOURCE_TYPE_LABEL: Record<SourceType, string> = {
  manufacturer: 'Fabricant',
  community: 'Base communautaire',
  personal: 'Essai personnel',
  manual: 'Saisie manuelle',
};

export const VALIDATION_LABEL: Record<ValidationStatus, string> = {
  untested: 'À valider',
  tested: 'Testée',
  validated: 'Validée',
};

export const RENDER_LABEL: Record<ExpectedRender, string> = {
  softer: 'Plus doux',
  reference: 'Référence',
  contrastier: 'Plus contrasté',
};

export const ROLE_LABEL: Record<ChemicalRole, string> = {
  developer: 'Révélateur',
  stop: "Bain d'arrêt",
  fixer: 'Fixation',
  wetting: 'Agent mouillant',
};
