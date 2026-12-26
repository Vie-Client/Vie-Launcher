import type { SoundTheme } from '@shared/types';

/**
 * Zero-asset procedural Web Audio API tactile sound studio engine.
 * Supports two curated soundscapes inspired by Apple Spatial UI and precision mechanical instruments:
 * - 'apple': soft filtered glass chimes, subtle crystalline ticks, warm sine swells
 * - 'tactile': crisp damped micro-clicks, weighted mechanical detents, turbine engage
 * - 'off': silent
 */
class VieSoundEngine {
  private ctx: AudioContext | null = null;
  private theme: SoundTheme = 'apple';
  private volume = 0.55;
  private lastHoverMs = 0;
  private lastSliderMs = 0;
  private unlocked = false;

  public configure(theme: SoundTheme | undefined, volume: number | undefined): void {
    if (theme === 'apple' || theme === 'tactile' || theme === 'off') {
      this.theme = theme;
    }
    if (typeof volume === 'number' && Number.isFinite(volume)) {
      this.volume = Math.max(0, Math.min(1, volume));
    }
  }

  public getTheme(): SoundTheme {
    return this.theme;
  }

  public getVolume(): number {
    return this.volume;
  }

  public unlock(): void {
    if (this.unlocked || typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.unlocked = true;
    } catch {
      // Ignore environments without audio output
    }
  }

  private getContext(): AudioContext | null {
    if (this.theme === 'off' || this.volume <= 0.01 || typeof window === 'undefined') return null;
    if (!this.ctx) {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private gainScale(base: number): number {
    return base * this.volume;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    gainPeak: number,
    type: OscillatorType = 'sine',
    delaySec = 0,
    filterHz = 0,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(30, freqStart), now);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + durationSec);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(this.gainScale(gainPeak), now + Math.min(0.008, durationSec * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      if (filterHz > 0) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(filterHz, now);
        osc.connect(filter);
        filter.connect(gain);
      } else {
        osc.connect(gain);
      }
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // Non-fatal
    }
  }

  private playFilteredClick(durationSec: number, centerHz: number, q: number, gainPeak: number): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const sampleCount = Math.max(32, Math.floor(ctx.sampleRate * durationSec));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const ch = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        const env = Math.pow(1 - i / sampleCount, 2.2);
        ch[i] = (Math.random() * 2 - 1) * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(centerHz, now);
      bp.Q.setValueAtTime(q, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(this.gainScale(gainPeak), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
    } catch {
      // Non-fatal
    }
  }

  public playHover(): void {
    const now = performance.now();
    if (now - this.lastHoverMs < 48) return;
    this.lastHoverMs = now;
    if (this.theme === 'apple') {
      this.playTone(980, 1180, 0.032, 0.035, 'sine', 0, 2600);
    } else if (this.theme === 'tactile') {
      this.playFilteredClick(0.016, 2900, 3.2, 0.045);
    }
  }

  public playClick(): void {
    if (this.theme === 'apple') {
      this.playTone(620, 420, 0.048, 0.09, 'sine', 0, 2200);
      this.playFilteredClick(0.014, 2400, 2.4, 0.04);
    } else if (this.theme === 'tactile') {
      this.playFilteredClick(0.022, 1850, 1.8, 0.14);
      this.playTone(260, 120, 0.04, 0.09, 'triangle', 0, 1200);
    }
  }

  public playToggle(on: boolean): void {
    if (this.theme === 'apple') {
      if (on) {
        this.playTone(520, 780, 0.07, 0.085, 'sine', 0, 3200);
        this.playTone(780, 1040, 0.09, 0.055, 'sine', 0.035, 3600);
      } else {
        this.playTone(660, 410, 0.075, 0.075, 'sine', 0, 2200);
      }
    } else if (this.theme === 'tactile') {
      this.playFilteredClick(0.02, on ? 2600 : 1400, 2.4, 0.13);
      this.playTone(on ? 320 : 210, on ? 460 : 140, 0.05, 0.08, 'triangle', 0, 1400);
    }
  }

