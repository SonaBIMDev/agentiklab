import { useLiveQuery } from 'dexie-react-hooks';
import { useSyncExternalStore } from 'react';
import { Link, useNavigate } from 'react-router';
import { completeManualStep, finishStep, heartbeat, startDrain, startStep } from '../../application/session';
import { ActionButton } from '../../components/ActionButton';
import { useAction } from '../../components/useAction';
import { formatMl, formatTemp } from '../../domain/dilution';
import { TOTAL_STEPS } from '../../domain/process';
import { withDefaults } from '../../domain/settings';
import { readClock } from '../../domain/timer';
import { formatDuration } from '../../domain/time';
import type { ProcessStep, StepRun } from '../../domain/types';
import { audioReady, signal, unlockAudio } from '../../infrastructure/audio';
import { db } from '../../infrastructure/db';
import { wakeState } from '../../infrastructure/wakeLock';
import { AbortPanel } from './AbortPanel';
import { storageError } from './BathMonitor';
import { DrainPanel } from './DrainPanel';
import { type ActiveSession, useNow } from './useActiveSession';

const nextLabel = (s?: ProcessStep) =>
  s ? `${s.title}${s.durationSec ? ` · ${formatDuration(s.durationSec)}` : ''}` : 'Archivage et étiquette';

export function Development({ active }: { active: ActiveSession | null | undefined }) {
  if (active === undefined) return <main className="content"><p>Chargement…</p></main>;
  if (!active?.step) {
    return (
      <main className="content">
        <h1>Aucune séance en cours</h1>
        <Link className="btn primary huge" to="/">Retour à l'accueil</Link>
      </main>
    );
  }
  // La clé réinitialise les saisies à chaque étape.
  return <Cycle key={active.step.id} active={active} step={active.step} />;
}

