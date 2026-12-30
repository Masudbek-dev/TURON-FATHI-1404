export type SoundCue =
  | 'click'
  | 'select'
  | 'march'
  | 'gallop'
  | 'ambience'
  | 'horn'
  | 'volley'
  | 'clash'
  | 'siege'
  | 'victory'
  | 'defeat'
  | 'coin';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.5;

  configure(enabled: boolean, volumePct: number) {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volumePct / 100));
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || this.volume <= 0.001) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  play(cue: SoundCue) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.connect(g);

    const peak = 0.14 * this.volume;

    switch (cue) {
      case 'click':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(240, now + 0.05);
        g.gain.exponentialRampToValueAtTime(peak * 0.6, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.start(now);
        osc.stop(now + 0.07);
        break;
      case 'select':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(620, now + 0.08);
        g.gain.exponentialRampToValueAtTime(peak * 0.7, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.11);
        break;
      case 'march':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(115, now);
        osc.frequency.exponentialRampToValueAtTime(62, now + 0.14);
        g.gain.exponentialRampToValueAtTime(peak, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
        break;
      case 'gallop':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(75, now + 0.06);
        osc.frequency.setValueAtTime(140, now + 0.09);
        osc.frequency.exponentialRampToValueAtTime(70, now + 0.15);
        g.gain.exponentialRampToValueAtTime(peak * 0.65, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now);
        osc.stop(now + 0.19);
        break;
      case 'ambience':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(78, now);
        osc.frequency.linearRampToValueAtTime(66, now + 0.35);
        g.gain.exponentialRampToValueAtTime(peak * 0.25, now + 0.06);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        osc.start(now);
        osc.stop(now + 0.4);
        break;
      case 'horn':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(185, now);
        osc.frequency.linearRampToValueAtTime(277, now + 0.18);
        osc.frequency.linearRampToValueAtTime(277, now + 0.42);
        g.gain.exponentialRampToValueAtTime(peak * 0.85, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        osc.start(now);
        osc.stop(now + 0.56);
        break;
      case 'volley':
        osc.type = 'square';
        osc.frequency.setValueAtTime(680, now);
        osc.frequency.exponentialRampToValueAtTime(180, now + 0.11);
        g.gain.exponentialRampToValueAtTime(peak * 0.4, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.13);
        break;
      case 'clash':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(920, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.08);
        g.gain.exponentialRampToValueAtTime(peak * 0.5, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.1);
        break;
      case 'siege':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(90, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);
        g.gain.exponentialRampToValueAtTime(peak * 1.4, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.start(now);
        osc.stop(now + 0.35);
        break;
      case 'coin':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.setValueAtTime(1174, now + 0.06);
        g.gain.exponentialRampToValueAtTime(peak * 0.55, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc.start(now);
        osc.stop(now + 0.2);
        break;
      case 'victory':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(392, now);
        osc.frequency.setValueAtTime(493.88, now + 0.12);
        osc.frequency.setValueAtTime(587.33, now + 0.24);
        g.gain.exponentialRampToValueAtTime(peak, now + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        osc.start(now);
        osc.stop(now + 0.56);
        break;
      case 'defeat':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.linearRampToValueAtTime(164.8, now + 0.35);
        g.gain.exponentialRampToValueAtTime(peak * 0.7, now + 0.05);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.start(now);
        osc.stop(now + 0.46);
        break;
    }
  }
}

export const audioEngine = new AudioEngine();
