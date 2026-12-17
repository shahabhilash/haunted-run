import * as THREE from 'three';
import { CONFIG } from './config.js';

/**
 * Playable procedural 3D character ("The Lantern Runner").
 * Built entirely from original Three.js geometry and materials.
 */
export class Player {
  constructor() {
    this.group = new THREE.Group();
    this.rig = new THREE.Group();
    this.group.add(this.rig);

    this.laneIndex = CONFIG.DEFAULT_LANE_INDEX;
    this.targetX = CONFIG.LANES[this.laneIndex];
    this.animTime = 0;

    // Vertical & state physics
    this.velocityY = 0;
    this.isGrounded = true;
    this.isJumping = false;
    this.isSliding = false;
    this.fastFalling = false;
    this.slideTimer = 0;
    this.jumpBufferTimer = 0;
    this.slideBufferTimer = 0;
    this.landingTimer = 0;
    this.stumbleTimer = 0;
    this.shootTimer = 0;
    this.justLanded = false;
    this.lastLandWasFast = false;
    this.distanceRun = 0;

    // Reusable collision box to avoid per-frame allocations
    this.collisionBox = new THREE.Box3();
    this._minVec = new THREE.Vector3();
    this._maxVec = new THREE.Vector3();

    this.disposables = [];
    this._buildCharacter();
    this.reset();
  }

  _track(resource) {
    this.disposables.push(resource);
    return resource;
  }