  public playTabSwitch(): void {
    if (this.theme === 'apple') {
      this.playTone(480, 640, 0.055, 0.06, 'sine', 0, 2400);
      this.playFilteredClick(0.012, 3200, 3.0, 0.03);
    } else if (this.theme === 'tactile') {
      this.playFilteredClick(0.018, 2200, 2.0, 0.1);
      this.playTone(210, 270, 0.036, 0.06, 'triangle', 0, 1200);
    }
  }

  public playSliderTick(normalized = 0.5): void {
    const now = performance.now();
    if (now - this.lastSliderMs < 38) return;
    this.lastSliderMs = now;
    const clamped = Math.max(0, Math.min(1, normalized));
    if (this.theme === 'apple') {
      const f = 700 + clamped * 520;
      this.playTone(f, f * 0.85, 0.022, 0.045, 'sine', 0, 3000);
    } else if (this.theme === 'tactile') {
      this.playFilteredClick(0.012, 1900 + clamped * 1400, 3.5, 0.08);
    }
  }

  public playModalOpen(): void {
    if (this.theme === 'apple') {
      this.playTone(320, 520, 0.14, 0.07, 'sine', 0, 2000);
      this.playTone(640, 880, 0.18, 0.045, 'sine', 0.03, 3000);
    } else if (this.theme === 'tactile') {
      this.playFilteredClick(0.022, 1400, 1.5, 0.09);
      this.playTone(240, 420, 0.09, 0.07, 'triangle', 0, 1500);
    }
  }

  public playModalClose(): void {
    if (this.theme === 'apple') {
      this.playTone(460, 280, 0.11, 0.06, 'sine', 0, 1600);
    } else if (this.theme === 'tactile') {
      this.playTone(260, 150, 0.065, 0.07, 'triangle', 0, 1000);
    }
  }

  public playBoostEngage(): void {
    if (this.theme === 'apple') {
      this.playTone(180, 540, 0.24, 0.11, 'sine', 0, 2800);
      this.playTone(360, 720, 0.28, 0.08, 'triangle', 0.05, 3200);
      this.playTone(720, 1080, 0.34, 0.06, 'sine', 0.12, 4200);
    } else if (this.theme === 'tactile') {
      this.playFilteredClick(0.025, 1600, 1.5, 0.12);
      this.playTone(140, 420, 0.22, 0.12, 'sawtooth', 0.01, 1400);
      this.playTone(540, 860, 0.26, 0.09, 'triangle', 0.11, 2600);
    }
  }

  public playLaunchIgnite(): void {
    if (this.theme === 'apple') {
      this.playTone(220, 440, 0.3, 0.11, 'sine', 0, 2400);
      this.playTone(330, 660, 0.34, 0.08, 'sine', 0.06, 3000);
      this.playTone(440, 880, 0.42, 0.07, 'triangle', 0.12, 3600);
    } else if (this.theme === 'tactile') {
      this.playTone(110, 380, 0.32, 0.12, 'sawtooth', 0, 1100);
      this.playTone(440, 660, 0.28, 0.09, 'triangle', 0.14, 2400);
    }
  }

