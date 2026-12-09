// Pure Web Audio API synthesizer for Neon Hacker Typing Defense.
// Zero external audio files; initializes/resumes only from user gestures, deduplicates resume,
// skips scheduling unless running, and closes AudioContext cleanly on dispose.

type AudioContextCtor = typeof AudioContext;

function resolveAudioContext(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  if (typeof globalThis.AudioContext === 'function') {
    return globalThis.AudioContext;
  }
  const win = window as Window & {webkitAudioContext?: AudioContextCtor};
  return typeof win.webkitAudioContext === 'function' ? win.webkitAudioContext : null;
}

const PENTATONIC_RATIOS = [1, 1.12246, 1.25992, 1.49831, 1.68179, 2, 2.24492, 2.51984];

export class TypingSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private resumePromise: Promise<void> | null = null;
  private muted = false;
  private volume = 0.65;
  private disposed = false;

  constructor(initialMuted = false, initialVolume = 0.65) {
    this.muted = initialMuted;
    this.volume = Math.max(0, Math.min(1, initialVolume));
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncGain();
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.syncGain();
  }

  /** Must be called inside a user gesture handler to create/resume AudioContext safely. */
  public unlock(): void {
    if (this.disposed) return;
    if (!this.ctx) {
      const Ctor = resolveAudioContext();
      if (!Ctor) return;
      let tempCtx: AudioContext | null = null;
      try {
        tempCtx = new Ctor();
        const gain = tempCtx.createGain();
        gain.gain.value = this.muted ? 0 : this.volume;
        gain.connect(tempCtx.destination);
        const noise = this.buildNoiseBuffer(tempCtx);

        this.ctx = tempCtx;
        this.masterGain = gain;
        this.noiseBuffer = noise;
      } catch {
        if (tempCtx && tempCtx.state !== 'closed') {
          void tempCtx.close().catch(() => {});
        }
        this.ctx = null;
        this.masterGain = null;
        this.noiseBuffer = null;
        return;
      }
    }

    if (this.ctx.state === 'suspended' && !this.resumePromise) {
      this.resumePromise = this.ctx
        .resume()
        .catch(() => {
          // Autoplay policy may still block until another direct gesture.
        })
        .finally(() => {
          this.resumePromise = null;
          this.syncGain();
        });
    }
  }

  /** Returns active AudioContext only when running and audible; skips stale scheduling otherwise. */
  private getRunningContext(): AudioContext | null {
    if (this.disposed || this.muted || this.volume <= 0) return null;
    if (!this.ctx || !this.masterGain) return null;
    if (this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private syncGain(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state === 'closed') return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, now, 0.015);
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Crisp mechanical key switch click + subtle rising pitch with combo. */
  public playKeyClick(combo: number): void {
    const ctx = this.getRunningContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const step = Math.min(combo, 24);
    const pitchBoost = Math.pow(2, (step * 0.35) / 12);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2400 * Math.min(pitchBoost, 1.35), now);
      filter.Q.setValueAtTime(2.6, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.026);
    }

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq = 390 * Math.min(pitchBoost, 1.55);
    osc.frequency.setValueAtTime(baseFreq * 1.18, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.036);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.14, now + 0.003);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

    osc.connect(bodyGain);
    bodyGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.048);
  }

  /** Ascending neon synth chord when hitting combo milestones or finishing words. */
  public playComboChord(combo: number): void {
    const ctx = this.getRunningContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const rootIndex = Math.min(Math.floor(combo / 5), PENTATONIC_RATIOS.length - 3);
    const rootFreq = 330 * PENTATONIC_RATIOS[Math.max(0, rootIndex)];
    const notes = [rootFreq, rootFreq * 1.25, rootFreq * 1.5];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 2 ? 'sine' : 'triangle';
      const start = now + idx * 0.032;
      osc.frequency.setValueAtTime(freq, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.19);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.21);
    });
  }

  /** Electronic laser kill burst (with armor-crack or heavy boss variants). */
  public playKillExplosion(isBoss = false, isArmorCrack = false): void {
    const ctx = this.getRunningContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;

    if (isArmorCrack) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.11);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.14);
      return;
    }

    const osc = ctx.createOscillator();
    osc.type = isBoss ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isBoss ? 290 : 480, now);
    osc.frequency.exponentialRampToValueAtTime(isBoss ? 48 : 96, now + (isBoss ? 0.28 : 0.15));

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isBoss ? 1900 : 1500, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + (isBoss ? 0.28 : 0.15));

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(isBoss ? 0.24 : 0.16, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (isBoss ? 0.3 : 0.16));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isBoss ? 0.32 : 0.18));

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'lowpass';
      noiseFilter.frequency.setValueAtTime(isBoss ? 1600 : 2100, now);
      noiseFilter.frequency.exponentialRampToValueAtTime(300, now + (isBoss ? 0.24 : 0.11));

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(isBoss ? 0.2 : 0.12, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + (isBoss ? 0.24 : 0.12));

      src.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(this.masterGain);
      src.start(now);
      src.stop(now + (isBoss ? 0.25 : 0.13));
    }

    if (isBoss) {
      this.playComboChord(15);
    }
  }

  /** Low dull buzz when typing a wrong key. */
  public playErrorBuzz(): void {
    const ctx = this.getRunningContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    [118, 125].forEach(freq => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.82, now + 0.095);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.105);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.115);
    });
  }

  /** Fullscreen EMP shockwave discharge. */
  public playEmpShockwave(): void {
    const ctx = this.getRunningContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(240, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.44);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.32, now + 0.02);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.5);

    const sweep = ctx.createOscillator();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(880, now);
    sweep.frequency.exponentialRampToValueAtTime(160, now + 0.36);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2600, now);
    bp.frequency.exponentialRampToValueAtTime(320, now + 0.38);
    bp.Q.setValueAtTime(3.2, now);

    const sweepGain = ctx.createGain();
    sweepGain.gain.setValueAtTime(0.15, now);
    sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);

    sweep.connect(bp);
    bp.connect(sweepGain);
    sweepGain.connect(this.masterGain);
    sweep.start(now);
    sweep.stop(now + 0.42);
  }

  /** Twin radar alert when a threat hits the core gateway. */
  public playGatewayAlarm(critical = false): void {
    const ctx = this.getRunningContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const pulses = critical ? [0, 0.11, 0.22] : [0, 0.14];
    pulses.forEach(offset => {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      const start = now + offset;
      osc.frequency.setValueAtTime(critical ? 580 : 440, start);
      osc.frequency.setValueAtTime(critical ? 390 : 320, start + 0.055);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1100, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.1);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.11);
    });
  }

  /** Uplifting cyber fanfare when entering a new wave. */
  public playWaveUp(): void {
    const ctx = this.getRunningContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const start = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.13, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  /** Crisp boot chime on game start. */
  public playStart(): void {
    const ctx = this.getRunningContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    [392, 587.33].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const start = now + idx * 0.06;
      osc.frequency.setValueAtTime(freq, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.18);
    });
  }

  /** Power-down sequence when gateway integrity hits 0. */
  public playGameOver(): void {
    const ctx = this.getRunningContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    [392, 329.63, 261.63, 196].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const start = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, start);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(840, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.26);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.28);
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.noiseBuffer = null;
    this.masterGain = null;
    this.resumePromise = null;
    const current = this.ctx;
    this.ctx = null;
    if (current && current.state !== 'closed') {
      void current.close().catch(() => {});
    }
  }
}
