export class ShuttleAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private noiseGain: GainNode | null = null;
  private enabled = false;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public toggle(): boolean {
    if (!this.enabled) {
      this.start();
    } else {
      this.stop();
    }
    return this.enabled;
  }

  private start(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.0001;
        this.masterGain.connect(this.ctx.destination);

        // Cabin harmonic thruster hum
        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0.14;
        this.engineGain.connect(this.masterGain);

        this.engineOsc = this.ctx.createOscillator();
        this.engineOsc.type = 'sawtooth';
        this.engineOsc.frequency.value = 54;
        const engineLp = this.ctx.createBiquadFilter();
        engineLp.type = 'lowpass';
        engineLp.frequency.value = 140;
        this.engineOsc.connect(engineLp);
        engineLp.connect(this.engineGain);
        this.engineOsc.start();

        this.engineSubOsc = this.ctx.createOscillator();
        this.engineSubOsc.type = 'sine';
        this.engineSubOsc.frequency.value = 38;
        this.engineSubOsc.connect(this.engineGain);
        this.engineSubOsc.start();

        // Filtered thruster jet white noise
        const bufferSize = this.ctx.sampleRate * 2;
        const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          output[i] = Math.random() * 2 - 1;
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = noiseBuffer;
        noise.loop = true;

        this.noiseFilter = this.ctx.createBiquadFilter();
        this.noiseFilter.type = 'bandpass';
        this.noiseFilter.frequency.value = 260;
        this.noiseFilter.Q.value = 0.9;

        this.noiseGain = this.ctx.createGain();
        this.noiseGain.gain.value = 0.02;

        noise.connect(this.noiseFilter);
        this.noiseFilter.connect(this.noiseGain);
        this.noiseGain.connect(this.masterGain);
        noise.start();
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0.24, this.ctx.currentTime, 0.12);
      }
      this.enabled = true;
    } catch {
      this.enabled = false;
    }
  }

  private stop(): void {
    this.enabled = false;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
    }
  }

  public updateThrust(throttleNorm: number, warpFactor: number): void {
    if (!this.enabled || !this.ctx || !this.engineOsc || !this.engineSubOsc || !this.noiseFilter || !this.noiseGain || !this.engineGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const energy = Math.min(1.6, throttleNorm + warpFactor * 1.15);
    this.engineOsc.frequency.setTargetAtTime(52 + energy * 48, now, 0.08);
    this.engineSubOsc.frequency.setTargetAtTime(36 + energy * 24, now, 0.08);
    this.engineGain.gain.setTargetAtTime(0.11 + energy * 0.14, now, 0.08);
    this.noiseFilter.frequency.setTargetAtTime(220 + energy * 680, now, 0.08);
    this.noiseGain.gain.setTargetAtTime(0.015 + energy * 0.12, now, 0.08);
  }

  public playChime(kind: 'launch' | 'arrive' | 'pin'): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    if (kind === 'launch') {
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.28);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.16, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    } else if (kind === 'arrive') {
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.11);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    } else {
      osc.frequency.setValueAtTime(740, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    }
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  public dispose(): void {
    this.enabled = false;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
