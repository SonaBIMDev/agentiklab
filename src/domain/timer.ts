/**
 * Moteur de chronométrage (§7) : tout est recalculé à partir d'une échéance absolue,
 * jamais par décrément d'un compteur. Fonctions pures, temps exprimés en millisecondes epoch.
 */
import type { AgitationRule } from './types';

export interface BathClock {
  startedAtMs: number;
  durationSec: number;
}

/** Instants (s depuis START) des séquences d'agitation : t=0 puis chaque intervalle, strictement avant la fin. */
export function agitationSchedule(durationSec: number, rule: AgitationRule): number[] {
  if (rule.intervalSec <= 0) throw new RangeError("Intervalle d'agitation invalide");
  const out: number[] = [];
  for (let t = 0; t < durationSec; t += rule.intervalSec) out.push(t);
  return out;
}

export interface ClockReading {
  phase: 'running' | 'elapsed';
  elapsedSec: number;
  remainingSec: number;
  overtimeSec: number;
  /** Début (s) de la séquence d'agitation en cours, sinon null. */
  activeAgitationAt: number | null;
  nextAgitationAt: number | null;
}

export function readClock(clock: BathClock, rule: AgitationRule, nowMs: number): ClockReading {
  const rawSec = Math.max(0, (nowMs - clock.startedAtMs) / 1000);
  const running = rawSec < clock.durationSec;
  const schedule = agitationSchedule(clock.durationSec, rule);
  const active = running ? schedule.find((t) => rawSec >= t && rawSec < t + rule.windowSec) : undefined;
  const next = running ? schedule.find((t) => t > rawSec) : undefined;
  return {
    phase: running ? 'running' : 'elapsed',
    elapsedSec: Math.floor(rawSec),
    remainingSec: Math.max(0, Math.ceil(clock.durationSec - rawSec)),
    overtimeSec: Math.max(0, Math.floor(rawSec - clock.durationSec)),
    activeAgitationAt: active ?? null,
    nextAgitationAt: next ?? null,
  };
}

/**
 * Séquences dont la fenêtre s'est ouverte ET refermée entre deux observations (verrouillage,
 * rechargement). Elles sont à signaler, jamais à rejouer en rafale.
 */
export function missedAgitations(
  clock: BathClock,
  rule: AgitationRule,
  lastSeenMs: number,
  nowMs: number,
): number[] {
  const from = (lastSeenMs - clock.startedAtMs) / 1000;
  const to = (nowMs - clock.startedAtMs) / 1000;
  return agitationSchedule(clock.durationSec, rule).filter((t) => t > from && t + rule.windowSec <= to);
}
