import * as THREE from 'three';
import { CONFIG } from './config.js';

export const OBSTACLE_TYPES = [
  'fire_wall',
  'falling_pillar',
  'shadow_barrier',
  'ghost_block',
  'broken_bridge',
  'falling_tree',
  'flying_spirits',
  'collapsing_tunnel',
  'ghost_hands',
  'fog_attack',
];

const EVENT_LABELS = {
  fire_wall: 'Supernatural Fire Wall — Switch Lanes!',
  falling_pillar: 'Falling Temple Pillar — Dodge!',
  shadow_barrier: 'Shadow Barrier — Slide!',
  ghost_block: 'Phantom Blocking Path — Switch Lanes!',
  broken_bridge: 'Broken Bridge — Jump!',
  falling_tree: 'Falling Tree — Dodge!',
  flying_spirits: 'Flying Spirits — Avoid!',
  collapsing_tunnel: 'Collapsing Tunnel — Follow Safe Light!',
  ghost_hands: 'Ghost Hands — Jump!',
  fog_attack: 'Fog Attack — Follow Glowing Path!',
};

/**
 * Reusable geometry/material library + ScenarioManager + 10 dynamic horror events.
 * Every obstacle has telegraphed warnings, fair reaction gaps, animations, and AABB boxes.
 */
export class ObstacleManager {
  /**
   * @param {THREE.Scene} scene
   * @param {{
   *   onGhostSummon?: (type: string, label: string) => void,
   *   onObstacleTrigger?: (type: string) => void,
   *   onHit?: (severity: number, type: string) => void,
   *   onDodge?: (type: string) => void,
   *   onNearMiss?: (type: string) => void
   * }} [callbacks]
   */
  constructor(scene, callbacks = {}) {
    this.scene = scene;
    this.onGhostSummon = callbacks.onGhostSummon || (() => {});
    this.onObstacleTrigger = callbacks.onObstacleTrigger || (() => {});
    this.onHit = callbacks.onHit || (() => {});
    this.onDodge = callbacks.onDodge || (() => {});
    this.onNearMiss = callbacks.onNearMiss || (() => {});

    this.disposables = [];
    this.activeEvents = [];
    this.poolByType = new Map();
    for (const type of OBSTACLE_TYPES) {
      this.poolByType.set(type, []);
    }
    this.elapsed = 0;
    this.distanceSinceLastSpawn = 0;
    this.nextSpawnDistance = 22;
    this.lastPosture = 'any';
    this.dodgedCount = 0;

    // Reusable Box3 for allocation-free collision tests
    this._tempBox = new THREE.Box3();
    this._tempMin = new THREE.Vector3();
    this._tempMax = new THREE.Vector3();

    this._initSharedAssets();
    this._warmUpPool();
  }

  _track(resource) {
    this.disposables.push(resource);
    return resource;
  }

