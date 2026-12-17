import * as THREE from 'three';

export const BOSS_ORDER = [
  'temple_guardian',
  'cursed_monk',
  'shadow_stalker',
  'fallen_priest',
  'nightmare_beast',
];

export const BOSS_ROSTER = {
  temple_guardian: {
    id: 'temple_guardian',
    name: 'The Temple Guardian',
    subtitle: 'Ancient Stone Sentinel',
    maxHp: 130,
    scale: 1.06,
    walkSpeed: 3.1,
    skinColor: 0x9b9182,
    clothColor: 0x3b1f1b,
    eyeColor: 0xc8b288,
    growlFreq: 76,
    blockChance: 0.42,
    dodgeChance: 0.14,
    lightDmg: 10,
    heavyDmg: 22,
    rushDmg: 18,
    style: 'heavy',
  },
  cursed_monk: {
    id: 'cursed_monk',
    name: 'The Cursed Monk',
    subtitle: 'Frenzied Ascetic',
    maxHp: 115,
    scale: 0.98,
    walkSpeed: 3.9,
    skinColor: 0xaba295,
    clothColor: 0x201d1a,
    eyeColor: 0xd0c6b2,
    growlFreq: 112,
    blockChance: 0.24,
    dodgeChance: 0.36,
    lightDmg: 9,
    heavyDmg: 17,
    rushDmg: 15,
    style: 'rush',
  },
  shadow_stalker: {
    id: 'shadow_stalker',
    name: 'The Shadow Stalker',
    subtitle: 'Relentless Ambusher',
    maxHp: 120,
    scale: 1.0,
    walkSpeed: 4.15,
    skinColor: 0x8e867c,
    clothColor: 0x151417,
    eyeColor: 0xc4b8a6,
    growlFreq: 96,
    blockChance: 0.22,
    dodgeChance: 0.44,
    lightDmg: 11,
    heavyDmg: 19,
    rushDmg: 20,
    style: 'counter',
  },
  fallen_priest: {
    id: 'fallen_priest',
    name: 'The Fallen Priest',
    subtitle: 'Defiled Hierophant',
    maxHp: 135,
    scale: 1.05,
    walkSpeed: 3.4,
    skinColor: 0xa49b8d,
    clothColor: 0x2a181c,
    eyeColor: 0xd4be94,
    growlFreq: 88,
    blockChance: 0.35,
    dodgeChance: 0.22,
    lightDmg: 11,
    heavyDmg: 23,
    rushDmg: 19,
    style: 'reach',
  },
  nightmare_beast: {
    id: 'nightmare_beast',
    name: 'The Nightmare Beast',
    subtitle: 'Abomination of the Abyss',
    maxHp: 165,
    scale: 1.18,
    walkSpeed: 3.6,
    skinColor: 0x7a7066,
    clothColor: 0x1d1715,
    eyeColor: 0xc88d74,
    growlFreq: 58,
    blockChance: 0.3,
    dodgeChance: 0.12,
    lightDmg: 14,
    heavyDmg: 28,
    rushDmg: 25,
    style: 'berserk',
  },
};

const ATTACK_SPECS = {
  light: { windup: 0.26, active: 0.14, recover: 0.28, reach: 2.25, push: 3.0 },
  heavy: { windup: 0.52, active: 0.18, recover: 0.52, reach: 2.65, push: 6.2 },
  rush: { windup: 0.4, active: 0.26, recover: 0.44, reach: 2.55, push: 5.2 },
};

