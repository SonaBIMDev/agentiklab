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
let listening = false;

const isRunning = () => context?.state === 'running';

/**
 * Un SMS, un appel ou une autre application peuvent mettre le son en pause (état « suspended » ou « interrupted »).
 * On le relance dès que possible ; si le navigateur exige un geste, le prochain appui sur l'écran suffit.
 */
function recover(): void {
  if (!context) return;
  if (context.state === 'closed') {
    context = null;
    audioReady.set(false);
    try { create(); } catch { /* attendra le prochain geste */ }
  }
  void context?.resume().then(() => audioReady.set(isRunning()), () => audioReady.set(false));
}

function create(): void {
  context = new AudioContext();
  context.onstatechange = () => {
    audioReady.set(isRunning());
    if (!isRunning()) recover();
  };
}

function listen(): void {
  if (listening) return;
  listening = true;
  const wake = () => { if (context && !isRunning()) recover(); };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('focus', wake);
  window.addEventListener('pageshow', wake);
  // Un simple appui n'importe où relance le son si le navigateur l'avait coupé.
  for (const type of ['pointerdown', 'touchend', 'click', 'keydown']) document.addEventListener(type, wake, { passive: true });
}

/** Doit être appelé depuis un geste de l'utilisateur (exigence des navigateurs). */
export function unlockAudio(): void {
  try {
    if (!context || context.state === 'closed') create();
    listen();
    void context?.resume().then(() => audioReady.set(isRunning()), () => audioReady.set(false));
  } catch {
    audioReady.set(false);
  }
}

function play(kind: SignalKind, volume: number): void {
  if (!context) return;
  for (const [frequency, start, duration] of TONES[kind]) {
    const t = context.currentTime + start;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'square';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, volume * 0.5), t + 0.02);
    gain.gain.setValueAtTime(Math.max(0.001, volume * 0.5), t + duration - 0.03);
    gain.gain.linearRampToValueAtTime(0, t + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(t);
    oscillator.stop(t + duration);
  }
}

export function signal(kind: SignalKind, options: { sound: boolean; volume: number; vibration: boolean }): void {
  if (options.vibration) navigator.vibrate?.(VIBRATION[kind]);
  if (!options.sound || !context) return;
  if (isRunning()) { play(kind, options.volume); return; }
  // Son coupé par le système : on tente de le relancer et on joue le signal s'il repart.
  if (context.state === 'closed') { recover(); return; }
  void context.resume().then(() => { audioReady.set(isRunning()); if (isRunning()) play(kind, options.volume); }, () => audioReady.set(false));
}
