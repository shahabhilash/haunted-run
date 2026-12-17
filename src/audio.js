/**
 * Complete Procedural Web Audio API Engine for THE HAUNTED RUN.
 * Synthesizes horror ambience, footsteps, ghost breathing, whispers,
 * dynamic heartbeat, chase music, SFX, and game-over sting.
 * Zero external audio files, zero storage APIs, unlocked after user gesture.
 */
export class SoundEffects {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.ambienceStarted = false;
    this.ambienceGain = null;
    this.windGain = null;

    // Strictly in-memory mute & pause state (never persisted)
    this.muted = false;
    this.paused = false;

    // Procedural rhythm timers
    this.footstepTimer = 0;
    this.heartbeatTimer = 0;
    this.breathTimer = 3.5;
    this.whisperTimer = 6.5;
    this.chaseBeatTimer = 0;
    this.chaseBeatStep = 0;
  }

  /**
   * Ensures AudioContext is initialized/resumed after a user gesture.
   */
  unlock() {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.85;
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.ambienceStarted) {
      this._startHorrorAmbience();
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : 0.85,
        this.ctx.currentTime,
        0.04
      );
    }
    return this.muted;
  }

  toggleMute() {
    this.unlock();
    return this.setMuted(!this.muted);
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(
        this.paused ? 0.03 : 0.14,
        this.ctx.currentTime,
        0.08
      );
    }
  }

  _ready() {
    return (
      !this.muted &&
      !this.paused &&
      this.ctx &&
      this.ctx.state === 'running' &&
      this.masterGain
    );
  }

  _createNoiseBuffer(duration) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _startHorrorAmbience() {
    if (!this.ctx || !this.masterGain || this.ambienceStarted) return;
    this.ambienceStarted = true;
    const now = this.ctx.currentTime;

    // Deep eerie sub-bass drone
    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.setValueAtTime(0.14, now);
    this.ambienceGain.connect(this.masterGain);

    const drone1 = this.ctx.createOscillator();
    drone1.type = 'sine';
    drone1.frequency.setValueAtTime(52, now);
    const d1Gain = this.ctx.createGain();
    d1Gain.gain.value = 0.45;
    drone1.connect(d1Gain).connect(this.ambienceGain);
    drone1.start(now);

    const drone2 = this.ctx.createOscillator();
    drone2.type = 'triangle';
    drone2.frequency.setValueAtTime(55.2, now); // slow eerie beating dissonance
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 140;
    const d2Gain = this.ctx.createGain();
    d2Gain.gain.value = 0.25;
    drone2.connect(lp).connect(d2Gain).connect(this.ambienceGain);
    drone2.start(now);

    // Looping eerie night wind
    const windBuf = this._createNoiseBuffer(3.0);
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = windBuf;
    windSrc.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.setValueAtTime(280, now);
    windFilter.Q.value = 2.2;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.setValueAtTime(0.045, now);

    windSrc.connect(windFilter).connect(this.windGain).connect(this.masterGain);
    windSrc.start(now);

    this._ambienceNodes = [drone1, drone2, windSrc];
  }

  /**
   * Drives procedural footsteps, heartbeat, ghost breathing, whispers, and chase music.
   */
  updateContinuous(
    dt,
    { isPlaying, isGrounded, speed, pressure, chaseActive, ghostVisible }
  ) {
    if (!this._ready() || !isPlaying) return;

    // 1. Footsteps synced to running stride
    if (isGrounded && speed > 1) {
      const stepInterval = Math.max(0.2, 3.6 / speed);
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = stepInterval;
        this.playFootstep();
      }
    }

    // 2. Dynamic heartbeat scaling in speed & intensity with Ghost proximity
    if (pressure > 0.3) {
      const beatInterval = Math.max(0.36, 1.05 - pressure * 0.65);
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = beatInterval;
        this.playHeartbeat(pressure);
      }
    }

    // 3. Ghost breathing when lurking nearby
    if (ghostVisible && pressure > 0.22) {
      this.breathTimer -= dt * (1 + pressure);
      if (this.breathTimer <= 0) {
        this.breathTimer = 3.2 + Math.random() * 2.4;
        this.playGhostBreath(pressure);
      }
    }

    // 4. Haunting whispers
    this.whisperTimer -= dt * (1 + pressure * 0.8);
    if (this.whisperTimer <= 0) {
      this.whisperTimer = 6.0 + Math.random() * 5.0;
      this.playWhisper();
    }

    // 5. Chase music pulse during chase sequences or high threat
    if (chaseActive || pressure >= 0.56) {
      const tempo = chaseActive ? 0.19 : 0.24;
      this.chaseBeatTimer -= dt;
      if (this.chaseBeatTimer <= 0) {
        this.chaseBeatTimer = tempo;
        this._playChasePulse(this.chaseBeatStep, chaseActive ? 1 : pressure);
        this.chaseBeatStep = (this.chaseBeatStep + 1) % 8;
      }
    }
  }

  playFootstep() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(0.06);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340 + Math.random() * 90, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(now);
  }

  playHeartbeat(pressure = 0.5) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const vol = 0.08 + pressure * 0.14;

    // Lub-dub double pulse
    [0, 0.15].forEach((offset, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + offset;
      osc.frequency.setValueAtTime(idx === 0 ? 64 : 52, t);
      osc.frequency.exponentialRampToValueAtTime(28, t + 0.12);
      gain.gain.setValueAtTime(idx === 0 ? vol : vol * 0.72, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(gain).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  playGhostBreath(pressure = 0.5) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(0.75);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.72);
    filter.Q.value = 3.5;

    const gain = this.ctx.createGain();
    const peak = 0.04 + pressure * 0.055;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);

    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(now);
  }

  playWhisper() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(0.9);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400 + Math.random() * 600, now);
    filter.frequency.exponentialRampToValueAtTime(950, now + 0.85);
    filter.Q.value = 6.0;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.032, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.88);

    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(now);
  }

  _playChasePulse(step, intensity) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    // Dissonant minor-second / tritone horror bass pattern
    const notes = [73.42, 77.78, 73.42, 103.83, 73.42, 77.78, 110.0, 69.3];
    const freq = notes[step % notes.length];

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340 + intensity * 320, now);

    const vol = 0.045 + intensity * 0.05;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(filter).connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playJump() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.12);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playSlide() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(0.22);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.2);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(now);
  }

  playWarning() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(390, now + 0.18);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playFireWall() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(0.45);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.45);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(now);
  }

  playStoneCrash() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.35);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playTreeCrack() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(0.28);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(now);
  }

  playShadowWhoosh() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.35);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.37);
  }

  playGhostHands() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(290, now + 0.24);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  playFogAttack() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(0.6);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(500, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(now);
  }

  playStumble() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(145, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    thudGain.gain.setValueAtTime(0.24, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    thud.connect(thudGain).connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.31);

    const screech = this.ctx.createOscillator();
    const screechGain = this.ctx.createGain();
    screech.type = 'sawtooth';
    screech.frequency.setValueAtTime(660, now);
    screech.frequency.exponentialRampToValueAtTime(240, now + 0.35);
    screechGain.gain.setValueAtTime(0.09, now);
    screechGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    screech.connect(screechGain).connect(this.masterGain);
    screech.start(now);
    screech.stop(now + 0.37);
  }

  playCoin() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.09);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playPowerUp() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [440, 554, 659, 880].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.05;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  playShieldBreak() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.28);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  playNearMiss() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.12);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playMilestone() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [330, 440, 660].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  playCrawlerSkitter() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + i * 0.055;
      osc.type = 'square';
      osc.frequency.setValueAtTime(240 + i * 45, t);
      osc.frequency.exponentialRampToValueAtTime(110, t + 0.045);
      gain.gain.setValueAtTime(0.05, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(gain).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.055);
    }
  }

  playPhantomShift() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.42);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  playBruteRoar() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.55);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  playScreamerShriek() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [780, 1140].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.62, now + 0.52);
      gain.gain.setValueAtTime(idx === 0 ? 0.08 : 0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(gain).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.56);
    });
  }

  playTwinsWhisper() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [330, 349.23].forEach((freq) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.85, now + 0.45);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.connect(gain).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.5);
    });
  }

  playAmmoPickup() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [523.25, 783.99].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + idx * 0.045;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  playShoot() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.16);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playAmmoEmpty() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playEnemyHit() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(130, now + 0.18);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playGhostDefeat() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [587.33, 440, 293.66].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + idx * 0.05;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.5, t + 0.24);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }

  playGameOver() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    // Dramatic dissonant ghost capture shriek + sub impact
    [220, 207.65, 110].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 2 ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.48, now + 1.05);
      gain.gain.setValueAtTime(idx === 2 ? 0.25 : 0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
      osc.connect(gain).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.15);
    });
  }

  dispose() {
    if (this._ambienceNodes) {
      for (const n of this._ambienceNodes) {
        try {
          n.stop();
        } catch {
          // Ignore already stopped oscillator/buffer source
        }
      }
      this._ambienceNodes = null;
    }
    if (this.ctx && typeof this.ctx.close === 'function') {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
