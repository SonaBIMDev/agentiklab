import { useState } from 'react';

/** Exécute une écriture et rend son échec visible. */
export function useAction() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    setBusy(true);
    try {
      await action();
      return true;
    } catch (e) {
      console.error(e);
      setError(e instanceof Error && e.message ? e.message : 'Enregistrement impossible.');
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { run, error, busy };
}
