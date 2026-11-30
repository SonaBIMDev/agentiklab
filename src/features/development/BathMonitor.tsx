/**
 * Surveillance du bain en cours, quel que soit l'écran affiché : signaux, alertes manquées,
 * changement d'horloge, sauvegarde régulière et maintien de l'écran.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef } from 'react';
import { heartbeat } from '../../application/session';
import { initialAlertState, nextSignals } from '../../domain/alerts';
import { withDefaults } from '../../domain/settings';
import { missedAgitations, readClock } from '../../domain/timer';
import type { StepEvent } from '../../domain/types';
import { signal, unlockAudio } from '../../infrastructure/audio';
import { db } from '../../infrastructure/db';
import { createStore } from '../../infrastructure/store';
import { holdScreen } from '../../infrastructure/wakeLock';
import type { ActiveSession } from './useActiveSession';

export const storageError = createStore(false);

const NO_AGITATION = { inversions: 0, windowSec: 0, intervalSec: Number.MAX_SAFE_INTEGER };

export function BathMonitor({ active }: { active: ActiveSession | null | undefined }) {
  const settings = withDefaults(useLiveQuery(() => db.settings.get('app')));
  const latest = useRef({ active, settings });
  latest.current = { active, settings };
  const running = Boolean(active);

  // Après un rechargement, le premier appui réactive le son (les navigateurs exigent un geste).
  useEffect(() => {
    if (!running) return;
    // « pointerup » : sur écran tactile, « pointerdown » ne compte pas comme un geste.
    const gestures = ['pointerup', 'keydown'] as const;
    gestures.forEach((g) => document.addEventListener(g, unlockAudio));
    return () => gestures.forEach((g) => document.removeEventListener(g, unlockAudio));
  }, [running]);

  useEffect(() => {
    if (!running || !settings.keepAwake) return;
    return holdScreen();
  }, [running, settings.keepAwake]);

  useEffect(() => {
    if (!running) return;
    let key = '';
    let alerts = initialAlertState();
    let lastSeen = 0;
    let lastWrite = 0;
    let clock: { date: number; perf: number } | null = null;
    const resetClock = () => { clock = null; };
    document.addEventListener('visibilitychange', resetClock);

    const tick = () => {
      const { active: current, settings: prefs } = latest.current;
      const run = current?.run;
      const step = current?.step;
      if (!run || !step || run.status !== 'running') { key = ''; return; }
      const now = Date.now();
      const perf = performance.now();
      if (key !== run.id) {
        key = run.id;
        alerts = initialAlertState();
        lastSeen = Date.parse(run.lastSeenAt ?? run.startedAt!);
        lastWrite = 0;
        clock = null;
      }
      const bath = { startedAtMs: Date.parse(run.startedAt!), durationSec: run.plannedSec! };
      const rule = step.agitation ?? NO_AGITATION;
      const events: StepEvent[] = [];
      const at = new Date(now).toISOString();

      if (step.agitation && now - lastSeen > 3000) {
        for (const atSec of missedAgitations(bath, rule, lastSeen, now)) {
          events.push({ type: 'agitationMissed', at, atSec });
        }
      }
      if (clock && Math.abs(now - clock.date - (perf - clock.perf)) > 2000) {
        events.push({ type: 'clockChange', at, note: "L'horloge de l'appareil a changé pendant le bain." });
      }
      clock = { date: now, perf };
      lastSeen = now;

      const reading = readClock(bath, rule, now);
      // Sans agitation périodique, seul le signal de départ est émis, dans les premières secondes.
      const heard = !step.agitation && reading.elapsedSec < 3 ? { ...reading, activeAgitationAt: 0 } : reading;
      const result = nextSignals(alerts, heard, bath.durationSec, now, prefs.preAlert);
      alerts = result.state;
      result.signals.forEach((kind) => signal(kind, prefs));

      if (events.length || now - lastWrite >= 2000) {
        lastWrite = now;
        heartbeat(run.id, new Date(now), events).then(
          () => storageError.set(false),
          (e: unknown) => { console.error(e); storageError.set(true); },
        );
      }
    };
    const id = setInterval(tick, 250);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', resetClock);
    };
  }, [running]);

  return null;
}