  public playSplashInhalePop(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const inhaleDur = 0.295;
      const popTime = now + 0.312; // 17ms vacuum silence gap before pop!

      // 1. Reverse-envelope vacuum air-intake whoosh (rising bandpass 220Hz -> 2400Hz)
      const sampleCount = Math.max(64, Math.floor(ctx.sampleRate * inhaleDur));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const ch = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        const u = i / sampleCount;
        // Accelerating suction envelope peaking right before vacuum cutoff
        const env = Math.pow(u, 2.35) * (1 - Math.pow(u, 18));
        ch[i] = (Math.random() * 2 - 1) * env;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = buffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(220, now);
      bp.frequency.exponentialRampToValueAtTime(2450, now + inhaleDur);
      bp.Q.setValueAtTime(2.0, now);
      bp.Q.linearRampToValueAtTime(4.6, now + inhaleDur);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(this.gainScale(0.14), now);
      nGain.gain.setValueAtTime(0.0001, now + inhaleDur);

      noiseSrc.connect(bp);
      bp.connect(nGain);
      nGain.connect(ctx.destination);
      noiseSrc.start(now);

      // 2. Sub-harmonic inward pull (82Hz -> 295Hz tightening into singularity)
      const pullOsc = ctx.createOscillator();
      const pullGain = ctx.createGain();
      pullOsc.type = 'sine';
      pullOsc.frequency.setValueAtTime(82, now);
      pullOsc.frequency.exponentialRampToValueAtTime(295, now + inhaleDur);
      pullGain.gain.setValueAtTime(0.0001, now);
      pullGain.gain.exponentialRampToValueAtTime(this.gainScale(0.105), now + inhaleDur - 0.015);
      pullGain.gain.linearRampToValueAtTime(0.0001, now + inhaleDur);
      pullOsc.connect(pullGain);
      pullGain.connect(ctx.destination);
      pullOsc.start(now);
      pullOsc.stop(now + inhaleDur + 0.01);

      // 3. Singularity Window Pop (punchy sub-drop + staggered glass window detents + golden chord bloom)
      this.playTone(195, 56, 0.16, 0.16, 'sine', 0.312, 620);
      this.playTone(1480, 620, 0.042, 0.085, 'triangle', 0.312, 3400);
      // Staggered micro-detents as main screen windows pop outward into place
      this.playTone(880, 1174.66, 0.055, 0.05, 'sine', 0.352, 3600);
      this.playTone(1046.5, 1318.5, 0.06, 0.042, 'sine', 0.392, 3800);
      // Warm golden harmonic bloom
      this.playTone(523.25, 523.25, 0.42, 0.065, 'sine', 0.32, 3200);
      this.playTone(659.25, 659.25, 0.46, 0.048, 'sine', 0.345, 3400);
      this.playTone(783.99, 783.99, 0.52, 0.042, 'triangle', 0.37, 3600);
      void popTime;
    } catch {
      // Non-fatal
    }
  }

  public playDragonIntroPhase(phase: 'ascend' | 'stop' | 'orbit' | 'coil' | 'impact' | 'reveal'): void {
    if (this.theme === 'off' || this.volume <= 0.01) return;
    if (phase === 'ascend' || phase === 'coil') {
      this.playTone(88, 220, 2.2, 0.08, 'triangle', 0, 680);
      this.playTone(132, 330, 1.9, 0.045, 'sine', 0.25, 920);
      this.playFilteredClick(0.55, 680, 0.85, 0.048);
    } else if (phase === 'stop' || phase === 'impact') {
      this.playFilteredClick(0.22, 1450, 1.1, 0.11);
      this.playTone(196, 98, 0.42, 0.14, 'sine', 0, 560);
      this.playTone(392, 392, 1.15, 0.075, 'sine', 0.08, 2600);
      this.playTone(587.33, 587.33, 1.05, 0.055, 'triangle', 0.14, 2800);
    } else if (phase === 'orbit' || phase === 'reveal') {
      this.playTone(523.25, 523.25, 0.78, 0.055, 'sine', 0, 3200);
      this.playTone(783.99, 783.99, 0.88, 0.042, 'sine', 0.09, 3400);
    }
  }

  public playToast(isError = false): void {
    if (this.theme === 'off') return;
    if (isError) {
      this.playTone(300, 210, 0.11, 0.085, 'triangle', 0, 1400);
      this.playTone(240, 165, 0.14, 0.085, 'triangle', 0.08, 1200);
    } else if (this.theme === 'apple') {
      this.playTone(587.33, 587.33, 0.09, 0.07, 'sine', 0, 3200);
      this.playTone(880, 880, 0.15, 0.055, 'sine', 0.065, 3800);
    } else {
      this.playTone(520, 740, 0.085, 0.08, 'triangle', 0, 2400);
    }
  }
}

export const soundEngine = new VieSoundEngine();
