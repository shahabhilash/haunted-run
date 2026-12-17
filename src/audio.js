/**
 * Complete Contextual Procedural Web Audio API Engine for THE HAUNTED RUN.
 * Architecture:
 * - Separate Master, Music/Ambience, and SFX Gain buses (strictly in-memory).
 * - Zero external audio files, zero storage APIs, unlocked only on user gesture.
 * - Pre-generated white/pink/brown noise buffers for zero-GC runtime synthesis.
 * - Biome-adaptive ambient beds, cave echo bus, weather/quiet-moment horror events.
 * - 6 dynamic music layers: menu, running, tension, intense chase, boss, game over.
 * - Surface-adaptive player footsteps/landings/slides (stone, dirt, wood, metal, water).
 * - Spatialized (StereoPanner) Main Ghost, obstacle, and combat audio with cooldown gating.
 */

const BIOME_AUDIO_PROFILES = {
  cursed_temple: {
    windFreq: 290,
    windQ: 2.3,
    windGain: 0.055,
    droneFreq: 52,
    echoWet: 0.22,
    defaultSurface: 'stone',
  },
  haunted_forest: {
    windFreq: 510,
    windQ: 1.5,
    windGain: 0.068,
    droneFreq: 48,
    echoWet: 0.04,
    defaultSurface: 'dirt',
  },
  dead_village: {
    windFreq: 410,
    windQ: 2.8,
    windGain: 0.072,
    droneFreq: 50,
    echoWet: 0.1,
    defaultSurface: 'dirt',
  },
  forbidden_cave: {
    windFreq: 205,
    windQ: 3.4,
    windGain: 0.048,
    droneFreq: 42,
    echoWet: 0.42,
    defaultSurface: 'stone',
  },
  haunted_palace: {
    windFreq: 355,
    windQ: 2.6,
    windGain: 0.052,
    droneFreq: 46,
    echoWet: 0.3,
    defaultSurface: 'stone',
  },
};

export class SoundEffects {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.pauseDuckGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.echoSendGain = null;
    this.ambienceStarted = false;
    this.ambienceGain = null;
    this.windGain = null;
    this.windFilter = null;
    this.menuPadGain = null;
    this.tensionGain = null;
    this.tensionFilter = null;
    this.droneOsc1 = null;
    this.droneOsc2 = null;

    // Shared reusable noise buffers (zero runtime allocation churn)
    this.whiteNoiseBuf = null;
    this.pinkNoiseBuf = null;
    this.brownNoiseBuf = null;

    // Strictly in-memory audio mix & playback state (never persisted)
    this.muted = false;
    this.paused = false;
    this.masterVolume = 0.85;
    this.musicVolume = 0.78;
    this.sfxVolume = 0.88;
    this.currentBiomeId = 'cursed_temple';
    this.currentGameState = 'menu';
    this.mode = 'run'; // 'run' | 'duel'

    // Procedural rhythm, tension, and environmental timers
    this.simTime = 0;
    this.footstepTimer = 0;
    this.playerBreathTimer = 1.6;
    this.heartbeatTimer = 0;
    this.breathTimer = 2.8;
    this.ghostStepTimer = 0.45;
    this.whisperTimer = 5.5;
    this.distantCallTimer = 9.0;
    this.thunderTimer = 13.0;
    this.biomeEventTimer = 3.2;
    this.dripTimer = 1.4;
    this.musicStepTimer = 0;
    this.chaseBeatStep = 0;

    // Legacy compatibility counters
    this.chaseBeatTimer = 0;

