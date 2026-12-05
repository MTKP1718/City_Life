/**
 * Procedural Web Audio API synthesizer for vehicles.
 * Generates speed/RPM-responsive engine hum, tire braking screech, dual-tone horn,
 * and collision thuds without requiring external audio assets.
 */
export class VehicleAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.engineGain = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.skidGain = null;
    this.skidFilter = null;
    this.muted = false;
    this._lastHornTime = 0;
    this._lastImpactTime = 0;
  }

  unlock() {
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this._buildGraph();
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

  _buildGraph() {
    const ctx = this.ctx;
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.24;
    this.masterGain.connect(ctx.destination);

    // Continuous engine synthesizer
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 260;
    this.engineFilter.Q.value = 1.6;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0001;

    this.engineOsc1 = ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 54;

    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 108;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOsc1.start();
    this.engineOsc2.start();

    // Tire skid / hard brake noise loop
    const bufferSize = ctx.sampleRate * 1.5;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;

    this.skidFilter = ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.frequency.value = 1150;
    this.skidFilter.Q.value = 3.2;

    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = 0.0001;

    noiseSource.connect(this.skidFilter);
    this.skidFilter.connect(this.skidGain);
    this.skidGain.connect(this.masterGain);
    noiseSource.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.24, now, 0.05);
    }
  }

  updateDriving(vehicle, isPlaying) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (!vehicle || !isPlaying || this.muted || !vehicle.isOccupied) {
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.skidGain.gain.setTargetAtTime(0.0001, now, 0.06);
      return;
    }

    const speedRatio = Math.min(1.15, Math.abs(vehicle.speed) / Math.max(1, vehicle.maxSpeed));
    const baseFreq = vehicle.type === 'bike' ? 76 : vehicle.variant === 'sport' ? 62 : 48;
    const targetFreq = baseFreq + speedRatio * (vehicle.type === 'bike' ? 145 : 108);

    this.engineOsc1.frequency.setTargetAtTime(targetFreq, now, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(targetFreq * 1.98, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(220 + speedRatio * 520, now, 0.07);

    const idleGain = vehicle.fuel > 0 ? 0.14 : 0.02;
    this.engineGain.gain.setTargetAtTime(idleGain + speedRatio * 0.16, now, 0.08);

    const screechStrength =
      vehicle.isBraking && Math.abs(vehicle.speed) > 5.0
        ? Math.min(0.24, (Math.abs(vehicle.speed) / vehicle.maxSpeed) * 0.22)
        : 0.0001;
    this.skidGain.gain.setTargetAtTime(screechStrength, now, 0.04);
  }

  playHorn(vehicleType = 'car') {
    if (this.muted) return;
    if (!this.unlock() || !this.ctx || this.ctx.state !== 'running') return;

    const nowMs = performance.now();
    if (nowMs - this._lastHornTime < 260) return;
    this._lastHornTime = nowMs;

    const ctx = this.ctx;
    const t = ctx.currentTime;
    const hornGain = ctx.createGain();
    hornGain.gain.setValueAtTime(0.001, t);
    hornGain.gain.exponentialRampToValueAtTime(0.22, t + 0.025);
    hornGain.gain.setValueAtTime(0.22, t + 0.19);
    hornGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    hornGain.connect(this.masterGain);

    const freqs = vehicleType === 'bike' ? [540, 680] : [395, 498];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1450;

      osc.connect(filter);
      filter.connect(hornGain);
      osc.start(t);
      osc.stop(t + 0.31);
    }
  }

  playImpact(intensity = 0.5) {
    if (this.muted) return;
    if (!this.unlock() || !this.ctx || this.ctx.state !== 'running') return;

    const nowMs = performance.now();
    if (nowMs - this._lastImpactTime < 140) return;
    this._lastImpactTime = nowMs;

    const strength = Math.max(0.15, Math.min(1, intensity));
    const ctx = this.ctx;
    const t = ctx.currentTime;

    const thudOsc = ctx.createOscillator();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(115 + strength * 40, t);
    thudOsc.frequency.exponentialRampToValueAtTime(34, t + 0.16);

    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.001, t);
    thudGain.gain.linearRampToValueAtTime(0.38 * strength, t + 0.012);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);

    thudOsc.connect(thudGain);
    thudGain.connect(this.masterGain);
    thudOsc.start(t);
    thudOsc.stop(t + 0.2);
  }

  dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
