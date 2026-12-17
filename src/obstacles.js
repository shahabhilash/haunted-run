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
  'rolling_stone',
  'hanging_chains',
  'ancient_gate',
  'narrow_passage',
  'underground_crystal',
  'cracked_road',
  'collapsing_platform',
  'broken_stairs',
  'falling_wood_bridge',
];

// Direct serious collisions end the run without shield; lighter grazes escalate ghost pressure rapidly
const OBSTACLE_SEVERITY = {
  fire_wall: 0.62,
  falling_pillar: 0.68,
  shadow_barrier: 0.44,
  ghost_block: 0.6,
  broken_bridge: 0.74,
  falling_tree: 0.64,
  flying_spirits: 0.44,
  collapsing_tunnel: 0.76,
  ghost_hands: 0.46,
  fog_attack: 0.36,
  rolling_stone: 0.7,
  hanging_chains: 0.42,
  ancient_gate: 0.74,
  narrow_passage: 0.66,
  underground_crystal: 0.62,
  cracked_road: 0.42,
  collapsing_platform: 0.7,
  broken_stairs: 0.6,
  falling_wood_bridge: 0.72,
};

export const ROUTE_CONFIGS = {
  left: {
    id: 'left',
    label: 'Left Route: Crypt Passage',
    color: 0x4de8ff,
    obstacles: [
      'hanging_chains',
      'narrow_passage',
      'underground_crystal',
      'broken_bridge',
      'fog_attack',
      'ghost_hands',
    ],
  },
  center: {
    id: 'center',
    label: 'Center Route: Ruined Bridges',
    color: 0xffb84d,
    obstacles: [
      'rolling_stone',
      'cracked_road',
      'broken_stairs',
      'collapsing_platform',
      'falling_pillar',
      'shadow_barrier',
    ],
  },
  right: {
    id: 'right',
    label: 'Right Route: Inferno Timber',
    color: 0xff455a,
    obstacles: [
      'fire_wall',
      'falling_wood_bridge',
      'falling_tree',
      'ancient_gate',
      'ghost_block',
      'flying_spirits',
    ],
  },
};

const EVENT_LABELS = {
  fire_wall: 'Fire Barrier — Switch Lanes!',
  falling_pillar: 'Broken Temple Pillar — Dodge!',
  shadow_barrier: 'Shadow Barrier — Slide!',
  ghost_block: 'Phantom Blocking Path — Switch Lanes!',
  broken_bridge: 'Missing Bridge Section — Jump!',
  falling_tree: 'Fallen Tree — Dodge!',
  flying_spirits: 'Flying Spirits — Avoid!',
  collapsing_tunnel: 'Collapsing Tunnel — Follow Safe Light!',
  ghost_hands: 'Ghost Hands — Jump!',
  fog_attack: 'Fog Attack — Follow Glowing Path!',
  rolling_stone: 'Rolling Stone — Switch Lanes!',
  hanging_chains: 'Hanging Chains — Slide!',
  ancient_gate: 'Ancient Stone Gate — Take Open Arch!',
  narrow_passage: 'Narrow Passage — Follow Lit Lane!',
  underground_crystal: 'Crystal Spires — Dodge!',
  cracked_road: 'Cracked Stone Road — Jump or Dodge!',
  collapsing_platform: 'Collapsing Platforms — Stay on Lit Slab!',
  broken_stairs: 'Broken Stairs — Jump or Switch Lanes!',
  falling_wood_bridge: 'Falling Wooden Bridge — Jump!',
  branching_route: 'Split Path Ahead — Choose Left, Center, or Right Route!',
};

/**
 * Pooled Obstacle, Broken-Path, Branching-Route & ScenarioManager System.
 * Collision volumes match visible solid geometry with zero invisible hits.
 */
