import { useState } from 'react';

/** Suppression en deux temps. */
export function DeleteButton({ label, warning, busy, onConfirm }: {
  label: string; warning: string; busy: boolean; onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" className="btn danger" onClick={() => setAsking(true)}>{label}</button>;
  return (
    <div className="notice danger" role="group" aria-label={label}>
      <p>{warning}</p>
      <div className="row">
        <button type="button" className="btn danger" disabled={busy} onClick={onConfirm}>Supprimer définitivement</button>
        <button type="button" className="btn ghost" onClick={() => setAsking(false)}>Annuler</button>
      </div>
    </div>
  );
}
