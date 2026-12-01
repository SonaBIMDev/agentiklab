import { formBody, formIsHandled } from '../domain/feedback';
import type { Feedback } from '../domain/types';

/** `unavailable` : le site ne reçoit pas le formulaire (Netlify Forms non activé, ou application servie ailleurs). */
export type SendResult = 'sent' | 'offline' | 'unavailable' | 'failed';

const timeout = () => AbortSignal.timeout(15_000);

export async function sendToNetlify(feedback: Feedback, request: typeof fetch = fetch): Promise<SendResult> {
  try {
    // Le paramètre évite la copie hors ligne : c'est la page publiée qui fait foi.
    const page = await request(`/?verification=${Date.now()}`, { cache: 'no-store', signal: timeout() });
    if (!page.ok) return 'failed';
    if (!formIsHandled(await page.text())) return 'unavailable';
    const response = await request('/', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: formBody(feedback),
      signal: timeout(),
    });
    return response.ok ? 'sent' : 'failed';
  } catch {
    return 'offline';
  }
}
