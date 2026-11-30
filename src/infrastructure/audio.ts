import type { SignalKind } from '../domain/alerts';
import { createStore } from './store';

/** [fréquence Hz, début s, durée s] : trois signaux principaux nettement différenciés, plus la pré-alerte. */
const TONES: Record<SignalKind, [number, number, number][]> = {
  start: [[660, 0, 0.6]],
  agitation: [[880, 0, 0.15], [880, 0.25, 0.15], [880, 0.5, 0.15]],
  prealert: [[440, 0, 0.35]],
  end: [[1040, 0, 0.25], [780, 0.3, 0.25], [1040, 0.6, 0.25], [780, 0.9, 0.45]],
};
const VIBRATION: Record<SignalKind, number[]> = {
  start: [300], agitation: [150, 100, 150, 100, 150], prealert: [80], end: [500, 150, 500, 150, 500],
};

export const audioReady = createStore(false);
let context: AudioContext | null = null;

/** Doit être appelé depuis un geste de l'utilisateur (exigence des navigateurs). */
export function unlockAudio(): void {
  try {
    context ??= new AudioContext();
    context.onstatechange = () => audioReady.set(context?.state === 'running');
    void context.resume().then(() => audioReady.set(context?.state === 'running'));
  } catch {
    audioReady.set(false);
  }
}

export function signal(kind: SignalKind, options: { sound: boolean; volume: number; vibration: boolean }): void {
  if (options.vibration) navigator.vibrate?.(VIBRATION[kind]);
  if (!options.sound || !context || context.state !== 'running') return;
  for (const [frequency, start, duration] of TONES[kind]) {
    const t = context.currentTime + start;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'square';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, options.volume * 0.5), t + 0.02);
    gain.gain.setValueAtTime(Math.max(0.001, options.volume * 0.5), t + duration - 0.03);
    gain.gain.linearRampToValueAtTime(0, t + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(t);
    oscillator.stop(t + duration);
  }
}
