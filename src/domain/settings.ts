import type { Appearance, Settings } from './types';

export type EffectiveSettings = Required<Omit<Settings, 'lastBackupAt'>> & Pick<Settings, 'lastBackupAt'>;

export const DEFAULT_APPEARANCE: Appearance = { theme: 'system', palette: 'amber', fontScale: 1, fontFamily: 'system' };

export const DEFAULT_SETTINGS: EffectiveSettings = {
  id: 'app',
  ...DEFAULT_APPEARANCE,
  sound: true,
  volume: 0.8,
  vibration: true,
  preAlert: true,
  keepAwake: true,
  // 30 s : fiche atelier. Le guide FOMA indique un bain d'une minute.
  wettingSec: 30,
  prewashDefault: false,
  labelWidthMm: 90,
  labelHeightMm: 60,
};

export const withDefaults = (s?: Settings): EffectiveSettings => ({ ...DEFAULT_SETTINGS, ...s });
