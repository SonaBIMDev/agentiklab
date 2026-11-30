import { createStore } from './store';

export type WakeState = 'on' | 'off' | 'unavailable';
export const wakeState = createStore<WakeState>('off');

/** Maintient l'écran allumé tant que la fonction de nettoyage n'est pas appelée. */
export function holdScreen(): () => void {
  let lock: WakeLockSentinel | null = null;
  let released = false;
  const request = async () => {
    if (released || document.visibilityState !== 'visible') return;
    if (!('wakeLock' in navigator)) return wakeState.set('unavailable');
    try {
      lock = await navigator.wakeLock.request('screen');
      if (released) return void lock.release();
      wakeState.set('on');
      lock.addEventListener('release', () => wakeState.set('off'));
    } catch {
      wakeState.set('unavailable');
    }
  };
  const onVisibility = () => void request();
  document.addEventListener('visibilitychange', onVisibility);
  void request();
  return () => {
    released = true;
    document.removeEventListener('visibilitychange', onVisibility);
    void lock?.release();
    wakeState.set('off');
  };
}