  _buildCharacter() {
    const coatMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x222838,
        roughness: 0.85,
        metalness: 0.08,
      })
    );
    const scarfMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x6b1d24,
        roughness: 0.8,
      })
    );
    const pantsMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x161820,
        roughness: 0.9,
      })
    );
    const bootMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x101014,
        roughness: 0.75,
      })
    );
    const skinMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xc2b6aa,
        roughness: 0.7,
      })
    );
    const ironMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x191c22,
        roughness: 0.5,
        metalness: 0.6,
      })
    );
    const flameMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xffd089,
        emissive: CONFIG.COLORS.LANTERN_WARM,
        emissiveIntensity: 2.8,
        roughness: 0.2,
      })
    );

    // Torso & hooded cloak
    const torsoGeo = this._track(new THREE.BoxGeometry(0.56, 0.74, 0.32));
    this.torso = new THREE.Mesh(torsoGeo, coatMat);
    this.torso.position.y = 1.18;
    this.torso.castShadow = true;
    this.torso.receiveShadow = true;
    this.rig.add(this.torso);

    // Flowing lower coat hem
    const hemGeo = this._track(new THREE.CylinderGeometry(0.28, 0.38, 0.42, 8));
    this.coatHem = new THREE.Mesh(hemGeo, coatMat);
    this.coatHem.position.y = 0.78;
    this.coatHem.castShadow = true;
    this.rig.add(this.coatHem);

    // Crimson scarf collar
    const scarfGeo = this._track(new THREE.TorusGeometry(0.22, 0.065, 8, 14));
    const scarf = new THREE.Mesh(scarfGeo, scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.56;
    scarf.castShadow = true;
    this.rig.add(scarf);

    // Trailing scarf tail
    const tailGeo = this._track(new THREE.BoxGeometry(0.14, 0.42, 0.06));
    this.scarfTail = new THREE.Mesh(tailGeo, scarfMat);
    this.scarfTail.position.set(0.08, 1.38, 0.2);
    this.scarfTail.rotation.x = 0.3;
    this.rig.add(this.scarfTail);

    // Head + hood
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.76, 0);

    const headGeo = this._track(new THREE.SphereGeometry(0.19, 14, 14));
    const head = new THREE.Mesh(headGeo, skinMat);
    head.castShadow = true;
    this.headGroup.add(head);

    const hoodGeo = this._track(new THREE.SphereGeometry(0.225, 14, 14, 0, Math.PI * 2, 0, Math.PI * 0.65));
    const hood = new THREE.Mesh(hoodGeo, coatMat);
    hood.rotation.x = -0.35;
    hood.position.set(0, 0.03, 0.02);
    this.headGroup.add(hood);

    this.rig.add(this.headGroup);

    // Left Arm
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.37, 1.48, 0);
    const armGeo = this._track(new THREE.BoxGeometry(0.16, 0.58, 0.16));
    const leftArmMesh = new THREE.Mesh(armGeo, coatMat);
    leftArmMesh.position.y = -0.25;
    leftArmMesh.castShadow = true;
    this.leftArm.add(leftArmMesh);
    this.rig.add(this.leftArm);

    // Right Arm (holding lantern)
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.37, 1.48, 0);
    const rightArmMesh = new THREE.Mesh(armGeo, coatMat);
    rightArmMesh.position.y = -0.25;
    rightArmMesh.castShadow = true;
    this.rightArm.add(rightArmMesh);

    // Handheld Lantern
    this.lanternGroup = new THREE.Group();
    this.lanternGroup.position.set(0, -0.58, -0.14);

    const capGeo = this._track(new THREE.ConeGeometry(0.11, 0.08, 6));
    const lanternCap = new THREE.Mesh(capGeo, ironMat);
    lanternCap.position.y = 0.09;
    this.lanternGroup.add(lanternCap);

    const coreGeo = this._track(new THREE.CylinderGeometry(0.075, 0.065, 0.14, 6));
    this.lanternCore = new THREE.Mesh(coreGeo, flameMat);
    this.lanternGroup.add(this.lanternCore);

    const baseGeo = this._track(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 6));
    const lanternBase = new THREE.Mesh(baseGeo, ironMat);
    lanternBase.position.y = -0.09;
    this.lanternGroup.add(lanternBase);

    this.lanternLight = new THREE.PointLight(
      CONFIG.COLORS.LANTERN_WARM,
      3.4,
      11,
      1.6
    );
    this.lanternLight.position.set(0, 0, -0.1);
    this.lanternGroup.add(this.lanternLight);

    this.rightArm.add(this.lanternGroup);
    this.rig.add(this.rightArm);

    // Legs (pivoted at hips)
    const legGeo = this._track(new THREE.BoxGeometry(0.2, 0.62, 0.2));
    const bootGeo = this._track(new THREE.BoxGeometry(0.22, 0.2, 0.3));

    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.15, 0.78, 0);
    const leftLegMesh = new THREE.Mesh(legGeo, pantsMat);
    leftLegMesh.position.y = -0.32;
    leftLegMesh.castShadow = true;
    const leftBoot = new THREE.Mesh(bootGeo, bootMat);
    leftBoot.position.set(0, -0.68, -0.04);
    this.leftLeg.add(leftLegMesh, leftBoot);
    this.rig.add(this.leftLeg);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.15, 0.78, 0);
    const rightLegMesh = new THREE.Mesh(legGeo, pantsMat);
    rightLegMesh.position.y = -0.32;
    rightLegMesh.castShadow = true;
    const rightBoot = new THREE.Mesh(bootGeo, bootMat);
    rightBoot.position.set(0, -0.68, -0.04);
    this.rightLeg.add(rightLegMesh, rightBoot);
    this.rig.add(this.rightLeg);

    // Shield Protection Aura (visible only when Shield power-up is active)
    const shieldGeo = this._track(new THREE.SphereGeometry(1.18, 16, 14));
    this.shieldMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x6ce8ff,
        transparent: true,
        opacity: 0.2,
        wireframe: true,
      })
    );
    this.shieldAura = new THREE.Mesh(shieldGeo, this.shieldMat);
    this.shieldAura.position.y = 1.08;
    this.shieldAura.visible = false;
    this.group.add(this.shieldAura);

    this.hasShieldVisual = false;
    this.hasBoostVisual = false;
  }

  /**
   * Updates active power-up visuals (Shield ward and Speed Boost flare).
   */
  setPowerUpVisuals({ hasShield, hasBoost }) {
    this.hasShieldVisual = hasShield;
    this.hasBoostVisual = hasBoost;
    this.shieldAura.visible = hasShield;
  }

  moveLeft() {
    if (this.laneIndex > 0) {
      this.laneIndex -= 1;
      this.targetX = CONFIG.LANES[this.laneIndex];
      return true;
    }
    return false;
  }

  moveRight() {
    if (this.laneIndex < CONFIG.LANES.length - 1) {
      this.laneIndex += 1;
      this.targetX = CONFIG.LANES[this.laneIndex];
      return true;
    }
    return false;
  }

  jump() {
    if (this.isGrounded) {
      this._startJump();
    } else {
      // Buffer jump right before landing for responsive timing
      this.jumpBufferTimer = CONFIG.JUMP_BUFFER_TIME;
    }
  }

  slide() {
    if (this.isGrounded) {
      this._startSlide();
    } else {
      // Fast-fall immediately when pressing/swiping down mid-air and slide on landing
      this.fastFalling = true;
      this.velocityY = Math.min(this.velocityY, -2.5);
      this.slideBufferTimer = CONFIG.SLIDE_BUFFER_TIME;
    }
  }

  triggerStumble() {
    this.stumbleTimer = 0.35;
  }

  triggerShoot() {
    this.shootTimer = 0.22;
  }

  _startJump() {
    this.isGrounded = false;
    this.isJumping = true;
    this.isSliding = false;
    this.slideTimer = 0;
    this.fastFalling = false;
    this.jumpBufferTimer = 0;
    this.slideBufferTimer = 0;
    this.velocityY = CONFIG.JUMP_VELOCITY;
  }

  _startSlide() {
    this.isSliding = true;
    this.slideTimer = CONFIG.SLIDE_DURATION;
    this.slideBufferTimer = 0;
  }

  _enforceBoundaries() {
    this.group.position.x = THREE.MathUtils.clamp(
      this.group.position.x,
      CONFIG.PLAYER_BOUNDS.MIN_X,
      CONFIG.PLAYER_BOUNDS.MAX_X
    );
    if (this.group.position.y < CONFIG.PLAYER_BOUNDS.GROUND_Y) {
      this.group.position.y = CONFIG.PLAYER_BOUNDS.GROUND_Y;
    }
  }

  /**
   * Returns an axis-aligned bounding box reflecting stand vs. slide posture.
   * @returns {THREE.Box3}
   */
  getCollisionBounds() {
    const height = this.isSliding
      ? CONFIG.PLAYER_BOUNDS.SLIDE_HEIGHT
      : CONFIG.PLAYER_BOUNDS.STAND_HEIGHT;
    const halfW = CONFIG.PLAYER_BOUNDS.WIDTH * 0.5;
    const halfD = CONFIG.PLAYER_BOUNDS.DEPTH * 0.5;
    const pos = this.group.position;

    this._minVec.set(pos.x - halfW, pos.y, pos.z - halfD);
    this._maxVec.set(pos.x + halfW, pos.y + height, pos.z + halfD);
    this.collisionBox.set(this._minVec, this._maxVec);
    return this.collisionBox;
  }

  reset() {
    this.laneIndex = CONFIG.DEFAULT_LANE_INDEX;
    this.targetX = CONFIG.LANES[this.laneIndex];
    this.group.position.set(this.targetX, CONFIG.PLAYER_BOUNDS.GROUND_Y, 0);
    this.rig.rotation.set(0, 0, 0);
    this.rig.position.set(0, 0, 0);
    this.rig.scale.set(1, 1, 1);

    this.velocityY = 0;
    this.isGrounded = true;
    this.isJumping = false;
    this.isSliding = false;
    this.fastFalling = false;
    this.slideTimer = 0;
    this.jumpBufferTimer = 0;
    this.slideBufferTimer = 0;
    this.landingTimer = 0;
    this.stumbleTimer = 0;
    this.shootTimer = 0;
    this.justLanded = false;
    this.lastLandWasFast = false;
    this.distanceRun = 0;
    this.animTime = 0;
  }

  /**
   * @param {number} dt
   * @param {boolean} isPlaying
   */
  update(dt, isPlaying) {
    this.animTime += dt;
    this.justLanded = false;
    this.lastLandWasFast = false;

    // Smooth lateral lane transition with exact center snap (zero drift)
    const dx = this.targetX - this.group.position.x;
    if (Math.abs(dx) < 0.004) {
      this.group.position.x = this.targetX;
    } else {
      const laneStep = 1 - Math.exp(-CONFIG.LANE_SWITCH_SPEED * dt);
      this.group.position.x += dx * laneStep;
    }

    // Subtle banking lean into turns
    const targetBank = THREE.MathUtils.clamp(-dx * 0.12, -0.26, 0.26);
    this.rig.rotation.z = THREE.MathUtils.lerp(
      this.rig.rotation.z,
      targetBank,
      1 - Math.exp(-14 * dt)
    );

    // Subtle lantern warmth flicker (intensifies during Speed Boost)
    const baseLantern = this.hasBoostVisual ? 5.6 : 3.3;
    this.lanternLight.intensity =
      baseLantern + Math.sin(this.animTime * 9.5) * 0.35;
    this.lanternLight.color.setHex(
      this.hasBoostVisual ? 0xffd26b : CONFIG.COLORS.LANTERN_WARM
    );

    if (this.hasShieldVisual) {
      this.shieldAura.rotation.y += dt * 1.8;
      this.shieldAura.scale.setScalar(1 + Math.sin(this.animTime * 6) * 0.04);
    }

    if (isPlaying) {
      this.distanceRun += CONFIG.RUN_SPEED * dt;

      // Input buffer countdowns
      if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      if (this.slideBufferTimer > 0) this.slideBufferTimer = Math.max(0, this.slideBufferTimer - dt);
      if (this.landingTimer > 0) this.landingTimer = Math.max(0, this.landingTimer - dt);
      if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
      if (this.shootTimer > 0) this.shootTimer = Math.max(0, this.shootTimer - dt);

      // Vertical physics (gravity + landing)
      if (!this.isGrounded) {
        const gravity = this.fastFalling
          ? CONFIG.FAST_FALL_GRAVITY
          : CONFIG.GRAVITY;
        this.velocityY -= gravity * dt;
        this.group.position.y += this.velocityY * dt;

        if (this.group.position.y <= CONFIG.PLAYER_BOUNDS.GROUND_Y) {
          const wasFastFalling = this.fastFalling;
          this.group.position.y = CONFIG.PLAYER_BOUNDS.GROUND_Y;
          this.velocityY = 0;
          this.isGrounded = true;
          this.isJumping = false;
          this.fastFalling = false;
          this.landingTimer = 0.14;
          this.justLanded = true;
          this.lastLandWasFast = wasFastFalling;

          // Consume buffered actions immediately on landing
          if (this.jumpBufferTimer > 0) {
            this._startJump();
          } else if (wasFastFalling || this.slideBufferTimer > 0) {
            this._startSlide();
          }
        }
      }

      // Slide duration countdown
      if (this.isSliding) {
        this.slideTimer -= dt;
        if (this.slideTimer <= 0) {
          this.isSliding = false;
          this.slideTimer = 0;
        }
      }

      this._enforceBoundaries();
      this._updatePlayingAnimation(dt);
    } else {
      this._enforceBoundaries();
      this._updateIdleAnimation(dt);
    }
  }

  _updatePlayingAnimation(dt) {
    const blend = 1 - Math.exp(-16 * dt);
    const stride = this.animTime * 11.5;

    if (!this.isGrounded) {
      // Airborne jump pose
      const upward = this.velocityY > 0;
      const targetLeftLeg = upward ? 0.55 : 0.25;
      const targetRightLeg = upward ? -0.45 : -0.2;

      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, targetLeftLeg, blend);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, targetRightLeg, blend);
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, -0.75, blend);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0.85, blend);
      this.lanternGroup.rotation.x = THREE.MathUtils.lerp(this.lanternGroup.rotation.x, -0.65, blend);

      this.rig.position.y = THREE.MathUtils.lerp(this.rig.position.y, 0, blend);
      this.rig.rotation.x = THREE.MathUtils.lerp(this.rig.rotation.x, upward ? -0.1 : 0.08, blend);
      this.rig.scale.y = THREE.MathUtils.lerp(this.rig.scale.y, 1.04, blend);
      this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, upward ? 0.12 : -0.18, blend);
      this.scarfTail.rotation.x = THREE.MathUtils.lerp(this.scarfTail.rotation.x, 1.05, blend);
      return;
    }

    if (this.isSliding) {
      // Low slide pose (leaned back, legs extended forward, lantern held clear)
      this.rig.position.y = THREE.MathUtils.lerp(this.rig.position.y, -0.35, blend);
      this.rig.rotation.x = THREE.MathUtils.lerp(this.rig.rotation.x, 0.85, blend);
      this.rig.scale.y = THREE.MathUtils.lerp(this.rig.scale.y, 0.92, blend);

      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0.55, blend);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0.42, blend);
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, -0.5, blend);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0.15, blend);
      this.lanternGroup.rotation.x = THREE.MathUtils.lerp(this.lanternGroup.rotation.x, -0.9, blend);
      this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, -0.35, blend);
      this.scarfTail.rotation.x = THREE.MathUtils.lerp(this.scarfTail.rotation.x, 0.35, blend);
      return;
    }

    // Standard running stride with subtle landing compression
    const legSwing = Math.sin(stride) * 0.72;
    this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, legSwing, blend);
    this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -legSwing, blend);

    const targetLeftArm =
      this.shootTimer > 0 ? 1.45 : -legSwing * 0.85;
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, targetLeftArm, blend);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(
      this.rightArm.rotation.x,
      0.65 + Math.sin(stride) * 0.16,
      blend
    );
    this.lanternGroup.rotation.x = THREE.MathUtils.lerp(
      this.lanternGroup.rotation.x,
      -0.5 + Math.cos(stride) * 0.12,
      blend
    );

    const squash = this.landingTimer > 0 ? 0.88 : 1.0;
    const bounce = this.landingTimer > 0 ? -0.06 : Math.abs(Math.sin(stride)) * 0.11;
    const stumbleTilt = this.stumbleTimer > 0 ? Math.sin(this.stumbleTimer * 28) * 0.24 : 0;

    this.rig.position.y = THREE.MathUtils.lerp(this.rig.position.y, bounce, blend);
    this.rig.rotation.x = THREE.MathUtils.lerp(this.rig.rotation.x, -0.14 + stumbleTilt, blend);
    this.rig.scale.y = THREE.MathUtils.lerp(this.rig.scale.y, squash, blend);
    this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, 0.08, blend);
    this.headGroup.rotation.y = Math.sin(stride * 0.5) * 0.06;
    this.scarfTail.rotation.x = 0.75 + Math.sin(stride * 1.3) * 0.22;
  }

  _updateIdleAnimation(dt) {
    const blend = 1 - Math.exp(-10 * dt);
    const breath = this.animTime * 2.1;

    this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0.06, blend);
    this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -0.06, blend);

    this.leftArm.rotation.x = Math.sin(breath) * 0.04;
    this.rightArm.rotation.x = 0.42 + Math.cos(breath) * 0.05;
    this.lanternGroup.rotation.x = -0.35 + Math.sin(breath) * 0.05;

    this.rig.position.y = Math.sin(breath) * 0.025;
    this.rig.rotation.x = THREE.MathUtils.lerp(this.rig.rotation.x, 0, blend);
    this.rig.scale.y = THREE.MathUtils.lerp(this.rig.scale.y, 1, blend);
    this.headGroup.rotation.y = Math.sin(this.animTime * 0.9) * 0.16;
    this.headGroup.rotation.x = Math.sin(breath) * 0.04;
    this.scarfTail.rotation.x = 0.25 + Math.sin(breath * 1.4) * 0.06;
  }

  dispose() {
    for (const item of this.disposables) {
      if (item && typeof item.dispose === 'function') {
        item.dispose();
      }
    }
  }
}