function Cycle({ active, step }: { active: ActiveSession; step: ProcessStep }) {
  const { session, run, films } = active;
  const navigate = useNavigate();
  const now = useNow();
  const { run: act, error, busy } = useAction();
  const settings = withDefaults(useLiveQuery(() => db.settings.get('app')));
  const sound = useSyncExternalStore(audioReady.subscribe, audioReady.get);
  const wake = useSyncExternalStore(wakeState.subscribe, wakeState.get);
  const saveFailed = useSyncExternalStore(storageError.subscribe, storageError.get);

  const film = films[0]!;
  const index = session.steps.findIndex((s) => s.id === step.id);
  const next = session.steps[index + 1];
  const clock = run?.status === 'running'
    ? readClock({ startedAtMs: Date.parse(run.startedAt!), durationSec: run.plannedSec! },
        step.agitation ?? { inversions: 0, windowSec: 0, intervalSec: Number.MAX_SAFE_INTEGER }, now)
    : null;
  const view = step.mode === 'manual' ? 'manual' : !run ? 'ready' : run.status === 'awaitingDrain' ? 'drain' : clock!.phase;
  const armKey = `${step.id}:${view}`;
  const pending = active.pending.find((p) => p.usage.stepId === step.id);

  const validate = async () => {
    unlockAudio();
    if (await act(() => completeManualStep(session.id, step.id)) && step.id === 'drying') {
      navigate(`/historique/${film.id}?archivage=1`, { replace: true });
    }
  };

  return (
    <main className="content cycle">
      <header>
        <div className="cycle-head">
          <strong>ARGENTIKLAB</strong>
          <span>Étape {String(step.number).padStart(2, '0')} / {TOTAL_STEPS}</span>
        </div>
        <p>{film.filmSnapshot.brand} {film.filmSnapshot.name} · {film.format} · EI {film.ei}</p>
        <p className="muted">{film.archiveCode}</p>
        <progress max={TOTAL_STEPS} value={step.number - 1} aria-label="Avancement du cycle" />
      </header>

      {(error || saveFailed) && (
        <div className="notice danger" role="alert">
          <p>{error ?? "La sauvegarde du chrono échoue."}</p>
          {step.durationSec && (
            <p>
              Procédure manuelle : chronomètre physique, {step.title.toLowerCase()} {formatDuration(step.durationSec)}
              {step.agitationText ? `, ${step.agitationText.toLowerCase()}` : ''}.
            </p>
          )}
        </div>
      )}
      {settings.sound && !sound && (
        <button type="button" className="btn" onClick={() => { unlockAudio(); }}>Activer le son</button>
      )}

      <section className="stage" aria-live="polite">
        <h1>{view === 'elapsed' ? 'Vider maintenant' : view === 'drain' ? `Vidange · ${step.title}` : step.title}</h1>

        {view === 'ready' && <span className="bigtime">{formatDuration(step.durationSec!)}</span>}
        {view === 'running' && (
          <>
            <span className="bigtime" role="timer">{formatDuration(clock!.remainingSec)}</span>
            <span className="muted">Écoulé {formatDuration(clock!.elapsedSec)}</span>
          </>
        )}
        {view === 'elapsed' && (
          <>
            <span className="bigtime over">+{formatDuration(clock!.overtimeSec)}</span>
            <span>Temps prévu {formatDuration(run!.plannedSec!)} atteint</span>
          </>
        )}
        {view === 'drain' && (
          <span className="muted">
            Durée de START au début de vidange : {formatDuration(run!.actualDurationSec!)} (prévu {formatDuration(run!.plannedSec!)})
          </span>
        )}
      </section>

      {view === 'ready' && (
        <>
          <ActionButton armKey={armKey} className="btn primary huge" disabled={busy}
            onClick={() => { unlockAudio(); void act(() => startStep(session.id, step.id)); }}>
            START
          </ActionButton>
          <p className="muted center">Appuyer au début du versement.</p>
        </>
      )}

      {view === 'running' && step.agitation && (
        clock!.activeAgitationAt !== null ? (
          <div className="agitate" role="alert">
            <strong>Retourner la cuve {step.agitation.inversions} fois</strong>
            <button type="button" className="btn ghost"
              disabled={confirmed(run!, clock!.activeAgitationAt)}
              onClick={() => void act(() => heartbeat(run!.id, new Date(), [
                { type: 'agitationConfirmed', at: new Date().toISOString(), atSec: clock!.activeAgitationAt! },
              ]))}>
              {confirmed(run!, clock!.activeAgitationAt) ? 'Agitation notée' : 'Agitation faite'}
            </button>
          </div>
        ) : (
          <p className="reminder">
            {clock!.nextAgitationAt === null ? 'Aucune autre agitation.'
              : `Prochaine agitation dans ${formatDuration(Math.ceil(clock!.nextAgitationAt - (now - Date.parse(run!.startedAt!)) / 1000))}`}
          </p>
        )
      )}
      {view === 'running' && !step.agitation && <p className="reminder">{step.agitationText}</p>}

      {view === 'elapsed' && (
        <ActionButton armKey={armKey} className="btn alarm huge" disabled={busy}
          onClick={() => void act(() => startDrain(session.id, step.id))}>
          Vider maintenant
        </ActionButton>
      )}

      {view === 'drain' && (pending ? (
        <DrainPanel pending={pending} armKey={armKey} busy={busy}
          onChoose={(d) => void act(() => finishStep(session.id, step.id, d))} />
      ) : (
        <ActionButton armKey={armKey} className="btn primary huge" disabled={busy}
          onClick={() => void act(() => finishStep(session.id, step.id))}>
          Bain vidé
        </ActionButton>
      ))}

      {view === 'manual' && (
        <>
          <p className="instructions">{step.instructions}</p>
          <ActionButton armKey={armKey} className="btn primary huge" disabled={busy} onClick={() => void validate()}>
            {step.confirmLabel ?? 'Valider'}
          </ActionButton>
        </>
      )}

      {run && <Incidents run={run} />}

      <section className="card">
        {view === 'ready' && <p>{step.instructions}</p>}
        {step.product && <p><strong>{step.product}</strong> · {formatMl(step.volumeMl!)} · {formatTemp(session.recipeSnapshot.tempC)}</p>}
        {step.concentrateMl !== undefined && (
          <p>{formatMl(step.concentrateMl)} concentré + {formatMl(step.waterMl!)} eau</p>
        )}
        {step.agitationText && <p>Agitation : {step.agitationText}</p>}
        {step.bathStatus && <p className={`status ${step.role === 'stop' || step.role === 'fixer' ? 'reusable' : 'lost'}`}>{step.bathStatus}</p>}
        {step.destination && <p>À la fin : {step.destination}</p>}
        {step.note && <p className="muted">{step.note}</p>}
        <p><strong>Puis : {nextLabel(next)}</strong></p>
      </section>

      {step.id === 'load' && (
        <section className="notice warn">
          <p>
            Gardez l'application au premier plan, écran allumé, et un chronomètre physique de secours : aucune alerte n'est
            garantie écran verrouillé ou application suspendue.
          </p>
          <button type="button" className="btn"
            onClick={() => { unlockAudio(); setTimeout(() => signal('end', settings), 150); }}>
            Tester le son
          </button>
        </section>
      )}

      <p className="muted">
        {wake === 'on' ? 'Écran maintenu allumé.' : 'Maintien de l’écran non actif : empêchez la mise en veille.'}
      </p>

      <details>
        <summary>Déroulé complet</summary>
        <ol className="plan">
          {session.steps.map((s) => (
            <li key={s.id} aria-current={s.id === step.id ? 'step' : undefined}>
              {nextLabel(s)}{active.runs.some((r) => r.stepId === s.id && r.status === 'done') ? ' ✓' : ''}
            </li>
          ))}
        </ol>
      </details>

      <Link className="btn ghost" to="/">Quitter l'écran (la séance continue)</Link>
      <AbortPanel active={active} onDone={() => navigate('/', { replace: true })} />
    </main>
  );
}

const confirmed = (run: StepRun, atSec: number) =>
  run.events.some((e) => e.type === 'agitationConfirmed' && e.atSec === atSec);

function Incidents({ run }: { run: StepRun }) {
  const missed = run.events.filter((e) => e.type === 'agitationMissed').map((e) => formatDuration(e.atSec!));
  const clock = run.events.some((e) => e.type === 'clockChange');
  const noBatch = run.events.some((e) => e.type === 'noBatch');
  if (!missed.length && !clock && !noBatch) return null;
  return (
    <div className="notice danger" role="alert">
      {missed.length > 0 && <p>Alerte d'agitation manquée à : {missed.join(', ')}.</p>}
      {clock && <p>L'horloge de l'appareil a changé : vérifier avec le chronomètre de secours.</p>}
      {noBatch && <p>Aucun bidon actif : ce prélèvement n'est pas suivi.</p>}
    </div>
  );
}
