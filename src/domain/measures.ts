/** Valeurs mesurées d'une séance, avec leurs corrections tracées (§9.2). Les enregistrements d'origine sont conservés. */
import type { Correction, DevelopmentSession, StepRun } from './types';

const latest = (session: DevelopmentSession, field: Correction['field']) =>
  [...(session.corrections ?? [])].reverse().find((c) => c.field === field)?.to;

export const developSeconds = (session: DevelopmentSession, develop?: StepRun): number | undefined =>
  latest(session, 'developSec') ?? develop?.actualDurationSec;

export const temperatureC = (session: DevelopmentSession): number | undefined =>
  latest(session, 'tempC') ?? session.measuredTempC;