function createBossSkinTexture(baseHex) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = `#${baseHex.toString(16).padStart(6, '0')}`;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 280; i++) {
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(32, 22, 20, 0.18)' : 'rgba(205, 194, 178, 0.14)';
    ctx.fillRect(
      Math.random() * size,
      Math.random() * size,
      2 + Math.random() * 6,
      2 + Math.random() * 6
    );
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Articulated Humanoid Horror Boss Fighter with Intelligent Telegraphing AI.
 */
export class DuelOpponent {
  constructor(bossId = 'temple_guardian') {
    this.bossId = BOSS_ROSTER[bossId] ? bossId : 'temple_guardian';
    this.cfg = BOSS_ROSTER[this.bossId];
    this.disposables = [];

    this.group = new THREE.Group();
    this.rig = new THREE.Group();
    this.group.add(this.rig);

    this.maxHp = this.cfg.maxHp;
    this.hp = this.maxHp;
    this.state = 'idle'; // idle | approach | strafe | windup | attack | recover | block | dodge | hit | stagger | ko | victory
    this.stateTimer = 0;
    this.attackType = 'light';
    this.hasHitCurrentAttack = false;
    this.aiDecisionTimer = 0.4;
    this.strafeSign = 1;
    this.counterPending = false;
    this.facingYaw = 0;
    this.animTime = 0;
    this.stridePhase = 0;
    this.velX = 0;
    this.velZ = 0;
    this.dodgeX = 0;
    this.dodgeZ = 0;

    this._buildModel();
    this.reset(0, -3.5);
  }

  _track(resource) {
    if (resource) this.disposables.push(resource);
    return resource;
  }

  _buildModel() {
    const c = this.cfg;
    const skinTex = this._track(createBossSkinTexture(c.skinColor));
    this.skinMat = this._track(
      new THREE.MeshStandardMaterial({
        color: c.skinColor,
        map: skinTex,
        roughness: 0.86,
        metalness: 0.04,
      })
    );
    this.clothMat = this._track(
      new THREE.MeshStandardMaterial({
        color: c.clothColor,
        roughness: 0.94,
        side: THREE.DoubleSide,
      })
    );
    const socketMat = this._track(new THREE.MeshBasicMaterial({ color: 0x050405 }));
    const eyeMat = this._track(new THREE.MeshBasicMaterial({ color: c.eyeColor }));
    const metalMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x2c2e33,
        roughness: 0.55,
        metalness: 0.72,
      })
    );

    this.rig.scale.setScalar(c.scale);

    // Pelvis at y = 0.94m
    this.pelvisPivot = new THREE.Group();
    this.pelvisPivot.position.set(0, 0.94, 0);
    this.rig.add(this.pelvisPivot);

    const waist = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.18, 0.16, 0.22, 8)),
      this.clothMat
    );
    waist.castShadow = true;
    this.pelvisPivot.add(waist);

    // Spine & Chest
    this.spinePivot = new THREE.Group();
    this.spinePivot.position.set(0, 0.08, 0);
    this.pelvisPivot.add(this.spinePivot);

    const torso = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.24, 0.18, 0.58, 9)),
      c.id === 'nightmare_beast' || c.id === 'shadow_stalker'
        ? this.skinMat
        : this.clothMat
    );
    torso.position.y = 0.29;
    torso.scale.set(1.22, 1, 0.76);
    torso.castShadow = true;
    this.spinePivot.add(torso);

    // Torn waist coat/robe hem strips
    for (let i = 0; i < 4; i++) {
      const flap = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(0.16, 0.5, 0.04)),
        this.clothMat
      );
      const a = (i / 4) * Math.PI * 2 + 0.4;
      flap.position.set(Math.cos(a) * 0.17, -0.18, Math.sin(a) * 0.13);
      this.spinePivot.add(flap);
    }

    // Distinct Boss Silhouette Adornments
    if (c.id === 'temple_guardian') {
      const pauldrons = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(0.68, 0.16, 0.3)),
        metalMat
      );
      pauldrons.position.set(0, 0.52, 0);
      this.spinePivot.add(pauldrons);
    } else if (c.id === 'fallen_priest') {
      const mantle = new THREE.Mesh(
        this._track(new THREE.ConeGeometry(0.36, 0.36, 7)),
        this.clothMat
      );
      mantle.position.set(0, 0.5, 0.02);
      this.spinePivot.add(mantle);
    } else if (c.id === 'nightmare_beast') {
      const chainWrap = new THREE.Mesh(
        this._track(new THREE.TorusGeometry(0.24, 0.032, 6, 12)),
        metalMat
      );
      chainWrap.rotation.x = Math.PI / 2 + 0.25;
      chainWrap.position.y = 0.36;
      this.spinePivot.add(chainWrap);
    }

    // Head + Dark Eye Sockets + Crooked Jaw (facing -Z in local frame, rotated by facingYaw)
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.62, 0);

    const skull = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.145, 12, 10)),
      this.skinMat
    );
    skull.scale.set(0.88, 1.12, 0.96);
    skull.position.y = 0.16;
    skull.castShadow = true;
    this.headGroup.add(skull);

    if (c.id === 'temple_guardian') {
      const mask = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(0.21, 0.18, 0.08)),
        metalMat
      );
      mask.position.set(-0.02, 0.18, -0.11);
      this.headGroup.add(mask);
    } else if (c.id === 'cursed_monk' || c.id === 'fallen_priest') {
      const cowl = new THREE.Mesh(
        this._track(new THREE.SphereGeometry(0.165, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62)),
        this.clothMat
      );
      cowl.position.set(0, 0.18, 0.02);
      cowl.rotation.x = -0.35;
      this.headGroup.add(cowl);
    }

    const sockGeo = this._track(new THREE.SphereGeometry(0.032, 7, 7));
    const eyeGeo = this._track(new THREE.SphereGeometry(0.013, 6, 6));
    for (const s of [-1, 1]) {
      const sock = new THREE.Mesh(sockGeo, socketMat);
      sock.position.set(s * 0.048, 0.18, -0.118);
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(s * 0.048, 0.18, -0.13);
      this.headGroup.add(sock, eye);
    }

    const mouth = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.075, 0.048, 0.04)),
      socketMat
    );
    mouth.position.set(0, 0.1, -0.118);
    this.jaw = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.095, 0.06, 0.1)),
      this.skinMat
    );
    this.jaw.position.set(0.006, 0.072, -0.075);
    this.jaw.rotation.z = -0.06;
    this.headGroup.add(mouth, this.jaw);
    this.spinePivot.add(this.headGroup);

    // Subtle Telegraph Warning Rim Light (faintly reveals windup without neon glow)
    this.telegraphLight = new THREE.PointLight(0xb84a28, 0, 4.2, 2);
    this.telegraphLight.position.set(0, 1.45, -0.35);
    this.rig.add(this.telegraphLight);

    // Articulated Arms (Shoulder -> Elbow -> Hand/Gauntlet)
    const uArmGeo = this._track(new THREE.CylinderGeometry(0.072, 0.06, 0.34, 8));
    const fArmGeo = this._track(new THREE.CylinderGeometry(0.056, 0.046, 0.34, 8));
    const fistGeo = this._track(new THREE.BoxGeometry(0.1, 0.11, 0.12));

    const buildArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.3, 0.5, 0);
      const upper = new THREE.Mesh(
        uArmGeo,
        c.id === 'temple_guardian' || c.id === 'nightmare_beast' ? this.skinMat : this.clothMat
      );
      upper.position.y = -0.17;
      upper.castShadow = true;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.34, 0);
      const lower = new THREE.Mesh(fArmGeo, this.skinMat);
      lower.position.y = -0.17;
      lower.castShadow = true;
      const fist = new THREE.Mesh(
        fistGeo,
        c.id === 'temple_guardian' ? metalMat : this.skinMat
      );
      fist.position.set(0, -0.35, -0.02);
      elbow.add(lower, fist);
      shoulder.add(elbow);
      return { shoulder, elbow };
    };

    const lArm = buildArm(-1);
    this.leftArm = lArm.shoulder;
    this.leftElbow = lArm.elbow;
    const rArm = buildArm(1);
    this.rightArm = rArm.shoulder;
    this.rightElbow = rArm.elbow;
    this.spinePivot.add(this.leftArm, this.rightArm);

    // Articulated Legs (Hip -> Knee -> Boot/Foot sitting flush at y = 0)
    const thighGeo = this._track(new THREE.CylinderGeometry(0.095, 0.074, 0.44, 8));
    const shinGeo = this._track(new THREE.CylinderGeometry(0.07, 0.054, 0.42, 8));
    const footGeo = this._track(new THREE.BoxGeometry(0.13, 0.08, 0.25));

    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.125, 0, 0);
      const thigh = new THREE.Mesh(thighGeo, this.clothMat);
      thigh.position.y = -0.22;
      thigh.castShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.44, 0);
      const shin = new THREE.Mesh(shinGeo, this.skinMat);
      shin.position.y = -0.21;
      shin.castShadow = true;
      const foot = new THREE.Mesh(footGeo, this.clothMat);
      foot.position.set(0, -0.46, -0.04);
      knee.add(shin, foot);
      hip.add(knee);
      return { hip, knee };
    };

    const lLeg = buildLeg(-1);
    this.leftLeg = lLeg.hip;
    this.leftKnee = lLeg.knee;
    const rLeg = buildLeg(1);
    this.rightLeg = rLeg.hip;
    this.rightKnee = rLeg.knee;
    this.pelvisPivot.add(this.leftLeg, this.rightLeg);
  }

  reset(x = 0, z = -3.8) {
    this.hp = this.maxHp;
    this.state = 'idle';
    this.stateTimer = 0;
    this.hasHitCurrentAttack = false;
    this.aiDecisionTimer = 0.45;
    this.counterPending = false;
    this.velX = 0;
    this.velZ = 0;
    this.group.position.set(x, 0, z);
    this.facingYaw = Math.PI; // Faces +Z toward player initially
    this.group.rotation.y = this.facingYaw;
    this.rig.rotation.set(0, 0, 0);
    this.pelvisPivot.position.set(0, 0.94, 0);
    this.spinePivot.rotation.set(0, 0, 0);
    this.headGroup.rotation.set(0, 0, 0);
    this.leftArm.rotation.set(0, 0, 0);
    this.rightArm.rotation.set(0, 0, 0);
    this.leftElbow.rotation.set(0, 0, 0);
    this.rightElbow.rotation.set(0, 0, 0);
    this.leftLeg.rotation.set(0, 0, 0);
    this.rightLeg.rotation.set(0, 0, 0);
    this.leftKnee.rotation.set(0, 0, 0);
    this.rightKnee.rotation.set(0, 0, 0);
    this.telegraphLight.intensity = 0;
  }

  startAttack(type = 'light') {
    this.attackType = ATTACK_SPECS[type] ? type : 'light';
    const spec = ATTACK_SPECS[this.attackType];
    const hpRatio = this.hp / this.maxHp;
    // Lower HP increases aggression slightly by trimming windup marginally (still telegraphed fairly)
    const aggroScale = hpRatio < 0.5 ? 0.88 : 1.0;
    this.state = 'windup';
    this.stateTimer = spec.windup * aggroScale;
    this.hasHitCurrentAttack = false;
  }

  /**
   * Lets intelligent AI block or dodge incoming player telegraphs occasionally.
   */
  reactToPlayerAttack(isHeavy) {
    if (this.hp <= 0) return;
    if (
      this.state !== 'idle' &&
      this.state !== 'approach' &&
      this.state !== 'strafe'
    ) {
      return;
    }
    const r = Math.random();
    if (r < this.cfg.dodgeChance) {
      this.state = 'dodge';
      this.stateTimer = 0.34;
      const rightX = Math.cos(this.facingYaw);
      const rightZ = -Math.sin(this.facingYaw);
      const dir = Math.random() < 0.5 ? -1 : 1;
      this.dodgeX = rightX * dir * 7.2;
      this.dodgeZ = rightZ * dir * 7.2;
      this.counterPending = true;
    } else if (!isHeavy && r < this.cfg.dodgeChance + this.cfg.blockChance) {
      this.state = 'block';
      this.stateTimer = 0.45;
      this.counterPending = Math.random() < 0.65;
    }
  }

  takeDamage({ damage = 12, heavy = false, attackerPos, forceBreakGuard = false }) {
    if (this.hp <= 0 || this.state === 'ko') return 'ko';
    if (this.state === 'dodge') return 'dodged';

    const dx = this.group.position.x - attackerPos.x;
    const dz = this.group.position.z - attackerPos.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len;
    const nz = dz / len;

    if (this.state === 'block' && !forceBreakGuard && !heavy) {
      const chip = Math.max(2, Math.round(damage * 0.22));
      this.hp = Math.max(0, this.hp - chip);
      this.velX += nx * 2.2;
      this.velZ += nz * 2.2;
      if (this.hp <= 0) {
        this._enterKO(nx, nz);
        return 'ko';
      }
      if (this.counterPending) {
        this.counterPending = false;
        this.startAttack('light');
      }
      return 'blocked';
    }

    this.hp = Math.max(0, this.hp - damage);
    const push = heavy ? 6.8 : 3.4;
    this.velX += nx * push;
    this.velZ += nz * push;

    if (this.hp <= 0) {
      this._enterKO(nx, nz);
      return 'ko';
    }

    if (heavy || forceBreakGuard) {
      this.state = 'stagger';
      this.stateTimer = 0.48;
      return 'stagger';
    }

    // Light attacks flinch non-hyper-armoring animations
    if (this.state !== 'attack' || Math.random() < 0.5) {
      this.state = 'hit';
      this.stateTimer = 0.22;
    }
    return 'hit';
  }

  _enterKO(nx, nz) {
    this.state = 'ko';
    this.stateTimer = 0;
    this.velX = nx * 5.0;
    this.velZ = nz * 5.0;
    this.telegraphLight.intensity = 0;
  }

  /**
   * Advances AI, movement, knockback physics, and hit-window output.
   * Returns active attack hit info once per swing during active window, or null.
   */
  update(dt, playerPos, arenaRadius = 8.0, canFight = true, callbacks = {}) {
    this.animTime += dt;

    // Knockback friction & circular arena clamping
    const damp = Math.exp(-8.5 * dt);
    this.group.position.x += this.velX * dt;
    this.group.position.z += this.velZ * dt;
    this.velX *= damp;
    this.velZ *= damp;

    const r = Math.hypot(this.group.position.x, this.group.position.z);
    if (r > arenaRadius) {
      const s = arenaRadius / r;
      this.group.position.x *= s;
      this.group.position.z *= s;
    }

    const toPlayerX = playerPos.x - this.group.position.x;
    const toPlayerZ = playerPos.z - this.group.position.z;
    const dist = Math.hypot(toPlayerX, toPlayerZ);

    // Local space forward is -Z -> yaw facing player is atan2(-dx, -dz)
    if (this.state !== 'ko' && this.state !== 'stagger') {
      const desiredYaw = Math.atan2(-toPlayerX, -toPlayerZ);
      let diff = desiredYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * Math.min(1, dt * 10);
      this.group.rotation.y = this.facingYaw;
    }

    let hitEvent = null;

    if (this.state === 'ko') {
      this._animateKO(dt);
      return null;
    }
    if (this.state === 'victory') {
      this._animateVictory(dt);
      return null;
    }
    if (!canFight) {
      this._animateIdleOrStrafe(dt, false);
      return null;
    }

    const hpRatio = this.hp / this.maxHp;
    const enraged = hpRatio < 0.5;
    const moveSpd = this.cfg.walkSpeed * (enraged ? 1.18 : 1.0);

    // AI State Progression
    switch (this.state) {
      case 'idle':
      case 'approach':
      case 'strafe': {
        this.aiDecisionTimer -= dt * (enraged ? 1.35 : 1.0);
        if (dist > 2.3) {
          this.state = 'approach';
          const dirX = toPlayerX / (dist || 1);
          const dirZ = toPlayerZ / (dist || 1);
          this.group.position.x += dirX * moveSpd * dt;
          this.group.position.z += dirZ * moveSpd * dt;
          this.stridePhase += dt * moveSpd * 2.1;
        } else {
          this.state = 'strafe';
          const tangentX = -toPlayerZ / (dist || 1);
          const tangentZ = toPlayerX / (dist || 1);
          this.group.position.x += tangentX * this.strafeSign * moveSpd * 0.6 * dt;
          this.group.position.z += tangentZ * this.strafeSign * moveSpd * 0.6 * dt;
          this.stridePhase += dt * moveSpd * 1.4;
        }

        if (this.aiDecisionTimer <= 0) {
          this.aiDecisionTimer = enraged ? 0.35 + Math.random() * 0.35 : 0.55 + Math.random() * 0.5;
          this.strafeSign = Math.random() < 0.5 ? -1 : 1;

          if (dist <= 2.3) {
            const roll = Math.random();
            this.startAttack(roll < 0.58 ? 'light' : 'heavy');
            if (callbacks.onGrowl) callbacks.onGrowl(this.cfg.growlFreq);
          } else if (dist <= 4.8 && Math.random() < (enraged ? 0.68 : 0.45)) {
            this.startAttack('rush');
            if (callbacks.onGrowl) callbacks.onGrowl(this.cfg.growlFreq * 1.15);
          }
        }
        break;
      }

      case 'dodge': {
        this.stateTimer -= dt;
        this.group.position.x += this.dodgeX * dt;
        this.group.position.z += this.dodgeZ * dt;
        if (this.stateTimer <= 0) {
          if (this.counterPending && dist < 3.0) {
            this.counterPending = false;
            this.startAttack('light');
          } else {
            this.state = 'approach';
          }
        }
        break;
      }

      case 'block': {
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = 'strafe';
          this.counterPending = false;
        }
        break;
      }

      case 'windup': {
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          const spec = ATTACK_SPECS[this.attackType];
          this.state = 'attack';
          this.stateTimer = spec.active;
          if (this.attackType === 'rush' && dist > 1.2) {
            const nx = toPlayerX / (dist || 1);
            const nz = toPlayerZ / (dist || 1);
            this.velX += nx * 7.2;
            this.velZ += nz * 7.2;
          }
        }
        break;
      }

      case 'attack': {
        this.stateTimer -= dt;
        const spec = ATTACK_SPECS[this.attackType];
        if (!this.hasHitCurrentAttack && dist <= spec.reach) {
          this.hasHitCurrentAttack = true;
          const dmg =
            this.attackType === 'heavy'
              ? this.cfg.heavyDmg
              : this.attackType === 'rush'
              ? this.cfg.rushDmg
              : this.cfg.lightDmg;
          hitEvent = {
            attackType: this.attackType,
            damage: Math.round(dmg * (enraged ? 1.15 : 1.0)),
            heavy: this.attackType !== 'light',
            push: spec.push,
            attackerPos: this.group.position,
          };
        }
        if (this.stateTimer <= 0) {
          this.state = 'recover';
          this.stateTimer = spec.recover * (enraged ? 0.78 : 1.0);
        }
        break;
      }

      case 'recover':
      case 'hit':
      case 'stagger': {
        this.stateTimer -= dt;
        if (this.stateTimer <= 0) {
          this.state = 'approach';
          this.aiDecisionTimer = enraged ? 0.2 : 0.35;
        }
        break;
      }
    }

    this._updateAnimations(dt);
    return hitEvent;
  }

  _updateAnimations(dt) {
    const blend = 1 - Math.exp(-16 * dt);
    this.telegraphLight.intensity =
      this.state === 'windup' ? 1.4 + Math.sin(this.animTime * 28) * 0.5 : 0;

    if (this.state === 'windup') {
      const pull = this.attackType === 'heavy' ? -1.45 : -0.95;
      this.spinePivot.rotation.x = THREE.MathUtils.lerp(this.spinePivot.rotation.x, 0.24, blend);
      this.spinePivot.rotation.y = THREE.MathUtils.lerp(this.spinePivot.rotation.y, -0.55, blend);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, pull, blend);
      this.rightElbow.rotation.x = THREE.MathUtils.lerp(this.rightElbow.rotation.x, 1.15, blend);
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 0.7, blend);
      this.jaw.position.y = 0.055;
      return;
    }

    if (this.state === 'attack') {
      this.spinePivot.rotation.x = THREE.MathUtils.lerp(this.spinePivot.rotation.x, -0.35, blend);
      this.spinePivot.rotation.y = THREE.MathUtils.lerp(this.spinePivot.rotation.y, 0.65, blend);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 1.55, blend);
      this.rightElbow.rotation.x = THREE.MathUtils.lerp(this.rightElbow.rotation.x, 0.15, blend);
      return;
    }

    if (this.state === 'block') {
      this.spinePivot.rotation.x = THREE.MathUtils.lerp(this.spinePivot.rotation.x, -0.22, blend);
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 1.2, blend);
      this.leftElbow.rotation.x = THREE.MathUtils.lerp(this.leftElbow.rotation.x, 1.4, blend);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 1.1, blend);
      this.rightElbow.rotation.x = THREE.MathUtils.lerp(this.rightElbow.rotation.x, 1.35, blend);
      return;
    }

    if (this.state === 'hit' || this.state === 'stagger') {
      const recoil = this.state === 'stagger' ? 0.45 : 0.25;
      this.spinePivot.rotation.x = THREE.MathUtils.lerp(this.spinePivot.rotation.x, recoil, blend);
      this.spinePivot.rotation.z = THREE.MathUtils.lerp(
        this.spinePivot.rotation.z,
        Math.sin(this.animTime * 26) * 0.18,
        blend
      );
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, -0.5, blend);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -0.45, blend);
      return;
    }

    this._animateIdleOrStrafe(dt, this.state === 'approach' || this.state === 'strafe');
  }

  _animateIdleOrStrafe(dt, moving) {
    const blend = 1 - Math.exp(-12 * dt);
    const s = moving ? Math.sin(this.stridePhase) * 0.55 : Math.sin(this.animTime * 2.2) * 0.05;
    this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, s, blend);
    this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -s, blend);
    this.leftKnee.rotation.x = THREE.MathUtils.lerp(
      this.leftKnee.rotation.x,
      moving ? -Math.max(0.08, Math.sin(this.stridePhase + 0.7) * 0.65) : -0.08,
      blend
    );
    this.rightKnee.rotation.x = THREE.MathUtils.lerp(
      this.rightKnee.rotation.x,
      moving ? -Math.max(0.08, Math.sin(this.stridePhase + Math.PI + 0.7) * 0.65) : -0.08,
      blend
    );

    this.spinePivot.rotation.x = THREE.MathUtils.lerp(this.spinePivot.rotation.x, -0.14, blend);
    this.spinePivot.rotation.y = THREE.MathUtils.lerp(this.spinePivot.rotation.y, -s * 0.18, blend);
    this.spinePivot.rotation.z = THREE.MathUtils.lerp(this.spinePivot.rotation.z, 0, blend);
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 0.55 - s * 0.4, blend);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0.65 + s * 0.4, blend);
    this.leftElbow.rotation.x = THREE.MathUtils.lerp(this.leftElbow.rotation.x, 0.78, blend);
    this.rightElbow.rotation.x = THREE.MathUtils.lerp(this.rightElbow.rotation.x, 0.85, blend);
    this.jaw.position.y = 0.07 + Math.sin(this.animTime * 4) * 0.008;
    this.headGroup.rotation.z = Math.sin(this.animTime * 3.1) * 0.08;
  }

  _animateKO(dt) {
    this.stateTimer += dt;
    const p = Math.min(1, this.stateTimer / 0.55);
    const blend = 1 - Math.exp(-12 * dt);
    this.pelvisPivot.position.y = THREE.MathUtils.lerp(0.94, 0.2, p);
    this.rig.rotation.x = THREE.MathUtils.lerp(this.rig.rotation.x, 1.35 * p, blend);
    this.leftKnee.rotation.x = THREE.MathUtils.lerp(this.leftKnee.rotation.x, -0.9, blend);
    this.rightKnee.rotation.x = THREE.MathUtils.lerp(this.rightKnee.rotation.x, -0.75, blend);
  }

  _animateVictory(dt) {
    const blend = 1 - Math.exp(-8 * dt);
    this.spinePivot.rotation.x = THREE.MathUtils.lerp(this.spinePivot.rotation.x, 0.12, blend);
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 1.35, blend);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 1.4, blend);
    this.jaw.position.y = 0.048;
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
