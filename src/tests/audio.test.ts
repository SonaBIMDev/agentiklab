import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Faux AudioContext : permet de simuler la coupure du son par le système (SMS, appel). */
class FakeContext {
  static all: FakeContext[] = [];
  state: 'running' | 'suspended' | 'interrupted' | 'closed' = 'suspended';
  currentTime = 0;
  destination = {};
  onstatechange: (() => void) | null = null;
  oscillators = 0;
  resumable = true;
  constructor() { FakeContext.all.push(this); }
  resume() {
    if (!this.resumable) return Promise.reject(new Error('geste requis'));
    this.set('running');
    return Promise.resolve();
  }
  set(state: FakeContext['state']) { this.state = state; this.onstatechange?.(); }
  createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {} }, connect: () => ({ connect() {} }) }; }
  createOscillator() {
    this.oscillators += 1;
    const o = { type: '', frequency: { value: 0 }, connect: () => ({ connect() {} }), start() {}, stop() {} };
    return Object.assign(o, { connect: () => ({ connect() {} }) });
  }
}

const options = { sound: true, volume: 0.5, vibration: false };
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('son après une interruption du système', () => {
  const listeners = new Map<string, (() => void)[]>();
  beforeEach(() => {
    vi.resetModules();
    FakeContext.all = [];
    listeners.clear();
    const add = (type: string, fn: () => void) => listeners.set(type, [...(listeners.get(type) ?? []), fn]);
    vi.stubGlobal('AudioContext', FakeContext);
    vi.stubGlobal('document', { addEventListener: add });
    vi.stubGlobal('window', { addEventListener: add });
    vi.stubGlobal('navigator', {});
  });
  afterEach(() => vi.unstubAllGlobals());
  const fire = (type: string) => listeners.get(type)?.forEach((fn) => fn());

  it('joue le signal quand le son a été coupé puis peut repartir', async () => {
    const audio = await import('../infrastructure/audio');
    audio.unlockAudio(); await flush();
    const ctx = FakeContext.all[0]!;
    expect(audio.audioReady.get()).toBe(true);
    ctx.state = 'interrupted';           // SMS reçu
    audio.signal('end', options); await flush();
    expect(ctx.oscillators).toBe(4);     // relancé et joué
    expect(audio.audioReady.get()).toBe(true);
  });

  it("se relance tout seul au retour dans l'application", async () => {
    const audio = await import('../infrastructure/audio');
    audio.unlockAudio(); await flush();
    const ctx = FakeContext.all[0]!;
    ctx.resumable = false; ctx.set('interrupted'); await flush();
    expect(audio.audioReady.get()).toBe(false);
    ctx.resumable = true; fire('visibilitychange'); await flush();
    expect(audio.audioReady.get()).toBe(true);
  });

  it("se relance sur un simple appui quand le navigateur l'exigeait", async () => {
    const audio = await import('../infrastructure/audio');
    audio.unlockAudio(); await flush();
    const ctx = FakeContext.all[0]!;
    ctx.resumable = false; ctx.set('suspended'); await flush();
    expect(audio.audioReady.get()).toBe(false);
    ctx.resumable = true; fire('pointerdown'); await flush();
    expect(audio.audioReady.get()).toBe(true);
  });

  it('recrée le contexte fermé par le système', async () => {
    const audio = await import('../infrastructure/audio');
    audio.unlockAudio(); await flush();
    FakeContext.all[0]!.set('closed'); await flush();
    expect(FakeContext.all.length).toBeGreaterThan(1);
    expect(audio.audioReady.get()).toBe(true);
  });
});
