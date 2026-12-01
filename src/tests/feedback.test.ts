import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addFeedback, sendPending, type NewFeedback } from '../application/feedback';
import { formBody, formIsHandled, screenName } from '../domain/feedback';
import type { Feedback } from '../domain/types';
import { ArgentikDb } from '../infrastructure/db';
import { sendToNetlify, type SendResult } from '../infrastructure/netlifyForms';

const input: NewFeedback = {
  kind: 'idea', screen: 'Chimie', path: '/chimie', message: '  Une idée & demie  ', appVersion: '0.5.0', device: 'test',
};
const source = readFileSync(new URL('../../index.html', import.meta.url), 'utf-8');
/** Page telle que Netlify la publie quand le formulaire est pris en charge. */
const published = source.replace(' data-netlify="true" netlify-honeypot="bot-field"', '')
  .replace('<input type="text" name="bot-field" />', "<input type='hidden' name='form-name' value='signalement' />");

let n = 0;
let db: ArgentikDb;
beforeEach(() => { db = new ArgentikDb(`feedback-${n++}`); });

describe('contexte d’écran', () => {
  it('nomme le menu et l’écran, avec le titre quand il précise', () => {
    expect(screenName('/')).toBe('Accueil');
    expect(screenName('/chimie', 'Chimie')).toBe('Chimie');
    expect(screenName('/films/abc', 'Kentmere PAN 400')).toBe('Films › Recettes — Kentmere PAN 400');
    expect(screenName('/films/nouvelle')).toBe('Films › Ajouter une pellicule');
    expect(screenName('/developpement', 'Fixation')).toBe('Développement en cours — Fixation');
    expect(screenName('/historique/saisie')).toBe('Historique › Film déjà développé');
    expect(screenName('/historique/xyz/modifier')).toBe('Historique › Modifier un film');
    expect(screenName('/inconnu/x/y')).toBe('Autre écran');
  });
});

describe('formulaire Netlify', () => {
  it('déclare dans index.html chaque champ envoyé', () => {
    const body = new URLSearchParams(formBody({ ...input, id: 'x', createdAt: '2026-12-01T10:00:00Z' }));
    for (const name of body.keys()) {
      if (name !== 'form-name') expect(source).toContain(`name="${name}"`);
    }
    expect(body.get('form-name')).toBe('signalement');
  });

  it('ne tient le formulaire pour actif que réécrit par Netlify', () => {
    expect(formIsHandled(source)).toBe(false);
    expect(formIsHandled(published)).toBe(true);
    expect(formIsHandled('<html></html>')).toBe(false);
  });

  const item: Feedback = { ...input, id: 'x', createdAt: '2026-12-01T10:00:00Z' };
  const server = (page: string, status = 200) => vi.fn(async (_url: unknown, init?: RequestInit) =>
    new Response(init?.method === 'POST' ? '' : page, { status: init?.method === 'POST' ? status : 200 }));

  it('n’envoie rien tant que la réception n’est pas activée', async () => {
    const request = server(source);
    expect(await sendToNetlify(item, request as never)).toBe('unavailable');
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('distingue envoi, refus et absence de réseau', async () => {
    const request = server(published);
    expect(await sendToNetlify(item, request as never)).toBe('sent');
    expect(request.mock.calls[1]![1]!.method).toBe('POST');
    expect(await sendToNetlify(item, server(published, 404) as never)).toBe('failed');
    expect(await sendToNetlify(item, (async () => { throw new TypeError('réseau'); }) as never)).toBe('offline');
  });
});

describe('signalements', () => {
  it('refuse un texte vide', async () => {
    await expect(addFeedback({ ...input, message: '   ' }, new Date(), db)).rejects.toThrow('Décrire');
  });

  it('garde ce qui n’est pas parti, puis l’envoie une seule fois', async () => {
    await addFeedback(input, new Date('2026-12-01T10:00:00Z'), db);
    await addFeedback({ ...input, message: 'second' }, new Date('2026-12-01T11:00:00Z'), db);
    expect(await sendPending(async () => 'offline', db)).toBe('offline');
    expect((await db.feedback.toArray()).filter((f) => f.sentAt)).toHaveLength(0);

    const sent: string[] = [];
    const send = async (f: Feedback): Promise<SendResult> => { sent.push(f.message); return 'sent'; };
    await Promise.all([sendPending(send, db), sendPending(send, db)]);
    expect(sent).toEqual(['Une idée & demie', 'second']);
    expect((await db.feedback.toArray()).every((f) => f.sentAt)).toBe(true);
  });
});
