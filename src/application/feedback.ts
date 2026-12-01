import { FEEDBACK_MAX_LENGTH } from '../domain/feedback';
import type { Feedback } from '../domain/types';
import { db as defaultDb, type ArgentikDb } from '../infrastructure/db';
import { sendToNetlify, type SendResult } from '../infrastructure/netlifyForms';

export type NewFeedback = Pick<Feedback, 'kind' | 'screen' | 'path' | 'message' | 'appVersion' | 'device'>;

/** Enregistre sur l'appareil, avant tout envoi. */
export async function addFeedback(input: NewFeedback, now = new Date(), db: ArgentikDb = defaultDb): Promise<string> {
  const message = input.message.trim();
  if (!message) throw new Error('Décrire le problème ou l’idée.');
  if (message.length > FEEDBACK_MAX_LENGTH) throw new Error(`${FEEDBACK_MAX_LENGTH} caractères au maximum.`);
  const id = crypto.randomUUID();
  await db.feedback.add({ ...input, message, id, createdAt: now.toISOString() });
  return id;
}

let running: Promise<unknown> = Promise.resolve();

/**
 * Envoie les signalements en attente, du plus ancien au plus récent, et s'arrête au premier échec.
 * Les appels se succèdent : un même signalement n'est pas envoyé deux fois en parallèle.
 */
export function sendPending(
  send: (f: Feedback) => Promise<SendResult> = sendToNetlify, db: ArgentikDb = defaultDb,
): Promise<SendResult> {
  const next = running.then(async (): Promise<SendResult> => {
    const pending = (await db.feedback.orderBy('createdAt').toArray()).filter((f) => !f.sentAt);
    for (const item of pending) {
      const result = await send(item);
      if (result !== 'sent') return result;
      await db.feedback.update(item.id, { sentAt: new Date().toISOString() });
    }
    return 'sent';
  });
  running = next.catch(() => undefined);
  return next;
}

export const deleteFeedback = (id: string, db: ArgentikDb = defaultDb) => db.feedback.delete(id);