export class ObstacleManager {
  /**
   * @param {THREE.Scene} scene
   * @param {{
   *   onGhostSummon?: (type: string, label: string) => void,
   *   onObstacleTrigger?: (type: string) => void,
   *   onHit?: (severity: number, type: string) => void,
   *   onDodge?: (type: string) => void,
   *   onNearMiss?: (type: string) => void,
   *   onRouteSelect?: (routeId: 'left' | 'center' | 'right', routeLabel: string) => void
   * }} [callbacks]
   */
  constructor(scene, callbacks = {}) {
    this.scene = scene;
    this.onGhostSummon = callbacks.onGhostSummon || (() => {});
    this.onObstacleTrigger = callbacks.onObstacleTrigger || (() => {});
    this.onHit = callbacks.onHit || (() => {});
    this.onDodge = callbacks.onDodge || (() => {});
    this.onNearMiss = callbacks.onNearMiss || (() => {});
    this.onRouteSelect = callbacks.onRouteSelect || (() => {});

    this.disposables = [];
    this.activeEvents = [];
    this.poolByType = new Map();
    for (const type of [...OBSTACLE_TYPES, 'branching_route']) {
      this.poolByType.set(type, []);
    }

    this.elapsed = 0;
    this.distanceSinceLastSpawn = 0;
    this.nextSpawnDistance = 22;
    this.distanceSinceBranch = 0;
    this.nextBranchDistance = 85;
    this.activeRoute = null;
    this.routeRemainingEvents = 0;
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
      // Warning & Path Indicators
      dangerGlowMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xff2b3d,
          transparent: true,
          opacity: 0.56,
          side: THREE.DoubleSide,
        })
      ),
      safePathMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xffb84d,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
        })
      ),
      routeLeftMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x4de8ff,
          transparent: true,
          opacity: 0.8,
          side: THREE.DoubleSide,
        })
      ),
      routeCenterMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xffb84d,
          transparent: true,
          opacity: 0.8,
          side: THREE.DoubleSide,
        })
      ),
      routeRightMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xff455a,
          transparent: true,
          opacity: 0.8,
          side: THREE.DoubleSide,
        })
      ),
      warningPadGeo: this._track(new THREE.PlaneGeometry(1.75, 3.0)),
      safeStripGeo: this._track(new THREE.PlaneGeometry(1.2, 4.8)),
      chevronGeo: this._track(new THREE.ConeGeometry(0.3, 0.52, 3)),

      // Stone, Wood, Iron, Crystal Materials
      stoneMat: this._track(
        new THREE.MeshStandardMaterial({ color: 0x353b4a, roughness: 0.9 })
      ),
      crackedStoneMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x3d2830,
          emissive: 0x420a14,
          emissiveIntensity: 0.45,
          roughness: 0.85,
        })
      ),
      woodMat: this._track(
        new THREE.MeshStandardMaterial({ color: 0x463022, roughness: 0.92 })
      ),
      ironMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x222630,
          roughness: 0.45,
          metalness: 0.75,
        })
      ),
      barkMat: this._track(
        new THREE.MeshStandardMaterial({ color: CONFIG.COLORS.BARK, roughness: 0.95 })
      ),
      crystalMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x70e8ff,
          emissive: 0x1ea6ff,
          emissiveIntensity: 1.7,
          roughness: 0.25,
        })
      ),
      fireMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xff5a20,
          emissive: 0xff2412,
          emissiveIntensity: 2.4,
          transparent: true,
          opacity: 0.9,
          roughness: 0.25,
        })
      ),
      fireCoreMat: this._track(
        new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9 })
      ),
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
      phantomMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x0c0e18,
          emissive: 0x4a0b1d,
          emissiveIntensity: 0.95,
          transparent: true,
          opacity: 0.9,
        })
      ),
      eyeGlowMat: this._track(new THREE.MeshBasicMaterial({ color: 0xff2238 })),
      chasmMat: this._track(
        new THREE.MeshBasicMaterial({ color: 0x030408, side: THREE.DoubleSide })
      ),
      spiritMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x8be4ff,
          emissive: 0x4e7eff,
          emissiveIntensity: 1.9,
          transparent: true,
          opacity: 0.88,
        })
      ),
      handMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x8899b8,
          emissive: 0x3b1838,
          emissiveIntensity: 1.1,
          transparent: true,
          opacity: 0.9,
        })
      ),
      fogMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x1e1830,
          emissive: 0x26103b,
          emissiveIntensity: 0.75,
          transparent: true,
          opacity: 0.82,
          roughness: 1,
        })
      ),

      // Geometries matching visual bounds accurately
      fireBaseGeo: this._track(new THREE.BoxGeometry(1.7, 0.24, 0.75)),
      flameConeGeo: this._track(new THREE.ConeGeometry(0.4, 2.35, 5)),
      pillarColGeo: this._track(new THREE.CylinderGeometry(0.42, 0.48, 3.5, 8)),
      shadowPostGeo: this._track(new THREE.CylinderGeometry(0.14, 0.18, 2.8, 6)),
      shadowBeamGeo: this._track(new THREE.BoxGeometry(2.15, 1.65, 0.52)),
      phantomBodyGeo: this._track(new THREE.ConeGeometry(0.54, 2.4, 7)),
      phantomHeadGeo: this._track(new THREE.SphereGeometry(0.25, 8, 8)),
      phantomEyeGeo: this._track(new THREE.SphereGeometry(0.05, 6, 6)),
      chasmGeo: this._track(new THREE.PlaneGeometry(7.9, 1.75)),
      ledgeGeo: this._track(new THREE.BoxGeometry(7.9, 0.16, 0.32)),
      treeTrunkGeo: this._track(new THREE.CylinderGeometry(0.24, 0.4, 4.3, 7)),
      treeBranchGeo: this._track(new THREE.CylinderGeometry(0.08, 0.15, 1.5, 5)),
      spiritCoreGeo: this._track(new THREE.SphereGeometry(0.34, 10, 10)),
      spiritTailGeo: this._track(new THREE.ConeGeometry(0.28, 1.25, 6)),
      tunnelArchTopGeo: this._track(new THREE.BoxGeometry(9.2, 0.85, 1.35)),
      tunnelWallGeo: this._track(new THREE.BoxGeometry(0.9, 5.4, 1.35)),
      tunnelSlabGeo: this._track(new THREE.BoxGeometry(1.85, 2.7, 1.15)),
      handPalmGeo: this._track(new THREE.BoxGeometry(0.3, 0.45, 0.14)),
      fingerGeo: this._track(new THREE.ConeGeometry(0.05, 0.55, 4)),
      fogCloudGeo: this._track(new THREE.DodecahedronGeometry(0.95, 0)),

      // New Precision Obstacles & Broken Path Geometries
      boulderGeo: this._track(new THREE.DodecahedronGeometry(0.8, 1)),
      chainBeamGeo: this._track(new THREE.BoxGeometry(8.2, 0.36, 0.36)),
      chainLinkGeo: this._track(new THREE.CylinderGeometry(0.05, 0.05, 1.35, 6)),
      censerGeo: this._track(new THREE.OctahedronGeometry(0.32, 0)),
      gatePillarGeo: this._track(new THREE.BoxGeometry(0.45, 4.8, 0.9)),
      gateDoorGeo: this._track(new THREE.BoxGeometry(1.85, 2.8, 0.6)),
      passageWallGeo: this._track(new THREE.BoxGeometry(1.9, 3.6, 3.4)),
      crystalSpireGeo: this._track(new THREE.ConeGeometry(0.42, 1.85, 5)),
      crackedSlabGeo: this._track(new THREE.BoxGeometry(1.8, 0.32, 1.5)),
      platformGeo: this._track(new THREE.BoxGeometry(1.95, 0.3, 2.4)),
      stairGeo: this._track(new THREE.BoxGeometry(1.8, 0.42, 0.65)),
      woodPlankGeo: this._track(new THREE.BoxGeometry(1.85, 0.14, 0.45)),
      routePillarGeo: this._track(new THREE.CylinderGeometry(0.14, 0.18, 4.0, 6)),
      routeArchGeo: this._track(new THREE.BoxGeometry(2.1, 0.32, 0.4)),
    };
  }

  _warmUpPool() {
    for (const type of OBSTACLE_TYPES) {
      const pool = this.poolByType.get(type);
      for (let i = 0; i < 2; i++) {
        pool.push(this._createEventTemplate(type));
      }
    }
    this.poolByType.get('branching_route').push(this._createBranchingRouteTemplate());
  }

  getDifficulty(distance, speed, elapsedTime = null) {
    const t = elapsedTime !== null ? elapsedTime : distance / 13.5;
    const timeFactor = THREE.MathUtils.clamp(t / 120, 0, 1);
    const speedFactor = THREE.MathUtils.clamp(
      (speed - CONFIG.RUN_SPEED) / (CONFIG.MAX_RUN_SPEED - CONFIG.RUN_SPEED),
      0,
      1
    );
    return THREE.MathUtils.clamp(timeFactor * 0.65 + speedFactor * 0.35, 0, 1);
  }

  _selectNextEventType(distance, difficulty, biomeId = null, elapsedTime = null) {
    // Active branching route determines obstacle theme for its duration
    if (this.activeRoute && this.routeRemainingEvents > 0) {
      const routePool = ROUTE_CONFIGS[this.activeRoute].obstacles;
      this.routeRemainingEvents -= 1;
      if (this.routeRemainingEvents === 0) {
        this.activeRoute = null;
      }
      return routePool[Math.floor(Math.random() * routePool.length)];
    }

    const t = elapsedTime !== null ? elapsedTime : distance / 13.5;

    let pool;
    if (t < 30 && distance < 380) {
      // 0-30s: Simple, immediately readable obstacles
      pool = ['fire_wall', 'ghost_block', 'shadow_barrier', 'broken_bridge'];
    } else if (t < 60 && distance < 860) {
      // 30-60s: Moderate lane-switching & agility hazards
      pool = [
        'fire_wall',
        'ghost_block',
        'shadow_barrier',
        'broken_bridge',
        'falling_tree',
        'flying_spirits',
        'rolling_stone',
        'ghost_hands',
      ];
    } else if (t < 90 && distance < 1450) {
      // 60-90s: Falling objects & complex obstacle variety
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
        'rolling_stone',
        'hanging_chains',
        'cracked_road',
        'collapsing_platform',
        'falling_wood_bridge',
      ];
    } else {
      // 90-120s & 120s+ Extreme Survival: full hazard repertoire
      pool = OBSTACLE_TYPES;
    }

    const biome = biomeId
      ? CONFIG.BIOMES.find((b) => b.id === biomeId)
      : null;
    if (biome && t >= 30 && Math.random() < 0.55) {
      const biomePool = biome.obstacles.filter((obs) => pool.includes(obs));
      if (biomePool.length > 0) {
        pool = biomePool;
      }
    }

    const candidates = pool.filter((type) => {
      const isJump =
        type === 'broken_bridge' ||
        type === 'ghost_hands' ||
        type === 'falling_wood_bridge';
      const isSlide = type === 'shadow_barrier' || type === 'hanging_chains';
      if (this.lastPosture === 'jump' && isJump) return Math.random() > 0.65;
      if (this.lastPosture === 'slide' && isSlide) return Math.random() > 0.65;
      return true;
    });

    const chosenList = candidates.length > 0 ? candidates : pool;
    return chosenList[Math.floor(Math.random() * chosenList.length)];
  }

  _pickBlockedLanes(maxBlocked) {
    const indices = [0, 1, 2];
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    const count = Math.min(maxBlocked, 2); // Never block all 3 lanes on lane-dodge hazards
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

  _addSafeIndicator(group, laneX, mat = this.shared.safePathMat) {
    const strip = new THREE.Mesh(this.shared.safeStripGeo, mat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(laneX, 0.03, 0);
    group.add(strip);

    for (let c = -1; c <= 1; c++) {
      const chev = new THREE.Mesh(this.shared.chevronGeo, mat);
      chev.rotation.x = -Math.PI / 2;
      chev.position.set(laneX, 0.06, c * 1.45);
      group.add(chev);
    }
  }

  _createBranchingRouteTemplate() {
    const group = new THREE.Group();
    const laneMats = [
      this.shared.routeLeftMat,
      this.shared.routeCenterMat,
      this.shared.routeRightMat,
    ];

    for (let i = 0; i < 3; i++) {
      const lx = CONFIG.LANES[i];
      const mat = laneMats[i];
      this._addSafeIndicator(group, lx, mat);

      for (const s of [-1, 1]) {
        const pillar = new THREE.Mesh(this.shared.routePillarGeo, this.shared.stoneMat);
        pillar.position.set(lx + s * 0.96, 2.0, 0);
        group.add(pillar);
      }

      const arch = new THREE.Mesh(this.shared.routeArchGeo, mat);
      arch.position.set(lx, 4.05, 0);
      group.add(arch);
    }

    return {
      type: 'branching_route',
      group,
      slots: [],
      safeIndicator: null,
      allBoxes: [],
      boxes: [],
      animParts: [],
      posture: 'any',
      severity: 0,
      hit: false,
      dodged: false,
      nearMissCandidate: false,
      routeSelected: false,
      triggerSoundPlayed: false,
    };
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
          flame.position.set(f * 0.5, 1.25, 0);
          slot.add(flame);
          animParts.push({ kind: 'flame', mesh: flame, phase: s + f });
        }
        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.76, minY: 0, maxY: 2.5, halfD: 0.45 });
      }
    } else if (type === 'falling_pillar') {
      severity = 0.38;
      const slot = new THREE.Group();
      this._addWarningPad(slot, 0, 0, 1.2);
      const pivot = new THREE.Group();
      const col = new THREE.Mesh(this.shared.pillarColGeo, this.shared.stoneMat);
      col.position.set(0, 1.75, 0);
      col.castShadow = true;
      pivot.add(col);
      slot.add(pivot);
      group.add(slot);
      slots.push(slot);
      animParts.push({ kind: 'fall_pillar', pivot, sideSign: 1, progress: 0 });
      boxes.push({ x: 0, halfW: 0.78, minY: 0, maxY: 1.55, halfD: 0.55 });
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
        boxes.push({ x: 0, halfW: 0.85, minY: 1.08, maxY: 2.75, halfD: 0.42 });
      }
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(this.shared.shadowPostGeo, this.shared.stoneMat);
        post.position.set(side * 3.85, 1.4, 0);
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
        boxes.push({ x: 0, halfW: 0.74, minY: 0, maxY: 2.6, halfD: 0.48 });
      }
    } else if (type === 'broken_bridge') {
      posture = 'jump';
      severity = 0.42;
      const chasm = new THREE.Mesh(this.shared.chasmGeo, this.shared.chasmMat);
      chasm.rotation.x = -Math.PI / 2;
      chasm.position.set(0, 0.03, 0);
      group.add(chasm);

      const frontLedge = new THREE.Mesh(this.shared.ledgeGeo, this.shared.crackedStoneMat);
      frontLedge.position.set(0, 0.08, 0.94);
      group.add(frontLedge);
      const backLedge = new THREE.Mesh(this.shared.ledgeGeo, this.shared.crackedStoneMat);
      backLedge.position.set(0, 0.08, -0.94);
      group.add(backLedge);

      for (const lx of CONFIG.LANES) {
        this._addWarningPad(group, lx, 1.75, 0.5);
      }
      boxes.push({ x: 0, halfW: 3.85, minY: -0.2, maxY: 0.22, halfD: 0.72 });
    } else if (type === 'falling_tree') {
      severity = 0.36;
      for (let s = 0; s < 2; s++) {
        const pad = this._addWarningPad(group, 0, 0, 1);
        slots.push(pad);
        boxes.push({ x: 0, halfW: 0.78, minY: 0, maxY: 1.3, halfD: 0.5 });
      }
      const pivot = new THREE.Group();
      const trunk = new THREE.Mesh(this.shared.treeTrunkGeo, this.shared.barkMat);
      trunk.position.y = 2.15;
      trunk.castShadow = true;
      pivot.add(trunk);
      const br = new THREE.Mesh(this.shared.treeBranchGeo, this.shared.barkMat);
      br.position.set(-0.5, 3.0, 0);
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
        spirit.add(new THREE.Mesh(this.shared.spiritCoreGeo, this.shared.spiritMat));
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
          halfW: 0.68,
          minY: 0.4,
          maxY: 2.0,
          halfD: 0.55,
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
      group.add(top);
      for (const s of [-1, 1]) {
        const wall = new THREE.Mesh(this.shared.tunnelWallGeo, this.shared.stoneMat);
        wall.position.set(s * 4.2, 2.7, 0);
        group.add(wall);
      }
      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1.1);
        const slab = new THREE.Mesh(this.shared.tunnelSlabGeo, this.shared.crackedStoneMat);
        slab.position.set(0, 4.4, 0);
        slab.castShadow = true;
        slot.add(slab);
        group.add(slot);
        slots.push(slot);
        animParts.push({ kind: 'slam_slab', mesh: slab, progress: 0 });
        boxes.push({ x: 0, halfW: 0.78, minY: 0, maxY: 2.65, halfD: 0.6 });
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
      boxes.push({ x: 0, halfW: 3.35, minY: 0, maxY: 0.98, halfD: 0.46 });
    } else if (type === 'fog_attack') {
      severity = 0.34;
      safeIndicator = new THREE.Group();
      this._addSafeIndicator(safeIndicator, 0);
      group.add(safeIndicator);
      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        for (let c = 0; c < 3; c++) {
          const cloud = new THREE.Mesh(this.shared.fogCloudGeo, this.shared.fogMat);
          cloud.position.set((c - 1) * 0.3, 1.1 + (c % 2) * 0.55, (c - 1) * 0.65);
          slot.add(cloud);
          animParts.push({ kind: 'fog_swirl', mesh: cloud, phase: s + c });
        }
        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.76, minY: 0, maxY: 2.55, halfD: 0.95 });
      }
    } else if (type === 'rolling_stone') {
      severity = 0.42;
      const slot = new THREE.Group();
      this._addWarningPad(slot, 0, 1.8, 2.6);
      const boulder = new THREE.Mesh(this.shared.boulderGeo, this.shared.stoneMat);
      boulder.position.set(0, 0.8, -5.5);
      boulder.castShadow = true;
      slot.add(boulder);
      group.add(slot);
      slots.push(slot);
      animParts.push({ kind: 'roll_stone', mesh: boulder });
      boxes.push({
        x: 0,
        halfW: 0.68,
        minY: 0,
        maxY: 1.55,
        halfD: 0.68,
        followMesh: boulder,
      });
    } else if (type === 'hanging_chains') {
      posture = 'slide';
      severity = 0.36;
      const beam = new THREE.Mesh(this.shared.chainBeamGeo, this.shared.ironMat);
      beam.position.set(0, 3.3, 0);
      group.add(beam);

      for (let s = 0; s < 3; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 0.85);
        const pivot = new THREE.Group();
        pivot.position.set(0, 3.25, 0);
        const chain = new THREE.Mesh(this.shared.chainLinkGeo, this.shared.ironMat);
        chain.position.y = -0.68;
        pivot.add(chain);
        const censer = new THREE.Mesh(this.shared.censerGeo, this.shared.crackedStoneMat);
        censer.position.y = -1.65;
        censer.scale.set(1.6, 1.6, 1.6);
        pivot.add(censer);
        slot.add(pivot);

        const arrow = new THREE.Mesh(this.shared.chevronGeo, this.shared.safePathMat);
        arrow.rotation.x = Math.PI;
        arrow.position.set(0, 0.65, 0.35);
        slot.add(arrow);

        group.add(slot);
        slots.push(slot);
        animParts.push({ kind: 'swing_chain', pivot, phase: s * 1.1 });
        boxes.push({ x: 0, halfW: 0.78, minY: 1.06, maxY: 2.8, halfD: 0.42 });
      }
    } else if (type === 'ancient_gate') {
      severity = 0.44;
      safeIndicator = new THREE.Group();
      this._addSafeIndicator(safeIndicator, 0);
      group.add(safeIndicator);

      const arch = new THREE.Mesh(this.shared.tunnelArchTopGeo, this.shared.stoneMat);
      arch.position.set(0, 4.9, 0);
      group.add(arch);

      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1.0);
        for (const pSide of [-1, 1]) {
          const gp = new THREE.Mesh(this.shared.gatePillarGeo, this.shared.stoneMat);
          gp.position.set(pSide * 0.92, 2.4, 0);
          slot.add(gp);
        }
        const door = new THREE.Mesh(this.shared.gateDoorGeo, this.shared.crackedStoneMat);
        door.position.set(0, 4.0, 0);
        door.castShadow = true;
        slot.add(door);
        group.add(slot);
        slots.push(slot);
        animParts.push({ kind: 'slam_slab', mesh: door, progress: 0 });
        boxes.push({ x: 0, halfW: 0.82, minY: 0, maxY: 2.7, halfD: 0.45 });
      }
    } else if (type === 'narrow_passage') {
      severity = 0.42;
      safeIndicator = new THREE.Group();
      this._addSafeIndicator(safeIndicator, 0);
      group.add(safeIndicator);

      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1.5);
        const wall = new THREE.Mesh(this.shared.passageWallGeo, this.shared.stoneMat);
        wall.position.set(0, 1.8, 0);
        wall.castShadow = true;
        slot.add(wall);
        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.82, minY: 0, maxY: 3.2, halfD: 1.55 });
      }
    } else if (type === 'underground_crystal') {
      severity = 0.36;
      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 0.95);
        for (let c = -1; c <= 1; c++) {
          const spire = new THREE.Mesh(this.shared.crystalSpireGeo, this.shared.crystalMat);
          spire.position.set(c * 0.45, 0.85, (c % 2) * 0.22);
          spire.rotation.z = c * 0.18;
          slot.add(spire);
        }
        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.76, minY: 0, maxY: 1.7, halfD: 0.45 });
      }
    } else if (type === 'cracked_road') {
      severity = 0.34;
      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1.1);
        const slab1 = new THREE.Mesh(this.shared.crackedSlabGeo, this.shared.crackedStoneMat);
        slab1.position.set(0, 0.26, 0.45);
        slab1.rotation.x = -0.35;
        const slab2 = new THREE.Mesh(this.shared.crackedSlabGeo, this.shared.crackedStoneMat);
        slab2.position.set(0, 0.26, -0.45);
        slab2.rotation.x = 0.35;
        slot.add(slab1, slab2);
        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.78, minY: 0, maxY: 0.72, halfD: 0.75 });
      }
    } else if (type === 'collapsing_platform') {
      severity = 0.4;
      safeIndicator = new THREE.Group();
      this._addSafeIndicator(safeIndicator, 0);
      group.add(safeIndicator);

      const chasm = new THREE.Mesh(this.shared.chasmGeo, this.shared.chasmMat);
      chasm.rotation.x = -Math.PI / 2;
      chasm.position.set(0, 0.02, 0);
      group.add(chasm);

      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1.2);
        const plat = new THREE.Mesh(this.shared.platformGeo, this.shared.crackedStoneMat);
        plat.position.set(0, 0.06, 0);
        slot.add(plat);
        group.add(slot);
        slots.push(slot);
        animParts.push({ kind: 'drop_platform', mesh: plat, progress: 0 });
        boxes.push({ x: 0, halfW: 0.82, minY: -0.2, maxY: 0.24, halfD: 0.95 });
      }
    } else if (type === 'broken_stairs') {
      severity = 0.36;
      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1.2);
        for (let st = 0; st < 2; st++) {
          const step = new THREE.Mesh(this.shared.stairGeo, this.shared.stoneMat);
          step.position.set(0, 0.21 + st * 0.35, 0.55 - st * 1.1);
          slot.add(step);
        }
        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.78, minY: 0, maxY: 0.88, halfD: 0.8 });
      }
    } else if (type === 'falling_wood_bridge') {
      posture = 'jump';
      severity = 0.4;
      const chasm = new THREE.Mesh(this.shared.chasmGeo, this.shared.chasmMat);
      chasm.rotation.x = -Math.PI / 2;
      chasm.position.set(0, 0.02, 0);
      group.add(chasm);

      for (const lx of CONFIG.LANES) {
        this._addWarningPad(group, lx, 1.6, 0.5);
        for (let p = -1; p <= 1; p += 2) {
          const plank = new THREE.Mesh(this.shared.woodPlankGeo, this.shared.woodMat);
          plank.position.set(lx, 0.06, p * 0.55);
          group.add(plank);
          animParts.push({ kind: 'drop_plank', mesh: plank, dir: p, progress: 0 });
        }
      }
      boxes.push({ x: 0, halfW: 3.85, minY: -0.2, maxY: 0.22, halfD: 0.72 });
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
      severity: OBSTACLE_SEVERITY[type] ?? severity,
      hit: false,
      dodged: false,
      nearMissCandidate: false,
      routeSelected: false,
      triggerSoundPlayed: false,
    };
  }

  _spawnEvent(type, difficulty, speed) {
    const pool = this.poolByType.get(type);
    const ev =
      pool && pool.length > 0
        ? pool.pop()
        : type === 'branching_route'
        ? this._createBranchingRouteTemplate()
        : this._createEventTemplate(type);

    const spawnZ = -Math.max(66, speed * 4.4);
    ev.group.position.set(0, 0, spawnZ);
    ev.hit = false;
    ev.dodged = false;
    ev.nearMissCandidate = false;
    ev.routeSelected = false;
    ev.triggerSoundPlayed = false;
    ev.boxes.length = 0;

    for (const part of ev.animParts) {
      if (part.kind === 'fall_pillar' || part.kind === 'fall_tree') {
        part.progress = 0;
        part.pivot.rotation.z = 0;
      } else if (part.kind === 'slam_slab') {
        part.progress = 0;
        part.mesh.position.y = type === 'ancient_gate' ? 4.0 : 4.4;
      } else if (part.kind === 'erupt_hands') {
        part.progress = 0;
        part.mesh.position.y = -0.95;
      } else if (part.kind === 'spirit_swoop') {
        part.mesh.position.z = -6.5;
      } else if (part.kind === 'roll_stone') {
        part.mesh.position.z = -5.5;
        part.mesh.rotation.x = 0;
      } else if (part.kind === 'drop_platform') {
        part.progress = 0;
        part.mesh.position.y = 0.06;
        part.mesh.rotation.x = 0;
      } else if (part.kind === 'drop_plank') {
        part.progress = 0;
        part.mesh.position.y = 0.06;
        part.mesh.rotation.x = 0;
      }
    }

    if (
      type === 'fire_wall' ||
      type === 'ghost_block' ||
      type === 'flying_spirits' ||
      type === 'underground_crystal' ||
      type === 'cracked_road' ||
      type === 'broken_stairs'
    ) {
      const count = difficulty > 0.32 && Math.random() < 0.55 ? 2 : 1;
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
    } else if (type === 'falling_pillar' || type === 'rolling_stone') {
      const { blocked } = this._pickBlockedLanes(1);
      const lx = CONFIG.LANES[blocked[0]];
      ev.slots[0].position.x = lx;
      if (type === 'falling_pillar') {
        const sideSign = lx <= 0 ? -1 : 1;
        ev.animParts[0].sideSign = sideSign;
        ev.animParts[0].pivot.position.set(sideSign * 1.4, 0, 0);
      }
      ev.allBoxes[0].x = lx;
      ev.boxes.push(ev.allBoxes[0]);
    } else if (type === 'shadow_barrier' || type === 'hanging_chains') {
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
      treeAnim.branch.position.set(-side * 0.5, 3.0, 0);
      treeAnim.branch.rotation.z = side * 0.65;
    } else if (
      type === 'collapsing_tunnel' ||
      type === 'fog_attack' ||
      type === 'ancient_gate' ||
      type === 'narrow_passage' ||
      type === 'collapsing_platform'
    ) {
      const { blocked, safe } = this._pickBlockedLanes(2);
      ev.safeIndicator.position.x = CONFIG.LANES[safe[0]];
      for (let i = 0; i < ev.slots.length; i++) {
        const lx = CONFIG.LANES[blocked[i]];
        ev.slots[i].position.x = lx;
        ev.allBoxes[i].x = lx;
        ev.boxes.push(ev.allBoxes[i]);
      }
    } else if (type === 'broken_bridge' || type === 'ghost_hands' || type === 'falling_wood_bridge') {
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
      } else if (part.kind === 'swing_chain') {
        part.pivot.rotation.z =
          Math.sin(this.elapsed * 3.2 + part.phase) * 0.14;
      } else if (part.kind === 'fall_pillar') {
        const triggerZ = -Math.max(40, speed * 2.2);
        if (z > triggerZ && part.progress < 1) {
          if (part.progress === 0 && !ev.triggerSoundPlayed) {
            ev.triggerSoundPlayed = true;
            this.onObstacleTrigger(ev.type);
          }
          part.progress = Math.min(1, part.progress + dt * 2.5);
          const eased = part.progress * part.progress;
          part.pivot.rotation.z = part.sideSign * eased * (Math.PI / 2 - 0.05);
        }
      } else if (part.kind === 'fall_tree') {
        const triggerZ = -Math.max(42, speed * 2.2);
        if (z > triggerZ && part.progress < 1) {
          if (part.progress === 0 && !ev.triggerSoundPlayed) {
            ev.triggerSoundPlayed = true;
            this.onObstacleTrigger(ev.type);
          }
          part.progress = Math.min(1, part.progress + dt * 2.4);
          const eased = part.progress * part.progress;
          part.pivot.rotation.z = eased * part.targetAngle;
        }
      } else if (part.kind === 'slam_slab') {
        const triggerZ = -Math.max(36, speed * 2.0);
        if (z > triggerZ && part.progress < 1) {
          if (part.progress === 0 && !ev.triggerSoundPlayed) {
            ev.triggerSoundPlayed = true;
            this.onObstacleTrigger(ev.type);
          }
          part.progress = Math.min(1, part.progress + dt * 2.8);
          const eased = part.progress * part.progress;
          const startY = ev.type === 'ancient_gate' ? 4.0 : 4.4;
          part.mesh.position.y = THREE.MathUtils.lerp(startY, 1.38, eased);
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
        part.mesh.position.z += speed * 0.25 * dt;
        part.mesh.position.y =
          1.08 + Math.sin(this.elapsed * 6 + part.phase) * 0.24;
      } else if (part.kind === 'roll_stone') {
        if (z > -45 && !ev.triggerSoundPlayed) {
          ev.triggerSoundPlayed = true;
          this.onObstacleTrigger(ev.type);
        }
        part.mesh.position.z += speed * 0.16 * dt;
        part.mesh.rotation.x += speed * 0.9 * dt;
      } else if (part.kind === 'drop_platform' || part.kind === 'drop_plank') {
        if (z > -32 && part.progress < 1) {
          if (part.progress === 0 && !ev.triggerSoundPlayed) {
            ev.triggerSoundPlayed = true;
            this.onObstacleTrigger(ev.type);
          }
          part.progress = Math.min(1, part.progress + dt * 2.4);
          part.mesh.position.y = THREE.MathUtils.lerp(0.06, -1.35, part.progress * part.progress);
          part.mesh.rotation.x = (part.dir || 1) * part.progress * 0.65;
        }
      } else if (part.kind === 'fog_swirl') {
        if (z > -42 && !ev.triggerSoundPlayed) {
          ev.triggerSoundPlayed = true;
          this.onObstacleTrigger(ev.type);
        }
        part.mesh.rotation.y += dt * 1.4;
        part.mesh.rotation.z += dt * 0.9;
      }
    }

    if (
      !ev.triggerSoundPlayed &&
      z > -36 &&
      (ev.type === 'fire_wall' ||
        ev.type === 'shadow_barrier' ||
        ev.type === 'ghost_block' ||
        ev.type === 'broken_bridge' ||
        ev.type === 'hanging_chains' ||
        ev.type === 'narrow_passage' ||
        ev.type === 'underground_crystal' ||
        ev.type === 'cracked_road' ||
        ev.type === 'broken_stairs')
    ) {
      ev.triggerSoundPlayed = true;
      this.onObstacleTrigger(ev.type, ev.boxes[0]?.x ?? 0);
    }
  }

  /**
   * Resolves the current running ground surface material ('stone', 'dirt', 'wood', 'metal', 'water')
   * for surface-adaptive player footsteps, slides, and landings.
   */
  getSurfaceAt(playerX, playerZ, biomeId, distance = 0) {
    for (const ev of this.activeEvents) {
      if (Math.abs(ev.group.position.z - playerZ) <= 5.5) {
        if (ev.type === 'broken_bridge' || ev.type === 'falling_wood_bridge') {
          return 'wood';
        }
        if (ev.type === 'hanging_chains' || ev.type === 'ancient_gate') {
          return 'metal';
        }
      }
    }

    if (this.activeRoute === 'center') return 'wood';
    if (this.activeRoute === 'left' && Math.floor(distance / 22) % 2 === 1) {
      return 'metal';
    }

    if (biomeId === 'forbidden_cave' && Math.floor(distance / 28) % 3 === 1) {
      return 'water';
    }
    if (biomeId === 'haunted_forest') {
      if (Math.floor(distance / 32) % 4 === 2 && playerX >= -0.6) {
        return 'water';
      }
      return 'dirt';
    }
    if (biomeId === 'dead_village') {
      return Math.floor(distance / 24) % 3 === 1 ? 'wood' : 'dirt';
    }
    if (biomeId === 'haunted_palace' && Math.floor(distance / 30) % 4 === 0) {
      return 'metal';
    }
    return 'stone';
  }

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
   * Used by EnemyManager to prevent enemies and obstacles from overlapping unfairly.
   */
  hasEventNearZ(zPos, margin = 13) {
    for (const ev of this.activeEvents) {
      if (Math.abs(ev.group.position.z - zPos) <= margin) {
        return true;
      }
    }
    return false;
  }

  /**
   * Updates ScenarioManager, branching path selection, animations, and exact AABB collisions.
   */
  update(
    dt,
    speed,
    isPlaying,
    totalDistance,
    playerBox,
    isInvulnerable,
    biomeId = null,
    playerLaneIndex = 1,
    hasEnemyNearZ = null,
    elapsedTime = null
  ) {
    this.elapsed += dt;
    if (!isPlaying || speed <= 0) return;

    const effectiveTime =
      elapsedTime !== null ? elapsedTime : totalDistance / 13.5;
    const difficulty = this.getDifficulty(totalDistance, speed, effectiveTime);

    this.distanceSinceLastSpawn += speed * dt;
    this.distanceSinceBranch += speed * dt;

    if (
      this.activeEvents.length < 2 &&
      this.distanceSinceLastSpawn >= this.nextSpawnDistance
    ) {
      const spawnZ = -Math.max(72, speed * 3.8);
      const blockedByEnemy = hasEnemyNearZ ? hasEnemyNearZ(spawnZ, 15) : false;

      if (blockedByEnemy) {
        this.distanceSinceLastSpawn = this.nextSpawnDistance - 6;
      } else {
        let nextType;
        if (
          !this.activeRoute &&
          this.distanceSinceBranch >= this.nextBranchDistance
        ) {
          nextType = 'branching_route';
          this.distanceSinceBranch = 0;
          this.nextBranchDistance = 95;
        } else {
          nextType = this._selectNextEventType(
            totalDistance,
            difficulty,
            biomeId,
            effectiveTime
          );
        }

        this._spawnEvent(nextType, difficulty, speed);
        this.distanceSinceLastSpawn = 0;

        // Progressive time-based reaction window (2.65s -> 1.24s in extreme survival, always fair)
        const reactionSeconds = THREE.MathUtils.lerp(2.65, 1.24, difficulty);
        const postureBonus =
          this.lastPosture === 'jump' || this.lastPosture === 'slide' ? 4.2 : 0;
        this.nextSpawnDistance = Math.max(
          24,
          speed * reactionSeconds + postureBonus
        );
      }
    }

    for (let i = this.activeEvents.length - 1; i >= 0; i--) {
      const ev = this.activeEvents[i];
      ev.group.position.z += speed * dt;
      this._animateEvent(ev, dt, speed);

      const evZ = ev.group.position.z;

      // Branching route selection when player crosses the fork portal (z >= 0)
      if (ev.type === 'branching_route' && !ev.routeSelected && evZ >= 0) {
        ev.routeSelected = true;
        const routeIds = ['left', 'center', 'right'];
        const chosenId = routeIds[playerLaneIndex] || 'center';
        this.activeRoute = chosenId;
        this.routeRemainingEvents = 3;
        this.onRouteSelect(chosenId, ROUTE_CONFIGS[chosenId].label);
      }

      // Exact AABB collision & near-miss check
      if (!ev.hit && ev.boxes.length > 0) {
        for (const box of ev.boxes) {
          const boxCenterZ = box.followMesh
            ? evZ + box.followMesh.position.z
            : evZ;
          if (Math.abs(boxCenterZ) > box.halfD + 0.52) continue;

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

          if (!ev.nearMissCandidate) {
            this._tempBox.expandByScalar(0.5);
            if (playerBox.intersectsBox(this._tempBox)) {
              ev.nearMissCandidate = true;
            }
          }
        }
      }

      if (
        ev.type !== 'branching_route' &&
        !ev.hit &&
        !ev.dodged &&
        evZ > 2.2
      ) {
        ev.dodged = true;
        this.dodgedCount += 1;
        this.onDodge(ev.type);
        if (ev.nearMissCandidate) {
          this.onNearMiss(ev.type);
        }
      }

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
    this.distanceSinceBranch = 0;
    this.nextBranchDistance = 85;
    this.activeRoute = null;
    this.routeRemainingEvents = 0;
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