    // Anti-spam cooldown tracking & voice polyphony budget
    this._cooldowns = new Map();
    this._activeVoices = [];
    this.maxConcurrentVoices = 26;
  }

  /**
   * Ensures AudioContext, mixer buses, noise buffers, and persistent beds start after user gesture.
   */
  unlock() {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this._buildMixerGraph();
      this._initNoiseBuffers();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.ambienceStarted) {
      this._startHorrorAmbience();
    }
  }

  _buildMixerGraph() {
    const now = this.ctx.currentTime;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(
      this.muted ? 0 : this.masterVolume,
      now
    );
    this.masterGain.connect(this.ctx.destination);

    this.pauseDuckGain = this.ctx.createGain();
    this.pauseDuckGain.gain.setValueAtTime(this.paused ? 0.22 : 1.0, now);
    this.pauseDuckGain.connect(this.masterGain);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.setValueAtTime(this.musicVolume, now);
    this.musicGain.connect(this.pauseDuckGain);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.setValueAtTime(this.sfxVolume, now);
    this.sfxGain.connect(this.pauseDuckGain);

    // Optional spatial/cavern delay echo bus for caves, temples, and whispers
    if (typeof this.ctx.createDelay === 'function') {
      this.echoSendGain = this.ctx.createGain();
      this.echoSendGain.gain.setValueAtTime(0.22, now);
      const delay = this.ctx.createDelay(1.0);
      delay.delayTime.setValueAtTime(0.23, now);
      const damp = this.ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.setValueAtTime(760, now);
      const fb = this.ctx.createGain();
      fb.gain.setValueAtTime(0.26, now);

      this.echoSendGain.connect(delay);
      delay.connect(damp);
      damp.connect(this.sfxGain);
      damp.connect(fb);
      fb.connect(delay);
    }
  }

  _initNoiseBuffers() {
    this.whiteNoiseBuf = this._generateNoiseBuffer(2.5, 'white');
    this.pinkNoiseBuf = this._generateNoiseBuffer(3.0, 'pink');
    this.brownNoiseBuf = this._generateNoiseBuffer(3.0, 'brown');
  }

  _generateNoiseBuffer(duration, color = 'white') {
    const sampleRate = this.ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    if (color === 'pink') {
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.22));
      }
    } else if (color === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.04 * white) / 1.04;
        data[i] = Math.max(-1, Math.min(1, lastOut * 2.8));
      }
    } else {
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }

    return buffer;
  }

  _createNoiseBuffer(duration) {
    // Preserve method helper if any caller requests exact short buffer; reuse cached buffer when possible
    return this._generateNoiseBuffer(duration, 'white');
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.masterVolume,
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

  setMasterVolume(vol) {
    this.masterVolume = Math.max(0, Math.min(1, Number(vol)));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(
        this.masterVolume,
        this.ctx.currentTime,
        0.03
      );
    }
    return this.masterVolume;
  }

  setMusicVolume(vol) {
    this.musicVolume = Math.max(0, Math.min(1, Number(vol)));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(
        this.musicVolume,
        this.ctx.currentTime,
        0.03
      );
    }
    return this.musicVolume;
  }

  setSfxVolume(vol) {
    this.sfxVolume = Math.max(0, Math.min(1, Number(vol)));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(
        this.sfxVolume,
        this.ctx.currentTime,
        0.03
      );
    }
    return this.sfxVolume;
  }

  getVolumes() {
    return {
      master: this.masterVolume,
      music: this.musicVolume,
      sfx: this.sfxVolume,
      muted: this.muted,
    };
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (this.pauseDuckGain && this.ctx) {
      this.pauseDuckGain.gain.setTargetAtTime(
        this.paused ? 0.2 : 1.0,
        this.ctx.currentTime,
        0.08
      );
    }
  }

  setGameState(state) {
    this.currentGameState = state || 'menu';
    if (!this.ctx || !this.menuPadGain) return;
    const now = this.ctx.currentTime;
    if (this.currentGameState === 'menu') {
      this.menuPadGain.gain.setTargetAtTime(0.085, now, 0.28);
      if (this.tensionGain) this.tensionGain.gain.setTargetAtTime(0, now, 0.18);
    } else if (this.currentGameState === 'playing') {
      this.menuPadGain.gain.setTargetAtTime(0.015, now, 0.45);
    } else if (this.currentGameState === 'caught') {
      this.menuPadGain.gain.setTargetAtTime(0.035, now, 0.25);
      if (this.tensionGain) this.tensionGain.gain.setTargetAtTime(0, now, 0.15);
    }
  }

  setMode(mode = 'run') {
    this.mode = mode === 'duel' ? 'duel' : 'run';
    this.musicStepTimer = 0;
    this.chaseBeatStep = 0;
    if (this.mode === 'duel') {
      this.setBiome('cursed_temple');
    }
  }

  setBiome(biomeId) {
    if (!biomeId || biomeId === this.currentBiomeId) return;
    this.currentBiomeId = biomeId;
    const profile = BIOME_AUDIO_PROFILES[biomeId] || BIOME_AUDIO_PROFILES.cursed_temple;
    if (!this.ctx || !this.ambienceStarted) return;

    const now = this.ctx.currentTime;
    if (this.windFilter) {
      this.windFilter.frequency.setTargetAtTime(profile.windFreq, now, 0.65);
      this.windFilter.Q.setTargetAtTime(profile.windQ, now, 0.65);
    }
    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(profile.windGain, now, 0.65);
    }
    if (this.droneOsc1) {
      this.droneOsc1.frequency.setTargetAtTime(profile.droneFreq, now, 0.8);
    }
    if (this.droneOsc2) {
      this.droneOsc2.frequency.setTargetAtTime(profile.droneFreq + 2.9, now, 0.8);
    }
    if (this.echoSendGain) {
      this.echoSendGain.gain.setTargetAtTime(profile.echoWet, now, 0.5);
    }
  }

  _ready(allowWhilePaused = false) {
    return Boolean(
      !this.muted &&
        (allowWhilePaused || !this.paused) &&
        this.ctx &&
        this.ctx.state === 'running' &&
        this.masterGain &&
        this.sfxGain &&
        this.musicGain
    );
  }

  _canPlay(key, minIntervalSec = 0.06, priority = 1) {
    const now = this.simTime;
    const last = this._cooldowns.get(key);
    if (last !== undefined && now - last < minIntervalSec) {
      return false;
    }

    // Prune expired voices and enforce polyphony cap for low-priority clutter
    while (
      this._activeVoices.length > 0 &&
      this._activeVoices[0] <= now
    ) {
      this._activeVoices.shift();
    }
    if (priority === 0 && this._activeVoices.length >= this.maxConcurrentVoices) {
      return false;
    }

    this._cooldowns.set(key, now);
    this._activeVoices.push(now + 0.4);
    return true;
  }

  /**
   * Routes audio into either sfxGain or musicGain with optional StereoPannerNode & cavern echo send.
   */
  _connectSpatial(node, { bus = 'sfx', pan = 0, echo = 0 } = {}) {
    const targetBus = bus === 'music' ? this.musicGain : this.sfxGain;
    let tail = node;

    if (
      Math.abs(pan) > 0.02 &&
      typeof this.ctx.createStereoPanner === 'function'
    ) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      node.connect(panner);
      tail = panner;
    }

    tail.connect(targetBus);

    if (echo > 0 && this.echoSendGain) {
      const send = this.ctx.createGain();
      send.gain.value = echo;
      tail.connect(send);
      send.connect(this.echoSendGain);
    }
  }

  _startHorrorAmbience() {
    if (!this.ctx || !this.musicGain || this.ambienceStarted) return;
    this.ambienceStarted = true;
    const now = this.ctx.currentTime;
    const profile =
      BIOME_AUDIO_PROFILES[this.currentBiomeId] || BIOME_AUDIO_PROFILES.cursed_temple;

    // 1. Subterranean sub-bass horror drone
    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.setValueAtTime(0.16, now);
    this.ambienceGain.connect(this.musicGain);

    this.droneOsc1 = this.ctx.createOscillator();
    this.droneOsc1.type = 'sine';
    this.droneOsc1.frequency.setValueAtTime(profile.droneFreq, now);
    const d1Gain = this.ctx.createGain();
    d1Gain.gain.value = 0.45;
    this.droneOsc1.connect(d1Gain).connect(this.ambienceGain);
    this.droneOsc1.start(now);

    this.droneOsc2 = this.ctx.createOscillator();
    this.droneOsc2.type = 'triangle';
    this.droneOsc2.frequency.setValueAtTime(profile.droneFreq + 2.9, now);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 140;
    const d2Gain = this.ctx.createGain();
    d2Gain.gain.value = 0.28;
    this.droneOsc2.connect(lp).connect(d2Gain).connect(this.ambienceGain);
    this.droneOsc2.start(now);

    // 2. Biome-modulated pink wind loop
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.pinkNoiseBuf;
    windSrc.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.setValueAtTime(profile.windFreq, now);
    this.windFilter.Q.setValueAtTime(profile.windQ, now);

    this.windGain = this.ctx.createGain();
    this.windGain.gain.setValueAtTime(profile.windGain, now);
    windSrc.connect(this.windFilter).connect(this.windGain).connect(this.musicGain);
    windSrc.start(now);

    // 3. Main Menu Haunted Pad (D minor diminished triad)
    this.menuPadGain = this.ctx.createGain();
    this.menuPadGain.gain.setValueAtTime(
      this.currentGameState === 'menu' ? 0.085 : 0.015,
      now
    );
    const padFilter = this.ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.setValueAtTime(420, now);
    this.menuPadGain.connect(padFilter).connect(this.musicGain);

    const padNodes = [146.83, 174.61, 207.65].map((freq, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx === 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const g = this.ctx.createGain();
      g.gain.value = idx === 0 ? 0.45 : 0.28;
      osc.connect(g).connect(this.menuPadGain);
      osc.start(now);
      return osc;
    });

    // 4. Ghost-approaching Tension Dissonance Layer
    this.tensionGain = this.ctx.createGain();
    this.tensionGain.gain.setValueAtTime(0, now);
    this.tensionFilter = this.ctx.createBiquadFilter();
    this.tensionFilter.type = 'lowpass';
    this.tensionFilter.frequency.setValueAtTime(220, now);
    this.tensionGain.connect(this.tensionFilter).connect(this.musicGain);

    const ten1 = this.ctx.createOscillator();
    ten1.type = 'sawtooth';
    ten1.frequency.setValueAtTime(110.0, now);
    const ten2 = this.ctx.createOscillator();
    ten2.type = 'sawtooth';
    ten2.frequency.setValueAtTime(116.54, now); // unsettling minor-second friction
    const tGain = this.ctx.createGain();
    tGain.gain.value = 0.25;
    ten1.connect(tGain).connect(this.tensionGain);
    ten2.connect(tGain).connect(this.tensionGain);
    ten1.start(now);
    ten2.start(now);

    this._ambienceNodes = [
      this.droneOsc1,
      this.droneOsc2,
      windSrc,
      ...padNodes,
      ten1,
      ten2,
    ];
  }

  /**
   * Central contextual audio orchestrator driven every frame.
   */
  updateContinuous(
    dt,
    {
      state = 'playing',
      biomeId = null,
      surface = 'stone',
      isPlaying = true,
      isGrounded = true,
      speed = 0,
      pressure = 0,
      chaseActive = false,
      ghostVisible = true,
      ghostAiState = 'stalking',
      ghostX = 0,
      bossActive = false,
      playerX = 0,
    } = {}
  ) {
    this.simTime += Math.max(0, dt);
    if (biomeId) this.setBiome(biomeId);
    if (state) this.setGameState(state);

    if (!this._ready()) return;

    const now = this.ctx.currentTime;

    // Gentle organic wind swell
    if (this.windFilter) {
      const profile =
        BIOME_AUDIO_PROFILES[this.currentBiomeId] || BIOME_AUDIO_PROFILES.cursed_temple;
      const gust = Math.sin(this.simTime * 0.42) * 55 + pressure * 140;
      this.windFilter.frequency.setTargetAtTime(
        profile.windFreq + gust,
        now,
        0.15
      );
    }

    // Dynamic Tension Drone Layer scaling with ghost proximity
    if (this.tensionGain && this.tensionFilter) {
      const targetTension =
        isPlaying && pressure > 0.28
          ? Math.min(0.14, (pressure - 0.28) * 0.16 + (bossActive ? 0.04 : 0))
          : 0;
      this.tensionGain.gain.setTargetAtTime(targetTension, now, 0.2);
      this.tensionFilter.frequency.setTargetAtTime(
        180 + pressure * 520 + (chaseActive ? 220 : 0),
        now,
        0.2
      );
    }

    // Menu ambient events even before Start Run (thunder, distant call)
    if (!isPlaying) {
      this._updateAmbientOneShots(dt, 0.12);
      return;
    }

    // 1. Player surface-adaptive footsteps
    const pan = Math.max(-0.55, Math.min(0.55, playerX / 3.5));
    if (isGrounded && speed > 1) {
      const stepInterval = Math.max(0.19, 3.55 / speed);
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = stepInterval;
        this.playFootstep(surface, speed, pan);
      }
    }

    // 2. Player heavy exhausted breathing under high threat
    if (pressure >= 0.56 || chaseActive) {
      this.playerBreathTimer -= dt * (1 + pressure * 0.8);
      if (this.playerBreathTimer <= 0) {
        this.playerBreathTimer = 1.45 - pressure * 0.45;
        this._playPlayerExertionBreath(pressure);
      }
    }

    // 3. Dynamic heartbeat accelerating with Ghost proximity
    if (pressure > 0.28) {
      const beatInterval = Math.max(0.34, 1.05 - pressure * 0.68);
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = beatInterval;
        this.playHeartbeat(pressure);
      }
    }

    // 4. Main Ghost spatialized proximity breathing, footsteps, & whispers
    const ghostPan = Math.max(-0.8, Math.min(0.8, ghostX / 2.2));
    if (ghostVisible && pressure > 0.18) {
      this.breathTimer -= dt * (0.9 + pressure * 1.4);
      if (this.breathTimer <= 0) {
        this.breathTimer = Math.max(1.4, 3.4 - pressure * 1.6);
        this.playGhostBreath(pressure, ghostPan);
      }

      if (
        (ghostAiState === 'stalking' || ghostAiState === 'lunging') &&
        pressure > 0.36
      ) {
        this.ghostStepTimer -= dt * (1 + pressure * 0.6);
        if (this.ghostStepTimer <= 0) {
          this.ghostStepTimer = Math.max(0.28, 0.58 - pressure * 0.22);
          this.playGhostFootstep(pressure, ghostPan);
        }
      }
    }

    // 5. Quiet-moment vs high-tension environmental & supernatural one-shots (Runner only)
    if (this.mode !== 'duel') {
      this._updateAmbientOneShots(dt, pressure);
    }

    // 6. Dynamic Music Sequencer (Duel Arena Combat vs Endless Runner Tension)
    if (this.mode === 'duel') {
      const duelStepDur = chaseActive ? 0.22 : 0.28;
      this.musicStepTimer -= dt;
      if (this.musicStepTimer <= 0) {
        this.musicStepTimer = duelStepDur;
        this._playDuelCombatPulse(this.chaseBeatStep, chaseActive ? 0.95 : pressure);
        this.chaseBeatStep = (this.chaseBeatStep + 1) % 8;
      }
      return;
    }

    const stepDur = chaseActive
      ? 0.18
      : bossActive
        ? 0.21
        : pressure >= 0.42
          ? 0.24
          : 0.34;
    this.musicStepTimer -= dt;
    this.chaseBeatTimer = this.musicStepTimer;
    if (this.musicStepTimer <= 0) {
      this.musicStepTimer = stepDur;
      if (chaseActive || pressure >= 0.64) {
        this._playChasePulse(
          this.chaseBeatStep,
          chaseActive ? 1.0 : pressure,
          bossActive
        );
      } else if (bossActive) {
        this._playChasePulse(this.chaseBeatStep, 0.72, true);
      } else if (pressure >= 0.34) {
        this._playTensionPulse(this.chaseBeatStep, pressure);
      } else {
        this._playNormalRunPulse(this.chaseBeatStep);
      }
      this.chaseBeatStep = (this.chaseBeatStep + 1) % 8;
    }
  }

  _updateAmbientOneShots(dt, pressure) {
    // Haunting whispers (pan across stereo field)
    this.whisperTimer -= dt * (1 + pressure * 0.85);
    if (this.whisperTimer <= 0) {
      this.whisperTimer = 6.2 + Math.random() * 5.5;
      const pan = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.45);
      this.playWhisper(pan, pressure > 0.5);
    }

    // Distant thunder rolls (keep quiet headroom so thunder feels dramatic)
    this.thunderTimer -= dt;
    if (this.thunderTimer <= 0) {
      this.thunderTimer = 14 + Math.random() * 14;
      if (pressure < 0.75 && this.currentBiomeId !== 'forbidden_cave') {
        this.playThunder((Math.random() - 0.5) * 0.8);
      }
    }

    // Distant spectral ghost calls during calmer stalking windows
    this.distantCallTimer -= dt;
    if (this.distantCallTimer <= 0) {
      this.distantCallTimer = 10 + Math.random() * 9;
      if (pressure < 0.68) {
        this.playDistantGhostCall((Math.random() - 0.5) * 1.4);
      }
    }

    // Biome-specific environmental details
    this.biomeEventTimer -= dt;
    if (this.biomeEventTimer <= 0) {
      const sidePan = (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.4);
      if (this.currentBiomeId === 'haunted_forest') {
        this.biomeEventTimer = 2.6 + Math.random() * 2.8;
        const r = Math.random();
        if (r < 0.45) this.playInsectChirp(sidePan);
        else if (r < 0.78) this.playCreak(sidePan);
        else this.playAnimalCall(sidePan);
      } else if (this.currentBiomeId === 'dead_village') {
        this.biomeEventTimer = 3.2 + Math.random() * 3.4;
        if (Math.random() < 0.55) this.playCreak(sidePan);
        else this.playAnimalCall(sidePan);
      } else if (this.currentBiomeId === 'forbidden_cave') {
        this.biomeEventTimer = 1.4 + Math.random() * 2.2;
        this.playWaterDrip(sidePan);
      } else if (this.currentBiomeId === 'haunted_palace') {
        this.biomeEventTimer = 3.6 + Math.random() * 3.2;
        if (Math.random() < 0.5) this.playCreak(sidePan);
        else this.playChainsMoving(sidePan, 0.45);
      } else {
        // cursed_temple
        this.biomeEventTimer = 4.2 + Math.random() * 3.6;
        this.playCreak(sidePan);
      }
    }
  }

  /* ==================== BACKGROUND & WEATHER EVENTS ==================== */

  playThunder(pan = 0) {
    if (!this._ready() || !this._canPlay('thunder', 4.5, 0)) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.brownNoiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(160, now);
    filter.frequency.exponentialRampToValueAtTime(42, now + 1.8);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
    src.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'music', pan, echo: 0.25 });
    src.start(now);
    src.stop(now + 2.05);
  }

  playCreak(pan = 0) {
    if (!this._ready() || !this._canPlay('creak', 1.4, 0)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    const base = 135 + Math.random() * 75;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * 0.78, now + 0.38);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(480, now);
    filter.Q.value = 5.5;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.036, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'music', pan });
    osc.start(now);
    osc.stop(now + 0.44);
  }

  playInsectChirp(pan = 0) {
    if (!this._ready() || !this._canPlay('insect', 1.2, 0)) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.065;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(3800 + Math.random() * 550, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.018, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.048);
      osc.connect(gain);
      this._connectSpatial(gain, { bus: 'music', pan });
      osc.start(t);
      osc.stop(t + 0.052);
    }
  }

  playAnimalCall(pan = 0) {
    if (!this._ready() || !this._canPlay('animal', 3.5, 0)) return;
    const now = this.ctx.currentTime;
    // Eerie nocturnal owl/crow call
    const isCrow = this.currentBiomeId === 'dead_village';
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = isCrow ? 'sawtooth' : 'sine';
    const f0 = isCrow ? 640 : 460;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(isCrow ? 480 : 350, now + 0.36);
    filter.type = 'bandpass';
    filter.frequency.value = isCrow ? 1100 : 480;
    filter.Q.value = isCrow ? 3.5 : 1.5;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.028, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'music', pan, echo: 0.28 });
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playWaterDrip(pan = 0) {
    if (!this._ready() || !this._canPlay('drip', 0.45, 0)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const base = 1150 + Math.random() * 650;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.65, now + 0.055);
    gain.gain.setValueAtTime(0.026, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.5 });
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /* ==================== DYNAMIC MUSIC LAYERS ==================== */

  _playDuelCombatPulse(step, intensity = 0.5) {
    if (!this._ready() || !this._canPlay('music_pulse', 0.11, 1)) return;
    const now = this.ctx.currentTime;
    // Heavy temple taiko / ritual war drum + deep bowed D-minor drone hits
    if (step === 0 || step === 3 || step === 4 || step === 6) {
      const drum = this.ctx.createOscillator();
      const dGain = this.ctx.createGain();
      drum.type = 'sine';
      drum.frequency.setValueAtTime(step === 0 ? 92 : 76, now);
      drum.frequency.exponentialRampToValueAtTime(30, now + 0.18);
      dGain.gain.setValueAtTime(0.09 + intensity * 0.05, now);
      dGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      drum.connect(dGain);
      this._connectSpatial(dGain, { bus: 'music', echo: 0.25 });
      drum.start(now);
      drum.stop(now + 0.21);
    }

    const duelNotes = [65.41, 0, 69.3, 65.41, 0, 77.78, 73.42, 0];
    const note = duelNotes[step % duelNotes.length];
    if (note) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(note, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(240 + intensity * 220, now);
      gain.gain.setValueAtTime(0.04 + intensity * 0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(filter).connect(gain);
      this._connectSpatial(gain, { bus: 'music' });
      osc.start(now);
      osc.stop(now + 0.25);
    }
  }

  _playNormalRunPulse(step) {
    if (!this._canPlay('music_pulse', 0.12, 1)) return;
    const now = this.ctx.currentTime;
    // Sparse atmospheric dark cello-like pluck in D minor
    const pattern = [73.42, 0, 110.0, 0, 87.31, 0, 82.41, 0];
    const freq = pattern[step % pattern.length];
    if (!freq) return;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, now);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'music' });
    osc.start(now);
    osc.stop(now + 0.3);
  }

  _playTensionPulse(step, pressure) {
    if (!this._canPlay('music_pulse', 0.1, 1)) return;
    const now = this.ctx.currentTime;
    const notes = [73.42, 77.78, 73.42, 0, 98.0, 77.78, 73.42, 0];
    const freq = notes[step % notes.length];
    if (!freq) return;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240 + pressure * 240, now);
    const vol = 0.035 + pressure * 0.035;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'music' });
    osc.start(now);
    osc.stop(now + 0.2);
  }

  _playChasePulse(step, intensity, bossActive = false) {
    if (!this._ready() || !this._canPlay('music_pulse', 0.09, 1)) return;
    const now = this.ctx.currentTime;
    const notes = [73.42, 77.78, 73.42, 103.83, 73.42, 77.78, 110.0, 69.3];
    const freq = notes[step % notes.length];

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340 + intensity * 380, now);
    const vol = 0.05 + intensity * 0.055;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'music' });
    osc.start(now);
    osc.stop(now + 0.17);

    // Driving sub-kick on strong beats, plus boss brass growl during Brute encounters
    if (step % 2 === 0) {
      const kick = this.ctx.createOscillator();
      const kGain = this.ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(bossActive ? 98 : 112, now);
      kick.frequency.exponentialRampToValueAtTime(34, now + 0.11);
      kGain.gain.setValueAtTime(0.08 + intensity * 0.06, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      kick.connect(kGain);
      this._connectSpatial(kGain, { bus: 'music' });
      kick.start(now);
      kick.stop(now + 0.13);
    }

    if (bossActive && (step === 0 || step === 4)) {
      const horn = this.ctx.createOscillator();
      const hFilter = this.ctx.createBiquadFilter();
      const hGain = this.ctx.createGain();
      horn.type = 'sawtooth';
      horn.frequency.setValueAtTime(step === 0 ? 58.27 : 55.0, now);
      hFilter.type = 'lowpass';
      hFilter.frequency.setValueAtTime(420, now);
      hGain.gain.setValueAtTime(0.075, now);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      horn.connect(hFilter).connect(hGain);
      this._connectSpatial(hGain, { bus: 'music' });
      horn.start(now);
      horn.stop(now + 0.36);
    }
  }

  /* ==================== PLAYER ADAPTIVE AUDIO ==================== */

  playFootstep(surface = 'stone', speed = 12, pan = 0) {
    if (!this._ready() || !this._canPlay('footstep', 0.14, 0)) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    const pitchJitter = 0.92 + Math.random() * 0.16;
    const spdScale = Math.min(1.25, 0.78 + speed * 0.025);

    if (surface === 'water') {
      src.buffer = this.pinkNoiseBuf;
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150 * pitchJitter, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.11);
      filter.Q.value = 1.8;
      gain.gain.setValueAtTime(0.075 * spdScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      src.connect(filter).connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', pan });
      src.start(now);
      src.stop(now + 0.13);
    } else if (surface === 'wood') {
      src.buffer = this.whiteNoiseBuf;
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(210 * pitchJitter, now);
      filter.Q.value = 3.2;
      gain.gain.setValueAtTime(0.08 * spdScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      src.connect(filter).connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', pan });
      src.start(now);
      src.stop(now + 0.08);
    } else if (surface === 'metal') {
      src.buffer = this.whiteNoiseBuf;
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(980 * pitchJitter, now);
      filter.Q.value = 5.0;
      gain.gain.setValueAtTime(0.055 * spdScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      src.connect(filter).connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.2 });
      src.start(now);
      src.stop(now + 0.09);

      const ring = this.ctx.createOscillator();
      const rGain = this.ctx.createGain();
      ring.type = 'triangle';
      ring.frequency.setValueAtTime(620 * pitchJitter, now);
      rGain.gain.setValueAtTime(0.024, now);
      rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      ring.connect(rGain);
      this._connectSpatial(rGain, { bus: 'sfx', pan });
      ring.start(now);
      ring.stop(now + 0.075);
    } else if (surface === 'dirt') {
      src.buffer = this.pinkNoiseBuf;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(255 * pitchJitter, now);
      gain.gain.setValueAtTime(0.068 * spdScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      src.connect(filter).connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', pan });
      src.start(now);
      src.stop(now + 0.075);
    } else {
      // 'stone' default
      src.buffer = this.whiteNoiseBuf;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(380 * pitchJitter, now);
      gain.gain.setValueAtTime(0.062 * spdScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      src.connect(filter).connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', pan });
      src.start(now);
      src.stop(now + 0.065);
    }
  }

  playLand(fastFall = false, surface = 'stone', pan = 0) {
    if (!this._ready() || !this._canPlay('land', 0.12, 1)) return;
    const now = this.ctx.currentTime;
    const heavy = fastFall ? 1.35 : 1.0;

    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(surface === 'wood' ? 120 : 95, now);
    thud.frequency.exponentialRampToValueAtTime(32, now + 0.13);
    thudGain.gain.setValueAtTime(0.11 * heavy, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    thud.connect(thudGain);
    this._connectSpatial(thudGain, { bus: 'sfx', pan });
    thud.start(now);
    thud.stop(now + 0.15);

    this.playFootstep(surface, 17, pan);
  }

  playJump(surface = 'stone', pan = 0) {
    if (!this._ready() || !this._canPlay('jump', 0.1, 1)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.12);
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan });
    osc.start(now);
    osc.stop(now + 0.15);

    if (surface === 'water') {
      this.playFootstep('water', 16, pan);
    }
  }

  playSlide(surface = 'stone', pan = 0) {
    if (!this._ready() || !this._canPlay('slide', 0.15, 1)) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(surface === 'water' ? 1350 : 880, now);
    filter.frequency.exponentialRampToValueAtTime(260, now + 0.22);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    src.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan });
    src.start(now);
    src.stop(now + 0.24);
  }

  _playPlayerExertionBreath(pressure = 0.6) {
    if (!this._canPlay('pbreath', 0.75, 0)) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(720, now);
    filter.frequency.exponentialRampToValueAtTime(460, now + 0.28);
    filter.Q.value = 2.4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.025 + pressure * 0.025, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    src.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'sfx' });
    src.start(now);
    src.stop(now + 0.32);
  }

  playHeartbeat(pressure = 0.5) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const vol = 0.08 + pressure * 0.14;

    [0, 0.15].forEach((offset, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + offset;
      osc.frequency.setValueAtTime(idx === 0 ? 64 : 52, t);
      osc.frequency.exponentialRampToValueAtTime(28, t + 0.12);
      gain.gain.setValueAtTime(idx === 0 ? vol : vol * 0.72, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(gain);
      this._connectSpatial(gain, { bus: 'sfx' });
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  /* ==================== MAIN GHOST AUDIO ==================== */

  playGhostBreath(pressure = 0.5, pan = 0) {
    if (!this._ready() || !this._canPlay('gbreath', 0.8, 1)) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.brownNoiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(480 + pressure * 160, now);
    filter.frequency.exponentialRampToValueAtTime(190, now + 0.82);
    filter.Q.value = 3.2;

    const gain = this.ctx.createGain();
    const peak = 0.045 + pressure * 0.085;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

    src.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.25 });
    src.start(now);
    src.stop(now + 0.88);
  }

  playGhostFootstep(pressure = 0.5, pan = 0) {
    if (!this._ready() || !this._canPlay('gstep', 0.22, 0)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(76, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.11);
    gain.gain.setValueAtTime(0.03 + pressure * 0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.18 });
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playWhisper(pan = 0, deep = false) {
    if (!this._ready() || !this._canPlay('whisper', 1.5, 0)) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const base = deep ? 720 : 1400;
    filter.frequency.setValueAtTime(base + Math.random() * 550, now);
    filter.frequency.exponentialRampToValueAtTime(base * 0.62, now + 0.88);
    filter.Q.value = 6.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(deep ? 0.048 : 0.036, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

    src.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.35 });
    src.start(now);
    src.stop(now + 0.92);
  }

  playGhostVanish(pan = 0) {
    if (!this._ready() || !this._canPlay('gvanish', 0.6, 1)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.52);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.54);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.32 });
    osc.start(now);
    osc.stop(now + 0.56);
  }

  playGhostReappear(pan = 0) {
    if (!this._ready() || !this._canPlay('greappear', 0.8, 2)) return;
    const now = this.ctx.currentTime;
    // Sudden spectral sting + icy burst
    [520, 554.37].forEach((freq) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.48, now + 0.45);
      gain.gain.setValueAtTime(0.085, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.47);
      osc.connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.35 });
      osc.start(now);
      osc.stop(now + 0.48);
    });
  }

  playGhostLunge(pan = 0) {
    if (!this._ready() || !this._canPlay('glunge', 0.9, 2)) return;
    const now = this.ctx.currentTime;
    // Demonic lunge scream + sub punch
    const scream = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    scream.type = 'sawtooth';
    scream.frequency.setValueAtTime(420, now);
    scream.frequency.exponentialRampToValueAtTime(820, now + 0.14);
    scream.frequency.exponentialRampToValueAtTime(160, now + 0.55);
    sGain.gain.setValueAtTime(0.11, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    scream.connect(sGain);
    this._connectSpatial(sGain, { bus: 'sfx', pan, echo: 0.25 });
    scream.start(now);
    scream.stop(now + 0.58);
  }

  playDistantGhostCall(pan = 0) {
    if (!this._ready() || !this._canPlay('gcall', 3.5, 0)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.linearRampToValueAtTime(410, now + 0.45);
    osc.frequency.exponentialRampToValueAtTime(220, now + 1.3);
    filter.type = 'bandpass';
    filter.frequency.value = 460;
    filter.Q.value = 3.0;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.036, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
    osc.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.55 });
    osc.start(now);
    osc.stop(now + 1.4);
  }

  /* ==================== ENVIRONMENT & OBSTACLE AUDIO ==================== */

  playWarning(pan = 0) {
    if (!this._ready() || !this._canPlay('warning', 0.25, 1)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(390, now + 0.18);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan });
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playFireWall(pan = 0) {
    if (!this._ready() || !this._canPlay('fire', 0.28, 1)) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, now);
    filter.frequency.exponentialRampToValueAtTime(190, now + 0.45);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    src.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan });
    src.start(now);
    src.stop(now + 0.48);
  }

  playStoneCrash(pan = 0) {
    if (!this._ready() || !this._canPlay('stone', 0.2, 1)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.35);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.25 });
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playFallingRocks(pan = 0) {
    if (!this._ready() || !this._canPlay('rocks', 0.25, 1)) return;
    const now = this.ctx.currentTime;
    this.playStoneCrash(pan);
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.08;
      const src = this.ctx.createBufferSource();
      src.buffer = this.brownNoiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(320 + i * 90, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      src.connect(filter).connect(g);
      this._connectSpatial(g, { bus: 'sfx', pan, echo: 0.3 });
      src.start(t);
      src.stop(t + 0.15);
    }
  }

  playBreakingBridge(pan = 0) {
    if (!this._ready() || !this._canPlay('bridge', 0.25, 1)) return;
    this.playTreeCrack(pan);
    this.playCreak(pan);
  }

  playChainsMoving(pan = 0, level = 1.0) {
    if (!this._ready() || !this._canPlay('chains', 0.35, 0)) return;
    const now = this.ctx.currentTime;
    [1380, 1920, 2640].forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq + Math.random() * 140, t);
      gain.gain.setValueAtTime(0.028 * level, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.3 });
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  playTunnelCollapse(pan = 0) {
    if (!this._ready() || !this._canPlay('tunnel', 0.25, 1)) return;
    this.playStoneCrash(pan);
    this.playFogAttack(pan);
  }

  playTreeCrack(pan = 0) {
    if (!this._ready() || !this._canPlay('tree', 0.2, 1)) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(440, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan });
    src.start(now);
    src.stop(now + 0.29);
  }

  playShadowWhoosh(pan = 0) {
    if (!this._ready() || !this._canPlay('whoosh', 0.2, 1)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.35);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.2 });
    osc.start(now);
    osc.stop(now + 0.37);
  }

  playGhostHands(pan = 0) {
    if (!this._ready() || !this._canPlay('hands', 0.2, 1)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(290, now + 0.24);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan });
    osc.start(now);
    osc.stop(now + 0.27);
  }

  playFogAttack(pan = 0) {
    if (!this._ready() || !this._canPlay('fog', 0.25, 1)) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(480, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    src.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.25 });
    src.start(now);
    src.stop(now + 0.62);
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
    thud.connect(thudGain);
    this._connectSpatial(thudGain, { bus: 'sfx' });
    thud.start(now);
    thud.stop(now + 0.31);

    const screech = this.ctx.createOscillator();
    const screechGain = this.ctx.createGain();
    screech.type = 'sawtooth';
    screech.frequency.setValueAtTime(660, now);
    screech.frequency.exponentialRampToValueAtTime(240, now + 0.35);
    screechGain.gain.setValueAtTime(0.09, now);
    screechGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    screech.connect(screechGain);
    this._connectSpatial(screechGain, { bus: 'sfx' });
    screech.start(now);
    screech.stop(now + 0.37);
  }

  /* ==================== PICKUPS & ENEMY HORROR SFX ==================== */

  playCoin(pan = 0) {
    if (!this._ready() || !this._canPlay('coin', 0.04, 1)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.09);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan });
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
      osc.connect(gain);
      this._connectSpatial(gain, { bus: 'sfx' });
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
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', echo: 0.25 });
    osc.start(now);
    osc.stop(now + 0.31);
  }

  playNearMiss() {
    if (!this._ready() || !this._canPlay('nearmiss', 0.18, 1)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.12);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx' });
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playMilestone() {
    if (!this._ready() || !this._canPlay('milestone', 0.25, 1)) return;
    const now = this.ctx.currentTime;
    [330, 440, 660].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', echo: 0.2 });
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  playCrawlerSkitter(pan = 0) {
    if (!this._ready() || !this._canPlay('crawler', 0.25, 1)) return;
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
      osc.connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', pan });
      osc.start(t);
      osc.stop(t + 0.055);
    }
  }

  playPhantomShift(pan = 0) {
    if (!this._ready() || !this._canPlay('phantom', 0.25, 1)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.42);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.35 });
    osc.start(now);
    osc.stop(now + 0.46);
  }

  playBruteRoar(pan = 0) {
    if (!this._ready() || !this._canPlay('brute', 0.4, 2)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.55);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.25 });
    osc.start(now);
    osc.stop(now + 0.6);
  }

  playScreamerShriek(pan = 0) {
    if (!this._ready() || !this._canPlay('screamer', 0.5, 2)) return;
    const now = this.ctx.currentTime;
    [780, 1140].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.62, now + 0.52);
      gain.gain.setValueAtTime(idx === 0 ? 0.08 : 0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.4 });
      osc.start(now);
      osc.stop(now + 0.56);
    });
  }

  playTwinsWhisper(pan = 0) {
    if (!this._ready() || !this._canPlay('twins', 0.35, 1)) return;
    const now = this.ctx.currentTime;
    [330, 349.23].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.85, now + 0.45);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', pan: idx === 0 ? -0.5 : 0.5, echo: 0.3 });
      osc.start(now);
      osc.stop(now + 0.5);
    });
  }

  /* ==================== COMBAT AUDIO ==================== */

  playAmmoPickup(pan = 0) {
    if (!this._ready() || !this._canPlay('ammo', 0.08, 1)) return;
    const now = this.ctx.currentTime;
    [523.25, 783.99].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + idx * 0.045;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', pan });
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  playShoot(pan = 0) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.16);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan });
    osc.start(now);
    osc.stop(now + 0.18);

    this.playProjectileTravel(pan);
  }

  playProjectileTravel(pan = 0) {
    if (!this._ready() || !this._canPlay('ptravel', 0.15, 0)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.34);
    filter.type = 'bandpass';
    filter.frequency.value = 720;
    gain.gain.setValueAtTime(0.028, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.22 });
    osc.start(now);
    osc.stop(now + 0.38);
  }

  playAmmoEmpty() {
    if (!this._ready() || !this._canPlay('empty', 0.14, 1)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx' });
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playEnemyHit(pan = 0) {
    if (!this._ready() || !this._canPlay('ehit', 0.06, 2)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(130, now + 0.18);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.22 });
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playGhostDefeat(isBoss = false, pan = 0) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [587.33, 440, 293.66].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + idx * 0.05;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.5, t + 0.24);
      gain.gain.setValueAtTime(isBoss ? 0.11 : 0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.35 });
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }

  /* ==================== NIGHTMARE DUEL COMBAT AUDIO ==================== */

  playPunchImpact(pan = 0) {
    if (!this._ready() || !this._canPlay('dpunch', 0.08, 2)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.18 });
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playKickImpact(pan = 0) {
    if (!this._ready() || !this._canPlay('dkick', 0.09, 2)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.16);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.22 });
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playHeavyImpact(pan = 0) {
    if (!this._ready() || !this._canPlay('dheavy', 0.12, 2)) return;
    const now = this.ctx.currentTime;
    this.playKickImpact(pan);
    const src = this.ctx.createBufferSource();
    src.buffer = this.brownNoiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(85, now + 0.24);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    src.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.28 });
    src.start(now);
    src.stop(now + 0.26);
  }

  playBlockClang(pan = 0) {
    if (!this._ready() || !this._canPlay('dblock', 0.09, 2)) return;
    const now = this.ctx.currentTime;
    [420, 685].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'square';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.14);
      gain.gain.setValueAtTime(idx === 0 ? 0.12 : 0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.25 });
      osc.start(now);
      osc.stop(now + 0.16);
    });
  }

  playDodgeWhoosh(pan = 0) {
    if (!this._ready() || !this._canPlay('ddodge', 0.14, 1)) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(750, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.18);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.095, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    src.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan });
    src.start(now);
    src.stop(now + 0.2);
  }

  playSpecialStrike(pan = 0) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [320, 480, 180].forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, t + 0.22);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.32 });
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  playEnemyGrowl(baseFreq = 86, pan = 0) {
    if (!this._ready() || !this._canPlay('dgrowl', 0.5, 1)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.62, now + 0.42);
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(filter).connect(gain);
    this._connectSpatial(gain, { bus: 'sfx', pan, echo: 0.28 });
    osc.start(now);
    osc.stop(now + 0.46);
  }

  playRoundBell() {
    if (!this._ready(true)) return;
    const now = this.ctx.currentTime;
    [196, 293.66].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', echo: 0.4 });
      osc.start(now);
      osc.stop(now + 0.78);
    });
  }

  playVictorySting() {
    if (!this._ready(true)) return;
    const now = this.ctx.currentTime;
    [220, 261.63, 329.63].forEach((freq, idx) => {
      const t = now + idx * 0.09;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
      osc.connect(gain);
      this._connectSpatial(gain, { bus: 'music', echo: 0.35 });
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  playGameOver() {
    if (!this._ready(true)) return;
    const now = this.ctx.currentTime;

    [220, 207.65, 110].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 2 ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.48, now + 1.05);
      gain.gain.setValueAtTime(idx === 2 ? 0.25 : 0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
      osc.connect(gain);
      this._connectSpatial(gain, { bus: 'sfx', echo: 0.3 });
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
    this._cooldowns.clear();
    this._activeVoices.length = 0;
    if (this.ctx && typeof this.ctx.close === 'function') {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
