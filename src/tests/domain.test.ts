import { describe, expect, it } from 'vitest';
import { initialAlertState, nextSignals } from '../domain/alerts';
import { formatArchiveCode, normalizeArchiveCode, randomSegment } from '../domain/archive';
import { dilute, hasEnoughConcentrate } from '../domain/dilution';
import { compatibleRecipes } from '../domain/recipes';
import { adjustSeconds, expectedRender, percentFromSeconds, schematicDensity } from '../domain/simulation';
import { checkVolume, findConfiguration } from '../domain/tank';
import { formatDuration, toSeconds } from '../domain/time';
import { agitationSchedule, missedAgitations, readClock } from '../domain/timer';
import { IDS, SEED_EQUIPMENT, SEED_RECIPES } from '../seed/catalog';

const rule = { inversions: 4, windowSec: 10, intervalSec: 60 };

describe('dilutions (§5.2)', () => {
  it.each([
    [300, 25, 11.54, 288.46],
    [500, 25, 19.23, 480.77],
    [600, 25, 23.08, 576.92],
    [1000, 19, 50, 950],
    [1000, 4, 200, 800],
    [500, 200, 2.49, 497.51],
    [600, 200, 2.99, 597.01],
  ])('%i ml en 1+%i', (volume, parts, concentrate, water) => {
    const d = dilute(volume, parts);
    expect(d.concentrateMl).toBeCloseTo(concentrate, 2);
    expect(d.waterMl).toBeCloseTo(water, 2);
  });

  it('contrôle le minimum de 5 ml d’Adonal par film', () => {
    expect(hasEnoughConcentrate(dilute(300, 25), 2, 5)).toBe(true);
    expect(hasEnoughConcentrate(dilute(200, 50), 1, 5)).toBe(false);
  });

  it('refuse un volume nul', () => {
    expect(() => dilute(0, 25)).toThrow();
  });
});

describe('cuve (§5.1)', () => {
  it.each([
    ['135', 1, 300, 500],
    ['120', 1, 500, 500],
  ] as const)('%s × %i', (format, count, developer, bath) => {
    const config = findConfiguration(SEED_EQUIPMENT, format, count)!;
    expect(config.developerVolumeMl).toBe(developer);
    expect(config.bathVolumeMl).toBe(bath);
    expect(checkVolume(SEED_EQUIPMENT, config, developer)).toBe('ok');
    expect(checkVolume(SEED_EQUIPMENT, config, config.minVolumeMl - 1)).toBe('belowMinimum');
  });

  it.each(['135', '120'] as const)('ne propose pas deux films %s dans la cuve de 500 ml', (format) => {
    expect(findConfiguration(SEED_EQUIPMENT, format, 2)).toBeUndefined();
  });

  it('refuse tout volume au-dessus de 500 ml', () => {
    const config = findConfiguration(SEED_EQUIPMENT, '135', 1)!;
    expect(checkVolume(SEED_EQUIPMENT, config, 501)).toBe('aboveCapacity');
  });
});

describe('recettes (§3, §4)', () => {
  it('propose les recettes exactement compatibles', () => {
    const found = compatibleRecipes(SEED_RECIPES, { filmId: IDS.pan400, format: '120', ei: 400, developerId: IDS.adonal, tempC: 20 });
    expect(found.map((r) => r.durationSec)).toEqual([690]);
  });

  it('n’invente aucun temps pour un autre EI ou une autre température', () => {
    expect(compatibleRecipes(SEED_RECIPES, { filmId: IDS.pan400, format: '135', ei: 800 })).toEqual([]);
    expect(compatibleRecipes(SEED_RECIPES, { filmId: IDS.pan400, format: '135', ei: 400, tempC: 22 })).toEqual([]);
  });
});

describe('simulateur (§4.3)', () => {
  it.each([
    [-20, '08:00', '09:12'],
    [-10, '09:00', '10:21'],
    [0, '10:00', '11:30'],
    [10, '11:00', '12:39'],
    [20, '12:00', '13:48'],
  ])('correction %i %%', (percent, pan200, pan400) => {
    expect(formatDuration(adjustSeconds(600, percent))).toBe(pan200);
    expect(formatDuration(adjustSeconds(690, percent))).toBe(pan400);
  });

  it('arrondit correctement les demi-secondes', () => {
    expect(adjustSeconds(690, -5)).toBe(656);
  });

  it('déduit la correction d’un temps saisi', () => {
    expect(percentFromSeconds(690, 759)).toBe(10);
    expect(expectedRender(percentFromSeconds(690, 700))).toBe('contrastier');
  });

  it('fait surtout varier les hautes lumières', () => {
    const delta = (x: number) => schematicDensity(x, 20) - schematicDensity(x, 0);
    expect(delta(1)).toBeGreaterThan(delta(0.2) * 5);
  });

  it('lit les saisies minutes / secondes', () => {
    expect(toSeconds('12', '39')).toBe(759);
    expect(toSeconds('12', '75')).toBeNull();
    expect(toSeconds('12', '')).toBeNull();
    expect(toSeconds('0', '00')).toBeNull();
  });
});

describe('chronométrage (§7)', () => {
  const start = 1_000_000;
  const clock = { startedAtMs: start, durationSec: 690 };

  it('programme 12 agitations pour 11:30 et 5 pour 05:00, aucune à la fin', () => {
    expect(agitationSchedule(690, rule)).toHaveLength(12);
    expect(agitationSchedule(690, rule).at(-1)).toBe(660);
    expect(agitationSchedule(300, rule)).toEqual([0, 60, 120, 180, 240]);
  });

  it('recalcule l’état à partir de l’échéance', () => {
    expect(readClock(clock, rule, start + 65_000)).toMatchObject({
      phase: 'running', elapsedSec: 65, remainingSec: 625, activeAgitationAt: 60, nextAgitationAt: 120,
    });
    expect(readClock(clock, rule, start + 700_000)).toMatchObject({ phase: 'elapsed', remainingSec: 0, overtimeSec: 10 });
  });

  it('identifie les agitations manquées après un rechargement à 90 s', () => {
    expect(missedAgitations(clock, rule, start + 5_000, start + 90_000)).toEqual([60]);
  });
});

describe('codes d’archive (§9.1)', () => {
  it('formate et normalise', () => {
    expect(formatArchiveCode('AL', 2026, '7K3M', 1)).toBe('AL-2026-7K3M-0001');
    expect(normalizeArchiveCode('  al-2026-7k3m-0001 ')).toBe('AL-2026-7K3M-0001');
    expect(randomSegment()).toMatch(/^[2-9A-HJKMNP-TV-Z]{4}$/);
  });
});

describe('signaux (§7)', () => {
  const play = (times: number[], duration = 690) => {
    let state = initialAlertState();
    return times.map((t) => {
      const reading = readClock({ startedAtMs: 0, durationSec: duration }, rule, t * 1000);
      const result = nextSignals(state, reading, duration, t * 1000, true);
      state = result.state;
      return result.signals.join('+');
    });
  };

  it('émet départ, agitation, pré-alerte puis fin répétée', () => {
    expect(play([0, 1, 60, 61, 680, 681, 690, 691, 696])).toEqual(
      ['start', '', 'agitation', '', 'prealert', '', 'end', '', 'end'],
    );
  });

  it('ne rejoue pas en rafale les alertes passées au retour', () => {
    expect(play([0, 400])).toEqual(['start', '']);
    expect(play([0, 900])).toEqual(['start', 'end']);
  });
});
