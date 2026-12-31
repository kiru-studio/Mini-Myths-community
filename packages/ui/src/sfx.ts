import type { WebToUnityPayloadMap } from '@minimyths/contracts';
import { unityBridge } from '@minimyths/unity-bridge';
import type { z } from 'zod';

type SoundKey = z.infer<typeof WebToUnityPayloadMap.playUiSound>['soundKey'];

class SoundSystem {
  private sfxEnabled = true;
  private ctx: AudioContext | null = null;

  public setEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  public play(soundKey: SoundKey): void {
    if (!this.sfxEnabled) return;

    if (unityBridge.detectTransport() !== 'standalone_web') {
      unityBridge.send('playUiSound', { soundKey });
      return;
    }

    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }

      const now = this.ctx.currentTime;
      const playTone = (freq: number, endFreq: number, dur: number, type: OscillatorType, gainAmt: number, delay = 0) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + delay);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + delay + dur);
        gain.gain.setValueAtTime(gainAmt, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + dur);
      };

      switch (soundKey) {
        case 'button_press':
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
    } catch {
      // Audio playback blocked prior to gesture or unsupported
    }
  }
}

export const sfxPlayer = new SoundSystem();
