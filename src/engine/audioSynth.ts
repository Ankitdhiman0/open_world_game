export class SoundFX {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playTone(freq: number, duration: number, type: OscillatorType = 'square', gainVal = 0.08, slideTo?: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public playStep(): void {
    const jitter = 0.92 + Math.random() * 0.16;
    this.playTone(130 * jitter, 0.05, 'triangle', 0.04, 80);
  }

  public playJump(): void {
    this.playTone(220, 0.14, 'square', 0.05, 420);
  }

  public playEnterVehicle(): void {
    this.playTone(180, 0.12, 'sawtooth', 0.07, 360);
    setTimeout(() => this.playTone(320, 0.16, 'triangle', 0.06, 480), 70);
  }

  public playBarrelRoll(): void {
    this.playTone(260, 0.25, 'sawtooth', 0.08, 620);
    setTimeout(() => this.playTone(540, 0.22, 'triangle', 0.06, 280), 140);
  }

  public playMissileLaunch(): void {
    this.playTone(480, 0.18, 'sawtooth', 0.09, 120);
    this.playTone(900, 0.1, 'square', 0.04, 240);
  }

  public playChestExplosion(): void {
    this.playTone(140, 0.32, 'sawtooth', 0.12, 35);
    setTimeout(() => this.playTone(523.25, 0.15, 'square', 0.08), 80);
    setTimeout(() => this.playTone(659.25, 0.18, 'square', 0.08), 160);
    setTimeout(() => this.playTone(783.99, 0.26, 'triangle', 0.09), 240);
  }

  public playNpcChirp(): void {
    const pitch = 360 + Math.random() * 140;
    this.playTone(pitch, 0.08, 'square', 0.05, pitch * 1.25);
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
