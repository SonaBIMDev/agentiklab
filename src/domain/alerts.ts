/** Décide quels signaux émettre à chaque observation du chrono, sans jamais rejouer en rafale. */
import type { ClockReading } from './timer';

export type SignalKind = 'start' | 'agitation' | 'prealert' | 'end';

export const PREALERT_SEC = 10;
export const END_REPEAT_MS = 6000;

export interface AlertState {
  playedAgitations: number[];
  preAlerted: boolean;
  lastEndMs: number | null;
}

export const initialAlertState = (): AlertState => ({ playedAgitations: [], preAlerted: false, lastEndMs: null });

export function nextSignals(
  state: AlertState, reading: ClockReading, durationSec: number, nowMs: number, preAlert: boolean,
): { signals: SignalKind[]; state: AlertState } {
  const next = { ...state };
  const signals: SignalKind[] = [];
  const at = reading.activeAgitationAt;
  if (at !== null && !next.playedAgitations.includes(at)) {
    next.playedAgitations = [...next.playedAgitations, at];
    // La consigne de départ a son propre signal.
    signals.push(at === 0 ? 'start' : 'agitation');
  }
  if (preAlert && !next.preAlerted && reading.phase === 'running' && durationSec > 2 * PREALERT_SEC
    && reading.remainingSec <= PREALERT_SEC) {
    next.preAlerted = true;
    signals.push('prealert');
  }
  if (reading.phase === 'elapsed' && (next.lastEndMs === null || nowMs - next.lastEndMs >= END_REPEAT_MS)) {
    next.lastEndMs = nowMs;
    signals.push('end');
  }
  return { signals, state: next };
}
