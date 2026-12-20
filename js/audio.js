// Save Your Brothers — Procedural Web Audio Engine (Forest Ambience + Spatial SFX)

export class TacticalAudio {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.master = null;
    this.sfxGain = null;
    this.ambGain = null;
    this.ambStarted = false;
    this.birdTimer = null;
    this.noiseBuffer = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.ambGain = this.ctx.createGain();

    this.sfxGain.connect(this.master);
    this.ambGain.connect(this.master);
    this.master.connect(this.ctx.destination);

    // Pre-generate 2 seconds of white noise for reuse
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    this.applyVolumes();
    this.startAmbience();
  }

  applyVolumes() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const m = this.settings.muted ? 0 : this.settings.masterVolume;
    this.master.gain.setTargetAtTime(m, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, now, 0.04);
    this.ambGain.gain.setTargetAtTime(this.settings.ambienceVolume, now, 0.08);
  }

  startAmbience() {
    if (this.ambStarted || !this.ctx) return;
    this.ambStarted = true;

    // Gentle filtered pink-ish forest wind bed
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.value = 320;
    lp.Q.value = 0.7;

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.09;
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);
    lfo.start();

    const g = this.ctx.createGain();
    g.gain.value = 0.14;
    src.connect(lp);
    lp.connect(g);
    g.connect(this.ambGain);
    src.start();

    // Distant low forest bed
    const src2 = this.ctx.createBufferSource();
    src2.buffer = this.noiseBuffer;
    src2.loop = true;
    const lp2 = this.ctx.createBiquadFilter();
    lp2.type = 'lowpass';
    lp2.frequency.value = 120;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.12;
    src2.connect(lp2);
    lp2.connect(g2);
    g2.connect(this.ambGain);
    src2.start();

    // Occasional subtle bird chirps
    const scheduleBird = () => {
      if (!this.ctx) return;
      if (this.ctx.state === 'running' && !this.settings.muted) {
        this.playBirdChirp();
      }
      this.birdTimer = setTimeout(scheduleBird, 3800 + Math.random() * 6500);
    };
    this.birdTimer = setTimeout(scheduleBird, 2200);
  }

  playBirdChirp() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const pan = (Math.random() * 2 - 1) * 0.85;
    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = pan;
      panner.connect(this.ambGain);
    }
    const dest = panner || this.ambGain;
    const base = 2400 + Math.random() * 1400;
    const notes = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < notes; i++) {
      const t = now + i * (0.09 + Math.random() * 0.06);
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(base + Math.random() * 220, t);
      o.frequency.exponentialRampToValueAtTime(base * (1.15 + Math.random() * 0.25), t + 0.055);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.022, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      o.connect(g);
      g.connect(dest);
      o.start(t);
      o.stop(t + 0.09);
    }
  }

  _noiseBurst(duration, volume, filterFreq, filterType = 'lowpass', destination = this.sfxGain, offset = 0) {
    if (!this.ctx || !this.noiseBuffer) return;
    const t = this.ctx.currentTime + offset;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(destination);
    src.start(t, Math.random() * 1.2, duration);
  }

  _tone(freq, duration, type = 'sine', volume = 0.08, endFreq = null, destination = this.sfxGain, offset = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + offset;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq !== null) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + duration);
    o.connect(g);
    g.connect(destination);
    o.start(t);
    o.stop(t + duration + 0.01);
  }

  // Create a stereo pan + distance attenuation node relative to player
  _spatialNode(sourcePos, listenerPos, listenerYaw, maxDist = 55) {
    const dx = sourcePos.x - listenerPos.x;
    const dz = sourcePos.z - listenerPos.z;
    const dist = Math.hypot(dx, dz);
    const atten = Math.max(0.04, 1 - dist / maxDist);
    const g = this.ctx.createGain();
    g.gain.value = atten * atten;
    if (this.ctx.createStereoPanner) {
      const rightX = Math.cos(listenerYaw);
      const rightZ = -Math.sin(listenerYaw);
      const pan = Math.max(-1, Math.min(1, (dx * rightX + dz * rightZ) / Math.max(1, dist)));
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      p.connect(this.sfxGain);
    } else {
      g.connect(this.sfxGain);
    }
    return g;
  }

  playPlayerShot() {
    if (!this.ctx) return;
    // Crisp high crack + mid punch + outdoor reverb tail
    this._noiseBurst(0.06, 0.38, 4200, 'highpass');
    this._noiseBurst(0.22, 0.32, 1800, 'lowpass');
    this._tone(135, 0.09, 'sawtooth', 0.16, 42);
    this._tone(78, 0.15, 'sine', 0.22, 28);
    // Subtle distant forest slap-back echo
    this._noiseBurst(0.28, 0.06, 750, 'lowpass', this.sfxGain, 0.14);
    // Metallic shell casing clink shortly after
    this._tone(3900 + Math.random() * 500, 0.03, 'triangle', 0.015, 2900, this.sfxGain, 0.32);
  }

  playReload() {
    if (!this.ctx) return;
    // Mag release
    this._tone(540, 0.04, 'square', 0.045, 260, this.sfxGain, 0.0);
    this._noiseBurst(0.08, 0.08, 2200, 'bandpass', this.sfxGain, 0.12);
    // Mag insert clack
    this._noiseBurst(0.09, 0.11, 1600, 'bandpass', this.sfxGain, 0.68);
    this._tone(320, 0.05, 'triangle', 0.07, 140, this.sfxGain, 0.72);
    // Charging handle rack
    this._noiseBurst(0.07, 0.12, 3400, 'bandpass', this.sfxGain, 1.05);
    this._tone(920, 0.05, 'square', 0.05, 420, this.sfxGain, 1.12);
  }

  playDryFire() {
    if (!this.ctx) return;
    this._tone(1400, 0.025, 'square', 0.045, 650);
  }

  playFootstep(sprinting = false) {
    if (!this.ctx) return;
    const vol = sprinting ? 0.09 : 0.05;
    const freq = (sprinting ? 540 : 420) + Math.random() * 140;
    this._noiseBurst(sprinting ? 0.075 : 0.06, vol, freq, 'bandpass');
  }

  playJump() {
    if (!this.ctx) return;
    this._noiseBurst(0.11, 0.07, 320, 'lowpass');
  }

  playLand() {
    if (!this.ctx) return;
    this._noiseBurst(0.1, 0.11, 280, 'lowpass');
    this._tone(72, 0.08, 'sine', 0.07, 36);
  }

  playEnemyShot(enemyPos, playerPos, playerYaw) {
    if (!this.ctx) return;
    const dest = this._spatialNode(enemyPos, playerPos, playerYaw, 62);
    this._noiseBurst(0.16, 0.3, 1900, 'lowpass', dest);
    this._tone(112, 0.09, 'sawtooth', 0.12, 38, dest);
  }

  playImpact(isEnemy = false, isKill = false) {
    if (!this.ctx) return;
    if (isEnemy) {
      this._tone(isKill ? 280 : 1200, 0.045, 'triangle', 0.09, isKill ? 90 : 520);
      if (isKill) this._tone(440, 0.08, 'sine', 0.08, 190, this.sfxGain, 0.04);
    } else {
      this._noiseBurst(0.06, 0.08, 1300, 'bandpass');
    }
  }

  playPlayerHit() {
    if (!this.ctx) return;
    this._tone(120, 0.14, 'sawtooth', 0.14, 48);
    this._noiseBurst(0.09, 0.12, 650, 'lowpass');
  }

  playAlert(enemyPos, playerPos, playerYaw) {
    if (!this.ctx) return;
    const dest = this._spatialNode(enemyPos, playerPos, playerYaw, 50);
    this._tone(480, 0.11, 'sawtooth', 0.07, 680, dest);
    this._tone(680, 0.14, 'triangle', 0.06, 520, dest, 0.09);
  }

  playEnemyDeath(enemyPos, playerPos, playerYaw) {
    if (!this.ctx) return;
    const dest = this._spatialNode(enemyPos, playerPos, playerYaw, 45);
    this._tone(175, 0.22, 'triangle', 0.09, 60, dest);
    this._noiseBurst(0.18, 0.07, 520, 'lowpass', dest, 0.06);
  }

  playRescue() {
    if (!this.ctx) return;
    // Tactical radio confirmation chime
    this._tone(523.25, 0.1, 'sine', 0.09, 523.25, this.sfxGain, 0.0);
    this._tone(659.25, 0.1, 'sine', 0.09, 659.25, this.sfxGain, 0.1);
    this._tone(783.99, 0.24, 'sine', 0.1, 783.99, this.sfxGain, 0.2);
  }

  playMissionSuccess() {
    if (!this.ctx) return;
    const notes = [392, 523.25, 659.25, 783.99];
    notes.forEach((f, i) => this._tone(f, 0.32, 'triangle', 0.09, f, this.sfxGain, i * 0.12));
  }

  playMissionFail() {
    if (!this.ctx) return;
    this._tone(240, 0.35, 'sawtooth', 0.08, 175, this.sfxGain, 0.0);
    this._tone(165, 0.55, 'sawtooth', 0.09, 98, this.sfxGain, 0.25);
  }

  dispose() {
    if (this.birdTimer) clearTimeout(this.birdTimer);
    this.ctx?.close?.().catch(() => {});
    this.ctx = null;
  }
}
