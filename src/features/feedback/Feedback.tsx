import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { addFeedback, deleteFeedback, sendPending } from '../../application/feedback';
import { Icon } from '../../components/Icon';
import { Segmented } from '../../components/Segmented';
import { useAction } from '../../components/useAction';
import { FEEDBACK_LABEL, FEEDBACK_MAX_LENGTH, screenName } from '../../domain/feedback';
import type { FeedbackKind } from '../../domain/types';
import { db } from '../../infrastructure/db';
import type { SendResult } from '../../infrastructure/netlifyForms';

const OUTCOME: Record<SendResult, string> = {
  sent: 'Envoyé. Merci !',
  offline: 'Enregistré sur l’appareil. Pas de réseau : il sera envoyé à son retour.',
  unavailable:
    'Enregistré sur l’appareil, mais pas envoyé : le site ne reçoit pas encore les signalements (Netlify Forms).',
  failed: 'Enregistré sur l’appareil, mais l’envoi a échoué. Il sera retenté.',
};

/** Ampoule toujours visible. L'écran signalé est celui ouvert au moment de l'appui. */
export function Feedback({ inCycle }: { inCycle: boolean }) {
  const { pathname } = useLocation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [context, setContext] = useState<{ screen: string; path: string } | null>(null);
  const [kind, setKind] = useState<FeedbackKind>('problem');
  const [message, setMessage] = useState('');
  const [outcome, setOutcome] = useState<SendResult | null>(null);
  const { run, error, busy } = useAction();
  const reports = useLiveQuery(() => db.feedback.orderBy('createdAt').reverse().toArray()) ?? [];
  const waiting = reports.filter((r) => !r.sentAt).length;

  // Envois en attente : au démarrage et au retour du réseau.
  useEffect(() => {
    const flush = () => void sendPending().catch(console.error);
    flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, []);

  const open = () => {
    const title = document.querySelector('main h1')?.textContent ?? undefined;
    setContext({ screen: screenName(pathname, title), path: pathname });
    setOutcome(null);
    dialog.current?.showModal();
  };

  const submit = () => run(async () => {
    await addFeedback({
      kind, message, ...context!, appVersion: __APP_VERSION__, device: navigator.userAgent.slice(0, 300),
    });
    setMessage('');
    setOutcome(await sendPending());
  });

  return (
    <>
      <button type="button" className={inCycle ? 'bulb solo no-print' : 'bulb no-print'} onClick={open}
        aria-label="Signaler un problème ou proposer une idée" aria-haspopup="dialog">
        <Icon name="bulb" />
      </button>
      <dialog ref={dialog} className="feedback no-print" aria-labelledby="feedback-title">
        <div className="stack">
          <h2 id="feedback-title">Problème ou idée</h2>
          <p className="muted">Écran concerné : <strong>{context?.screen}</strong></p>
          {inCycle && <p className="muted">Le chronomètre continue pendant la saisie.</p>}
          <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <Segmented<FeedbackKind> legend="Nature" value={kind} onChange={setKind}
              options={(['problem', 'idea'] as const).map((v) => ({ value: v, label: FEEDBACK_LABEL[v] }))} />
            <label className="field">
              <span>{kind === 'problem' ? 'Que s’est-il passé ?' : 'Votre idée'}</span>
              <textarea rows={5} maxLength={FEEDBACK_MAX_LENGTH} value={message}
                onChange={(e) => { setMessage(e.target.value); setOutcome(null); }} />
            </label>
            <p className="muted">Envoyé avec votre texte : l'écran, la version de l'application et le type d'appareil.</p>
            {error && <p className="notice danger" role="alert">{error}</p>}
            {outcome && <p className={outcome === 'sent' ? 'notice' : 'notice warn'} role="status">{OUTCOME[outcome]}</p>}
            <div className="row">
              <button type="submit" className="btn primary" disabled={busy || !message.trim()}>Envoyer</button>
              <button type="button" className="btn ghost" onClick={() => dialog.current?.close()}>Fermer</button>
            </div>
          </form>
          {reports.length > 0 && (
            <details>
              <summary>Mes signalements ({reports.length}{waiting ? `, ${waiting} en attente` : ''})</summary>
              <div className="stack">
                {waiting > 0 && (
                  <button type="button" className="btn" disabled={busy}
                    onClick={() => void run(async () => setOutcome(await sendPending()))}>
                    Envoyer les signalements en attente
                  </button>
                )}
                <ul className="list">
                  {reports.map((r) => (
                    <li key={r.id} className="card">
                      <strong>{FEEDBACK_LABEL[r.kind]} · {r.screen}</strong>
                      <span className="muted">
                        {new Date(r.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} ·{' '}
                        {r.sentAt ? 'envoyé' : 'en attente d’envoi'}
                      </span>
                      <span className="report">{r.message}</span>
                      <button type="button" className="btn ghost" onClick={() => void run(() => deleteFeedback(r.id))}>
                        Effacer de l'appareil
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </details>
          )}
        </div>
      </dialog>
    </>
  );
}
