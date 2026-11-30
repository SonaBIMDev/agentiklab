import type { EquipmentProfile, FilmFormat, TankConfiguration } from './types';

export function findConfiguration(
  profile: EquipmentProfile,
  format: FilmFormat,
  filmCount: number,
): TankConfiguration | undefined {
  return profile.configurations.find((c) => c.format === format && c.filmCount === filmCount);
}

/** Refuse un volume sous le minimum de la configuration ou au-dessus de la capacité (si elle est connue). */
export function checkVolume(
  profile: EquipmentProfile,
  config: TankConfiguration,
  volumeMl: number,
): 'ok' | 'belowMinimum' | 'aboveCapacity' {
  if (volumeMl < config.minVolumeMl) return 'belowMinimum';
  if (profile.capacityMl !== null && volumeMl > profile.capacityMl) return 'aboveCapacity';
  return 'ok';
}
