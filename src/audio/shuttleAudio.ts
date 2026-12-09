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

  /**
   * Procedural landing gear touchdown sound triggered specifically upon
   * registering pad contact on a lunar base landing pad:
   * combines low-end skid thump, dual metallic strut lock clanks, and hydraulic settle hiss.
   */
  public playLandingGearContact(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Primary sub-bass structural impact thud (gear skids hitting sintered regolith hex deck)
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(118, now);
    thudOsc.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(0.55, now + 0.012);
    thudGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.42);
    thudOsc.connect(thudGain);
    thudGain.connect(this.masterGain);
    thudOsc.start(now);
    thudOsc.stop(now + 0.45);

    // 2. Dual metallic landing-gear strut compression & lock clanks
    const clankTimes = [0, 0.095];
    clankTimes.forEach((offset, idx) => {
      const t0 = now + offset;
      const clankOscA = ctx.createOscillator();
      const clankOscB = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const cg = ctx.createGain();

      clankOscA.type = 'triangle';
      clankOscB.type = 'square';
      const baseFreq = idx === 0 ? 410 : 535;
      clankOscA.frequency.setValueAtTime(baseFreq, t0);
      clankOscA.frequency.exponentialRampToValueAtTime(baseFreq * 0.56, t0 + 0.14);
      clankOscB.frequency.setValueAtTime(baseFreq * 1.62, t0);
      clankOscB.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, t0 + 0.12);

      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(idx === 0 ? 780 : 1080, t0);
      bp.Q.value = 2.4;

      cg.gain.setValueAtTime(0.001, t0);
      cg.gain.linearRampToValueAtTime(idx === 0 ? 0.24 : 0.16, t0 + 0.008);
      cg.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.17);

      clankOscA.connect(bp);
      clankOscB.connect(bp);
      bp.connect(cg);
      cg.connect(this.masterGain!);
      clankOscA.start(t0);
      clankOscB.start(t0);
      clankOscA.stop(t0 + 0.19);
      clankOscB.stop(t0 + 0.19);
    });

    // 3. Hydraulic shock-absorber settle & pad vibration noise burst
    const len = Math.floor(ctx.sampleRate * 0.36);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.11));
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = buf;
    const noiseBp = ctx.createBiquadFilter();
    noiseBp.type = 'bandpass';
    noiseBp.frequency.setValueAtTime(520, now);
    noiseBp.frequency.exponentialRampToValueAtTime(145, now + 0.32);
    noiseBp.Q.value = 1.1;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.28, now + 0.015);
    ng.gain.exponentialRampToValueAtTime(0.0005, now + 0.34);

    noiseSrc.connect(noiseBp);
    noiseBp.connect(ng);
    ng.connect(this.masterGain);
    noiseSrc.start(now);
    noiseSrc.stop(now + 0.36);
  }

  /**
   * Subtle cockpit thermal proximity warning tone when approaching the Sun's corona.
   */
  public playThermalWarning(critical: boolean): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pulses = critical ? [0, 0.14] : [0];
    pulses.forEach((offset) => {
      const t0 = now + offset;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = critical ? 'sawtooth' : 'triangle';
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = critical ? 1400 : 950;
      osc.frequency.setValueAtTime(critical ? 760 : 540, t0);
      osc.frequency.setValueAtTime(critical ? 640 : 480, t0 + 0.055);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(critical ? 0.1 : 0.065, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.11);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.13);
    });
  }

  public dispose(): void {
    this.enabled = false;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
