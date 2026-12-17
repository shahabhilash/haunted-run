import * as THREE from 'three';
import { CONFIG } from './config.js';

function createDamagedSkinTexture() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#aba193';
  ctx.fillRect(0, 0, size, size);

  // Subtle pale mottling, bruises & grime veins
  if (
    typeof ctx.arc === 'function' &&
    typeof ctx.moveTo === 'function' &&
    typeof ctx.beginPath === 'function'
  ) {
    for (let i = 0; i < 420; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 1 + Math.random() * 5;
      const dark = Math.random() > 0.45;
      ctx.fillStyle = dark
        ? 'rgba(54, 42, 38, 0.14)'
        : 'rgba(205, 196, 182, 0.18)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Faint dried scars / grime streaks
    ctx.strokeStyle = 'rgba(42, 24, 24, 0.28)';
    ctx.lineWidth = 1.2;
    for (let s = 0; s < 14; s++) {
      ctx.beginPath();
      const sx = Math.random() * size;
      const sy = Math.random() * size;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (Math.random() - 0.5) * 26, sy + 8 + Math.random() * 24);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTatteredClothTexture() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#1e1b18';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(48, 42, 36, 0.4)' : 'rgba(12, 10, 9, 0.38)';
    ctx.fillRect(0, y, size, 1);
  }
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = 'rgba(34, 28, 22, 0.35)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 3 + Math.random() * 9, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Main Humanoid Supernatural Horror Creature & Chase-Pressure AI ("The Hunter").
 * Grounded horror proportions: pale scarred skin, deep hollow eye sockets,
 * distorted jaw, torn dirty rags, and unsettling asymmetrical movement.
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
    this.aiState = 'stalking';
    this.pressure = CONFIG.GHOST.BASE_PRESSURE;
    this.aggression = 0;
    this.runTime = 0;
    this.animTime = 0;

    this.stateTimer = 0;
    this.nextVanishCooldown = 11;
    this.nextAttackCooldown = 7;

    this.opacity = 1;
    this.lateralSide = 1;
    this.targetX = CONFIG.GHOST.LATERAL_OFFSET;
    this.targetZ = CONFIG.GHOST.MAX_CHASE_Z;

    this.shakeIntensity = 0;
    this.terrorIntensity = 0;
    this.distortionIntensity = 0;
    this.summonFlashTimer = 0;
    this._headSnapTarget = 0;
    this._headSnapTimer = 0;

    this._buildModel();
    this._buildAshTrail();
    this.reset();
  }

  _track(resource) {
    if (resource) this.disposables.push(resource);
    return resource;
  }

  _buildModel() {
    const skinTex = this._track(createDamagedSkinTexture());
    const clothTex = this._track(createTatteredClothTexture());

    this.skinMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xa69c8e,
        map: skinTex,
        roughness: 0.86,
        metalness: 0.04,
        transparent: true,
        opacity: 0.98,
      })
    );

    this.clothMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x26221e,
        map: clothTex,
        roughness: 0.95,
        metalness: 0.03,
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
      })
    );

    this.socketMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x050405,
        transparent: true,
        opacity: 0.98,
      })
    );

    this.eyeMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xc9c2b2, // dim dead-ivory pinprick pupil deep inside hollow socket
        transparent: true,
        opacity: 0.85,
      })
    );

    this.hairMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x151311,
        roughness: 0.95,
        transparent: true,
        opacity: 0.96,
      })
    );

    // Human-like proportions (~2.08m tall hunched humanoid)
    // Gaunt chest & shoulders draped in torn coat
    this.torsoPivot = new THREE.Group();
    this.torsoPivot.position.set(0, 0.95, 0);

    const lowerTorso = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.16, 0.14, 0.42, 8)),
      this.clothMat
    );
    lowerTorso.position.y = 0.21;
    lowerTorso.castShadow = true;
    this.torsoPivot.add(lowerTorso);

    // Exposed pale ribcage / gaunt sternum beneath ripped coat
    const chest = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.22, 0.16, 0.48, 8)),
      this.skinMat
    );
    chest.position.y = 0.56;
    chest.scale.set(1.12, 1, 0.68);
    chest.castShadow = true;
    this.torsoPivot.add(chest);

    // Torn coat lapels hanging left & right over pale chest
    for (const side of [-1, 1]) {
      const coat = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(0.18, 0.56, 0.27)),
        this.clothMat
      );
      coat.position.set(side * 0.16, 0.54, 0.02);
      coat.rotation.z = side * 0.06;
      coat.castShadow = true;
      this.torsoPivot.add(coat);
    }

    // Hanging tattered rag strips around waist/thighs
    this.shroudWisps = [];
    const stripGeo = this._track(new THREE.BoxGeometry(0.13, 0.58, 0.035));
    for (let i = 0; i < 4; i++) {
      const strip = new THREE.Mesh(stripGeo, this.clothMat);
      const a = (i / 4) * Math.PI * 2 + 0.3;
      strip.position.set(Math.cos(a) * 0.16, -0.18, Math.sin(a) * 0.12);
      this.torsoPivot.add(strip);
      this.shroudWisps.push(strip);
    }

    // Pale damaged humanoid head, recessed dark eye sockets & crooked jaw
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.96, -0.05);

    const cranium = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.145, 12, 10)),
      this.skinMat
    );
    cranium.scale.set(0.86, 1.12, 0.96);
    cranium.castShadow = true;
    this.headGroup.add(cranium);

    // Sparse matted dark hair strands draped across scalp
    const hair = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      this.hairMat
    );
    hair.position.set(0, 0.02, 0.02);
    hair.rotation.x = -0.25;
    this.headGroup.add(hair);

    // Deep hollow eye sockets + tiny dead pinprick irises
    const socketGeo = this._track(new THREE.SphereGeometry(0.034, 8, 8));
    const pupilGeo = this._track(new THREE.SphereGeometry(0.013, 6, 6));
    for (const side of [-1, 1]) {
      const socket = new THREE.Mesh(socketGeo, this.socketMat);
      socket.position.set(side * 0.052, 0.025, -0.125);
      socket.scale.set(1.05, 0.85, 0.55);
      this.headGroup.add(socket);

      const eye = new THREE.Mesh(pupilGeo, this.eyeMat);
      eye.position.set(side * 0.052, 0.025, -0.136);
      this.headGroup.add(eye);
      if (side < 0) this.leftEye = eye;
      else this.rightEye = eye;
    }

    // Hollow distorted mouth gash & hinged lower jaw
    const mouthCavity = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.075, 0.055, 0.04)),
      this.socketMat
    );
    mouthCavity.position.set(0, -0.058, -0.122);
    this.headGroup.add(mouthCavity);

    this.jaw = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.095, 0.068, 0.11)),
      this.skinMat
    );
    this.jaw.position.set(0.008, -0.095, -0.075);
    this.jaw.rotation.z = -0.07; // subtly dislocated/crooked jaw
    this.headGroup.add(this.jaw);

    this.torsoPivot.add(this.headGroup);

    // Thin pale humanoid arms with torn sleeve cuffs
    const upperArmGeo = this._track(new THREE.CylinderGeometry(0.055, 0.045, 0.38, 7));
    const forearmGeo = this._track(new THREE.CylinderGeometry(0.042, 0.032, 0.38, 7));
    const fingerGeo = this._track(new THREE.BoxGeometry(0.016, 0.14, 0.016));

    const buildArm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.28, 0.74, 0);

      const upper = new THREE.Mesh(upperArmGeo, this.clothMat);
      upper.position.y = -0.18;
      upper.castShadow = true;
      pivot.add(upper);

      const lower = new THREE.Mesh(forearmGeo, this.skinMat);
      lower.position.set(0, -0.52, -0.05);
      lower.rotation.x = 0.28;
      lower.castShadow = true;
      pivot.add(lower);

      for (let f = -1; f <= 1; f++) {
        const finger = new THREE.Mesh(fingerGeo, this.skinMat);
        finger.position.set(f * 0.022, -0.74, -0.1);
        finger.rotation.x = 0.35;
        pivot.add(finger);
      }
      return pivot;
    };

    this.leftArm = buildArm(-1);
    this.rightArm = buildArm(1);
    this.torsoPivot.add(this.leftArm, this.rightArm);
    this.rig.add(this.torsoPivot);

    // Humanoid legs with tattered trousers & pale bare feet
    const thighGeo = this._track(new THREE.CylinderGeometry(0.075, 0.058, 0.46, 7));
    const shinGeo = this._track(new THREE.CylinderGeometry(0.052, 0.04, 0.46, 7));

    const buildLeg = (side) => {
      const legPivot = new THREE.Group();
      legPivot.position.set(side * 0.11, 0.94, 0);

      const thigh = new THREE.Mesh(thighGeo, this.clothMat);
      thigh.position.y = -0.22;
      thigh.castShadow = true;
      legPivot.add(thigh);

      const shin = new THREE.Mesh(shinGeo, this.skinMat);
      shin.position.y = -0.66;
      shin.castShadow = true;
      legPivot.add(shin);

      return legPivot;
    };

    this.leftLeg = buildLeg(-1);
    this.rightLeg = buildLeg(1);
    this.rig.add(this.leftLeg, this.rightLeg);

    // Low-key dim cold rim illumination (never flashy neon glow)
    this.auraLight = new THREE.PointLight(0x8a7e72, 0.75, 6.5, 1.8);
    this.auraLight.position.set(0, 1.75, -0.35);
    this.rig.add(this.auraLight);

    // Subtle dark shadow pool on stones beneath feet
    const mistRingGeo = this._track(new THREE.CircleGeometry(0.68, 16));
    this.mistRingMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x09090b,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    this.mistRing = new THREE.Mesh(mistRingGeo, this.mistRingMat);
    this.mistRing.rotation.x = -Math.PI / 2;
    this.mistRing.position.y = 0.03;
    this.group.add(this.mistRing);
  }

  _buildAshTrail() {
    this.trailCount = 42;
    const positions = new Float32Array(this.trailCount * 3);
    this.trailSeeds = new Float32Array(this.trailCount);

    for (let i = 0; i < this.trailCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 0.9;
      positions[i * 3 + 1] = 0.15 + Math.random() * 1.9;
      positions[i * 3 + 2] = Math.random() * 3.2;
      this.trailSeeds[i] = Math.random() * Math.PI * 2;
    }

    const trailGeo = this._track(new THREE.BufferGeometry());
    trailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    this.trailMat = this._track(
      new THREE.PointsMaterial({
        color: 0x2a2724,
        size: 0.13,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      })
    );

    this.trailPoints = new THREE.Points(trailGeo, this.trailMat);
    this.group.add(this.trailPoints);
  }

  registerMistake(amount = CONFIG.GHOST.MISTAKE_CURB_BUMP) {
    if (this.aiState === 'caught') return;
    this.pressure = THREE.MathUtils.clamp(this.pressure + amount, 0, 1);
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.32 + amount * 0.7);

    if (this.aiState === 'hidden' || this.aiState === 'vanishing') {
      this._triggerReappear();
    } else if (this.pressure >= 1) {
      this._triggerCatchAttack();
    } else if (this.pressure >= 0.62 && this.aiState === 'stalking') {
      this._triggerLunge();
    }
  }

  notifySummon() {
    if (this.aiState === 'caught') return;
    this.summonFlashTimer = 0.45;
  }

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
    this.group.position.z = CONFIG.GHOST.REAPPEAR_START_Z;
    this.group.position.x = this.lateralSide * 1.65;
    this.opacity = 0.15;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.36);
    if (this.onStateEvent) this.onStateEvent('reappear', this.group.position.x);
  }

  _triggerLunge() {
    this.aiState = 'lunging';
    this.stateTimer = 1.05;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.42);
    if (this.onStateEvent) this.onStateEvent('lunge', this.group.position.x);
  }

  _triggerCatchAttack() {
    this.aiState = 'caught';
    this.stateTimer = CONFIG.GHOST.CATCH_DURATION;
    this.opacity = 1;
    this.shakeIntensity = 0.65;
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
    this._headSnapTarget = 0;
    this._headSnapTimer = 0;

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

    this.aggression = THREE.MathUtils.clamp(
      this.runTime / CONFIG.GHOST.AGGRESSION_RAMP_SECONDS,
      0,
      1
    );

    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.4);
    this.summonFlashTimer = Math.max(0, this.summonFlashTimer - dt);

    if (this.aiState !== 'caught') {
      const passiveCreep = THREE.MathUtils.lerp(
        CONFIG.GHOST.PASSIVE_CREEP_BASE,
        CONFIG.GHOST.PASSIVE_CREEP_MAX,
        this.aggression
      );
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

    this._updateAI(dt, playerPosition);
    this._updateVisualEffects(dt);
    this._updateAshTrail(dt);
  }

  _updateAI(dt, playerPosition) {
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
        this.targetX = THREE.MathUtils.clamp(
          playerPosition.x + this.lateralSide * 0.55,
          -1.45,
          1.45
        );
        this.targetZ = CONFIG.GHOST.LUNGE_Z;
        if (this.stateTimer <= 0) {
          this.aiState = 'stalking';
          this.lateralSide = -this.lateralSide;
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
    // Grounded emergence/disappearance from darkness without bright neon flicker
    const effectiveOpacity = this.opacity;
    this.group.visible = effectiveOpacity > 0.02;

    this.skinMat.opacity = 0.98 * effectiveOpacity;
    this.clothMat.opacity = 0.96 * effectiveOpacity;
    this.socketMat.opacity = 0.98 * effectiveOpacity;
    this.eyeMat.opacity = 0.85 * effectiveOpacity;
    this.hairMat.opacity = 0.96 * effectiveOpacity;
    this.mistRingMat.opacity = 0.34 * effectiveOpacity;
    this.trailMat.opacity = 0.32 * effectiveOpacity;

    const isAttacking =
      this.aiState === 'lunging' ||
      this.aiState === 'caught' ||
      this.aiState === 'reappearing';

    this.auraLight.intensity =
      (0.55 + this.pressure * 0.65 + (isAttacking ? 0.55 : 0)) * effectiveOpacity;

    // Unnatural asymmetrical limping humanoid stride
    const pace = isAttacking ? 12.5 : 4.2 + this.pressure * 4.5;
    const gait = this.animTime * pace;
    const limp = Math.sin(gait);
    this.leftLeg.rotation.x = limp * 0.55;
    this.rightLeg.rotation.x = -limp * 0.42 - 0.14; // dragged twisted right leg
    this.rig.position.y = Math.abs(limp) * 0.075;
    this.rig.position.x =
      isAttacking ? Math.sin(this.animTime * 32) * 0.035 : Math.sin(gait * 0.5) * 0.04;

    // Crooked forward stalker hunch
    this.torsoPivot.rotation.x = isAttacking ? -0.32 : -0.16 - this.pressure * 0.1;
    this.torsoPivot.rotation.z = Math.sin(gait) * 0.09 + 0.06;

    // Unnatural sudden head turns & crooked jaw distortion
    this._headSnapTimer -= dt;
    if (this._headSnapTimer <= 0) {
      this._headSnapTimer = isAttacking ? 0.45 : 1.1 + Math.random() * 1.8;
      this._headSnapTarget =
        Math.random() < 0.42 ? (Math.random() < 0.5 ? -0.45 : 0.45) : 0;
    }
    this.headGroup.rotation.y = THREE.MathUtils.lerp(
      this.headGroup.rotation.y,
      this._headSnapTarget,
      1 - Math.exp(-16 * dt)
    );
    this.headGroup.rotation.z = THREE.MathUtils.lerp(
      this.headGroup.rotation.z,
      Math.sin(this.animTime * 5.2) * 0.12 - 0.1,
      1 - Math.exp(-12 * dt)
    );
    this.jaw.position.y = isAttacking
      ? -0.128 - Math.abs(Math.sin(this.animTime * 15)) * 0.025
      : -0.098 + Math.sin(this.animTime * 3.8) * 0.008;

    // Heavy gaunt arms swinging or clawing forward during attacks
    const reach = isAttacking ? 1.18 : 0.42 + Math.sin(gait) * 0.28;
    this.leftArm.rotation.x = reach;
    this.rightArm.rotation.x = reach * 0.9 - Math.sin(gait) * 0.25;

    for (let i = 0; i < this.shroudWisps.length; i++) {
      this.shroudWisps[i].rotation.x = 0.2 + Math.sin(gait + i) * 0.16;
      this.shroudWisps[i].rotation.z = Math.cos(gait * 0.8 + i) * 0.08;
    }

    const targetDistortion =
      this.aiState === 'reappearing'
        ? 0.48
        : isAttacking
        ? 0.35
        : this.pressure > 0.78
        ? (this.pressure - 0.78) * 1.1
        : 0;
    this.distortionIntensity = THREE.MathUtils.lerp(
      this.distortionIntensity,
      THREE.MathUtils.clamp(targetDistortion, 0, 0.5),
      1 - Math.exp(-10 * dt)
    );

    const targetTerror =
      this.aiState === 'hidden'
        ? 0.06
        : THREE.MathUtils.clamp(
            this.pressure * 0.74 + (isAttacking ? 0.3 : 0),
            0,
            1
          );
    this.terrorIntensity = THREE.MathUtils.lerp(
      this.terrorIntensity,
      targetTerror,
      1 - Math.exp(-8 * dt)
    );
  }

  _updateAshTrail(dt) {
    const posAttr = this.trailPoints.geometry.getAttribute('position');
    const arr = posAttr.array;

    for (let i = 0; i < this.trailCount; i++) {
      const idx = i * 3;
      const seed = this.trailSeeds[i];

      arr[idx] += Math.sin(this.animTime * 2.5 + seed) * 0.3 * dt;
      arr[idx + 1] += Math.cos(this.animTime * 2.2 + seed) * 0.2 * dt;
      arr[idx + 2] += (3.2 + this.pressure * 3.0) * dt;

      if (arr[idx + 2] > 3.6) {
        arr[idx] = (Math.random() - 0.5) * 0.75;
        arr[idx + 1] = 0.2 + Math.random() * 1.75;
        arr[idx + 2] = -0.1;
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
