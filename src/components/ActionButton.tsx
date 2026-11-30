import { type ButtonHTMLAttributes, useEffect, useState } from 'react';

/** Délai avant qu'un bouton nouvellement affiché réagisse : évite qu'un double appui valide deux étapes. */
export const ARM_DELAY_MS = 800;

export function ActionButton({ armKey, disabled, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { armKey: string }) {
  const [armed, setArmed] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setArmed(armKey), ARM_DELAY_MS);
    return () => clearTimeout(id);
  }, [armKey]);
  return <button type="button" {...props} disabled={disabled || armed !== armKey} />;
}
