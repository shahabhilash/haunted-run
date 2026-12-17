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
    this.scarfTail.castShadow = true;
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
    hood.castShadow = true;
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
    leftBoot.castShadow = true;
    this.leftLeg.add(leftLegMesh, leftBoot);
    this.rig.add(this.leftLeg);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.15, 0.78, 0);
    const rightLegMesh = new THREE.Mesh(legGeo, pantsMat);
    rightLegMesh.position.y = -0.32;
    rightLegMesh.castShadow = true;
    const rightBoot = new THREE.Mesh(bootGeo, bootMat);
    rightBoot.position.set(0, -0.68, -0.04);
    rightBoot.castShadow = true;
    this.rightLeg.add(rightLegMesh, rightBoot);
    this.rig.add(this.rightLeg);
  }

  moveLeft() {
    if (this.laneIndex > 0) {
      this.laneIndex -= 1;
      this.targetX = CONFIG.LANES[this.laneIndex];
    }
  }

  moveRight() {
    if (this.laneIndex < CONFIG.LANES.length - 1) {
      this.laneIndex += 1;
      this.targetX = CONFIG.LANES[this.laneIndex];
    }
  }

  reset() {
    this.laneIndex = CONFIG.DEFAULT_LANE_INDEX;
    this.targetX = CONFIG.LANES[this.laneIndex];
    this.group.position.set(this.targetX, 0, 0);
    this.rig.rotation.set(0, 0, 0);
    this.rig.position.set(0, 0, 0);
    this.animTime = 0;
  }

  /**
   * @param {number} dt
   * @param {boolean} isPlaying
   */
  update(dt, isPlaying) {
    this.animTime += dt;

    // Smooth lateral lane transition
    const dx = this.targetX - this.group.position.x;
    const step = 1 - Math.exp(-CONFIG.LANE_SWITCH_SPEED * dt);
    this.group.position.x += dx * step;

    // Subtle banking lean into turns
    const targetBank = THREE.MathUtils.clamp(-dx * 0.12, -0.25, 0.25);
    this.rig.rotation.z = THREE.MathUtils.lerp(
      this.rig.rotation.z,
      targetBank,
      1 - Math.exp(-12 * dt)
    );

    // Subtle lantern warmth flicker
    this.lanternLight.intensity =
      3.3 + Math.sin(this.animTime * 9.5) * 0.35;

    if (isPlaying) {
      // Energetic running cycle
      const stride = this.animTime * 11.5;
      const legSwing = Math.sin(stride) * 0.72;

      this.leftLeg.rotation.x = legSwing;
      this.rightLeg.rotation.x = -legSwing;

      // Left arm swings opposite left leg; right arm holds lantern forward
      this.leftArm.rotation.x = -legSwing * 0.85;
      this.rightArm.rotation.x = 0.65 + Math.sin(stride) * 0.16;
      this.lanternGroup.rotation.x = -0.5 + Math.cos(stride) * 0.12;

      // Vertical run bounce + slight forward sprint lean
      this.rig.position.y = Math.abs(Math.sin(stride)) * 0.11;
      this.rig.rotation.x = THREE.MathUtils.lerp(this.rig.rotation.x, -0.14, 0.15);

      // Fluttering scarf tail
      this.scarfTail.rotation.x = 0.75 + Math.sin(stride * 1.3) * 0.22;
    } else {
      // Atmospheric idle breathing pose on main menu
      const breath = this.animTime * 2.1;
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0.06, 0.12);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -0.06, 0.12);

      this.leftArm.rotation.x = Math.sin(breath) * 0.04;
      this.rightArm.rotation.x = 0.42 + Math.cos(breath) * 0.05;
      this.lanternGroup.rotation.x = -0.35 + Math.sin(breath) * 0.05;

      this.rig.position.y = Math.sin(breath) * 0.025;
      this.rig.rotation.x = THREE.MathUtils.lerp(this.rig.rotation.x, 0, 0.12);
      this.scarfTail.rotation.x = 0.25 + Math.sin(breath * 1.4) * 0.06;
    }
  }

  dispose() {
    for (const item of this.disposables) {
      if (item && typeof item.dispose === 'function') {
        item.dispose();
      }
    }
  }
}
