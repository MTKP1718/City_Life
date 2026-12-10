/**
 * Procedural Web Audio synthesizer for Stage 8 combat feedback:
 * melee swings, impacts, fictional energy weapon firing, reloads, dodge rushes, and pickups.
 * Safely no-ops in headless/Node environments without Web Audio API.
 */
export class CombatAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
  }

  unlock() {
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0.0001 : 0.24;
        this.masterGain.connect(this.ctx.destination);
      } catch {
        this.ctx = null;
        return false;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.24, this.ctx.currentTime, 0.04);
    }
  }

  _tone(freqStart, freqEnd, dur, type = 'triangle', peak = 0.2, delay = 0) {
    if (this.muted || !this.unlock() || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + dur);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playSwing(heavy = false) {
    this._tone(heavy ? 240 : 320, heavy ? 75 : 110, heavy ? 0.19 : 0.12, 'sine', heavy ? 0.22 : 0.14);
  }

  playHit(heavy = false, blocked = false) {
    if (blocked) {
      this._tone(520, 280, 0.11, 'square', 0.16);
      this._tone(780, 440, 0.09, 'triangle', 0.12, 0.02);
      return;
    }
    this._tone(heavy ? 170 : 210, 48, heavy ? 0.22 : 0.14, 'sawtooth', heavy ? 0.28 : 0.2);
    this._tone(heavy ? 360 : 440, 120, 0.08, 'triangle', 0.15);
  }

  playFire(weaponId) {
    if (weaponId === 'arc_emitter') {
      this._tone(320, 65, 0.3, 'sawtooth', 0.24);
      this._tone(640, 210, 0.22, 'sine', 0.16);
      return;
    }
    if (weaponId === 'stun_carbine') {
      this._tone(720, 190, 0.11, 'sawtooth', 0.18);
      return;
    }
    // Pulse Pistol
    this._tone(840, 220, 0.13, 'triangle', 0.22);
    this._tone(420, 140, 0.09, 'sine', 0.12);
  }

  playReload() {
    this._tone(340, 480, 0.08, 'square', 0.12, 0);
    this._tone(520, 760, 0.12, 'triangle', 0.16, 0.18);
  }

  playDodge() {
    this._tone(260, 130, 0.16, 'sine', 0.14);
  }

  playPlayerHurt() {
    this._tone(160, 55, 0.22, 'sawtooth', 0.26);
  }

  playPickup() {
    this._tone(523.25, 659.25, 0.1, 'triangle', 0.18, 0);
    this._tone(659.25, 880, 0.16, 'triangle', 0.2, 0.08);
  }

  dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