  _initSharedAssets() {
    this.shared = {
      // Warning & indicator materials
      dangerGlowMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xff2b3d,
          transparent: true,
          opacity: 0.52,
          side: THREE.DoubleSide,
        })
      ),
      safePathMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xffb84d,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
        })
      ),
      warningPadGeo: this._track(new THREE.PlaneGeometry(1.9, 3.2)),
      safeStripGeo: this._track(new THREE.PlaneGeometry(1.25, 5.2)),
      chevronGeo: this._track(new THREE.ConeGeometry(0.32, 0.55, 3)),

      // 1. Fire Wall
      fireBaseGeo: this._track(new THREE.BoxGeometry(2.0, 0.25, 0.85)),
      flameConeGeo: this._track(new THREE.ConeGeometry(0.45, 2.35, 5)),
      fireMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xff5a20,
          emissive: 0xff2412,
          emissiveIntensity: 2.4,
          transparent: true,
          opacity: 0.88,
          roughness: 0.25,
        })
      ),
      fireCoreMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xffd27a,
          transparent: true,
          opacity: 0.9,
        })
      ),

      // 2 & 8. Temple Pillars & Collapsing Tunnel Slabs
      stoneMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x2c313f,
          roughness: 0.9,
        })
      ),
      crackedStoneMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x39252d,
          emissive: 0x300912,
          emissiveIntensity: 0.4,
          roughness: 0.85,
        })
      ),
      pillarColGeo: this._track(new THREE.CylinderGeometry(0.44, 0.5, 3.6, 8)),
      tunnelArchTopGeo: this._track(new THREE.BoxGeometry(9.2, 0.9, 1.4)),
      tunnelWallGeo: this._track(new THREE.BoxGeometry(0.9, 5.4, 1.4)),
      tunnelSlabGeo: this._track(new THREE.BoxGeometry(2.05, 2.75, 1.25)),

      // 3. Shadow Barrier (Slide)
      shadowPostGeo: this._track(new THREE.CylinderGeometry(0.14, 0.18, 2.8, 6)),
      shadowBeamGeo: this._track(new THREE.BoxGeometry(2.35, 1.68, 0.55)),
      shadowMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x090812,
          emissive: 0x45143b,
          emissiveIntensity: 1.25,
          transparent: true,
          opacity: 0.9,
          roughness: 0.4,
        })
      ),

      // 4. Ghost Blocking Lane
      phantomBodyGeo: this._track(new THREE.ConeGeometry(0.58, 2.45, 7)),
      phantomHeadGeo: this._track(new THREE.SphereGeometry(0.26, 8, 8)),
      phantomEyeGeo: this._track(new THREE.SphereGeometry(0.05, 6, 6)),
      phantomMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x0c0e18,
          emissive: 0x4a0b1d,
          emissiveIntensity: 0.9,
          transparent: true,
          opacity: 0.88,
        })
      ),
      eyeGlowMat: this._track(
        new THREE.MeshBasicMaterial({ color: 0xff2238 })
      ),

      // 5. Broken Bridge
      chasmGeo: this._track(new THREE.PlaneGeometry(7.9, 1.85)),
      chasmMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x030408,
          side: THREE.DoubleSide,
        })
      ),
      ledgeGeo: this._track(new THREE.BoxGeometry(7.9, 0.16, 0.35)),

      // 6. Falling Tree
      treeTrunkGeo: this._track(new THREE.CylinderGeometry(0.24, 0.42, 4.4, 7)),
      treeBranchGeo: this._track(new THREE.CylinderGeometry(0.08, 0.16, 1.6, 5)),
      barkMat: this._track(
        new THREE.MeshStandardMaterial({
          color: CONFIG.COLORS.BARK,
          roughness: 0.95,
        })
      ),

      // 7. Flying Spirits
      spiritCoreGeo: this._track(new THREE.SphereGeometry(0.36, 10, 10)),
      spiritTailGeo: this._track(new THREE.ConeGeometry(0.32, 1.35, 6)),
      spiritMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x8be4ff,
          emissive: 0x4e7eff,
          emissiveIntensity: 1.9,
          transparent: true,
          opacity: 0.86,
        })
      ),

      // 9. Ghost Hands Emerging
      handPalmGeo: this._track(new THREE.BoxGeometry(0.32, 0.45, 0.14)),
      fingerGeo: this._track(new THREE.ConeGeometry(0.05, 0.55, 4)),
      handMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x8899b8,
          emissive: 0x3b1838,
          emissiveIntensity: 1.1,
          transparent: true,
          opacity: 0.9,
        })
      ),

      // 10. Supernatural Fog Attack
      fogCloudGeo: this._track(new THREE.DodecahedronGeometry(1.05, 0)),
      fogMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x1e1830,
          emissive: 0x26103b,
          emissiveIntensity: 0.75,
          transparent: true,
          opacity: 0.8,
          roughness: 1,
        })
      ),
    };
  }

  /**
   * Computes normalized difficulty (0..1) from distance and speed.
   */
  getDifficulty(distance, speed) {
    const distFactor = THREE.MathUtils.clamp(distance / 420, 0, 1);
    const speedFactor = THREE.MathUtils.clamp(
      (speed - CONFIG.RUN_SPEED) / (CONFIG.MAX_RUN_SPEED - CONFIG.RUN_SPEED),
      0,
      1
    );
    return THREE.MathUtils.clamp(distFactor * 0.65 + speedFactor * 0.35, 0, 1);
  }

  /**
   * ScenarioManager: chooses a fair, solvable event based on distance, speed, difficulty, and active biome.
   */
  _selectNextEventType(distance, difficulty, biomeId = null) {
    let pool;
    if (distance < 75) {
      pool = [
        'fire_wall',
        'ghost_block',
        'falling_pillar',
        'shadow_barrier',
        'broken_bridge',
      ];
    } else if (distance < 210) {
      pool = [
        'fire_wall',
        'falling_pillar',
        'shadow_barrier',
        'ghost_block',
        'broken_bridge',
        'falling_tree',
        'flying_spirits',
        'ghost_hands',
        'fog_attack',
      ];
    } else {
      pool = OBSTACLE_TYPES;
    }

    // Bias toward the current environment's signature obstacles once past opening stretch
    const biome = biomeId
      ? CONFIG.BIOMES.find((b) => b.id === biomeId)
      : null;
    if (biome && distance >= 65 && Math.random() < 0.7) {
      const biomePool = biome.obstacles.filter((t) => pool.includes(t));
      if (biomePool.length > 0) {
        pool = biomePool;
      }
    }

    // Avoid repeating the exact same posture back-to-back too frequently
    const candidates = pool.filter((type) => {
      if (this.lastPosture === 'jump' && (type === 'broken_bridge' || type === 'ghost_hands')) {
        return Math.random() > 0.6;
      }
      if (this.lastPosture === 'slide' && type === 'shadow_barrier') {
        return Math.random() > 0.6;
      }
      return true;
    });

    const chosenList = candidates.length > 0 ? candidates : pool;
    if (difficulty > 0.5 && Math.random() < 0.25 && chosenList.includes('collapsing_tunnel')) {
      return 'collapsing_tunnel';
    }
    return chosenList[Math.floor(Math.random() * chosenList.length)];
  }

  _pickBlockedLanes(maxBlocked) {
    const indices = [0, 1, 2];
    // Shuffle
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    const count = Math.min(maxBlocked, 2); // Never block all 3 lanes on lane-dodge hazards!
    const blocked = indices.slice(0, count).sort((a, b) => a - b);
    const safe = indices.slice(count).sort((a, b) => a - b);
    return { blocked, safe };
  }

  _addWarningPad(group, laneX, zOffset = 0, lengthScale = 1) {
    const pad = new THREE.Mesh(
      this.shared.warningPadGeo,
      this.shared.dangerGlowMat
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(laneX, 0.025, zOffset);
    pad.scale.y = lengthScale;
    group.add(pad);
    return pad;
  }

  _addSafeIndicator(group, laneX) {
    const strip = new THREE.Mesh(
      this.shared.safeStripGeo,
      this.shared.safePathMat
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(laneX, 0.03, 0);
    group.add(strip);

    for (let c = -1; c <= 1; c++) {
      const chev = new THREE.Mesh(
        this.shared.chevronGeo,
        this.shared.safePathMat
      );
      chev.rotation.x = -Math.PI / 2;
      chev.position.set(laneX, 0.06, c * 1.45);
      group.add(chev);
    }
  }

  _warmUpPool() {
    for (const type of OBSTACLE_TYPES) {
      const pool = this.poolByType.get(type);
      for (let i = 0; i < 2; i++) {
        pool.push(this._createEventTemplate(type));
      }
    }
  }

  _createEventTemplate(type) {
    const group = new THREE.Group();
    const slots = [];
    const animParts = [];
    const boxes = [];
    let safeIndicator = null;
    let posture = 'any';
    let severity = 0.34;

    if (type === 'fire_wall') {
      severity = 0.36;
      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1);

        const base = new THREE.Mesh(this.shared.fireBaseGeo, this.shared.fireMat);
        base.position.set(0, 0.12, 0);
        slot.add(base);

        for (let f = -1; f <= 1; f++) {
          const flame = new THREE.Mesh(
            this.shared.flameConeGeo,
            f === 0 ? this.shared.fireCoreMat : this.shared.fireMat
          );
          flame.position.set(f * 0.55, 1.25, 0);
          slot.add(flame);
          animParts.push({ kind: 'flame', mesh: flame, phase: s + f });
        }

        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.86, minY: 0, maxY: 2.55, halfD: 0.52 });
      }
    } else if (type === 'falling_pillar') {
      severity = 0.38;
      const slot = new THREE.Group();
      this._addWarningPad(slot, 0, 0, 1.2);

      const pivot = new THREE.Group();
      const col = new THREE.Mesh(this.shared.pillarColGeo, this.shared.stoneMat);
      col.position.set(0, 1.8, 0);
      col.castShadow = true;
      col.receiveShadow = true;
      pivot.add(col);
      slot.add(pivot);

      group.add(slot);
      slots.push(slot);
      animParts.push({ kind: 'fall_pillar', pivot, sideSign: 1, progress: 0 });
      boxes.push({ x: 0, halfW: 0.88, minY: 0, maxY: 1.65, halfD: 0.65 });
    } else if (type === 'shadow_barrier') {
      posture = 'slide';
      severity = 0.34;
      for (let s = 0; s < 3; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 0.9);

        const bar = new THREE.Mesh(this.shared.shadowBeamGeo, this.shared.shadowMat);
        bar.position.set(0, 1.94, 0);
        bar.castShadow = true;
        slot.add(bar);
        animParts.push({ kind: 'pulse_y', mesh: bar, baseY: 1.94, amp: 0.04 });

        const arrow = new THREE.Mesh(this.shared.chevronGeo, this.shared.safePathMat);
        arrow.rotation.x = Math.PI;
        arrow.position.set(0, 0.68, 0.35);
        slot.add(arrow);

        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.95, minY: 1.08, maxY: 2.78, halfD: 0.48 });
      }
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(this.shared.shadowPostGeo, this.shared.stoneMat);
        post.position.set(side * 3.85, 1.4, 0);
        post.castShadow = true;
        group.add(post);
      }
    } else if (type === 'ghost_block') {
      severity = 0.4;
      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1);

        const phantom = new THREE.Group();
        const body = new THREE.Mesh(this.shared.phantomBodyGeo, this.shared.phantomMat);
        body.position.y = 1.32;
        body.castShadow = true;
        phantom.add(body);

        const head = new THREE.Mesh(this.shared.phantomHeadGeo, this.shared.phantomMat);
        head.position.y = 2.45;
        phantom.add(head);

        const eyeL = new THREE.Mesh(this.shared.phantomEyeGeo, this.shared.eyeGlowMat);
        eyeL.position.set(-0.08, 2.48, 0.22);
        const eyeR = new THREE.Mesh(this.shared.phantomEyeGeo, this.shared.eyeGlowMat);
        eyeR.position.set(0.08, 2.48, 0.22);
        phantom.add(eyeL, eyeR);

        slot.add(phantom);
        group.add(slot);
        slots.push(slot);
        animParts.push({ kind: 'hover', mesh: phantom, baseY: 0.15, phase: s });
        boxes.push({ x: 0, halfW: 0.84, minY: 0, maxY: 2.65, halfD: 0.55 });
      }
    } else if (type === 'broken_bridge') {
      posture = 'jump';
      severity = 0.42;

      const chasm = new THREE.Mesh(this.shared.chasmGeo, this.shared.chasmMat);
      chasm.rotation.x = -Math.PI / 2;
      chasm.position.set(0, 0.03, 0);
      group.add(chasm);

      const frontLedge = new THREE.Mesh(this.shared.ledgeGeo, this.shared.crackedStoneMat);
      frontLedge.position.set(0, 0.08, 0.98);
      group.add(frontLedge);

      const backLedge = new THREE.Mesh(this.shared.ledgeGeo, this.shared.crackedStoneMat);
      backLedge.position.set(0, 0.08, -0.98);
      group.add(backLedge);

      for (const lx of CONFIG.LANES) {
        this._addWarningPad(group, lx, 1.8, 0.5);
      }

      boxes.push({ x: 0, halfW: 3.9, minY: -0.2, maxY: 0.24, halfD: 0.78 });
    } else if (type === 'falling_tree') {
      severity = 0.36;
      for (let s = 0; s < 2; s++) {
        const pad = this._addWarningPad(group, 0, 0, 1);
        slots.push(pad);
        boxes.push({ x: 0, halfW: 0.88, minY: 0, maxY: 1.35, halfD: 0.58 });
      }

      const pivot = new THREE.Group();
      const trunk = new THREE.Mesh(this.shared.treeTrunkGeo, this.shared.barkMat);
      trunk.position.y = 2.2;
      trunk.castShadow = true;
      pivot.add(trunk);

      const br = new THREE.Mesh(this.shared.treeBranchGeo, this.shared.barkMat);
      br.position.set(-0.5, 3.1, 0);
      br.rotation.z = 0.65;
      pivot.add(br);

      group.add(pivot);
      animParts.push({
        kind: 'fall_tree',
        pivot,
        branch: br,
        side: -1,
        targetAngle: -(Math.PI / 2 - 0.14),
        progress: 0,
      });
    } else if (type === 'flying_spirits') {
      severity = 0.36;
      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 2.2, 2.4);

        const spirit = new THREE.Group();
        spirit.position.set(0, 1.1, -6.5);

        const core = new THREE.Mesh(this.shared.spiritCoreGeo, this.shared.spiritMat);
        spirit.add(core);

        const tail = new THREE.Mesh(this.shared.spiritTailGeo, this.shared.spiritMat);
        tail.rotation.x = -Math.PI / 2;
        tail.position.z = -0.8;
        spirit.add(tail);

        slot.add(spirit);
        group.add(slot);
        slots.push(slot);
        animParts.push({ kind: 'spirit_swoop', mesh: spirit, phase: s * 1.4 });
        boxes.push({
          x: 0,
          halfW: 0.78,
          minY: 0.35,
          maxY: 2.1,
          halfD: 0.62,
          followMesh: spirit,
        });
      }
    } else if (type === 'collapsing_tunnel') {
      severity = 0.48;
      safeIndicator = new THREE.Group();
      this._addSafeIndicator(safeIndicator, 0);
      group.add(safeIndicator);

      const top = new THREE.Mesh(this.shared.tunnelArchTopGeo, this.shared.stoneMat);
      top.position.set(0, 5.4, 0);
      top.castShadow = true;
      group.add(top);

      for (const s of [-1, 1]) {
        const wall = new THREE.Mesh(this.shared.tunnelWallGeo, this.shared.stoneMat);
        wall.position.set(s * 4.2, 2.7, 0);
        wall.castShadow = true;
        group.add(wall);
      }

      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1.1);

        const slab = new THREE.Mesh(
          this.shared.tunnelSlabGeo,
          this.shared.crackedStoneMat
        );
        slab.position.set(0, 4.4, 0);
        slab.castShadow = true;
        slot.add(slab);

        group.add(slot);
        slots.push(slot);
        animParts.push({ kind: 'slam_slab', mesh: slab, progress: 0 });
        boxes.push({ x: 0, halfW: 0.88, minY: 0, maxY: 2.75, halfD: 0.75 });
      }
    } else if (type === 'ghost_hands') {
      posture = 'jump';
      severity = 0.38;
      for (const lx of CONFIG.LANES) {
        this._addWarningPad(group, lx, 0, 0.85);

        const handGroup = new THREE.Group();
        handGroup.position.set(lx, -0.95, 0);

        for (let h = -1; h <= 1; h += 2) {
          const palm = new THREE.Mesh(this.shared.handPalmGeo, this.shared.handMat);
          palm.position.set(h * 0.42, 0.35, 0);
          handGroup.add(palm);

          for (let f = -1; f <= 1; f++) {
            const finger = new THREE.Mesh(this.shared.fingerGeo, this.shared.handMat);
            finger.position.set(h * 0.42 + f * 0.09, 0.72, 0);
            handGroup.add(finger);
          }
        }

        group.add(handGroup);
        animParts.push({ kind: 'erupt_hands', mesh: handGroup, progress: 0 });
      }
      boxes.push({ x: 0, halfW: 3.4, minY: 0, maxY: 1.02, halfD: 0.52 });
    } else if (type === 'fog_attack') {
      severity = 0.34;
      safeIndicator = new THREE.Group();
      this._addSafeIndicator(safeIndicator, 0);
      group.add(safeIndicator);

      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        for (let c = 0; c < 3; c++) {
          const cloud = new THREE.Mesh(this.shared.fogCloudGeo, this.shared.fogMat);
          cloud.position.set((c - 1) * 0.35, 1.1 + (c % 2) * 0.6, (c - 1) * 0.75);
          cloud.scale.set(1.05, 1.15, 1.25);
          slot.add(cloud);
          animParts.push({ kind: 'fog_swirl', mesh: cloud, phase: s + c });
        }

        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.88, minY: 0, maxY: 2.65, halfD: 1.15 });
      }
    }

    return {
      type,
      group,
      slots,
      safeIndicator,
      allBoxes: boxes,
      boxes: [],
      animParts,
      posture,
      severity,
      hit: false,
      dodged: false,
      nearMissCandidate: false,
      triggerSoundPlayed: false,
    };
  }

  _spawnEvent(type, difficulty, speed) {
    const pool = this.poolByType.get(type);
    const ev =
      pool && pool.length > 0 ? pool.pop() : this._createEventTemplate(type);

    const spawnZ = -Math.max(66, speed * 4.3);
    ev.group.position.set(0, 0, spawnZ);
    ev.hit = false;
    ev.dodged = false;
    ev.nearMissCandidate = false;
    ev.triggerSoundPlayed = false;
    ev.boxes.length = 0;

    // Reset animated sub-parts
    for (const part of ev.animParts) {
      if (part.kind === 'fall_pillar' || part.kind === 'fall_tree') {
        part.progress = 0;
        part.pivot.rotation.z = 0;
      } else if (part.kind === 'slam_slab') {
        part.progress = 0;
        part.mesh.position.y = 4.4;
      } else if (part.kind === 'erupt_hands') {
        part.progress = 0;
        part.mesh.position.y = -0.95;
      } else if (part.kind === 'spirit_swoop') {
        part.mesh.position.z = -6.5;
      }
    }

    if (type === 'fire_wall' || type === 'ghost_block' || type === 'flying_spirits') {
      const threshold = type === 'fire_wall' ? 0.35 : type === 'ghost_block' ? 0.45 : 0.3;
      const count = difficulty > threshold && Math.random() < 0.55 ? 2 : 1;
      const { blocked } = this._pickBlockedLanes(count);
      for (let i = 0; i < ev.slots.length; i++) {
        const active = i < blocked.length;
        ev.slots[i].visible = active;
        if (active) {
          const lx = CONFIG.LANES[blocked[i]];
          ev.slots[i].position.x = lx;
          ev.allBoxes[i].x = lx;
          ev.boxes.push(ev.allBoxes[i]);
        }
      }
    } else if (type === 'falling_pillar') {
      const { blocked } = this._pickBlockedLanes(1);
      const lx = CONFIG.LANES[blocked[0]];
      const sideSign = lx <= 0 ? -1 : 1;
      ev.slots[0].position.x = lx;
      ev.animParts[0].sideSign = sideSign;
      ev.animParts[0].pivot.position.set(sideSign * 1.4, 0, 0);
      ev.allBoxes[0].x = lx;
      ev.boxes.push(ev.allBoxes[0]);
    } else if (type === 'shadow_barrier') {
      const spanAll = difficulty > 0.25 || Math.random() < 0.7;
      const lanes = spanAll ? [0, 1, 2] : this._pickBlockedLanes(2).blocked;
      for (let i = 0; i < ev.slots.length; i++) {
        const active = i < lanes.length;
        ev.slots[i].visible = active;
        if (active) {
          const lx = CONFIG.LANES[lanes[i]];
          ev.slots[i].position.x = lx;
          ev.allBoxes[i].x = lx;
          ev.boxes.push(ev.allBoxes[i]);
        }
      }
    } else if (type === 'falling_tree') {
      const side = Math.random() < 0.5 ? -1 : 1;
      const blockedCount = difficulty > 0.45 && Math.random() < 0.5 ? 2 : 1;
      const blocked =
        side < 0
          ? blockedCount === 2
            ? [0, 1]
            : [0]
          : blockedCount === 2
          ? [1, 2]
          : [2];

      for (let i = 0; i < ev.slots.length; i++) {
        const active = i < blocked.length;
        ev.slots[i].visible = active;
        if (active) {
          const lx = CONFIG.LANES[blocked[i]];
          ev.slots[i].position.x = lx;
          ev.allBoxes[i].x = lx;
          ev.boxes.push(ev.allBoxes[i]);
        }
      }

      const treeAnim = ev.animParts[0];
      treeAnim.side = side;
      treeAnim.targetAngle = side * (Math.PI / 2 - 0.14);
      treeAnim.pivot.position.set(side * 4.2, 0, 0);
      treeAnim.branch.position.set(-side * 0.5, 3.1, 0);
      treeAnim.branch.rotation.z = side * 0.65;
    } else if (type === 'collapsing_tunnel' || type === 'fog_attack') {
      const { blocked, safe } = this._pickBlockedLanes(2);
      ev.safeIndicator.position.x = CONFIG.LANES[safe[0]];
      for (let i = 0; i < ev.slots.length; i++) {
        const lx = CONFIG.LANES[blocked[i]];
        ev.slots[i].position.x = lx;
        ev.allBoxes[i].x = lx;
        ev.boxes.push(ev.allBoxes[i]);
      }
    } else {
      // broken_bridge & ghost_hands span fixed lanes
      ev.boxes.push(ev.allBoxes[0]);
    }

    this.scene.add(ev.group);
    this.activeEvents.push(ev);

    this.lastPosture = ev.posture;
    this.onGhostSummon(type, EVENT_LABELS[type] || 'Danger Ahead!');
  }

  _releaseEvent(ev) {
    this.scene.remove(ev.group);
    const pool = this.poolByType.get(ev.type);
    if (pool) {
      pool.push(ev);
    }
  }

  _animateEvent(ev, dt, speed) {
    const z = ev.group.position.z;

    for (const part of ev.animParts) {
      if (part.kind === 'flame') {
        const s = 0.88 + Math.sin(this.elapsed * 16 + part.phase * 2.1) * 0.22;
        part.mesh.scale.set(1, s, 1);
      } else if (part.kind === 'pulse_y') {
        part.mesh.position.y =
          part.baseY + Math.sin(this.elapsed * 5) * part.amp;
      } else if (part.kind === 'hover') {
        part.mesh.position.y =
          part.baseY + Math.sin(this.elapsed * 4.2 + part.phase) * 0.14;
      } else if (part.kind === 'fall_pillar') {
        if (z > -40 && part.progress < 1) {
          if (part.progress === 0 && !ev.triggerSoundPlayed) {
            ev.triggerSoundPlayed = true;
            this.onObstacleTrigger(ev.type);
          }
          part.progress = Math.min(1, part.progress + dt * 2.2);
          const eased = part.progress * part.progress;
          part.pivot.rotation.z =
            part.sideSign * eased * (Math.PI / 2 - 0.05);
        }
      } else if (part.kind === 'fall_tree') {
        if (z > -42 && part.progress < 1) {
          if (part.progress === 0 && !ev.triggerSoundPlayed) {
            ev.triggerSoundPlayed = true;
            this.onObstacleTrigger(ev.type);
          }
          part.progress = Math.min(1, part.progress + dt * 2.1);
          const eased = part.progress * part.progress;
          part.pivot.rotation.z = eased * part.targetAngle;
        }
      } else if (part.kind === 'slam_slab') {
        if (z > -36 && part.progress < 1) {
          if (part.progress === 0 && !ev.triggerSoundPlayed) {
            ev.triggerSoundPlayed = true;
            this.onObstacleTrigger(ev.type);
          }
          part.progress = Math.min(1, part.progress + dt * 2.6);
          const eased = part.progress * part.progress;
          part.mesh.position.y = THREE.MathUtils.lerp(4.4, 1.38, eased);
        }
      } else if (part.kind === 'erupt_hands') {
        if (z > -34 && part.progress < 1) {
          if (part.progress === 0 && !ev.triggerSoundPlayed) {
            ev.triggerSoundPlayed = true;
            this.onObstacleTrigger(ev.type);
          }
          part.progress = Math.min(1, part.progress + dt * 2.8);
          part.mesh.position.y = THREE.MathUtils.lerp(-0.95, 0.05, part.progress);
        }
      } else if (part.kind === 'spirit_swoop') {
        if (z > -45 && !ev.triggerSoundPlayed) {
          ev.triggerSoundPlayed = true;
          this.onObstacleTrigger(ev.type);
        }
        // Swoop forward relative to segment at modest extra velocity
        part.mesh.position.z += speed * 0.25 * dt;
        part.mesh.position.y =
          1.08 + Math.sin(this.elapsed * 6 + part.phase) * 0.24;
      } else if (part.kind === 'fog_swirl') {
        if (z > -42 && !ev.triggerSoundPlayed) {
          ev.triggerSoundPlayed = true;
          this.onObstacleTrigger(ev.type);
        }
        part.mesh.rotation.y += dt * 1.4;
        part.mesh.rotation.z += dt * 0.9;
      }
    }

    // Immediate trigger sound for static-spawned hazards as they enter near view
    if (!ev.triggerSoundPlayed && z > -36 &&
      (ev.type === 'fire_wall' || ev.type === 'shadow_barrier' || ev.type === 'ghost_block' || ev.type === 'broken_bridge')
    ) {
      ev.triggerSoundPlayed = true;
      this.onObstacleTrigger(ev.type);
    }
  }

  /**
   * Returns lane indices [0, 1, 2] that are clear of obstacle boxes near zPos.
   * Used by PickupManager to spawn coins and power-ups safely.
   * @param {number} zPos
   * @returns {number[]}
   */
  getSafeLanesAtZ(zPos) {
    const safe = [];
    for (let laneIdx = 0; laneIdx < CONFIG.LANES.length; laneIdx++) {
      const lx = CONFIG.LANES[laneIdx];
      let blocked = false;
      for (const ev of this.activeEvents) {
        if (Math.abs(ev.group.position.z - zPos) > 6.5) continue;
        for (const box of ev.boxes) {
          if (Math.abs(lx - box.x) <= box.halfW + 0.2) {
            blocked = true;
            break;
          }
        }
        if (blocked) break;
      }
      if (!blocked) safe.push(laneIdx);
    }
    return safe;
  }

  /**
   * Advances obstacle scrolling, ScenarioManager spawning, animations, and AABB collision detection.
   * @param {number} dt
   * @param {number} speed
   * @param {boolean} isPlaying
   * @param {number} totalDistance
   * @param {THREE.Box3} playerBox
   * @param {boolean} isInvulnerable
   * @param {string | null} [biomeId]
   */
  update(dt, speed, isPlaying, totalDistance, playerBox, isInvulnerable, biomeId = null) {
    this.elapsed += dt;
    if (!isPlaying || speed <= 0) return;

    const difficulty = this.getDifficulty(totalDistance, speed);

    // ScenarioManager spawning with guaranteed fair reaction gap
    this.distanceSinceLastSpawn += speed * dt;
    if (this.distanceSinceLastSpawn >= this.nextSpawnDistance) {
      const nextType = this._selectNextEventType(totalDistance, difficulty, biomeId);
      this._spawnEvent(nextType, difficulty, speed);
      this.distanceSinceLastSpawn = 0;

      // Minimum gap scales cleanly with current speed so impossible combinations never occur
      const reactionSeconds = THREE.MathUtils.lerp(2.35, 1.45, difficulty);
      const postureBonus =
        this.lastPosture === 'jump' || this.lastPosture === 'slide' ? 4.5 : 0;
      this.nextSpawnDistance = Math.max(
        20,
        speed * reactionSeconds + postureBonus
      );
    }

    // Scroll, animate, collide, and despawn safely
    for (let i = this.activeEvents.length - 1; i >= 0; i--) {
      const ev = this.activeEvents[i];
      ev.group.position.z += speed * dt;

      this._animateEvent(ev, dt, speed);

      const evZ = ev.group.position.z;

      // Collision & near-miss check near player z=0
      if (!ev.hit) {
        for (const box of ev.boxes) {
          const boxCenterZ = box.followMesh
            ? evZ + box.followMesh.position.z
            : evZ;
          if (Math.abs(boxCenterZ) > 2.2) continue;

          this._tempMin.set(
            box.x - box.halfW,
            box.minY,
            boxCenterZ - box.halfD
          );
          this._tempMax.set(
            box.x + box.halfW,
            box.maxY,
            boxCenterZ + box.halfD
          );
          this._tempBox.set(this._tempMin, this._tempMax);

          if (!isInvulnerable && playerBox.intersectsBox(this._tempBox)) {
            ev.hit = true;
            this.onHit(ev.severity, ev.type);
            break;
          }

          // Check close-clearance near miss without colliding
          if (!ev.nearMissCandidate) {
            this._tempBox.expandByScalar(0.55);
            if (playerBox.intersectsBox(this._tempBox)) {
              ev.nearMissCandidate = true;
            }
          }
        }
      }

      // Count clean dodge (and near-miss bonus) once obstacle clears behind player
      if (!ev.hit && !ev.dodged && evZ > 2.2) {
        ev.dodged = true;
        this.dodgedCount += 1;
        this.onDodge(ev.type);
        if (ev.nearMissCandidate) {
          this.onNearMiss(ev.type);
        }
      }

      // Safely remove from scene and return to pool once behind camera
      if (evZ > 12) {
        this.activeEvents.splice(i, 1);
        this._releaseEvent(ev);
      }
    }
  }

  reset() {
    while (this.activeEvents.length > 0) {
      const ev = this.activeEvents.pop();
      this._releaseEvent(ev);
    }
    this.distanceSinceLastSpawn = 0;
    this.nextSpawnDistance = 20;
    this.lastPosture = 'any';
    this.dodgedCount = 0;
  }

  dispose() {
    this.reset();
    for (const item of this.disposables) {
      if (item && typeof item.dispose === 'function') {
        item.dispose();
      }
    }
    this.disposables.length = 0;
  }
}
