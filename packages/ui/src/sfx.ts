import type { WebToUnityPayloadMap } from '@minimyths/contracts';
import { unityBridge } from '@minimyths/unity-bridge';
import type { z } from 'zod';

type BridgeSoundKey = z.infer<typeof WebToUnityPayloadMap.playUiSound>['soundKey'];
export type SoundKey = BridgeSoundKey | 'chest_tap' | 'chest_open' | 'chest_burst';

const BRIDGE_FALLBACK_MAP: Record<SoundKey, BridgeSoundKey> = {
  button_press: 'button_press',
  tab_switch: 'tab_switch',
  modal_open: 'modal_open',
  modal_close: 'modal_close',
  vote_select: 'vote_select',
  vote_submit: 'vote_submit',
  reward_claim: 'reward_claim',
  error_buzz: 'error_buzz',
  success_chime: 'success_chime',
  chest_tap: 'button_press',
  chest_open: 'reward_claim',
  chest_burst: 'reward_claim',
};

const SOUND_VOLUME: Partial<Record<SoundKey, number>> = {
  button_press: 0.42,
  tab_switch: 0.48,
  modal_open: 0.45,
  modal_close: 0.42,
  vote_select: 0.5,
  vote_submit: 0.62,
  chest_tap: 0.65,
  chest_open: 0.72,
  chest_burst: 0.78,
  reward_claim: 0.68,
  success_chime: 0.65,
  error_buzz: 0.45,
};

const SOUND_COOLDOWN_MS: Partial<Record<SoundKey, number>> = {
  button_press: 45,
  tab_switch: 60,
  modal_open: 75,
  modal_close: 75,
  vote_select: 45,
  vote_submit: 120,
  chest_tap: 50,
  chest_open: 150,
  chest_burst: 150,
  reward_claim: 150,
  success_chime: 120,
  error_buzz: 120,
};

class SoundSystem {
  private sfxEnabled = true;
  private suspended = false;
  private ctx: AudioContext | null = null;
  private buffers = new Map<SoundKey, AudioBuffer>();
  private loading = new Map<SoundKey, Promise<AudioBuffer | null>>();
  private lastPlayedAt = new Map<SoundKey, number>();
  private activeVoices = 0;

  public setEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  public isEnabled(): boolean {
    return this.sfxEnabled;
  }

  public setSuspended(suspended: boolean): void {
    this.suspended = suspended;
    if (!this.ctx) return;
    if (suspended && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => undefined);
    }
  }

  public preload(keys: SoundKey[] = ['button_press', 'tab_switch', 'vote_select', 'vote_submit', 'reward_claim']): void {
    if (typeof window === 'undefined' || this.suspended || unityBridge.detectTransport() !== 'standalone_web') return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    for (const key of keys) {
      void this.loadBuffer(ctx, key);
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (!this.suspended && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private async loadBuffer(ctx: AudioContext, key: SoundKey): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(key);
    if (cached) return cached;
    const existing = this.loading.get(key);
    if (existing) return existing;

    const promise = (async () => {
      try {
        if (typeof fetch !== 'function') return null;
        const resp = await fetch(`/sfx/${key}.mp3`);
        if (!resp.ok) return null;
        const arr = await resp.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.buffers.set(key, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loading.delete(key);
      }
    })();
    this.loading.set(key, promise);
    return promise;
  }

  private playSynthFallback(ctx: AudioContext, soundKey: SoundKey): void {
    const now = ctx.currentTime;
    const playTone = (
      freq: number,
      endFreq: number,
      dur: number,
      type: OscillatorType,
      gainAmt: number,
      delay = 0
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + delay + dur);
      gain.gain.setValueAtTime(gainAmt, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur);
    };

    switch (soundKey) {
      case 'button_press':
      case 'chest_tap':
        playTone(420, 260, 0.055, 'triangle', 0.06);
        break;
      case 'tab_switch':
        playTone(520, 680, 0.07, 'sine', 0.06);
        break;
      case 'modal_open':
        playTone(380, 640, 0.1, 'triangle', 0.06);
        break;
      case 'modal_close':
        playTone(520, 310, 0.08, 'triangle', 0.05);
        break;
      case 'vote_select':
        playTone(620, 780, 0.065, 'sine', 0.06);
        break;
      case 'vote_submit':
      case 'success_chime':
        playTone(523.25, 523.25, 0.09, 'triangle', 0.07, 0);
        playTone(659.25, 659.25, 0.09, 'triangle', 0.07, 0.07);
        playTone(783.99, 783.99, 0.14, 'triangle', 0.08, 0.14);
        break;
      case 'chest_open':
      case 'chest_burst':
      case 'reward_claim':
        playTone(587.33, 587.33, 0.09, 'triangle', 0.08, 0);
        playTone(739.99, 739.99, 0.09, 'triangle', 0.08, 0.07);
        playTone(880, 880, 0.12, 'triangle', 0.09, 0.14);
        playTone(1174.66, 1174.66, 0.22, 'sine', 0.09, 0.22);
        break;
      case 'error_buzz':
        playTone(190, 140, 0.14, 'sawtooth', 0.045);
        break;
    }
  }

  public play(soundKey: SoundKey): void {
    if (!this.sfxEnabled || this.suspended) return;
    if (typeof document !== 'undefined' && document.hidden) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const cooldown = SOUND_COOLDOWN_MS[soundKey] ?? 50;
    const prev = this.lastPlayedAt.get(soundKey) ?? -Infinity;
    if (nowMs - prev < cooldown) return;
    this.lastPlayedAt.set(soundKey, nowMs);

    if (unityBridge.detectTransport() !== 'standalone_web') {
      unityBridge.send('playUiSound', { soundKey: BRIDGE_FALLBACK_MAP[soundKey] });
      return;
    }

    try {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const cached = this.buffers.get(soundKey);
      if (cached) {
        if (this.activeVoices >= 5) return;
        const src = ctx.createBufferSource();
        src.buffer = cached;
        const gain = ctx.createGain();
        gain.gain.value = SOUND_VOLUME[soundKey] ?? 0.55;
        src.connect(gain);
        gain.connect(ctx.destination);
        this.activeVoices += 1;
        src.onended = () => {
          this.activeVoices = Math.max(0, this.activeVoices - 1);
        };
        src.start(0);
        return;
      }

      // Play synthetic micro-sound immediately on first tap while buffering real clip for subsequent taps
      this.playSynthFallback(ctx, soundKey);
      void this.loadBuffer(ctx, soundKey);
    } catch {
      // Audio playback blocked prior to gesture or unsupported
    }
  }
}

export const sfxPlayer = new SoundSystem();
