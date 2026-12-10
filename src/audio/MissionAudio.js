/**
 * Procedural Web Audio synthesizer for Stage 7 mission cues and dialogue blips.
 * Safely no-ops in environments without Web Audio API.
 */
export class MissionAudio {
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
        this.masterGain.gain.value = this.muted ? 0.0001 : 0.22;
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
      this.masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.22, this.ctx.currentTime, 0.04);
    }
  }

  _playSequence(notes, type = 'triangle', gainPeak = 0.22) {
    if (this.muted) return;
    if (!this.unlock() || !this.ctx || this.ctx.state !== 'running') return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    for (const n of notes) {
      const tStart = now + (n.delay || 0);
      const dur = n.dur || 0.16;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(n.freq, tStart);
      gain.gain.setValueAtTime(0.001, tStart);
      gain.gain.linearRampToValueAtTime(gainPeak, tStart + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, tStart + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(tStart);
      osc.stop(tStart + dur + 0.02);
    }
  }

  playDialogueBlip() {
    this._playSequence([{ freq: 520, dur: 0.055, delay: 0 }], 'sine', 0.1);
  }

  playIntro() {
    this._playSequence(
      [
        { freq: 440, dur: 0.14, delay: 0 },
        { freq: 554.37, dur: 0.22, delay: 0.1 }
      ],
      'triangle',
      0.18
    );
  }

  playAccept() {
    this._playSequence(
      [
        { freq: 440, dur: 0.12, delay: 0 },
        { freq: 554.37, dur: 0.12, delay: 0.09 },
        { freq: 659.25, dur: 0.26, delay: 0.18 }
      ],
      'triangle',
      0.22
    );
  }

  playObjectiveUpdate() {
    this._playSequence(
      [
        { freq: 587.33, dur: 0.11, delay: 0 },
        { freq: 783.99, dur: 0.18, delay: 0.08 }
      ],
      'sine',
      0.18
    );
  }

  playComplete() {
    this._playSequence(
      [
        { freq: 523.25, dur: 0.13, delay: 0 },
        { freq: 659.25, dur: 0.13, delay: 0.1 },
        { freq: 783.99, dur: 0.14, delay: 0.2 },
        { freq: 1046.5, dur: 0.38, delay: 0.31 }
      ],
      'triangle',
      0.25
    );
  }

  playFail() {
    this._playSequence(
      [
        { freq: 349.23, dur: 0.18, delay: 0 },
        { freq: 261.63, dur: 0.32, delay: 0.16 }
      ],
      'sawtooth',
      0.14
    );
  }

  dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
