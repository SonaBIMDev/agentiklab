import type { Settings } from './types';

export const DEFAULT_SETTINGS: Required<Settings> = {
  id: 'app',
  theme: 'system',
  sound: true,
  volume: 0.8,
  vibration: true,
  preAlert: true,
  keepAwake: true,
  // 30 s : fiche atelier. Le guide FOMA indique un bain d'une minute.
  wettingSec: 30,
  prewashDefault: false,
};

export const withDefaults = (s?: Settings): Required<Settings> => ({ ...DEFAULT_SETTINGS, ...s });
