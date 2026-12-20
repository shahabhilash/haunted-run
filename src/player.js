import * as THREE from 'three';
import { CONFIG } from './config.js';

function createHumanSkinTexture() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#cfab91';
  ctx.fillRect(0, 0, size, size);

  // Subtle natural skin warmth & light survival grime smudges
  if (typeof ctx.arc === 'function' && typeof ctx.beginPath === 'function') {
    for (let i = 0; i < 240; i++) {
      const dark = Math.random() > 0.6;
      ctx.fillStyle = dark
        ? 'rgba(110, 82, 66, 0.09)'
        : 'rgba(232, 196, 174, 0.1)';
      ctx.beginPath();
      ctx.arc(Math.random() * size, Math.random() * size, 2 + Math.random() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWornFabricTexture(baseHex = '#23262b', accentHex = 'rgba(72, 66, 56, 0.25)') {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.03)';
    ctx.fillRect(0, y, size, 1);
  }
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = accentHex;
    ctx.fillRect(Math.random() * size, Math.random() * size, 3 + Math.random() * 9, 2 + Math.random() * 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Playable Realistic Adult Human Protagonist (~1.78m proportions).
 * Articulated hierarchical skeletal rig: pelvis, spine, chest, neck/head with facial features & hair,
 * jacket, backpack, articulated shoulders/elbows/hands/fingers, hips/knees/ankles/boots.
 * Zero external assets or persistent storage.
 */
export class Player {
  constructor() {
    this.group = new THREE.Group();
    this.rig = new THREE.Group();
    this.group.add(this.rig);

    this.laneIndex = CONFIG.DEFAULT_LANE_INDEX;
    this.targetX = CONFIG.LANES[this.laneIndex];
    this.animTime = 0;
    this.stridePhase = 0;

    // Vertical & state physics
    this.velocityY = 0;
    this.isGrounded = true;
    this.isJumping = false;
    this.isSliding = false;
    this.fastFalling = false;
    this.isFalling = false;
    this.slideTimer = 0;
    this.jumpBufferTimer = 0;
    this.slideBufferTimer = 0;
    this.landingTimer = 0;
    this.stumbleTimer = 0;
    this.shootTimer = 0;
    this.punchTimer = 0;
    this.kickTimer = 0;
    this.blockTimer = 0;
    this.dodgeTimer = 0;
    this.dodgeDir = 0;
    this.combatStanceTimer = 0;
    this.fallTimer = 0;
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
    if (resource) this.disposables.push(resource);
    return resource;
  }

  _buildCharacter() {
    const skinTex = this._track(createHumanSkinTexture());
    const jacketTex = this._track(createWornFabricTexture('#23262c', 'rgba(84, 72, 58, 0.24)'));
    const pantsTex = this._track(createWornFabricTexture('#191b20', 'rgba(66, 58, 48, 0.22)'));
    const packTex = this._track(createWornFabricTexture('#353228', 'rgba(92, 82, 64, 0.28)'));

    const jacketMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x2b2f36,
        map: jacketTex,
        roughness: 0.84,
        metalness: 0.05,
      })
    );
    const shirtMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x562326,
        roughness: 0.88,
      })
    );
    const pantsMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x22242a,
        map: pantsTex,
        roughness: 0.9,
      })
    );
    const bootMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x181512,
        roughness: 0.78,
      })
    );
    const soleMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x0c0b0a,
        roughness: 0.92,
      })
    );
    const packMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x3b382d,
        map: packTex,
        roughness: 0.9,
      })
    );
    const strapMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x1d1915,
        roughness: 0.85,
      })
    );
    const skinMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xd4b096,
        map: skinTex,
        roughness: 0.68,
        metalness: 0.02,
      })
    );
    const hairMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x1c1511,
        roughness: 0.88,
      })
    );
    const scleraMat = this._track(
      new THREE.MeshBasicMaterial({ color: 0xe8e2d8 })
    );
    const irisMat = this._track(
      new THREE.MeshBasicMaterial({ color: 0x4b3322 })
    );
    const pupilMat = this._track(
      new THREE.MeshBasicMaterial({ color: 0x0f0e0e })
    );
    const ironMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x212327,
        roughness: 0.48,
        metalness: 0.65,
      })
    );
    const brassMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x9c7b46,
        roughness: 0.35,
        metalness: 0.78,
      })
    );
    const flameMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xffd58f,
        emissive: CONFIG.COLORS.LANTERN_WARM,
        emissiveIntensity: 2.6,
        roughness: 0.2,
      })
    );

    // Skeletal root: Pelvis at realistic hip height y = 0.92m
    this.pelvisPivot = new THREE.Group();
    this.pelvisPivot.position.set(0, 0.92, 0);
    this.rig.add(this.pelvisPivot);

    const pelvisMesh = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.155, 0.165, 0.18, 10)),
      pantsMat
    );
    pelvisMesh.scale.set(1.12, 1, 0.74);
    pelvisMesh.castShadow = true;
    this.pelvisPivot.add(pelvisMesh);

    // Belt with metallic buckle
    const belt = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.162, 0.164, 0.05, 10)),
      strapMat
    );
    belt.scale.set(1.14, 1, 0.76);
    belt.position.y = 0.07;
    this.pelvisPivot.add(belt);

    // Spine / Upper Body Pivot
    this.spinePivot = new THREE.Group();
    this.spinePivot.position.set(0, 0.06, 0);
    this.pelvisPivot.add(this.spinePivot);

    // Tapered athletic torso in dark survival jacket
    const lowerChest = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.185, 0.155, 0.28, 10)),
      jacketMat
    );
    lowerChest.position.y = 0.14;
    lowerChest.scale.set(1.14, 1, 0.72);
    lowerChest.castShadow = true;
    this.spinePivot.add(lowerChest);

    const upperChest = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.205, 0.182, 0.28, 10)),
      jacketMat
    );
    upperChest.position.y = 0.38;
    upperChest.scale.set(1.22, 1, 0.74);
    upperChest.castShadow = true;
    this.spinePivot.add(upperChest);

    // Jacket collar & inner survival scarf
    const collar = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(0.115, 0.036, 7, 14)),
      shirtMat
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.53, 0);
    this.spinePivot.add(collar);

    // Short scarf tail at nape
    const tailGeo = this._track(new THREE.BoxGeometry(0.08, 0.22, 0.035));
    this.scarfTail = new THREE.Mesh(tailGeo, shirtMat);
    this.scarfTail.position.set(0.05, 0.44, 0.12);
    this.scarfTail.rotation.x = 0.25;
    this.spinePivot.add(this.scarfTail);

    // Front jacket zipper / seam detail
    const seam = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.025, 0.48, 0.015)),
      strapMat
    );
    seam.position.set(0, 0.28, -0.142);
    this.spinePivot.add(seam);

    // Small Practical Survival Backpack (worn neatly on back +Z, visible to 3rd-person camera)
    this.backpackGroup = new THREE.Group();
    this.backpackGroup.position.set(0, 0.3, 0.185);
    const packBody = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.28, 0.36, 0.15)),
      packMat
    );
    packBody.castShadow = true;
    const packFlap = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.29, 0.11, 0.165)),
      packMat
    );
    packFlap.position.y = 0.14;
    const bedroll = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.05, 0.05, 0.27, 8)),
      strapMat
    );
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, -0.2, 0.01);
    this.backpackGroup.add(packBody, packFlap, bedroll);

    for (const s of [-1, 1]) {
      const strap = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(0.042, 0.4, 0.28)),
        strapMat
      );
      strap.position.set(s * 0.1, 0.03, -0.16);
      this.backpackGroup.add(strap);

      const buckle = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(0.032, 0.045, 0.02)),
        brassMat
      );
      buckle.position.set(s * 0.075, 0.08, 0.085);
      this.backpackGroup.add(buckle);
    }
    this.spinePivot.add(this.backpackGroup);

    // Neck & Sculpted Realistic Human Head
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.56, 0);

    const neck = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.056, 0.066, 0.12, 8)),
      skinMat
    );
    neck.position.y = 0.03;
    this.headGroup.add(neck);

    // Adult skull + subtle jaw taper (~0.23m vertical head)
    const cranium = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.115, 16, 14)),
      skinMat
    );
    cranium.position.y = 0.17;
    cranium.scale.set(0.86, 1.08, 0.96);
    cranium.castShadow = true;
    this.headGroup.add(cranium);

    const jawChin = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.115, 0.08, 0.125)),
      skinMat
    );
    jawChin.position.set(0, 0.1, -0.015);
    this.headGroup.add(jawChin);

    // Ears
    const earGeo = this._track(new THREE.SphereGeometry(0.024, 6, 6));
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.scale.set(0.45, 1.1, 0.75);
      ear.position.set(s * 0.098, 0.165, 0);
      this.headGroup.add(ear);
    }

    // Nose bridge & realistic detailed eyes (front face -Z)
    const nose = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.022, 0.044, 0.028)),
      skinMat
    );
    nose.position.set(0, 0.155, -0.108);
    nose.rotation.x = 0.18;
    this.headGroup.add(nose);

    const mouth = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.042, 0.008, 0.012)),
      shirtMat
    );
    mouth.position.set(0, 0.102, -0.096);
    this.headGroup.add(mouth);

    const browGeo = this._track(new THREE.BoxGeometry(0.036, 0.009, 0.014));
    const scleraGeo = this._track(new THREE.SphereGeometry(0.017, 8, 8));
    const irisGeo = this._track(new THREE.SphereGeometry(0.01, 6, 6));
    const pupilGeo = this._track(new THREE.SphereGeometry(0.0055, 6, 6));

    for (const s of [-1, 1]) {
      const brow = new THREE.Mesh(browGeo, hairMat);
      brow.position.set(s * 0.038, 0.192, -0.098);
      brow.rotation.z = -s * 0.08;
      this.headGroup.add(brow);

      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.scale.set(1.1, 0.75, 0.55);
      sclera.position.set(s * 0.038, 0.175, -0.098);
      this.headGroup.add(sclera);

      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.position.set(s * 0.038, 0.175, -0.105);
      this.headGroup.add(iris);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(s * 0.038, 0.175, -0.111);
      this.headGroup.add(pupil);
    }

    // Detailed Layered Human Hair (crown + back nape + swept front locks)
    const hairCrown = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.122, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62)),
      hairMat
    );
    hairCrown.position.set(0, 0.18, 0.008);
    hairCrown.scale.set(0.9, 1.06, 0.99);
    hairCrown.rotation.x = -0.32;
    this.headGroup.add(hairCrown);

    const hairBack = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.17, 0.14, 0.075)),
      hairMat
    );
    hairBack.position.set(0, 0.135, 0.082);
    this.headGroup.add(hairBack);

    const fringe = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.14, 0.038, 0.055)),
      hairMat
    );
    fringe.position.set(-0.015, 0.24, -0.075);
    fringe.rotation.z = 0.16;
    this.headGroup.add(fringe);

    this.spinePivot.add(this.headGroup);

    // Articulated Arms (Shoulder -> Elbow -> Hand + Fingers)
    const upperArmGeo = this._track(new THREE.CylinderGeometry(0.055, 0.048, 0.28, 8));
    const forearmGeo = this._track(new THREE.CylinderGeometry(0.045, 0.036, 0.26, 8));
    const palmGeo = this._track(new THREE.BoxGeometry(0.055, 0.075, 0.032));
    const fingerGeo = this._track(new THREE.BoxGeometry(0.011, 0.048, 0.011));

    const buildArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.255, 0.47, 0);

      const upper = new THREE.Mesh(upperArmGeo, jacketMat);
      upper.position.y = -0.14;
      upper.castShadow = true;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.28, 0);

      const forearm = new THREE.Mesh(forearmGeo, jacketMat);
      forearm.position.y = -0.13;
      forearm.castShadow = true;
      elbow.add(forearm);

      const hand = new THREE.Group();
      hand.position.set(0, -0.27, 0);
      const palm = new THREE.Mesh(palmGeo, skinMat);
      palm.position.y = -0.03;
      hand.add(palm);

      // 4 fingers + opposable thumb
      for (let f = 0; f < 4; f++) {
        const finger = new THREE.Mesh(fingerGeo, skinMat);
        finger.position.set((f - 1.5) * 0.013, -0.082, -0.005);
        finger.rotation.x = -0.25;
        hand.add(finger);
      }
      const thumb = new THREE.Mesh(fingerGeo, skinMat);
      thumb.scale.y = 0.78;
      thumb.position.set(-side * 0.032, -0.045, -0.014);
      thumb.rotation.z = side * 0.45;
      hand.add(thumb);

      elbow.add(hand);
      shoulder.add(elbow);
      return { shoulder, elbow, hand };
    };

    const leftArmParts = buildArm(-1);
    this.leftArm = leftArmParts.shoulder;
    this.leftElbow = leftArmParts.elbow;
    this.leftHand = leftArmParts.hand;
    this.spinePivot.add(this.leftArm);

    const rightArmParts = buildArm(1);
    this.rightArm = rightArmParts.shoulder;
    this.rightElbow = rightArmParts.elbow;
    this.rightHand = rightArmParts.hand;

    // Practical brass/iron survival lantern held naturally in right hand
    this.lanternGroup = new THREE.Group();
    this.lanternGroup.position.set(0, -0.085, -0.055);

    const lanternCap = new THREE.Mesh(
      this._track(new THREE.ConeGeometry(0.085, 0.065, 6)),
      ironMat
    );
    lanternCap.position.y = 0.07;
    this.lanternCore = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.058, 0.05, 0.11, 6)),
      flameMat
    );
    const lanternBase = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 6)),
      ironMat
    );
    lanternBase.position.y = -0.07;
    this.lanternGroup.add(lanternCap, this.lanternCore, lanternBase);

    this.lanternLight = new THREE.PointLight(
      CONFIG.COLORS.LANTERN_WARM,
      3.4,
      11.5,
      1.6
    );
    this.lanternLight.position.set(0, 0, -0.1);
    this.lanternGroup.add(this.lanternLight);

    this.rightHand.add(this.lanternGroup);
    this.spinePivot.add(this.rightArm);

    // Articulated Legs: Hip -> Knee -> Ankle -> Survival Boot (y = 0.92 - 0.41 - 0.42 - 0.09 = 0.00)
    const thighGeo = this._track(new THREE.CylinderGeometry(0.082, 0.064, 0.41, 8));
    const shinGeo = this._track(new THREE.CylinderGeometry(0.06, 0.046, 0.42, 8));
    const bootShaftGeo = this._track(new THREE.CylinderGeometry(0.052, 0.054, 0.11, 8));
    const bootFootGeo = this._track(new THREE.BoxGeometry(0.115, 0.068, 0.23));
    const soleGeo = this._track(new THREE.BoxGeometry(0.122, 0.025, 0.24));

    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.108, 0, 0);

      const thigh = new THREE.Mesh(thighGeo, pantsMat);
      thigh.position.y = -0.205;
      thigh.castShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.41, 0);

      const shin = new THREE.Mesh(shinGeo, pantsMat);
      shin.position.y = -0.21;
      shin.castShadow = true;
      knee.add(shin);

      const ankle = new THREE.Group();
      ankle.position.set(0, -0.42, 0);

      const bootShaft = new THREE.Mesh(bootShaftGeo, bootMat);
      bootShaft.position.y = -0.025;
      const bootFoot = new THREE.Mesh(bootFootGeo, bootMat);
      bootFoot.position.set(0, -0.052, -0.045);
      bootFoot.castShadow = true;
      const sole = new THREE.Mesh(soleGeo, soleMat);
      sole.position.set(0, -0.078, -0.045);

      ankle.add(bootShaft, bootFoot, sole);
      knee.add(ankle);
      hip.add(knee);
      return { hip, knee, ankle };
    };

    const leftLegParts = buildLeg(-1);
    this.leftLeg = leftLegParts.hip;
    this.leftKnee = leftLegParts.knee;
    this.leftAnkle = leftLegParts.ankle;
    this.pelvisPivot.add(this.leftLeg);

    const rightLegParts = buildLeg(1);
    this.rightLeg = rightLegParts.hip;
    this.rightKnee = rightLegParts.knee;
    this.rightAnkle = rightLegParts.ankle;
    this.pelvisPivot.add(this.rightLeg);

    // Shield Protection Ward (clear spectral sphere + orbiting ring, hides on expiry)
    const shieldGeo = this._track(new THREE.SphereGeometry(1.12, 16, 14));
    this.shieldMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x9ad8e8,
        transparent: true,
        opacity: 0.32,
        wireframe: true,
      })
    );
    this.shieldAura = new THREE.Mesh(shieldGeo, this.shieldMat);
    this.shieldAura.position.y = 1.02;
    this.shieldAura.visible = false;

    const shieldRingGeo = this._track(new THREE.TorusGeometry(1.18, 0.032, 6, 28));
    this.shieldRingMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0xc2f0ff,
        transparent: true,
        opacity: 0.62,
      })
    );
    this.shieldRing = new THREE.Mesh(shieldRingGeo, this.shieldRingMat);
    this.shieldRing.rotation.x = Math.PI * 0.38;
    this.shieldAura.add(this.shieldRing);

    this.group.add(this.shieldAura);

    this.hasShieldVisual = false;
    this.hasBoostVisual = false;
    this.shieldRemaining = 0;
  }

  setPowerUpVisuals({ hasShield, hasBoost, shieldRemaining = 0 }) {
    this.hasShieldVisual = Boolean(hasShield);
    this.hasBoostVisual = Boolean(hasBoost);
    this.shieldRemaining = this.hasShieldVisual ? shieldRemaining : 0;
    this.shieldAura.visible = this.hasShieldVisual;
    if (!this.hasShieldVisual) {
      this.shieldMat.opacity = 0;
      this.shieldRingMat.opacity = 0;
    }
  }

  moveLeft() {
    if (this.laneIndex > 0) {
      this.laneIndex -= 1;
      this.targetX = CONFIG.LANES[this.laneIndex];
      this.triggerDodge(-1);
      return true;
    }
    return false;
  }

  moveRight() {
    if (this.laneIndex < CONFIG.LANES.length - 1) {
      this.laneIndex += 1;
      this.targetX = CONFIG.LANES[this.laneIndex];
      this.triggerDodge(1);
      return true;
    }
    return false;
  }

  jump() {
    if (this.isGrounded) {
      this._startJump();
    } else {
      this.jumpBufferTimer = CONFIG.JUMP_BUFFER_TIME;
    }
  }

  slide() {
    if (this.isGrounded) {
      this._startSlide();
    } else {
      this.fastFalling = true;
      this.velocityY = Math.min(this.velocityY, -2.5);
      this.slideBufferTimer = CONFIG.SLIDE_BUFFER_TIME;
    }
  }

  triggerStumble() {
    this.stumbleTimer = 0.35;
  }

  triggerShoot() {
    this.shootTimer = 0.24;
    this.combatStanceTimer = 2.6;
  }

  triggerPunch() {
    this.punchTimer = 0.28;
    this.combatStanceTimer = 2.6;
  }

  triggerKick() {
    this.kickTimer = 0.32;
    this.combatStanceTimer = 2.6;
  }

  triggerBlock(duration = 0.55) {
    this.blockTimer = Math.max(this.blockTimer, duration);
    this.combatStanceTimer = Math.max(this.combatStanceTimer, duration + 1.2);
  }

  triggerDodge(dir) {
    this.dodgeDir = Math.sign(dir);
    this.dodgeTimer = 0.26;
  }

  triggerCombatStance(duration = 2.6) {
    this.combatStanceTimer = Math.max(this.combatStanceTimer, duration);
  }

  triggerFall() {
    this.isFalling = true;
    this.fallTimer = 0;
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
    this.pelvisPivot.rotation.set(0, 0, 0);
    this.pelvisPivot.position.set(0, 0.92, 0);
    this.spinePivot.rotation.set(0, 0, 0);
    this.headGroup.rotation.set(0, 0, 0);
    this.leftLeg.rotation.set(0, 0, 0);
    this.rightLeg.rotation.set(0, 0, 0);
    this.leftKnee.rotation.set(0, 0, 0);
    this.rightKnee.rotation.set(0, 0, 0);
    this.leftAnkle.rotation.set(0, 0, 0);
    this.rightAnkle.rotation.set(0, 0, 0);
    this.leftArm.rotation.set(0, 0, 0);
    this.rightArm.rotation.set(0, 0, 0);
    this.leftElbow.rotation.set(0, 0, 0);
    this.rightElbow.rotation.set(0, 0, 0);

    this.velocityY = 0;
    this.isGrounded = true;
    this.isJumping = false;
    this.isSliding = false;
    this.fastFalling = false;
    this.isFalling = false;
    this.slideTimer = 0;
    this.jumpBufferTimer = 0;
    this.slideBufferTimer = 0;
    this.landingTimer = 0;
    this.stumbleTimer = 0;
    this.shootTimer = 0;
    this.punchTimer = 0;
    this.kickTimer = 0;
    this.blockTimer = 0;
    this.dodgeTimer = 0;
    this.dodgeDir = 0;
    this.combatStanceTimer = 0;
    this.fallTimer = 0;
    this.justLanded = false;
    this.lastLandWasFast = false;
    this.distanceRun = 0;
    this.animTime = 0;
    this.stridePhase = 0;
  }

  /**
   * @param {number} dt
   * @param {boolean} isPlaying
   * @param {number} [runSpeed]
   */
  update(dt, isPlaying, runSpeed = CONFIG.RUN_SPEED) {
    this.animTime += dt;
    this.justLanded = false;
    this.lastLandWasFast = false;

    const dx = this.targetX - this.group.position.x;
    if (Math.abs(dx) < 0.004) {
      this.group.position.x = this.targetX;
    } else {
      const laneStep = 1 - Math.exp(-CONFIG.LANE_SWITCH_SPEED * dt);
      this.group.position.x += dx * laneStep;
    }

    // Natural turning lean & shoulder yaw during lane switches
    const targetBank = THREE.MathUtils.clamp(-dx * 0.14, -0.28, 0.28);
    this.rig.rotation.z = THREE.MathUtils.lerp(
      this.rig.rotation.z,
      targetBank,
      1 - Math.exp(-14 * dt)
    );

    const baseLantern = this.hasBoostVisual ? 5.2 : 3.4;
    this.lanternLight.intensity =
      baseLantern + Math.sin(this.animTime * 9.5) * 0.35;
    this.lanternLight.color.setHex(
      this.hasBoostVisual ? 0xffd26b : CONFIG.COLORS.LANTERN_WARM
    );

    if (this.hasShieldVisual) {
      this.shieldAura.rotation.y += dt * 1.9;
      this.shieldRing.rotation.z -= dt * 2.4;
      this.shieldAura.scale.setScalar(1 + Math.sin(this.animTime * 6) * 0.04);
      // Warn player cleanly during the final 1.8s before protection expires
      if (this.shieldRemaining > 0 && this.shieldRemaining <= 1.8) {
        const flicker = 0.5 + 0.5 * Math.sin(this.animTime * 24);
        this.shieldMat.opacity = 0.12 + flicker * 0.28;
        this.shieldRingMat.opacity = 0.18 + flicker * 0.58;
      } else {
        this.shieldMat.opacity = 0.3 + Math.sin(this.animTime * 5) * 0.05;
        this.shieldRingMat.opacity = 0.62;
      }
    }

    if (this.isFalling) {
      this._updateFallingAnimation(dt);
      return;
    }

    if (isPlaying) {
      const activeMoveSpeed = Math.max(4, runSpeed);
      this.distanceRun += CONFIG.RUN_SPEED * dt;
      this.stridePhase += dt * Math.min(18, activeMoveSpeed * 0.92);

      // Action & buffer timers
      if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      if (this.slideBufferTimer > 0) this.slideBufferTimer = Math.max(0, this.slideBufferTimer - dt);
      if (this.landingTimer > 0) this.landingTimer = Math.max(0, this.landingTimer - dt);
      if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
      if (this.shootTimer > 0) this.shootTimer = Math.max(0, this.shootTimer - dt);
      if (this.punchTimer > 0) this.punchTimer = Math.max(0, this.punchTimer - dt);
      if (this.kickTimer > 0) this.kickTimer = Math.max(0, this.kickTimer - dt);
      if (this.blockTimer > 0) this.blockTimer = Math.max(0, this.blockTimer - dt);
      if (this.dodgeTimer > 0) this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      if (this.combatStanceTimer > 0) {
        this.combatStanceTimer = Math.max(0, this.combatStanceTimer - dt);
      }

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
          this.landingTimer = 0.16;
          this.justLanded = true;
          this.lastLandWasFast = wasFastFalling;

          if (this.jumpBufferTimer > 0) {
            this._startJump();
          } else if (wasFastFalling || this.slideBufferTimer > 0) {
            this._startSlide();
          }
        }
      }

      if (this.isSliding) {
        this.slideTimer -= dt;
        if (this.slideTimer <= 0) {
          this.isSliding = false;
          this.slideTimer = 0;
        }
      }

      this._enforceBoundaries();
      this._updatePlayingAnimation(dt, dx);
    } else {
      this._enforceBoundaries();
      this._updateIdleAnimation(dt);
    }
  }

  _updateFallingAnimation(dt) {
    this.fallTimer += dt;
    const p = Math.min(1, this.fallTimer / 0.55);
    const blend = 1 - Math.exp(-14 * dt);

    // Human protagonist buckles onto knee/side and collapses backward
    this.pelvisPivot.position.y = THREE.MathUtils.lerp(0.92, 0.24, p);
    this.rig.rotation.x = THREE.MathUtils.lerp(this.rig.rotation.x, 0.72 * p, blend);
    this.spinePivot.rotation.x = THREE.MathUtils.lerp(this.spinePivot.rotation.x, 0.35, blend);
    this.spinePivot.rotation.z = THREE.MathUtils.lerp(this.spinePivot.rotation.z, 0.18, blend);
    this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0.45, blend);
    this.leftKnee.rotation.x = THREE.MathUtils.lerp(this.leftKnee.rotation.x, -1.25, blend);
    this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0.65, blend);
    this.rightKnee.rotation.x = THREE.MathUtils.lerp(this.rightKnee.rotation.x, -0.7, blend);
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, -0.65, blend);
    this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, -0.55, blend);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -0.45, blend);
    this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, 0.55, blend);
  }

  _updatePlayingAnimation(dt, dx = 0) {
    const blend = 1 - Math.exp(-18 * dt);
    const stride = this.stridePhase;
    const turnYaw = THREE.MathUtils.clamp(-dx * 0.22, -0.45, 0.45);
    const isCombatStance = this.combatStanceTimer > 0;

    // Reset lateral arm angles by default before state overrides
    let targetLeftArmZ = this.dodgeTimer > 0 ? this.dodgeDir * 0.2 : -0.06;
    let targetRightArmZ = 0.08;

    if (!this.isGrounded) {
      // Natural airborne jump & apex tuck
      const upward = this.velocityY > 0;
      const targetLeftHip = upward ? 0.68 : 0.28;
      const targetRightHip = upward ? -0.48 : -0.18;
      const targetLeftKnee = upward ? -0.95 : -0.45;
      const targetRightKnee = upward ? -0.35 : -0.65;

      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, targetLeftHip, blend);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, targetRightHip, blend);
      this.leftKnee.rotation.x = THREE.MathUtils.lerp(this.leftKnee.rotation.x, targetLeftKnee, blend);
      this.rightKnee.rotation.x = THREE.MathUtils.lerp(this.rightKnee.rotation.x, targetRightKnee, blend);
      this.leftAnkle.rotation.x = THREE.MathUtils.lerp(this.leftAnkle.rotation.x, -0.25, blend);
      this.rightAnkle.rotation.x = THREE.MathUtils.lerp(this.rightAnkle.rotation.x, -0.25, blend);

      const jumpLeftArm = this.shootTimer > 0 ? 1.42 : this.punchTimer > 0 ? 1.55 : -0.62;
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, jumpLeftArm, blend);
      this.leftElbow.rotation.x = THREE.MathUtils.lerp(
        this.leftElbow.rotation.x,
        this.shootTimer > 0 || this.punchTimer > 0 ? 0.15 : 0.72,
        blend
      );
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0.78, blend);
      this.rightElbow.rotation.x = THREE.MathUtils.lerp(this.rightElbow.rotation.x, 0.68, blend);
      this.lanternGroup.rotation.x = THREE.MathUtils.lerp(this.lanternGroup.rotation.x, -0.95, blend);

      this.pelvisPivot.position.y = THREE.MathUtils.lerp(this.pelvisPivot.position.y, 0.92, blend);
      this.rig.rotation.x = THREE.MathUtils.lerp(this.rig.rotation.x, upward ? -0.1 : 0.08, blend);
      this.spinePivot.rotation.x = THREE.MathUtils.lerp(this.spinePivot.rotation.x, -0.14, blend);
      this.spinePivot.rotation.y = THREE.MathUtils.lerp(this.spinePivot.rotation.y, turnYaw, blend);
      this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, upward ? 0.12 : -0.16, blend);
      this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, turnYaw * 0.7, blend);
      this.scarfTail.rotation.x = THREE.MathUtils.lerp(this.scarfTail.rotation.x, 1.05, blend);
      return;
    }

    if (this.isSliding) {
      // Natural low slide: lead leg extended forward, back knee bent tucked, torso reclined
      this.pelvisPivot.position.y = THREE.MathUtils.lerp(this.pelvisPivot.position.y, 0.36, blend);
      this.rig.rotation.x = THREE.MathUtils.lerp(this.rig.rotation.x, 0, blend);
      this.spinePivot.rotation.x = THREE.MathUtils.lerp(this.spinePivot.rotation.x, 0.78, blend);
      this.spinePivot.rotation.y = THREE.MathUtils.lerp(this.spinePivot.rotation.y, turnYaw * 0.5, blend);

      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 1.28, blend);
      this.leftKnee.rotation.x = THREE.MathUtils.lerp(this.leftKnee.rotation.x, -0.12, blend);
      this.leftAnkle.rotation.x = THREE.MathUtils.lerp(this.leftAnkle.rotation.x, -0.4, blend);

      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0.65, blend);
      this.rightKnee.rotation.x = THREE.MathUtils.lerp(this.rightKnee.rotation.x, -1.45, blend);
      this.rightAnkle.rotation.x = THREE.MathUtils.lerp(this.rightAnkle.rotation.x, -0.35, blend);

      const slideLeftArm = this.shootTimer > 0 ? 1.05 : -0.45;
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, slideLeftArm, blend);
      this.leftElbow.rotation.x = THREE.MathUtils.lerp(this.leftElbow.rotation.x, 0.45, blend);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0.25, blend);
      this.rightElbow.rotation.x = THREE.MathUtils.lerp(this.rightElbow.rotation.x, 0.9, blend);
      this.lanternGroup.rotation.x = THREE.MathUtils.lerp(this.lanternGroup.rotation.x, -1.1, blend);
      this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, -0.58, blend);
      this.scarfTail.rotation.x = THREE.MathUtils.lerp(this.scarfTail.rotation.x, 0.4, blend);
      return;
    }

    // Grounded Articulated Running Stride + Landing Absorption + Dodge/Combat Actions
    const legSwing = Math.sin(stride) * 0.72;
    let targetLeftHip = legSwing;
    let targetRightHip = -legSwing;
    // Natural human knee flexion peaks during swing-through & push-off
    let targetLeftKnee = -Math.max(0.08, Math.sin(stride + 0.85) * 0.85 + 0.22);
    let targetRightKnee = -Math.max(0.08, Math.sin(stride + Math.PI + 0.85) * 0.85 + 0.22);
    let targetLeftAnkle = -targetLeftHip * 0.35 - targetLeftKnee * 0.45;
    let targetRightAnkle = -targetRightHip * 0.35 - targetRightKnee * 0.45;

    // Landing absorption bends knees naturally without floating feet
    let hipDrop = 0;
    if (this.landingTimer > 0) {
      const landFactor = this.landingTimer / 0.16;
      hipDrop = -0.14 * landFactor;
      targetLeftKnee -= 0.42 * landFactor;
      targetRightKnee -= 0.42 * landFactor;
    }

    // Kicking animation override (snap front kick with right leg while planting left)
    if (this.kickTimer > 0) {
      const kickArc = Math.sin((this.kickTimer / 0.32) * Math.PI);
      targetRightHip = 1.15 * kickArc;
      targetRightKnee = -0.15 * kickArc;
      targetRightAnkle = -0.4 * kickArc;
      targetLeftHip = -0.18 * kickArc;
      targetLeftKnee = -0.25 * kickArc;
    }

    this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, targetLeftHip, blend);
    this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, targetRightHip, blend);
    this.leftKnee.rotation.x = THREE.MathUtils.lerp(this.leftKnee.rotation.x, targetLeftKnee, blend);
    this.rightKnee.rotation.x = THREE.MathUtils.lerp(this.rightKnee.rotation.x, targetRightKnee, blend);
    this.leftAnkle.rotation.x = THREE.MathUtils.lerp(this.leftAnkle.rotation.x, targetLeftAnkle, blend);
    this.rightAnkle.rotation.x = THREE.MathUtils.lerp(this.rightAnkle.rotation.x, targetRightAnkle, blend);

    // Arms: Shoot / Punch / Block / Combat Stance / Natural Running Counter-Swing
    let targetLeftArmX = -legSwing * 0.78;
    let targetLeftElbowX = 0.75 + Math.cos(stride) * 0.18;
    let targetRightArmX = isCombatStance ? 0.82 : 0.56 + Math.sin(stride) * 0.16;
    let targetRightElbowX = isCombatStance ? 0.92 : 0.65;
    let torsoYaw = -legSwing * 0.12 + turnYaw;

    if (this.shootTimer > 0) {
      targetLeftArmX = 1.48;
      targetLeftElbowX = 0.08;
      torsoYaw += 0.22;
    } else if (this.punchTimer > 0) {
      const punchArc = Math.sin((this.punchTimer / 0.28) * Math.PI);
      targetLeftArmX = 1.55 * punchArc;
      targetLeftElbowX = 0.12;
      torsoYaw += 0.42 * punchArc;
    } else if (this.blockTimer > 0) {
      targetLeftArmX = 1.15;
      targetLeftElbowX = 1.55;
      targetLeftArmZ = 0.55; // Cross-guard forearm protecting chest/head
      torsoYaw -= 0.25;
    } else if (isCombatStance) {
      targetLeftArmX = 0.85;
      targetLeftElbowX = 1.15;
      targetLeftArmZ = 0.12;
    }

    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, targetLeftArmX, blend);
    this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, targetLeftArmZ, blend);
    this.leftElbow.rotation.x = THREE.MathUtils.lerp(this.leftElbow.rotation.x, targetLeftElbowX, blend);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, targetRightArmX, blend);
    this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, targetRightArmZ, blend);
    this.rightElbow.rotation.x = THREE.MathUtils.lerp(this.rightElbow.rotation.x, targetRightElbowX, blend);

    this.lanternGroup.rotation.x = THREE.MathUtils.lerp(
      this.lanternGroup.rotation.x,
      -(targetRightArmX + targetRightElbowX) * 0.72 + Math.cos(stride) * 0.08,
      blend
    );

    const strideLift = Math.abs(Math.sin(stride)) * 0.045;
    const stumbleTilt = this.stumbleTimer > 0 ? Math.sin(this.stumbleTimer * 28) * 0.26 : 0;
    const dodgeLean = this.dodgeTimer > 0 ? -this.dodgeDir * 0.18 : 0;

    this.pelvisPivot.position.y = THREE.MathUtils.lerp(
      this.pelvisPivot.position.y,
      0.91 + strideLift + hipDrop,
      blend
    );
    this.pelvisPivot.rotation.z = THREE.MathUtils.lerp(
      this.pelvisPivot.rotation.z,
      Math.cos(stride) * 0.04 + dodgeLean,
      blend
    );
    this.rig.rotation.x = THREE.MathUtils.lerp(this.rig.rotation.x, stumbleTilt, blend);
    this.spinePivot.rotation.x = THREE.MathUtils.lerp(
      this.spinePivot.rotation.x,
      this.blockTimer > 0 ? -0.22 : -0.14,
      blend
    );
    this.spinePivot.rotation.y = THREE.MathUtils.lerp(this.spinePivot.rotation.y, torsoYaw, blend);
    this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, 0.1, blend);
    this.headGroup.rotation.y = THREE.MathUtils.lerp(
      this.headGroup.rotation.y,
      turnYaw * 0.75 - torsoYaw * 0.35,
      blend
    );
    this.scarfTail.rotation.x = 0.75 + Math.sin(stride * 1.2) * 0.2;
  }

  _updateIdleAnimation(dt) {
    const blend = 1 - Math.exp(-10 * dt);
    const breath = this.animTime * 2.0;

    // Grounded flat-footed standing stance (prevents floating or sliding feet)
    this.pelvisPivot.position.y = THREE.MathUtils.lerp(this.pelvisPivot.position.y, 0.918, blend);
    this.pelvisPivot.rotation.set(0, 0, 0);
    this.rig.rotation.x = THREE.MathUtils.lerp(this.rig.rotation.x, 0, blend);
    this.spinePivot.rotation.x = THREE.MathUtils.lerp(this.spinePivot.rotation.x, -0.02 + Math.sin(breath) * 0.015, blend);
    this.spinePivot.rotation.y = THREE.MathUtils.lerp(this.spinePivot.rotation.y, Math.sin(this.animTime * 0.7) * 0.06, blend);

    this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0.04, blend);
    this.leftKnee.rotation.x = THREE.MathUtils.lerp(this.leftKnee.rotation.x, -0.08, blend);
    this.leftAnkle.rotation.x = THREE.MathUtils.lerp(this.leftAnkle.rotation.x, 0.04, blend);

    this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -0.04, blend);
    this.rightKnee.rotation.x = THREE.MathUtils.lerp(this.rightKnee.rotation.x, -0.06, blend);
    this.rightAnkle.rotation.x = THREE.MathUtils.lerp(this.rightAnkle.rotation.x, 0.1, blend);

    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, -0.05 + Math.sin(breath) * 0.03, blend);
    this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, -0.08, blend);
    this.leftElbow.rotation.x = THREE.MathUtils.lerp(this.leftElbow.rotation.x, 0.25, blend);

    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0.34 + Math.cos(breath) * 0.03, blend);
    this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, 0.06, blend);
    this.rightElbow.rotation.x = THREE.MathUtils.lerp(this.rightElbow.rotation.x, 0.55, blend);
    this.lanternGroup.rotation.x = THREE.MathUtils.lerp(this.lanternGroup.rotation.x, -0.78, blend);

    // Subtle alert head glance while scanning the fog
    this.headGroup.rotation.y = Math.sin(this.animTime * 0.85) * 0.22;
    this.headGroup.rotation.x = Math.sin(breath) * 0.03;
    this.scarfTail.rotation.x = 0.22 + Math.sin(breath * 1.3) * 0.05;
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
