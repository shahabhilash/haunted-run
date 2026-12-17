import * as THREE from 'three';
import { CONFIG } from './config.js';

/**
 * Supernatural Ghost Antagonist & Chase-Pressure AI.
 * Built with original procedural geometry, animations, and pooled mist trails.
 */
export class Ghost {
  constructor({ onStateEvent = null } = {}) {
    this.id = 'hunter';
    this.onStateEvent = onStateEvent;
    this.displayName = 'The Hunter';
    this.group = new THREE.Group();
    this.rig = new THREE.Group();
    this.group.add(this.rig);

    this.disposables = [];

    // AI & Chase-Pressure state (purely in-memory)
    this.aiState = 'stalking'; // 'stalking' | 'vanishing' | 'hidden' | 'reappearing' | 'lunging' | 'caught'
    this.pressure = CONFIG.GHOST.BASE_PRESSURE; // 0..1
    this.aggression = 0; // 0..1 ramps over run duration
    this.runTime = 0;
    this.animTime = 0;

    this.stateTimer = 0;
    this.nextVanishCooldown = 11;
    this.nextAttackCooldown = 7;

    this.opacity = 1;
    this.lateralSide = 1; // Alternates left/right shoulder stalking
    this.targetX = CONFIG.GHOST.LATERAL_OFFSET;
    this.targetZ = CONFIG.GHOST.MAX_CHASE_Z;

    this.shakeIntensity = 0;
    this.terrorIntensity = 0;
    this.distortionIntensity = 0;
    this.summonFlashTimer = 0;

    this._buildModel();
    this._buildFogTrail();
    this.reset();
  }

  _track(resource) {
    this.disposables.push(resource);
    return resource;
  }

