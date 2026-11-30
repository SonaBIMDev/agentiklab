import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { currentStep } from '../../application/session';
import { isGuided } from '../../domain/types';
import { db } from '../../infrastructure/db';

/** Séance en cours : `undefined` pendant le chargement, `null` s'il n'y en a pas. */
export function useActiveSession() {
  return useLiveQuery(async () => {
    const session = await db.sessions.where('status').equals('inProgress').first();
    if (!session || !isGuided(session)) return null;
    const runs = await db.stepRuns.where('sessionId').equals(session.id).toArray();
    const films = await db.filmRuns.where('sessionId').equals(session.id).toArray();
    const usages = await db.batchUsages.where('sessionId').equals(session.id).toArray();
    const batches = await db.batches.bulkGet(usages.map((u) => u.batchId));
    const step = currentStep(session, runs);
    return {
      session, runs, films, step,
      run: runs.find((r) => r.stepId === step?.id),
      pending: usages
        .map((usage, i) => ({ usage, batch: batches[i], step: session.steps.find((s) => s.id === usage.stepId)! }))
        .filter((p) => p.usage.destination === 'pending'),
    };
  });
}

export type ActiveSession = NonNullable<ReturnType<typeof useActiveSession>>;

export function useNow(intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