  _buildModel() {
    this.bodyMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x07080e,
        roughness: 0.92,
        metalness: 0.12,
        transparent: true,
        opacity: 0.96,
      })
    );

    this.shroudMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x151a2b,
        emissive: 0x190914,
        emissiveIntensity: 0.45,
        roughness: 0.85,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      })
    );

    this.eyeMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xff2438,
        transparent: true,
        opacity: 1,
      })
    );

    this.clawMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x2a2430,
        roughness: 0.5,
        metalness: 0.4,
        transparent: true,
        opacity: 0.95,
      })
    );

    // Tall gaunt torso (elevated hover silhouette ~2.8 units high)
    const torsoGeo = this._track(new THREE.CylinderGeometry(0.32, 0.16, 1.15, 7));
    const torso = new THREE.Mesh(torsoGeo, this.bodyMat);
    torso.position.y = 1.65;
    torso.scale.set(1.15, 1, 0.72);
    torso.castShadow = true;
    this.rig.add(torso);

    // Sharp hunchbacked shoulder mantle
    const shoulderGeo = this._track(new THREE.BoxGeometry(0.98, 0.24, 0.36));
    const shoulders = new THREE.Mesh(shoulderGeo, this.shroudMat);
    shoulders.position.set(0, 2.18, 0.02);
    shoulders.castShadow = true;
    this.rig.add(shoulders);

    // Jagged spectral spikes / ribs on upper back
    const spikeGeo = this._track(new THREE.ConeGeometry(0.08, 0.42, 4));
    for (let i = -1; i <= 1; i++) {
      const spike = new THREE.Mesh(spikeGeo, this.bodyMat);
      spike.position.set(i * 0.22, 2.38, 0.14);
      spike.rotation.x = 0.55;
      spike.rotation.z = -i * 0.22;
      this.rig.add(spike);
    }

    // Tattered lower spectral shroud wisps (no legs - floats ominously)
    this.shroudWisps = [];
    const wispGeo = this._track(new THREE.ConeGeometry(0.24, 1.35, 5));
    for (let i = 0; i < 4; i++) {
      const wisp = new THREE.Mesh(wispGeo, this.shroudMat);
      const angle = (i / 4) * Math.PI * 2;
      wisp.position.set(Math.cos(angle) * 0.16, 0.72, Math.sin(angle) * 0.14);
      wisp.rotation.x = Math.PI + 0.18;
      this.rig.add(wisp);
      this.shroudWisps.push(wisp);
    }

    // Gaunt skull-like head & cowl + glowing eyes
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 2.52, -0.08);

    const skullGeo = this._track(new THREE.SphereGeometry(0.21, 10, 10));
    const skull = new THREE.Mesh(skullGeo, this.bodyMat);
    skull.scale.set(0.88, 1.22, 0.95);
    skull.castShadow = true;
    this.headGroup.add(skull);

    const cowlGeo = this._track(new THREE.ConeGeometry(0.32, 0.65, 6));
    const cowl = new THREE.Mesh(cowlGeo, this.shroudMat);
    cowl.position.set(0, 0.12, 0.08);
    cowl.rotation.x = -0.35;
    this.headGroup.add(cowl);

    // Piercing glowing eyes (facing forward -Z AND subtle side visibility)
    const eyeGeo = this._track(new THREE.SphereGeometry(0.045, 8, 8));
    this.leftEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    this.leftEye.position.set(-0.075, 0.03, -0.175);
    this.rightEye = new THREE.Mesh(eyeGeo, this.eyeMat);
    this.rightEye.position.set(0.075, 0.03, -0.175);
    this.headGroup.add(this.leftEye, this.rightEye);

    this.rig.add(this.headGroup);

    // Long reaching clawed arms
    const upperArmGeo = this._track(new THREE.BoxGeometry(0.11, 0.72, 0.11));
    const clawGeo = this._track(new THREE.ConeGeometry(0.025, 0.24, 4));

    const buildArm = (side) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.46, 2.12, -0.05);

      const armMesh = new THREE.Mesh(upperArmGeo, this.bodyMat);
      armMesh.position.set(0, -0.34, 0);
      armMesh.castShadow = true;
      armPivot.add(armMesh);

      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(clawGeo, this.clawMat);
        claw.position.set(c * 0.035, -0.78, -0.04);
        claw.rotation.x = Math.PI + 0.35;
        armPivot.add(claw);
      }
      return armPivot;
    };

    this.leftArm = buildArm(-1);
    this.rightArm = buildArm(1);
    this.rig.add(this.leftArm, this.rightArm);

    // Supernatural crimson aura light illuminating nearby road & runner
    this.auraLight = new THREE.PointLight(0xff2038, 2.2, 9.5, 1.8);
    this.auraLight.position.set(0, 1.9, -0.4);
    this.rig.add(this.auraLight);

    // Swirling ground mist ring beneath the ghost
    const mistRingGeo = this._track(new THREE.RingGeometry(0.35, 1.05, 18));
    this.mistRingMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x1b2238,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
      })
    );
    this.mistRing = new THREE.Mesh(mistRingGeo, this.mistRingMat);
    this.mistRing.rotation.x = -Math.PI / 2;
    this.mistRing.position.y = 0.05;
    this.group.add(this.mistRing);
  }

  _buildFogTrail() {
    this.trailCount = 72;
    const positions = new Float32Array(this.trailCount * 3);
    this.trailSeeds = new Float32Array(this.trailCount);

    for (let i = 0; i < this.trailCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 1.2;
      positions[i * 3 + 1] = 0.25 + Math.random() * 2.4;
      positions[i * 3 + 2] = Math.random() * 3.8;
      this.trailSeeds[i] = Math.random() * Math.PI * 2;
    }

    const trailGeo = this._track(new THREE.BufferGeometry());
    trailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    this.trailMat = this._track(
      new THREE.PointsMaterial({
        color: 0x7a2a42,
        size: 0.22,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );

    this.trailPoints = new THREE.Points(trailGeo, this.trailMat);
    this.group.add(this.trailPoints);
  }

  /**
   * Registers a player mistake (curb bump, obstacle stumble, etc.), increasing chase pressure.
   * @param {number} [amount]
   */
  registerMistake(amount = CONFIG.GHOST.MISTAKE_CURB_BUMP) {
    if (this.aiState === 'caught') return;
    this.pressure = THREE.MathUtils.clamp(this.pressure + amount, 0, 1);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.35 + amount);

    // If hidden when a mistake happens, force dramatic immediate reappearance
    if (this.aiState === 'hidden' || this.aiState === 'vanishing') {
      this._triggerReappear();
    } else if (this.pressure >= 1) {
      this._triggerCatchAttack();
    } else if (this.pressure >= 0.62 && this.aiState === 'stalking') {
      this._triggerLunge();
    }
  }

  /**
   * Pulses ghost aura and claws when it conjures a horror obstacle ahead.
   */
  notifySummon() {
    if (this.aiState === 'caught') return;
    this.summonFlashTimer = 0.45;
  }

  /**
   * Slightly relieves pressure on crisp defensive maneuvers (e.g., clean dodge/jump).
   * @param {number} [relief]
   */
  registerCleanDodge(relief = 0.03) {
    if (this.aiState === 'caught') return;
    this.pressure = Math.max(0.08, this.pressure - relief);
  }

  _triggerVanish() {
    this.aiState = 'vanishing';
    this.stateTimer = 0.65;
    if (this.onStateEvent) this.onStateEvent('vanish', this.group.position.x);
  }

  _triggerReappear() {
    this.aiState = 'reappearing';
    this.stateTimer = 1.15;
    this.lateralSide = -this.lateralSide;
    // Materialize dramatically ahead-flanking, then sweep back into stalking position
    this.group.position.z = CONFIG.GHOST.REAPPEAR_START_Z;
    this.group.position.x = this.lateralSide * 1.65;
    this.opacity = 0.15;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.42);
    if (this.onStateEvent) this.onStateEvent('reappear', this.group.position.x);
  }

  _triggerLunge() {
    this.aiState = 'lunging';
    this.stateTimer = 1.05;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.48);
    if (this.onStateEvent) this.onStateEvent('lunge', this.group.position.x);
  }

  _triggerCatchAttack() {
    this.aiState = 'caught';
    this.stateTimer = CONFIG.GHOST.CATCH_DURATION;
    this.opacity = 1;
    this.shakeIntensity = 0.75;
  }

  reset() {
    this.aiState = 'stalking';
    this.pressure = CONFIG.GHOST.BASE_PRESSURE;
    this.aggression = 0;
    this.runTime = 0;
    this.animTime = 0;
    this.stateTimer = 0;
    this.nextVanishCooldown = 11;
    this.nextAttackCooldown = 7.5;
    this.opacity = 1;
    this.lateralSide = 1;
    this.shakeIntensity = 0;
    this.terrorIntensity = 0;
    this.distortionIntensity = 0;
    this.summonFlashTimer = 0;

    this.group.position.set(
      CONFIG.GHOST.LATERAL_OFFSET,
      0,
      CONFIG.GHOST.MAX_CHASE_Z
    );
    this.group.visible = false;
    this.rig.position.set(0, 0, 0);
    this.rig.rotation.set(0, 0, 0);
    this.rig.scale.set(1, 1, 1);
  }

  /**
   * @param {number} dt
   * @param {boolean} isPlaying
   * @param {THREE.Vector3} playerPosition
   */
  update(dt, isPlaying, playerPosition) {
    this.animTime += dt;

    if (!isPlaying) {
      this.group.visible = false;
      this.terrorIntensity = THREE.MathUtils.lerp(
        this.terrorIntensity,
        0,
        1 - Math.exp(-8 * dt)
      );
      this.shakeIntensity = 0;
      return;
    }

    this.group.visible = true;
    this.runTime += dt;

    // Aggression escalates smoothly as the run progresses (0 -> 1)
    this.aggression = THREE.MathUtils.clamp(
      this.runTime / CONFIG.GHOST.AGGRESSION_RAMP_SECONDS,
      0,
      1
    );

    // Decay camera tremor & summon flash smoothly
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.4);
    this.summonFlashTimer = Math.max(0, this.summonFlashTimer - dt);

    // Update Chase-Pressure dynamics
    if (this.aiState !== 'caught') {
      const passiveCreep = THREE.MathUtils.lerp(
        CONFIG.GHOST.PASSIVE_CREEP_BASE,
        CONFIG.GHOST.PASSIVE_CREEP_MAX,
        this.aggression
      );
      // Clean running partially counters passive creep early on, but high aggression overwhelms mistakes
      const netPressureDelta =
        passiveCreep - CONFIG.GHOST.CLEAN_DECAY_RATE * (1 - this.aggression * 0.7);
      this.pressure = THREE.MathUtils.clamp(
        this.pressure + netPressureDelta * dt,
        0.08,
        1
      );

      if (this.pressure >= 1) {
        this._triggerCatchAttack();
      }
    }

    // AI State Machine
    this._updateAI(dt, playerPosition);

    // Apply opacity & disturbing visual effects
    this._updateVisualEffects(dt);
    this._updateTrailParticles(dt);
  }

  _updateAI(dt, playerPosition) {
    // Keep ghost framed near player shoulder without blocking center road ahead
    const desiredOffset = this.lateralSide * CONFIG.GHOST.LATERAL_OFFSET;
    const clampedLateralX = THREE.MathUtils.clamp(
      playerPosition.x * 0.65 + desiredOffset,
      -1.55,
      1.55
    );

    const pressureZ = THREE.MathUtils.lerp(
      CONFIG.GHOST.MAX_CHASE_Z,
      CONFIG.GHOST.MIN_CHASE_Z,
      this.pressure
    );

    switch (this.aiState) {
      case 'stalking': {
        this.opacity = THREE.MathUtils.lerp(
          this.opacity,
          1,
          1 - Math.exp(-6 * dt)
        );
        this.targetX = clampedLateralX;
        this.targetZ = pressureZ;

        this.nextVanishCooldown -= dt * (1 + this.aggression * 0.5);
        this.nextAttackCooldown -= dt * (1 + this.aggression * 0.8 + this.pressure * 0.6);

        if (this.nextAttackCooldown <= 0 && this.pressure >= 0.34) {
          this.nextAttackCooldown = Math.max(3.6, 8.2 - this.aggression * 3.8);
          this._triggerLunge();
        } else if (this.nextVanishCooldown <= 0) {
          this.nextVanishCooldown = Math.max(6.5, 13.5 - this.aggression * 4.5);
          this._triggerVanish();
        }
        break;
      }

      case 'vanishing': {
        this.stateTimer -= dt;
        this.opacity = Math.max(0, this.stateTimer / 0.65);
        this.targetZ = pressureZ + 1.2;
        if (this.stateTimer <= 0) {
          this.aiState = 'hidden';
          this.stateTimer = Math.max(1.6, 3.6 - this.aggression * 1.4);
          this.opacity = 0;
        }
        break;
      }

      case 'hidden': {
        this.stateTimer -= dt;
        this.opacity = 0;
        this.targetX = clampedLateralX;
        this.targetZ = pressureZ + 2.0;
        if (this.stateTimer <= 0) {
          this._triggerReappear();
        }
        break;
      }

      case 'reappearing': {
        this.stateTimer -= dt;
        const progress = 1 - Math.max(0, this.stateTimer / 1.15);
        this.opacity = THREE.MathUtils.clamp(progress * 1.4, 0, 1);
        // Sweep dramatically from forward-flank back toward rear chase shoulder
        this.targetX = clampedLateralX;
        this.targetZ = THREE.MathUtils.lerp(
          CONFIG.GHOST.REAPPEAR_START_Z,
          pressureZ,
          progress
        );
        if (this.stateTimer <= 0) {
          this.aiState = 'stalking';
          this.opacity = 1;
        }
        break;
      }

      case 'lunging': {
        this.stateTimer -= dt;
        this.opacity = 1;
        // Surge straight behind player shoulder with aggressive swipe
        this.targetX = THREE.MathUtils.clamp(
          playerPosition.x + this.lateralSide * 0.55,
          -1.45,
          1.45
        );
        this.targetZ = CONFIG.GHOST.LUNGE_Z;
        if (this.stateTimer <= 0) {
          this.aiState = 'stalking';
          // Switch stalking shoulder after a swipe for unpredictability
          this.lateralSide = -this.lateralSide;
          // Non-lethal lunge eases pressure slightly so player can recover
          this.pressure = Math.max(0.28, this.pressure - 0.14);
        }
        break;
      }

      case 'caught': {
        this.stateTimer -= dt;
        const catchProgress =
          1 - Math.max(0, this.stateTimer / CONFIG.GHOST.CATCH_DURATION);
        this.opacity = 1;
        this.targetX = playerPosition.x;
        // Rapid dramatic capture sweep straight into the runner
        this.targetZ = THREE.MathUtils.lerp(1.4, 0.28, catchProgress);
        break;
      }
    }

    const followSpeed =
      this.aiState === 'lunging' || this.aiState === 'caught'
        ? 11
        : this.aiState === 'reappearing'
        ? 6.5
        : 4.5;
    const step = 1 - Math.exp(-followSpeed * dt);
    this.group.position.x += (this.targetX - this.group.position.x) * step;
    this.group.position.z += (this.targetZ - this.group.position.z) * step;

    // Face the player with eerie predatory yaw
    const lookDx = playerPosition.x - this.group.position.x;
    const lookDz = playerPosition.z - this.group.position.z;
    const desiredYaw = Math.atan2(-lookDx, -lookDz);
    this.rig.rotation.y = THREE.MathUtils.lerp(
      this.rig.rotation.y,
      desiredYaw,
      1 - Math.exp(-9 * dt)
    );
  }

  _updateVisualEffects(dt) {
    // Disturbing flicker & silhouette glitch when manifesting or at high pressure
    let flicker = 1;
    if (this.aiState === 'vanishing' || this.aiState === 'reappearing') {
      flicker = Math.sin(this.animTime * 42) > -0.35 ? 1 : 0.2;
    } else if (this.pressure > 0.65 && this.aiState !== 'hidden') {
      flicker = Math.sin(this.animTime * 28) > -0.7 ? 1 : 0.55;
    }

    const effectiveOpacity = this.opacity * flicker;
    this.group.visible = effectiveOpacity > 0.02;

    this.bodyMat.opacity = 0.96 * effectiveOpacity;
    this.shroudMat.opacity = 0.72 * effectiveOpacity;
    this.clawMat.opacity = 0.95 * effectiveOpacity;
    this.eyeMat.opacity = effectiveOpacity;
    this.mistRingMat.opacity = 0.38 * effectiveOpacity;
    this.trailMat.opacity = 0.45 * effectiveOpacity;

    // Glowing eyes & crimson aura intensify with pressure & lunges
    const isAttacking =
      this.aiState === 'lunging' ||
      this.aiState === 'caught' ||
      this.aiState === 'reappearing';
    const summonBoost = this.summonFlashTimer > 0 ? 1.4 : 0;
    const eyeScale = isAttacking ? 1.55 : 1 + this.pressure * 0.4 + summonBoost * 0.25;
    this.leftEye.scale.setScalar(eyeScale);
    this.rightEye.scale.setScalar(eyeScale);
    this.auraLight.intensity =
      (1.6 + this.pressure * 3.0 + (isAttacking ? 2.2 : 0) + summonBoost) *
      effectiveOpacity;

    // Unnatural levitation hover & predatory hunch
    const hover = Math.sin(this.animTime * 3.4) * 0.14;
    const jitter =
      this.pressure > 0.55 || isAttacking
        ? Math.sin(this.animTime * 47) * 0.045 * (0.4 + this.pressure)
        : 0;

    this.rig.position.set(jitter, hover, 0);
    this.rig.rotation.x = isAttacking ? -0.34 : -0.18 - this.pressure * 0.1;
    // Unnatural hollow-chest spectral breath expansion
    const ribPulse = 1 + Math.sin(this.animTime * 4.5) * 0.05;
    this.rig.scale.set(ribPulse, 1, 1);

    // Eerie twitching head tilts
    const headTwitch =
      Math.sin(this.animTime * 7.3) * 0.14 +
      (Math.sin(this.animTime * 23) > 0.92 ? 0.32 : 0);
    this.headGroup.rotation.z = THREE.MathUtils.lerp(
      this.headGroup.rotation.z,
      headTwitch,
      1 - Math.exp(-14 * dt)
    );

    // Reaching clawed arms lunge forward during attacks with predatory swipe
    const swipe = isAttacking ? Math.sin(this.animTime * 16) * 0.35 : 0;
    const reach = (isAttacking ? 1.25 : 0.72 + Math.sin(this.animTime * 4.2) * 0.18) + swipe;
    this.leftArm.rotation.x = reach;
    this.rightArm.rotation.x = reach + Math.cos(this.animTime * 4.8) * 0.16 - swipe * 0.6;

    // Supernatural visual distortion signal (peaks on vanish/reappear/lunge/summon)
    const targetDistortion =
      this.aiState === 'reappearing' || this.aiState === 'vanishing'
        ? 0.95
        : isAttacking
        ? 0.85
        : this.summonFlashTimer > 0
        ? 0.55
        : this.pressure > 0.72
        ? (this.pressure - 0.72) * 1.4
        : 0;
    this.distortionIntensity = THREE.MathUtils.lerp(
      this.distortionIntensity,
      THREE.MathUtils.clamp(targetDistortion, 0, 1),
      1 - Math.exp(-10 * dt)
    );

    // Undulating lower spectral wisps
    for (let i = 0; i < this.shroudWisps.length; i++) {
      const w = this.shroudWisps[i];
      w.rotation.x = Math.PI + 0.25 + Math.sin(this.animTime * 5 + i) * 0.18;
      w.rotation.z = Math.cos(this.animTime * 4.2 + i * 1.4) * 0.16;
    }

    // Swirling ground mist ring
    this.mistRing.rotation.z += dt * 1.6;
    const ringPulse = 1 + Math.sin(this.animTime * 3.8) * 0.14;
    this.mistRing.scale.setScalar(ringPulse);

    // Screen-space terror intensity (0..1)
    const targetTerror =
      this.aiState === 'hidden'
        ? 0.08
        : THREE.MathUtils.clamp(
            this.pressure * 0.78 + (isAttacking ? 0.35 : 0),
            0,
            1
          );
    this.terrorIntensity = THREE.MathUtils.lerp(
      this.terrorIntensity,
      targetTerror,
      1 - Math.exp(-8 * dt)
    );
  }

  _updateTrailParticles(dt) {
    const posAttr = this.trailPoints.geometry.getAttribute('position');
    const arr = posAttr.array;

    for (let i = 0; i < this.trailCount; i++) {
      const idx = i * 3;
      const seed = this.trailSeeds[i];

      arr[idx] += Math.sin(this.animTime * 3.5 + seed) * 0.45 * dt;
      arr[idx + 1] += Math.cos(this.animTime * 2.8 + seed) * 0.35 * dt;
      arr[idx + 2] += (4.5 + this.pressure * 4.0) * dt;

      if (arr[idx + 2] > 4.0) {
        arr[idx] = (Math.random() - 0.5) * 0.9;
        arr[idx + 1] = 0.25 + Math.random() * 2.2;
        arr[idx + 2] = -0.2;
      }
    }
    posAttr.needsUpdate = true;
  }

  dispose() {
    for (const item of this.disposables) {
      if (item && typeof item.dispose === 'function') {
        item.dispose();
      }
    }
    this.disposables.length = 0;
  }
}
