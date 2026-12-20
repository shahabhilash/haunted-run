import * as THREE from 'three';
import { CONFIG } from './config.js';

function createSeededRand(seedInit) {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function makeCanvasTexture(size, seed, drawFn, srgb = true) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  const ctx = canvas.getContext('2d');
  if (
    !ctx ||
    typeof ctx.fillRect !== 'function' ||
    typeof ctx.beginPath !== 'function' ||
    typeof ctx.lineTo !== 'function'
  ) {
    return null;
  }
  canvas.width = size;
  canvas.height = size;
  drawFn(ctx, size, createSeededRand(seed));
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWeatheredStoneTexture() {
  return makeCanvasTexture(256, 701, (ctx, size, rand) => {
    ctx.fillStyle = '#333844';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1100; i++) {
      const v = Math.floor(38 + rand() * 34);
      ctx.fillStyle = `rgb(${v + 2},${v + 4},${v + 9})`;
      ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 7, 2 + rand() * 7);
    }
    // Lichen, moss & dark water streaks
    for (let i = 0; i < 22; i++) {
      ctx.fillStyle = rand() > 0.45 ? 'rgba(34, 58, 36, 0.36)' : 'rgba(14, 16, 20, 0.42)';
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, 6 + rand() * 14, 0, Math.PI * 2);
      ctx.fill();
    }
    // Subtle chiseled stone edge highlights so carved tombstones & walls catch moonlight
    ctx.strokeStyle = 'rgba(116, 124, 140, 0.34)';
    ctx.lineWidth = 1.5;
    for (let y = 16; y < size; y += 64) {
      ctx.beginPath();
      ctx.moveTo(8, y);
      ctx.lineTo(size - 8, y);
      ctx.stroke();
    }
    // Deep weathered cracks
    ctx.strokeStyle = 'rgba(10, 12, 16, 0.78)';
    ctx.lineWidth = 1.5;
    for (let c = 0; c < 14; c++) {
      let x = rand() * size;
      let y = rand() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += (rand() - 0.5) * 32;
        y += 8 + rand() * 22;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
}

function createStoneReliefBumpTexture() {
  return makeCanvasTexture(
    256,
    709,
    (ctx, size, rand) => {
      ctx.fillStyle = '#828282';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 1200; i++) {
        const v = Math.floor(96 + rand() * 74);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 6, 2 + rand() * 6);
      }
      ctx.strokeStyle = '#242424';
      ctx.lineWidth = 2;
      for (let y = 0; y < size; y += 64) {
        ctx.strokeRect(2, y + 2, size - 4, 60);
      }
    },
    false
  );
}

function createRottedWoodTexture() {
  return makeCanvasTexture(256, 811, (ctx, size, rand) => {
    ctx.fillStyle = '#36261d';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 280; i++) {
      const x = rand() * size;
      const shade = Math.floor(24 + rand() * 34);
      ctx.fillStyle = `rgba(${shade + 16},${shade + 6},${shade},0.65)`;
      ctx.fillRect(x, 0, 1 + rand() * 3, size);
      if (i % 7 === 0) {
        // Subtle weathered dry-wood ridge highlight
        ctx.fillStyle = 'rgba(108, 94, 78, 0.24)';
        ctx.fillRect(x + 1, 0, 1, size);
      }
    }
    // Wood knots & damp rot stains
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = 'rgba(14, 10, 8, 0.55)';
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, 4 + rand() * 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(10, 7, 5, 0.8)';
    ctx.lineWidth = 2;
    for (let x = 0; x < size; x += 64) {
      ctx.strokeRect(x, 0, 64, size);
    }
  });
}

function createRustedIronTexture() {
  return makeCanvasTexture(256, 919, (ctx, size, rand) => {
    ctx.fillStyle = '#26282f';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 700; i++) {
      const rust = rand() > 0.35;
      ctx.fillStyle = rust
        ? `rgba(${Math.floor(78 + rand() * 52)},${Math.floor(28 + rand() * 24)},${Math.floor(14 + rand() * 14)},0.48)`
        : 'rgba(18, 20, 25, 0.55)';
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, 3 + rand() * 11, 0, Math.PI * 2);
      ctx.fill();
    }
    // Brushed metallic edge wear glints
    ctx.strokeStyle = 'rgba(136, 146, 158, 0.28)';
    ctx.lineWidth = 1.2;
    for (let s = 0; s < 18; s++) {
      const y = rand() * size;
      ctx.beginPath();
      ctx.moveTo(rand() * size * 0.4, y);
      ctx.lineTo(size * 0.4 + rand() * size * 0.55, y + (rand() - 0.5) * 14);
      ctx.stroke();
    }
  });
}

function createRustedVehicleTexture() {
  return makeCanvasTexture(256, 977, (ctx, size, rand) => {
    ctx.fillStyle = '#252b30';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 650; i++) {
      const rust = rand() > 0.48;
      ctx.fillStyle = rust
        ? `rgba(${Math.floor(84 + rand() * 54)},${Math.floor(32 + rand() * 24)},${Math.floor(16 + rand() * 14)},0.52)`
        : 'rgba(18, 22, 26, 0.52)';
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, 3 + rand() * 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(10, 12, 15, 0.72)';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, size - 8, size - 8);
  });
}

function createDangerDecalTexture() {
  return makeCanvasTexture(256, 613, (ctx, size, rand) => {
    ctx.clearRect(0, 0, size, size);
    const cx = size * 0.5;
    const cy = size * 0.5;
    // Soft organic dark blood/scorch splatter decal fading cleanly at edges
    for (let ring = 7; ring >= 1; ring--) {
      const alpha = (8 - ring) * 0.055;
      ctx.fillStyle = ring < 4 ? `rgba(115, 16, 20, ${alpha})` : `rgba(28, 12, 14, ${alpha * 0.7})`;
      ctx.beginPath();
      ctx.arc(cx, cy, (size * 0.44 * ring) / 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(130, 18, 22, 0.55)';
    ctx.lineWidth = 2;
    for (let c = 0; c < 12; c++) {
      let x = cx + (rand() - 0.5) * 40;
      let y = cy + (rand() - 0.5) * 40;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 3; s++) {
        x += (rand() - 0.5) * 44;
        y += (rand() - 0.5) * 44;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
}

function createSafeTrailTexture() {
  return makeCanvasTexture(256, 631, (ctx, size, rand) => {
    ctx.clearRect(0, 0, size, size);
    const cx = size * 0.5;
    // Feathered amber torchlight wash along safe lane center
    for (let w = 6; w >= 1; w--) {
      const hw = (size * 0.42 * w) / 6;
      const alpha = (7 - w) * 0.06;
      ctx.fillStyle = `rgba(195, 132, 48, ${alpha})`;
      ctx.fillRect(cx - hw, 10, hw * 2, size - 20);
    }
    ctx.strokeStyle = 'rgba(218, 156, 68, 0.45)';
    ctx.lineWidth = 2;
    for (let y = 36; y < size - 24; y += 54) {
      ctx.beginPath();
      ctx.moveTo(cx - 28, y + 14);
      ctx.lineTo(cx, y);
      ctx.lineTo(cx + 28, y + 14);
      ctx.stroke();
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = 'rgba(220, 165, 80, 0.14)';
      ctx.fillRect(cx + (rand() - 0.5) * 80, rand() * size, 3, 5);
    }
  });
}

function createCoffinGeometry(length = 1.54, shoulderW = 0.72, depth = 0.36) {
  const hw = shoulderW * 0.5;
  const headW = hw * 0.66;
  const footW = hw * 0.5;
  const hl = length * 0.5;
  const shY = length * 0.16;

  const shape = new THREE.Shape();
  shape.moveTo(-footW, -hl);
  shape.lineTo(footW, -hl);
  shape.lineTo(hw, shY);
  shape.lineTo(headW, hl);
  shape.lineTo(-headW, hl);
  shape.lineTo(-hw, shY);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createBrokenGravestoneGeometry(width = 0.68, height = 0.72, thickness = 0.18) {
  const hw = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, height * 0.72);
  shape.lineTo(hw * 0.45, height * 0.96);
  shape.lineTo(hw * 0.05, height * 0.76);
  shape.lineTo(-hw * 0.38, height);
  shape.lineTo(-hw, height * 0.84);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -thickness * 0.5);
  return geo;
}

export const OBSTACLE_TYPES = [
  'fire_wall',
  'falling_pillar',
  'shadow_barrier',
  'spiked_barricade',
  'broken_bridge',
  'falling_tree',
  'cursed_statue',
  'collapsing_tunnel',
  'iron_spikes',
  'rolling_stone',
  'hanging_chains',
  'ancient_gate',
  'narrow_passage',
  'underground_crystal',
  'cracked_road',
  'collapsing_platform',
  'broken_stairs',
  'falling_wood_bridge',
  'abandoned_vehicle',
  'broken_cart',
  'wrecked_carriage',
  'damaged_lamp',
  'fallen_structure',
  'swinging_lanterns',
  'hanging_branches',
  'suspended_beam',
];

// Direct serious collisions end the run without shield; lighter grazes escalate ghost pressure rapidly
const OBSTACLE_SEVERITY = {
  fire_wall: 0.62,
  falling_pillar: 0.68,
  shadow_barrier: 0.48,
  spiked_barricade: 0.64,
  broken_bridge: 0.74,
  falling_tree: 0.64,
  cursed_statue: 0.66,
  collapsing_tunnel: 0.76,
  iron_spikes: 0.58,
  rolling_stone: 0.7,
  hanging_chains: 0.46,
  ancient_gate: 0.74,
  narrow_passage: 0.66,
  underground_crystal: 0.62,
  cracked_road: 0.46,
  collapsing_platform: 0.7,
  broken_stairs: 0.6,
  falling_wood_bridge: 0.72,
  abandoned_vehicle: 0.72,
  broken_cart: 0.62,
  wrecked_carriage: 0.74,
  damaged_lamp: 0.62,
  fallen_structure: 0.74,
  swinging_lanterns: 0.48,
  hanging_branches: 0.46,
  suspended_beam: 0.56,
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
      'cursed_statue',
      'iron_spikes',
      'fallen_structure',
      'swinging_lanterns',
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
      'broken_cart',
      'wrecked_carriage',
      'suspended_beam',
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
      'spiked_barricade',
      'abandoned_vehicle',
      'damaged_lamp',
      'hanging_branches',
    ],
  },
};

const EVENT_LABELS = {
  fire_wall: 'Hellfire Brazier — Switch Lanes!',
  falling_pillar: 'Shattered Crypt Pillar — Dodge!',
  shadow_barrier: 'Rusty Spiked Gate Beam — Slide!',
  spiked_barricade: 'Destroyed Barbed Fence — Switch Lanes!',
  broken_bridge: 'Broken Stone Bridge — Jump!',
  falling_tree: 'Fallen Dead Tree — Dodge!',
  cursed_statue: 'Fractured Crypt Monument — Dodge!',
  collapsing_tunnel: 'Falling Tomb Lintel — Follow Safe Light!',
  iron_spikes: 'Rusted Floor Spikes — Jump!',
  rolling_stone: 'Cursed Stone Boulder — Switch Lanes!',
  hanging_chains: 'Swinging Plague Censers — Slide!',
  ancient_gate: 'Rusty Cemetery Gate — Take Open Arch!',
  narrow_passage: 'Crypt Masonry Wall — Follow Lit Lane!',
  underground_crystal: 'Cursed Cavern Spires — Dodge!',
  cracked_road: 'Broken Gravestones — Jump or Dodge!',
  collapsing_platform: 'Collapsing Crypt Slabs — Stay on Lit Slab!',
  broken_stairs: 'Abandoned Coffins — Jump or Switch Lanes!',
  falling_wood_bridge: 'Rotting Rope Bridge — Jump!',
  abandoned_vehicle: 'Abandoned Rusted Wreck — Switch Lanes!',
  broken_cart: 'Broken Wooden Cart — Switch Lanes!',
  wrecked_carriage: 'Wrecked Gothic Carriage — Switch Lanes!',
  damaged_lamp: 'Fallen Street Lamp — Avoid Curb Lane!',
  fallen_structure: 'Collapsed Building Ruins — Follow Lit Path!',
  swinging_lanterns: 'Swinging Oil Lanterns — Slide!',
  hanging_branches: 'Low Hanging Forest Boughs — Slide!',
  suspended_beam: 'Suspended Swinging Timber — Slide!',
  branching_route: 'Split Path Ahead — Choose Left, Center, or Right Route!',
};

// Distance/time progression metadata for smooth hazard unlocking & weighted frequency scaling
const OBSTACLE_PROGRESSION = {
  fire_wall: { minDist: 0, minTime: 0, earlyW: 1.35, lateW: 0.65, posture: 'dodge' },
  broken_cart: { minDist: 0, minTime: 0, earlyW: 1.35, lateW: 0.65, posture: 'dodge' },
  spiked_barricade: { minDist: 0, minTime: 0, earlyW: 1.25, lateW: 0.7, posture: 'dodge' },
  shadow_barrier: { minDist: 0, minTime: 0, earlyW: 1.15, lateW: 0.75, posture: 'slide' },
  broken_bridge: { minDist: 0, minTime: 0, earlyW: 1.05, lateW: 0.75, posture: 'jump' },

  hanging_branches: { minDist: 160, minTime: 16, earlyW: 0.85, lateW: 0.9, posture: 'slide' },
  damaged_lamp: { minDist: 180, minTime: 18, earlyW: 0.9, lateW: 0.8, posture: 'dodge' },
  abandoned_vehicle: { minDist: 220, minTime: 22, earlyW: 0.95, lateW: 0.95, posture: 'dodge' },
  falling_tree: { minDist: 260, minTime: 26, earlyW: 0.9, lateW: 1.05, posture: 'dodge' },
  iron_spikes: { minDist: 300, minTime: 28, earlyW: 0.85, lateW: 1.05, posture: 'jump' },
  cursed_statue: { minDist: 350, minTime: 30, earlyW: 0.8, lateW: 1.15, posture: 'dodge' },
  rolling_stone: { minDist: 380, minTime: 32, earlyW: 0.85, lateW: 1.3, posture: 'dodge' },

  wrecked_carriage: { minDist: 450, minTime: 34, earlyW: 0.8, lateW: 1.1, posture: 'dodge' },
  swinging_lanterns: { minDist: 500, minTime: 38, earlyW: 0.75, lateW: 1.25, posture: 'slide' },
  cracked_road: { minDist: 540, minTime: 40, earlyW: 0.75, lateW: 1.1, posture: 'dodge' },
  falling_pillar: { minDist: 560, minTime: 42, earlyW: 0.75, lateW: 1.35, posture: 'dodge' },
  hanging_chains: { minDist: 640, minTime: 48, earlyW: 0.75, lateW: 1.25, posture: 'slide' },
  falling_wood_bridge: { minDist: 700, minTime: 52, earlyW: 0.7, lateW: 1.2, posture: 'jump' },

  underground_crystal: { minDist: 760, minTime: 56, earlyW: 0.7, lateW: 1.2, posture: 'dodge' },
  broken_stairs: { minDist: 820, minTime: 60, earlyW: 0.7, lateW: 1.25, posture: 'dodge' },
  fallen_structure: { minDist: 880, minTime: 64, earlyW: 0.65, lateW: 1.35, posture: 'dodge' },
  collapsing_platform: { minDist: 940, minTime: 68, earlyW: 0.65, lateW: 1.35, posture: 'dodge' },
  suspended_beam: { minDist: 1000, minTime: 72, earlyW: 0.65, lateW: 1.4, posture: 'slide' },
  collapsing_tunnel: { minDist: 1060, minTime: 75, earlyW: 0.6, lateW: 1.45, posture: 'dodge' },

  ancient_gate: { minDist: 1180, minTime: 84, earlyW: 0.6, lateW: 1.5, posture: 'dodge' },
  narrow_passage: { minDist: 1280, minTime: 90, earlyW: 0.6, lateW: 1.5, posture: 'dodge' },
};

// Curated multi-step obstacle sequences unlocked gradually with distance (all transitions remain solvable)
const OBSTACLE_COMBO_PATTERNS = [
  { minDist: 220, steps: ['fire_wall', 'shadow_barrier'] },
  { minDist: 250, steps: ['broken_bridge', 'spiked_barricade'] },
  { minDist: 290, steps: ['shadow_barrier', 'broken_bridge'] },
  { minDist: 330, steps: ['broken_cart', 'hanging_branches'] },
  { minDist: 520, steps: ['falling_tree', 'swinging_lanterns'] },
  { minDist: 560, steps: ['rolling_stone', 'hanging_chains'] },
  { minDist: 600, steps: ['broken_bridge', 'cursed_statue'] },
  { minDist: 660, steps: ['wrecked_carriage', 'falling_pillar'] },
  { minDist: 920, steps: ['cursed_statue', 'swinging_lanterns', 'falling_wood_bridge'] },
  { minDist: 1020, steps: ['iron_spikes', 'suspended_beam', 'fallen_structure'] },
  { minDist: 1120, steps: ['collapsing_platform', 'hanging_chains', 'ancient_gate'] },
  { minDist: 1280, steps: ['narrow_passage', 'shadow_barrier', 'broken_bridge'] },
];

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
    this.lastEventType = null;
    this.lastSafeLanes = [0, 1, 2];
    this.pendingComboQueue = [];
    this.comboCooldown = 0;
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
    const stoneTex = this._track(createWeatheredStoneTexture());
    const stoneBump = this._track(createStoneReliefBumpTexture());
    const woodTex = this._track(createRottedWoodTexture());
    const rustTex = this._track(createRustedIronTexture());
    const vehicleTex = this._track(createRustedVehicleTexture());
    const dangerDecalTex = this._track(createDangerDecalTexture());
    const safeTrailTex = this._track(createSafeTrailTexture());

    this.shared = {
      // Subdued Organic Ground Hazard & Path Decals (no arcade rectangles)
      dangerGlowMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x9e151d,
          map: dangerDecalTex,
          transparent: true,
          opacity: dangerDecalTex ? 0.72 : 0.32,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      ),
      safePathMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xb8762c,
          map: safeTrailTex,
          transparent: true,
          opacity: safeTrailTex ? 0.68 : 0.4,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      ),
      routeLeftMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x5b7c87,
          map: safeTrailTex,
          transparent: true,
          opacity: safeTrailTex ? 0.65 : 0.44,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      ),
      routeCenterMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x9c6b30,
          map: safeTrailTex,
          transparent: true,
          opacity: safeTrailTex ? 0.65 : 0.44,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      ),
      routeRightMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x82242d,
          map: safeTrailTex,
          transparent: true,
          opacity: safeTrailTex ? 0.65 : 0.44,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      ),
      warningPadGeo: this._track(new THREE.PlaneGeometry(1.75, 3.0)),
      safeStripGeo: this._track(new THREE.PlaneGeometry(1.35, 4.8)),
      chevronGeo: this._track(new THREE.PlaneGeometry(0.75, 0.45)),

      // Realistic Horror Surface Materials with subtle moonlit rim & texture relief
      stoneMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x4b515e,
          map: stoneTex,
          bumpMap: stoneBump,
          bumpScale: 0.06,
          roughness: 0.84,
        })
      ),
      crackedStoneMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x42373b,
          map: stoneTex,
          bumpMap: stoneBump,
          bumpScale: 0.065,
          roughness: 0.86,
        })
      ),
      woodMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x52392b,
          map: woodTex,
          bumpMap: woodTex,
          bumpScale: 0.05,
          roughness: 0.88,
        })
      ),
      ironMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x313640,
          map: rustTex,
          bumpMap: stoneBump,
          bumpScale: 0.035,
          roughness: 0.44,
          metalness: 0.78,
        })
      ),
      rustedIronMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x593226,
          map: rustTex,
          bumpMap: stoneBump,
          bumpScale: 0.05,
          roughness: 0.62,
          metalness: 0.64,
        })
      ),
      barkMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x382820,
          map: woodTex,
          bumpMap: woodTex,
          bumpScale: 0.06,
          roughness: 0.92,
        })
      ),
      mossMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x283a26,
          roughness: 0.92,
        })
      ),
      boneMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xb4aa92,
          roughness: 0.68,
        })
      ),
      rustedBodyMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x444e58,
          map: vehicleTex,
          bumpMap: stoneBump,
          bumpScale: 0.035,
          roughness: 0.56,
          metalness: 0.58,
        })
      ),
      carriageMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x2a2126,
          map: woodTex,
          bumpMap: woodTex,
          bumpScale: 0.035,
          roughness: 0.64,
          metalness: 0.32,
        })
      ),
      tireMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x111216,
          roughness: 0.94,
        })
      ),
      darkGlassMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x0b1016,
          roughness: 0.18,
          metalness: 0.8,
        })
      ),
      lampGlowMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xffb357,
          emissive: 0xd96b1f,
          emissiveIntensity: 1.6,
          roughness: 0.35,
        })
      ),
      crystalMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x252d36,
          map: stoneTex,
          bumpMap: stoneBump,
          bumpScale: 0.045,
          emissive: 0x09131c,
          emissiveIntensity: 0.16,
          roughness: 0.36,
          metalness: 0.35,
        })
      ),
      fireMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xb82b0c,
          emissive: 0x9e1c06,
          emissiveIntensity: 1.65,
          transparent: true,
          opacity: 0.86,
          roughness: 0.4,
        })
      ),
      fireCoreMat: this._track(
        new THREE.MeshBasicMaterial({ color: 0xe88d32, transparent: true, opacity: 0.84 })
      ),
      chasmMat: this._track(
        new THREE.MeshBasicMaterial({ color: 0x030408, side: THREE.DoubleSide })
      ),

      // Detailed Horror Procedural Geometries
      fireBaseGeo: this._track(new THREE.CylinderGeometry(0.74, 0.52, 0.34, 8)),
      flameConeGeo: this._track(new THREE.ConeGeometry(0.38, 2.25, 5)),
      pillarColGeo: this._track(new THREE.CylinderGeometry(0.36, 0.42, 2.0, 10)),
      pillarCollarGeo: this._track(new THREE.TorusGeometry(0.42, 0.06, 6, 12)),
      pillarCapGeo: this._track(new THREE.BoxGeometry(0.95, 0.24, 0.95)),
      boulderBandGeo: this._track(new THREE.TorusGeometry(0.79, 0.045, 6, 16)),
      shadowPostGeo: this._track(new THREE.CylinderGeometry(0.14, 0.18, 2.8, 6)),
      shadowBeamGeo: this._track(new THREE.BoxGeometry(2.05, 0.95, 0.42)),
      gateBarGeo: this._track(new THREE.CylinderGeometry(0.036, 0.038, 2.58, 6)),
      gateRailGeo: this._track(new THREE.BoxGeometry(1.78, 0.1, 0.14)),
      gateBraceGeo: this._track(new THREE.BoxGeometry(0.08, 2.1, 0.08)),
      gatePicketGeo: this._track(new THREE.ConeGeometry(0.06, 0.34, 4)),
      fencePostGeo: this._track(new THREE.BoxGeometry(0.16, 1.45, 0.16)),
      fenceRailGeo: this._track(new THREE.BoxGeometry(1.68, 0.14, 0.08)),
      fenceSplitRailGeo: this._track(new THREE.BoxGeometry(0.84, 0.13, 0.08)),
      wireCoilGeo: this._track(new THREE.TorusGeometry(0.16, 0.018, 5, 10)),
      barricadeStakeGeo: this._track(new THREE.ConeGeometry(0.09, 1.28, 5)),
      tallHeadstoneGeo: this._track(createBrokenGravestoneGeometry(0.96, 2.05, 0.34)),
      brokenHeadstoneGeo: this._track(createBrokenGravestoneGeometry(0.68, 0.72, 0.18)),
      crossVertGeo: this._track(new THREE.BoxGeometry(0.16, 0.72, 0.14)),
      crossArmGeo: this._track(new THREE.BoxGeometry(0.46, 0.14, 0.14)),
      statuePlinthGeo: this._track(new THREE.BoxGeometry(1.42, 0.56, 0.98)),
      rubbleGeo: this._track(new THREE.DodecahedronGeometry(0.15, 0)),
      coffinBaseGeo: this._track(createCoffinGeometry(1.48, 0.68, 0.34)),
      coffinLidGeo: this._track(createCoffinGeometry(1.5, 0.7, 0.08)),
      skullGeo: this._track(new THREE.SphereGeometry(0.12, 8, 8)),
      boneGeo: this._track(new THREE.CylinderGeometry(0.028, 0.032, 0.38, 6)),
      spikePlateGeo: this._track(new THREE.BoxGeometry(1.7, 0.14, 0.85)),
      floorSpikeGeo: this._track(new THREE.ConeGeometry(0.12, 0.92, 5)),
      chasmGeo: this._track(new THREE.PlaneGeometry(7.9, 1.75)),
      ledgeGeo: this._track(new THREE.BoxGeometry(7.9, 0.16, 0.32)),
      treeTrunkGeo: this._track(new THREE.CylinderGeometry(0.19, 0.42, 4.3, 8)),
      treeBranchGeo: this._track(new THREE.CylinderGeometry(0.06, 0.14, 1.35, 6)),
      treeTwigGeo: this._track(new THREE.CylinderGeometry(0.02, 0.06, 0.75, 5)),
      mossStripGeo: this._track(new THREE.BoxGeometry(0.08, 0.55, 0.04)),
      tunnelArchTopGeo: this._track(new THREE.BoxGeometry(9.2, 0.85, 1.35)),
      tunnelWallGeo: this._track(new THREE.BoxGeometry(0.9, 5.4, 1.35)),
      tunnelSlabGeo: this._track(new THREE.BoxGeometry(1.85, 2.7, 1.15)),
      boulderGeo: this._track(new THREE.DodecahedronGeometry(0.8, 1)),
      chainBeamGeo: this._track(new THREE.BoxGeometry(8.2, 0.36, 0.36)),
      chainLinkGeo: this._track(new THREE.CylinderGeometry(0.05, 0.05, 1.35, 6)),
      chainRingGeo: this._track(new THREE.TorusGeometry(0.08, 0.02, 5, 8)),
      censerGeo: this._track(new THREE.OctahedronGeometry(0.32, 0)),
      gatePillarGeo: this._track(new THREE.BoxGeometry(0.45, 4.6, 0.84)),
      passageWallGeo: this._track(new THREE.BoxGeometry(1.78, 3.45, 3.25)),
      passageCorniceGeo: this._track(new THREE.BoxGeometry(1.94, 0.28, 3.42)),
      crystalSpireGeo: this._track(new THREE.ConeGeometry(0.38, 1.82, 5)),
      platformGeo: this._track(new THREE.BoxGeometry(1.95, 0.3, 2.4)),
      woodPlankGeo: this._track(new THREE.BoxGeometry(1.85, 0.14, 0.45)),
      routePillarGeo: this._track(new THREE.CylinderGeometry(0.14, 0.18, 4.0, 6)),
      routeArchGeo: this._track(new THREE.BoxGeometry(2.1, 0.32, 0.4)),
      // Vehicle, Cart, Carriage, Street Lamp & Fallen Structure Geometries
      carChassisGeo: this._track(new THREE.BoxGeometry(1.48, 0.52, 2.24)),
      carCabinGeo: this._track(new THREE.BoxGeometry(1.3, 0.46, 1.12)),
      carBumperGeo: this._track(new THREE.BoxGeometry(1.52, 0.13, 0.14)),
      carWheelGeo: this._track(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 12)),
      cartBedGeo: this._track(new THREE.BoxGeometry(1.32, 0.12, 1.54)),
      cartWallGeo: this._track(new THREE.BoxGeometry(0.08, 0.36, 1.54)),
      cartWheelRimGeo: this._track(new THREE.TorusGeometry(0.45, 0.048, 6, 14)),
      cartSpokeGeo: this._track(new THREE.CylinderGeometry(0.025, 0.028, 0.86, 5)),
      barrelGeo: this._track(new THREE.CylinderGeometry(0.22, 0.25, 0.58, 10)),
      carriageBodyGeo: this._track(new THREE.BoxGeometry(1.38, 1.14, 1.52)),
      carriageRoofGeo: this._track(new THREE.BoxGeometry(1.46, 0.2, 1.62)),
      carriageSeatGeo: this._track(new THREE.BoxGeometry(1.2, 0.26, 0.44)),
      carriageRearWheelGeo: this._track(new THREE.TorusGeometry(0.55, 0.052, 6, 14)),
      lampBaseGeo: this._track(new THREE.CylinderGeometry(0.18, 0.26, 0.46, 8)),
      lampPoleGeo: this._track(new THREE.CylinderGeometry(0.065, 0.125, 2.55, 8)),
      lampHeadGeo: this._track(new THREE.CylinderGeometry(0.22, 0.14, 0.42, 6)),
      lampBulbGeo: this._track(new THREE.OctahedronGeometry(0.11, 0)),
      ruinWallGeo: this._track(new THREE.BoxGeometry(1.66, 1.48, 0.82)),
      ruinBeamGeo: this._track(new THREE.BoxGeometry(1.68, 0.16, 0.22)),
      // Atmospheric Hanging & Swinging Geometries
      lanternCageGeo: this._track(new THREE.CylinderGeometry(0.24, 0.18, 0.48, 6)),
      lanternCapGeo: this._track(new THREE.ConeGeometry(0.3, 0.24, 6)),
      boughMainGeo: this._track(new THREE.CylinderGeometry(0.14, 0.22, 2.05, 7)),
      suspendedBeamGeo: this._track(new THREE.BoxGeometry(1.88, 0.54, 0.5)),
      beamClampGeo: this._track(new THREE.BoxGeometry(0.14, 0.6, 0.56)),
      suspendChainGeo: this._track(new THREE.CylinderGeometry(0.036, 0.036, 1.82, 6)),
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

  _smoothstep(edge0, edge1, x) {
    const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  getDifficulty(distance, speed, elapsedTime = null) {
    const t = elapsedTime !== null ? elapsedTime : distance / 13.5;
    const distFactor = this._smoothstep(0, 2200, distance);
    const timeFactor = this._smoothstep(0, 125, t);
    const speedFactor = THREE.MathUtils.clamp(
      (speed - CONFIG.RUN_SPEED) / (CONFIG.MAX_RUN_SPEED - CONFIG.RUN_SPEED),
      0,
      1
    );
    return THREE.MathUtils.clamp(
      distFactor * 0.45 + timeFactor * 0.35 + speedFactor * 0.2,
      0,
      1
    );
  }

  _filterFairCandidates(pool) {
    const candidates = pool.filter((type) => {
      if (pool.length > 1 && type === this.lastEventType) return false;
      const posture = OBSTACLE_PROGRESSION[type]?.posture || 'dodge';
      if (this.lastPosture === 'jump' && posture === 'jump') return false;
      if (this.lastPosture === 'slide' && posture === 'slide') return false;
      return true;
    });
    return candidates.length > 0 ? candidates : pool;
  }

  _pickWeightedType(candidates, distance, difficulty) {
    let totalWeight = 0;
    const weights = candidates.map((type) => {
      const meta = OBSTACLE_PROGRESSION[type];
      if (!meta) return 1;
      const base = THREE.MathUtils.lerp(meta.earlyW, meta.lateW, difficulty);
      // Newly unlocked hazards ramp in gently over the next 160m so difficulty rises without sudden spikes
      const rampIn =
        meta.minDist > 0
          ? 0.3 + 0.7 * this._smoothstep(0, 160, distance - meta.minDist)
          : 1;
      const w = Math.max(0.05, base * rampIn);
      totalWeight += w;
      return w;
    });

    let r = Math.random() * totalWeight;
    for (let i = 0; i < candidates.length; i++) {
      r -= weights[i];
      if (r <= 0) return candidates[i];
    }
    return candidates[candidates.length - 1];
  }

  _selectNextEventType(distance, difficulty, biomeId = null, elapsedTime = null) {
    const t = elapsedTime !== null ? elapsedTime : distance / 13.5;

    // Active branching route determines obstacle theme for its duration while respecting posture & repetition fairness
    if (this.activeRoute && this.routeRemainingEvents > 0) {
      const routePool = ROUTE_CONFIGS[this.activeRoute].obstacles;
      this.routeRemainingEvents -= 1;
      if (this.routeRemainingEvents === 0) {
        this.activeRoute = null;
        this.distanceSinceBranch = 0;
      }
      const routeCandidates = this._filterFairCandidates(routePool);
      return this._pickWeightedType(routeCandidates, distance, difficulty);
    }

    // Gradually expand unlocked obstacle repertoire based on smooth distance & elapsed-time gates
    let pool = OBSTACLE_TYPES.filter((type) => {
      const meta = OBSTACLE_PROGRESSION[type];
      if (!meta) return true;
      return distance >= meta.minDist && t >= meta.minTime;
    });
    if (pool.length === 0) {
      pool = ['fire_wall', 'broken_cart', 'spiked_barricade', 'shadow_barrier', 'broken_bridge'];
    }

    const biome = biomeId
      ? CONFIG.BIOMES.find((b) => b.id === biomeId)
      : null;
    if (biome && t >= 20 && Math.random() < 0.72) {
      const biomePool = biome.obstacles.filter((obs) => pool.includes(obs));
      if (biomePool.length > 0) {
        pool = biomePool;
      }
    }

    const chosenList = this._filterFairCandidates(pool);
    return this._pickWeightedType(chosenList, distance, difficulty);
  }

  _planNextEvent(distance, difficulty, biomeId = null, elapsedTime = null) {
    if (this.activeRoute && this.routeRemainingEvents > 0) {
      this.pendingComboQueue.length = 0;
      return {
        type: this._selectNextEventType(distance, difficulty, biomeId, elapsedTime),
        isComboStep: false,
        isComboEnd: false,
      };
    }

    // Continue queued obstacle combination while enforcing posture/repeat safety
    while (this.pendingComboQueue.length > 0) {
      const nextStep = this.pendingComboQueue.shift();
      const posture = OBSTACLE_PROGRESSION[nextStep]?.posture || 'dodge';
      const conflicts =
        nextStep === this.lastEventType ||
        (this.lastPosture === 'jump' && posture === 'jump') ||
        (this.lastPosture === 'slide' && posture === 'slide');
      if (!conflicts) {
        const isComboEnd = this.pendingComboQueue.length === 0;
        return { type: nextStep, isComboStep: true, isComboEnd };
      }
    }

    const t = elapsedTime !== null ? elapsedTime : distance / 13.5;
    const comboProb = this._smoothstep(220, 1450, distance) * 0.52;

    if (this.comboCooldown <= 0 && Math.random() < comboProb) {
      const eligibleCombos = OBSTACLE_COMBO_PATTERNS.filter((pattern) => {
        if (distance < pattern.minDist) return false;
        const first = pattern.steps[0];
        if (first === this.lastEventType) return false;
        const firstPosture = OBSTACLE_PROGRESSION[first]?.posture || 'dodge';
        if (this.lastPosture === 'jump' && firstPosture === 'jump') return false;
        if (this.lastPosture === 'slide' && firstPosture === 'slide') return false;
        return pattern.steps.every((step) => {
          const meta = OBSTACLE_PROGRESSION[step];
          return !meta || (distance >= meta.minDist && t >= meta.minTime);
        });
      });

      if (eligibleCombos.length > 0) {
        // Weight slightly toward deeper, higher-tier combos as difficulty grows
        let total = 0;
        const weights = eligibleCombos.map((p) => {
          const tierBias = p.steps.length >= 3 ? 0.5 + difficulty * 1.15 : 1.0 - difficulty * 0.25;
          const w = Math.max(0.2, tierBias);
          total += w;
          return w;
        });
        let r = Math.random() * total;
        let chosen = eligibleCombos[eligibleCombos.length - 1];
        for (let i = 0; i < eligibleCombos.length; i++) {
          r -= weights[i];
          if (r <= 0) {
            chosen = eligibleCombos[i];
            break;
          }
        }

        for (let i = 1; i < chosen.steps.length; i++) {
          this.pendingComboQueue.push(chosen.steps[i]);
        }
        this.comboCooldown = difficulty > 0.62 ? 1 : 2;
        return { type: chosen.steps[0], isComboStep: true, isComboEnd: false };
      }
    } else if (this.comboCooldown > 0) {
      this.comboCooldown -= 1;
    }

    return {
      type: this._selectNextEventType(distance, difficulty, biomeId, elapsedTime),
      isComboStep: false,
      isComboEnd: false,
    };
  }

  _pickBlockedLanes(maxBlocked) {
    const count = Math.min(maxBlocked, 2); // Never block all 3 lanes on lane-dodge hazards

    // When leaving only 1 safe lane after a 1-safe-lane obstacle, keep safe lane reachable within 1 switch
    if (count === 2 && this.lastSafeLanes && this.lastSafeLanes.length === 1) {
      const prevSafe = this.lastSafeLanes[0];
      const reachable = [0, 1, 2].filter((idx) => Math.abs(idx - prevSafe) <= 1);
      const safeLane = reachable[Math.floor(Math.random() * reachable.length)];
      const blocked = [0, 1, 2].filter((idx) => idx !== safeLane);
      return { blocked, safe: [safeLane] };
    }

    const indices = [0, 1, 2];
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    const blocked = indices.slice(0, count).sort((a, b) => a - b);
    const safe = indices.slice(count).sort((a, b) => a - b);
    return { blocked, safe };
  }

  _enableObstacleShadows(group) {
    // Enable realistic cast & self-receive shadows on all solid obstacle surfaces once at template creation
    group.traverse((obj) => {
      if (
        obj.isMesh &&
        obj.material !== this.shared.dangerGlowMat &&
        obj.material !== this.shared.safePathMat &&
        obj.material !== this.shared.chasmMat &&
        obj.material !== this.shared.fireMat &&
        obj.material !== this.shared.fireCoreMat &&
        obj.material !== this.shared.lampGlowMat
      ) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }

  getSpawnZ(speed) {
    return -Math.max(72, speed * 4.1);
  }

  _addWarningPad(group, laneX, zOffset = 0, lengthScale = 1) {
    const pad = new THREE.Mesh(
      this.shared.warningPadGeo,
      this.shared.dangerGlowMat
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(laneX, 0.026, zOffset);
    pad.scale.y = lengthScale;
    group.add(pad);
    return pad;
  }

  _addSafeIndicator(group, laneX, mat = this.shared.safePathMat) {
    const strip = new THREE.Mesh(this.shared.safeStripGeo, mat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(laneX, 0.028, 0);
    group.add(strip);
  }

  _addSlideGuide(group) {
    // Ground-flush timber & amber-wash threshold cue (no floating mid-air cones)
    const wash = new THREE.Mesh(this.shared.chevronGeo, this.shared.safePathMat);
    wash.rotation.x = -Math.PI / 2;
    wash.position.set(0, 0.032, 0.45);
    group.add(wash);
    for (const side of [-0.72, 0.72]) {
      const curbStud = new THREE.Mesh(this.shared.rubbleGeo, this.shared.rustedIronMat);
      curbStud.scale.set(0.55, 0.35, 0.55);
      curbStud.position.set(side, 0.05, 0.35);
      group.add(curbStud);
    }
  }

  _createBranchingRouteTemplate() {
    const group = new THREE.Group();
    const animParts = [];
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
        pillar.castShadow = true;
        group.add(pillar);
        const cap = new THREE.Mesh(this.shared.pillarCapGeo, this.shared.crackedStoneMat);
        cap.scale.set(0.42, 0.8, 0.42);
        cap.position.set(lx + s * 0.96, 3.92, 0);
        group.add(cap);
        const torchFlame = new THREE.Mesh(this.shared.flameConeGeo, this.shared.fireMat);
        torchFlame.scale.set(0.42, 0.24, 0.42);
        torchFlame.position.set(lx + s * 0.96, 4.28, 0);
        group.add(torchFlame);
        animParts.push({ kind: 'flame_small', mesh: torchFlame, phase: i * 1.3 + s });
      }

      const stoneHeader = new THREE.Mesh(this.shared.routeArchGeo, this.shared.crackedStoneMat);
      stoneHeader.position.set(lx, 4.18, 0);
      group.add(stoneHeader);
      const arch = new THREE.Mesh(this.shared.routeArchGeo, mat);
      arch.scale.set(0.84, 0.28, 0.3);
      arch.position.set(lx, 3.98, 0.16);
      group.add(arch);
    }

    this._enableObstacleShadows(group);

    return {
      type: 'branching_route',
      group,
      slots: [],
      safeIndicator: null,
      allBoxes: [],
      boxes: [],
      animParts,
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
        const brazier = new THREE.Mesh(this.shared.fireBaseGeo, this.shared.rustedIronMat);
        brazier.position.set(0, 0.2, 0);
        brazier.castShadow = true;
        slot.add(brazier);
        const charBed = new THREE.Mesh(this.shared.statuePlinthGeo, this.shared.barkMat);
        charBed.scale.set(0.75, 0.22, 0.65);
        charBed.position.set(0, 0.35, 0);
        slot.add(charBed);
        for (let leg = -1; leg <= 1; leg += 2) {
          const post = new THREE.Mesh(this.shared.gatePicketGeo, this.shared.ironMat);
          post.rotation.x = Math.PI;
          post.position.set(leg * 0.48, 0.12, 0);
          slot.add(post);
          const rib = new THREE.Mesh(this.shared.gateBarGeo, this.shared.ironMat);
          rib.scale.set(0.7, 0.26, 0.7);
          rib.position.set(leg * 0.42, 0.62, 0.26);
          rib.rotation.z = leg * 0.15;
          slot.add(rib);
        }
        for (let f = -1; f <= 1; f++) {
          const flame = new THREE.Mesh(
            this.shared.flameConeGeo,
            f === 0 ? this.shared.fireCoreMat : this.shared.fireMat
          );
          flame.scale.set(f === 0 ? 0.92 : 0.76, f === 0 ? 0.98 : 0.82, 0.85);
          flame.position.set(f * 0.38, 1.24, (f % 2) * 0.08);
          flame.rotation.z = f * -0.08;
          slot.add(flame);
          animParts.push({ kind: 'flame', mesh: flame, phase: s + f });
        }
        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.8, minY: 0, maxY: 2.38, halfD: 0.4 });
      }
    } else if (type === 'falling_pillar') {
      severity = 0.38;
      const slot = new THREE.Group();
      this._addWarningPad(slot, 0, 0, 1.2);
      const pivot = new THREE.Group();
      const col = new THREE.Mesh(this.shared.pillarColGeo, this.shared.stoneMat);
      col.position.set(0, 1.0, 0);
      col.castShadow = true;
      pivot.add(col);
      for (const ry of [0.16, 1.72]) {
        const collar = new THREE.Mesh(this.shared.pillarCollarGeo, this.shared.crackedStoneMat);
        collar.rotation.x = Math.PI / 2;
        collar.position.set(0, ry, 0);
        pivot.add(collar);
      }
      const cap = new THREE.Mesh(this.shared.pillarCapGeo, this.shared.crackedStoneMat);
      cap.position.set(0, 1.9, 0);
      pivot.add(cap);
      slot.add(pivot);
      for (const rOff of [-0.45, 0.45]) {
        const rubble = new THREE.Mesh(this.shared.rubbleGeo, this.shared.crackedStoneMat);
        rubble.position.set(rOff, 0.12, 0.42);
        slot.add(rubble);
      }
      group.add(slot);
      slots.push(slot);
      animParts.push({ kind: 'fall_pillar', pivot, sideSign: 1, progress: 0 });
      boxes.push({ x: 0, halfW: 0.9, minY: 0, maxY: 0.86, halfD: 0.44 });
    } else if (type === 'shadow_barrier') {
      posture = 'slide';
      severity = 0.34;
      for (let s = 0; s < 3; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 0.9);
        const beamGroup = new THREE.Group();
        beamGroup.position.set(0, 2.08, 0);
        const bar = new THREE.Mesh(this.shared.shadowBeamGeo, this.shared.woodMat);
        bar.castShadow = true;
        beamGroup.add(bar);
        // Rusted iron strap rails & vertical hangers anchoring beam to overhead gantry
        const rail = new THREE.Mesh(this.shared.gateRailGeo, this.shared.rustedIronMat);
        rail.position.set(0, -0.36, 0);
        beamGroup.add(rail);
        for (const hSide of [-0.68, 0.68]) {
          const hanger = new THREE.Mesh(this.shared.beamClampGeo, this.shared.rustedIronMat);
          hanger.scale.set(0.7, 1.35, 0.7);
          hanger.position.set(hSide, 0.46, 0);
          beamGroup.add(hanger);
        }
        for (let sp = -0.65; sp <= 0.65; sp += 0.32) {
          const spike = new THREE.Mesh(this.shared.floorSpikeGeo, this.shared.rustedIronMat);
          spike.rotation.x = Math.PI;
          spike.scale.y = 0.55;
          spike.position.set(sp, -0.62, 0);
          beamGroup.add(spike);
        }
        slot.add(beamGroup);
        animParts.push({
          kind: 'sway_gate',
          mesh: beamGroup,
          baseY: 2.08,
          phase: s * 1.35,
        });
        this._addSlideGuide(slot);

        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.92, minY: 1.12, maxY: 2.7, halfD: 0.28 });
      }
      const topBar = new THREE.Mesh(this.shared.chainBeamGeo, this.shared.rustedIronMat);
      topBar.position.set(0, 2.78, 0);
      group.add(topBar);
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(this.shared.shadowPostGeo, this.shared.stoneMat);
        post.position.set(side * 3.85, 1.4, 0);
        group.add(post);
      }
    } else if (type === 'spiked_barricade') {
      // Destroyed graveyard / village timber fence with snapped posts, crooked rails & rusted barbed coils
      severity = 0.42;
      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1);

        const postOffsets = [
          { x: -0.68, h: 1.0, rz: 0.06 },
          { x: 0.02, h: 0.85, rz: -0.14 },
          { x: 0.68, h: 0.95, rz: -0.05 },
        ];
        for (const p of postOffsets) {
          const post = new THREE.Mesh(this.shared.fencePostGeo, this.shared.woodMat);
          post.scale.y = p.h;
          post.position.set(p.x, 0.72 * p.h, 0);
          post.rotation.z = p.rz;
          post.castShadow = true;
          slot.add(post);

          const splinterTip = new THREE.Mesh(this.shared.barricadeStakeGeo, this.shared.woodMat);
          splinterTip.scale.set(0.75, 0.35, 0.75);
          splinterTip.position.set(p.x, 1.42 * p.h, 0);
          splinterTip.rotation.z = p.rz * 1.4;
          slot.add(splinterTip);
        }

        // Crooked & splintered horizontal fence rails
        const lowerRail = new THREE.Mesh(this.shared.fenceRailGeo, this.shared.woodMat);
        lowerRail.position.set(0, 0.46, 0.09);
        lowerRail.rotation.z = 0.12;
        lowerRail.castShadow = true;
        slot.add(lowerRail);

        const leftSplit = new THREE.Mesh(this.shared.fenceSplitRailGeo, this.shared.woodMat);
        leftSplit.position.set(-0.4, 0.96, -0.08);
        leftSplit.rotation.z = -0.28;
        leftSplit.castShadow = true;
        slot.add(leftSplit);

        const rightSplit = new THREE.Mesh(this.shared.fenceSplitRailGeo, this.shared.woodMat);
        rightSplit.position.set(0.42, 1.06, -0.07);
        rightSplit.rotation.z = 0.24;
        rightSplit.castShadow = true;
        slot.add(rightSplit);

        // Rusted iron fence pickets & barbed wire coils
        for (let st = -0.58; st <= 0.58; st += 0.29) {
          const stake = new THREE.Mesh(this.shared.barricadeStakeGeo, this.shared.rustedIronMat);
          stake.position.set(st, 1.38, 0.04);
          stake.rotation.x = (st % 0.58 === 0 ? 0.16 : -0.14);
          stake.castShadow = true;
          slot.add(stake);
        }
        for (let w = -0.45; w <= 0.45; w += 0.45) {
          const coil = new THREE.Mesh(this.shared.wireCoilGeo, this.shared.rustedIronMat);
          coil.position.set(w, 0.82, 0.12);
          coil.rotation.y = 0.4;
          slot.add(coil);
          animParts.push({ kind: 'coil_tremor', mesh: coil, phase: s + w * 2 });
        }
        animParts.push({ kind: 'rail_creak', mesh: leftSplit, baseRz: -0.28, phase: s * 1.1 });

        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.85, minY: 0, maxY: 2.02, halfD: 0.34 });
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
      for (const bSide of [-3.82, 3.82]) {
        for (const zSide of [-0.95, 0.95]) {
          const stub = new THREE.Mesh(this.shared.fencePostGeo, this.shared.crackedStoneMat);
          stub.scale.set(1.3, 0.55, 1.3);
          stub.position.set(bSide, 0.36, zSide);
          group.add(stub);
        }
      }
      boxes.push({ x: 0, halfW: 3.85, minY: -0.2, maxY: 0.22, halfD: 0.74 });
    } else if (type === 'falling_tree') {
      // Dead twisted tree with gnarled roots, crooked limbs & hanging moss
      severity = 0.36;
      for (let s = 0; s < 2; s++) {
        const pad = this._addWarningPad(group, 0, 0, 1);
        slots.push(pad);
        boxes.push({ x: 0, halfW: 0.82, minY: 0, maxY: 0.92, halfD: 0.38 });
      }
      const pivot = new THREE.Group();
      const trunk = new THREE.Mesh(this.shared.treeTrunkGeo, this.shared.barkMat);
      trunk.position.y = 2.15;
      trunk.castShadow = true;
      pivot.add(trunk);

      // Gnarled root flare around tree base
      for (let r = 0; r < 3; r++) {
        const root = new THREE.Mesh(this.shared.treeBranchGeo, this.shared.barkMat);
        root.scale.set(1.1, 0.55, 1.1);
        root.position.set(0, 0.22, (r - 1) * 0.22);
        root.rotation.z = (r % 2 === 0 ? 1 : -1) * 0.55;
        pivot.add(root);
      }

      const limbGroup = new THREE.Group();
      const limbSpecs = [
        { x: -0.45, y: 2.2, z: 0.1, rz: 0.72, s: 0.95 },
        { x: 0.42, y: 2.9, z: -0.08, rz: -0.78, s: 0.85 },
        { x: -0.35, y: 3.55, z: 0.05, rz: 0.62, s: 0.7 },
      ];
      for (const ls of limbSpecs) {
        const b = new THREE.Mesh(this.shared.treeBranchGeo, this.shared.barkMat);
        b.position.set(ls.x, ls.y, ls.z);
        b.rotation.z = ls.rz;
        b.scale.setScalar(ls.s);
        b.castShadow = true;
        limbGroup.add(b);

        const twig = new THREE.Mesh(this.shared.treeTwigGeo, this.shared.barkMat);
        twig.position.set(ls.x * 1.4, ls.y + 0.35, ls.z);
        twig.rotation.z = ls.rz * 1.35;
        limbGroup.add(twig);

        const moss = new THREE.Mesh(this.shared.mossStripGeo, this.shared.mossMat);
        moss.position.set(ls.x * 1.2, ls.y - 0.18, ls.z);
        limbGroup.add(moss);
      }
      pivot.add(limbGroup);

      group.add(pivot);
      animParts.push({
        kind: 'fall_tree',
        pivot,
        trunk,
        limbGroup,
        side: -1,
        targetAngle: -(Math.PI / 2 - 0.14),
        progress: 0,
      });
    } else if (type === 'cursed_statue') {
      // Towering fractured gothic graveyard monument with stone plinth & iron perimeter rail
      severity = 0.44;
      safeIndicator = new THREE.Group();
      this._addSafeIndicator(safeIndicator, 0);
      group.add(safeIndicator);
      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1.0);

        const plinth = new THREE.Mesh(this.shared.statuePlinthGeo, this.shared.crackedStoneMat);
        plinth.position.set(0, 0.28, 0);
        plinth.castShadow = true;
        slot.add(plinth);

        const headstone = new THREE.Mesh(this.shared.tallHeadstoneGeo, this.shared.stoneMat);
        headstone.position.set(0, 0.56, 0);
        headstone.castShadow = true;
        slot.add(headstone);

        const skullCrest = new THREE.Mesh(this.shared.skullGeo, this.shared.boneMat);
        skullCrest.position.set(0, 1.72, 0.18);
        slot.add(skullCrest);

        for (const fSide of [-1, 1]) {
          const post = new THREE.Mesh(this.shared.gateBarGeo, this.shared.rustedIronMat);
          post.scale.y = 0.34;
          post.position.set(fSide * 0.66, 0.45, 0.42);
          slot.add(post);
        }

        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.76, minY: 0, maxY: 2.82, halfD: 0.52 });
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
        const slabGroup = new THREE.Group();
        slabGroup.position.set(0, 4.4, 0);
        const slab = new THREE.Mesh(this.shared.tunnelSlabGeo, this.shared.crackedStoneMat);
        slab.castShadow = true;
        slabGroup.add(slab);
        for (const ry of [-0.65, 0.65]) {
          const ironStrap = new THREE.Mesh(this.shared.gateRailGeo, this.shared.rustedIronMat);
          ironStrap.scale.set(1.04, 1.2, 8.6);
          ironStrap.position.set(0, ry, 0);
          slabGroup.add(ironStrap);
        }
        const ringHandle = new THREE.Mesh(this.shared.chainRingGeo, this.shared.ironMat);
        ringHandle.scale.set(1.8, 1.8, 1.8);
        ringHandle.position.set(0, -0.85, 0.6);
        slabGroup.add(ringHandle);
        slot.add(slabGroup);
        group.add(slot);
        slots.push(slot);
        animParts.push({ kind: 'slam_slab', mesh: slabGroup, progress: 0 });
        boxes.push({ x: 0, halfW: 0.9, minY: 0, maxY: 2.72, halfD: 0.57 });
      }
    } else if (type === 'iron_spikes') {
      posture = 'jump';
      severity = 0.42;
      for (const lx of CONFIG.LANES) {
        this._addWarningPad(group, lx, 0, 0.9);
        const plate = new THREE.Mesh(this.shared.spikePlateGeo, this.shared.ironMat);
        plate.position.set(lx, 0.06, 0);
        group.add(plate);
        for (const zRim of [-0.41, 0.41]) {
          const rim = new THREE.Mesh(this.shared.gateRailGeo, this.shared.rustedIronMat);
          rim.scale.set(0.96, 0.7, 0.55);
          rim.position.set(lx, 0.11, zRim);
          group.add(rim);
        }

        const spikeGroup = new THREE.Group();
        spikeGroup.position.set(lx, -0.85, 0);
        for (let xOff = -0.58; xOff <= 0.58; xOff += 0.38) {
          for (let zOff = -0.22; zOff <= 0.22; zOff += 0.44) {
            const spike = new THREE.Mesh(this.shared.floorSpikeGeo, this.shared.rustedIronMat);
            spike.position.set(xOff, 0.46, zOff);
            spike.castShadow = true;
            spikeGroup.add(spike);
          }
        }
        group.add(spikeGroup);
        animParts.push({ kind: 'erupt_spikes', mesh: spikeGroup, progress: 0 });
      }
      boxes.push({ x: 0, halfW: 3.35, minY: 0, maxY: 0.98, halfD: 0.42 });
    } else if (type === 'rolling_stone') {
      // Craggy iron-bound crypt monolith boulder rolling along track
      severity = 0.42;
      const slot = new THREE.Group();
      this._addWarningPad(slot, 0, 1.8, 2.6);
      const boulder = new THREE.Group();
      boulder.position.set(0, 0.8, -5.5);
      const coreRock = new THREE.Mesh(this.shared.boulderGeo, this.shared.stoneMat);
      coreRock.castShadow = true;
      boulder.add(coreRock);
      for (const bandRot of [0, Math.PI / 2]) {
        const band = new THREE.Mesh(this.shared.boulderBandGeo, this.shared.rustedIronMat);
        band.rotation.y = bandRot;
        boulder.add(band);
      }
      for (const cPos of [
        [0.45, 0.32, 0.42],
        [-0.48, -0.24, 0.38],
        [0.2, -0.45, -0.46],
        [-0.36, 0.4, -0.35],
      ]) {
        const facet = new THREE.Mesh(this.shared.rubbleGeo, this.shared.crackedStoneMat);
        facet.scale.setScalar(1.35);
        facet.position.set(cPos[0], cPos[1], cPos[2]);
        boulder.add(facet);
      }
      slot.add(boulder);
      group.add(slot);
      slots.push(slot);
      animParts.push({ kind: 'roll_stone', mesh: boulder });
      boxes.push({
        x: 0,
        halfW: 0.72,
        minY: 0,
        maxY: 1.56,
        halfD: 0.72,
        followMesh: boulder,
      });
    } else if (type === 'hanging_chains') {
      posture = 'slide';
      severity = 0.36;
      const beam = new THREE.Mesh(this.shared.chainBeamGeo, this.shared.rustedIronMat);
      beam.position.set(0, 3.3, 0);
      group.add(beam);

      for (let s = 0; s < 3; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 0.85);
        const pivot = new THREE.Group();
        pivot.position.set(0, 3.25, 0);
        const chain = new THREE.Mesh(this.shared.chainLinkGeo, this.shared.rustedIronMat);
        chain.position.y = -0.68;
        pivot.add(chain);
        for (let r = 0; r < 4; r++) {
          const ring = new THREE.Mesh(this.shared.chainRingGeo, this.shared.ironMat);
          ring.position.y = -0.28 - r * 0.32;
          ring.rotation.y = r * (Math.PI / 2);
          pivot.add(ring);
        }
        const censer = new THREE.Group();
        censer.position.y = -1.65;
        const censerBody = new THREE.Mesh(this.shared.censerGeo, this.shared.rustedIronMat);
        censerBody.scale.set(1.5, 1.5, 1.5);
        censerBody.castShadow = true;
        censer.add(censerBody);
        const eqBand = new THREE.Mesh(this.shared.chainRingGeo, this.shared.ironMat);
        eqBand.scale.set(4.2, 4.2, 3.5);
        eqBand.rotation.x = Math.PI / 2;
        censer.add(eqBand);
        const bottomSpike = new THREE.Mesh(this.shared.gatePicketGeo, this.shared.ironMat);
        bottomSpike.rotation.x = Math.PI;
        bottomSpike.position.y = -0.45;
        censer.add(bottomSpike);
        const ember = new THREE.Mesh(this.shared.lampBulbGeo, this.shared.lampGlowMat);
        ember.scale.setScalar(1.1);
        censer.add(ember);
        pivot.add(censer);
        slot.add(pivot);

        this._addSlideGuide(slot);

        group.add(slot);
        slots.push(slot);
        const boxRef = { x: 0, baseX: 0, halfW: 0.6, minY: 1.08, maxY: 3.35, halfD: 0.44 };
        animParts.push({ kind: 'swing_chain', pivot, censer, box: boxRef, phase: s * 1.1 });
        boxes.push(boxRef);
      }
    } else if (type === 'ancient_gate') {
      // Heavy rusty wrought-iron cemetery portcullis gate between stone piers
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
          gp.position.set(pSide * 0.92, 2.3, 0);
          slot.add(gp);
          const finial = new THREE.Mesh(this.shared.gatePicketGeo, this.shared.rustedIronMat);
          finial.position.set(pSide * 0.92, 4.75, 0);
          slot.add(finial);
        }

        const gateLeaf = new THREE.Group();
        gateLeaf.position.set(0, 4.0, 0);
        for (let b = -0.68; b <= 0.68; b += 0.27) {
          const bar = new THREE.Mesh(this.shared.gateBarGeo, this.shared.rustedIronMat);
          bar.position.set(b, 0, 0);
          bar.castShadow = true;
          gateLeaf.add(bar);

          const picket = new THREE.Mesh(this.shared.gatePicketGeo, this.shared.ironMat);
          picket.rotation.x = Math.PI;
          picket.position.set(b, -1.2, 0);
          gateLeaf.add(picket);
        }
        for (const ry of [-0.95, 0, 0.95]) {
          const rail = new THREE.Mesh(this.shared.gateRailGeo, this.shared.rustedIronMat);
          rail.position.set(0, ry, 0);
          gateLeaf.add(rail);
        }
        const brace = new THREE.Mesh(this.shared.gateBraceGeo, this.shared.ironMat);
        brace.rotation.z = 0.62;
        gateLeaf.add(brace);
        const lockChain = new THREE.Mesh(this.shared.chainRingGeo, this.shared.rustedIronMat);
        lockChain.scale.set(1.6, 1.6, 1.6);
        lockChain.position.set(0, -0.35, 0.08);
        gateLeaf.add(lockChain);

        slot.add(gateLeaf);
        group.add(slot);
        slots.push(slot);
        animParts.push({ kind: 'slam_slab', mesh: gateLeaf, progress: 0 });
        boxes.push({ x: 0, halfW: 0.94, minY: 0, maxY: 2.78, halfD: 0.45 });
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
        wall.position.set(0, 1.72, 0);
        wall.castShadow = true;
        slot.add(wall);
        const cornice = new THREE.Mesh(this.shared.passageCorniceGeo, this.shared.crackedStoneMat);
        cornice.position.set(0, 3.48, 0);
        slot.add(cornice);
        for (const pSide of [-0.72, 0.72]) {
          const pilaster = new THREE.Mesh(this.shared.gatePillarGeo, this.shared.crackedStoneMat);
          pilaster.scale.set(0.75, 0.76, 0.45);
          pilaster.position.set(pSide, 1.75, 1.58);
          slot.add(pilaster);
        }
        // Recessed crypt iron grate bars & rubble along base
        for (let gb = -0.36; gb <= 0.36; gb += 0.24) {
          const bar = new THREE.Mesh(this.shared.gateBarGeo, this.shared.rustedIronMat);
          bar.scale.y = 0.55;
          bar.position.set(gb, 1.45, 1.66);
          slot.add(bar);
        }
        for (let r = -1; r <= 1; r++) {
          const rock = new THREE.Mesh(this.shared.rubbleGeo, this.shared.crackedStoneMat);
          rock.position.set(r * 0.55, 0.14, 1.72);
          slot.add(rock);
        }
        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.92, minY: 0, maxY: 3.55, halfD: 1.65 });
      }
    } else if (type === 'underground_crystal') {
      // Jagged dark obsidian cavern stalagmites erupting from fractured cave stone
      severity = 0.36;
      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 0.95);
        for (let c = -1; c <= 1; c++) {
          const spire = new THREE.Mesh(this.shared.crystalSpireGeo, this.shared.crystalMat);
          spire.position.set(c * 0.42, 0.85, (c % 2) * 0.2);
          spire.rotation.z = c * 0.18;
          spire.castShadow = true;
          slot.add(spire);
        }
        for (let r = -1; r <= 1; r++) {
          const rock = new THREE.Mesh(this.shared.rubbleGeo, this.shared.crackedStoneMat);
          rock.scale.setScalar(1.3);
          rock.position.set(r * 0.44, 0.14, (r % 2 === 0 ? 1 : -1) * 0.24);
          slot.add(rock);
        }
        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.8, minY: 0, maxY: 1.75, halfD: 0.42 });
      }
    } else if (type === 'cracked_road') {
      // Shattered broken gravestones & tilted cross tombstone rising from cracked burial stones
      severity = 0.34;
      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1.1);

        const slabLeft = new THREE.Mesh(this.shared.brokenHeadstoneGeo, this.shared.stoneMat);
        slabLeft.position.set(-0.36, 0.04, 0.25);
        slabLeft.rotation.set(0.12, 0.14, 0.16);
        slabLeft.castShadow = true;
        slot.add(slabLeft);

        const crossGroup = new THREE.Group();
        crossGroup.position.set(0.38, 0.04, -0.24);
        crossGroup.rotation.set(-0.08, -0.18, -0.14);
        const cVert = new THREE.Mesh(this.shared.crossVertGeo, this.shared.crackedStoneMat);
        cVert.position.y = 0.36;
        cVert.castShadow = true;
        const cArm = new THREE.Mesh(this.shared.crossArmGeo, this.shared.crackedStoneMat);
        cArm.position.y = 0.5;
        crossGroup.add(cVert, cArm);
        slot.add(crossGroup);

        for (let r = -1; r <= 1; r++) {
          const rock = new THREE.Mesh(this.shared.rubbleGeo, this.shared.stoneMat);
          rock.position.set(r * 0.44, 0.12, -r * 0.32);
          rock.rotation.set(r, r * 0.6, 0);
          slot.add(rock);
        }

        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.8, minY: 0, maxY: 0.76, halfD: 0.55 });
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
        const platGroup = new THREE.Group();
        platGroup.position.set(0, 0.06, 0);
        const plat = new THREE.Mesh(this.shared.platformGeo, this.shared.crackedStoneMat);
        plat.castShadow = true;
        platGroup.add(plat);
        for (const bx of [-0.72, 0.72]) {
          const joist = new THREE.Mesh(this.shared.beamClampGeo, this.shared.rustedIronMat);
          joist.scale.set(1.0, 0.45, 3.9);
          joist.position.set(bx, -0.1, 0);
          platGroup.add(joist);
        }
        for (const r of [-0.55, 0.55]) {
          const stoneChip = new THREE.Mesh(this.shared.rubbleGeo, this.shared.stoneMat);
          stoneChip.scale.set(1.1, 0.45, 1.1);
          stoneChip.position.set(r, 0.14, r * 0.9);
          platGroup.add(stoneChip);
        }
        slot.add(platGroup);
        group.add(slot);
        slots.push(slot);
        animParts.push({ kind: 'drop_platform', mesh: platGroup, progress: 0 });
        boxes.push({ x: 0, halfW: 0.92, minY: -0.2, maxY: 0.24, halfD: 0.88 });
      }
    } else if (type === 'broken_stairs') {
      // Abandoned rotted open coffin with skewed lid, iron handles & skeletal remains
      severity = 0.36;
      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1.2);

        const coffinBody = new THREE.Mesh(this.shared.coffinBaseGeo, this.shared.woodMat);
        coffinBody.rotation.set(Math.PI / 2, 0, 0.08);
        coffinBody.position.set(-0.04, 0.24, 0);
        coffinBody.castShadow = true;
        slot.add(coffinBody);

        const lid = new THREE.Mesh(this.shared.coffinLidGeo, this.shared.barkMat);
        lid.rotation.set(Math.PI / 2 + 0.14, -0.22, -0.18);
        lid.position.set(0.24, 0.48, 0.06);
        lid.castShadow = true;
        slot.add(lid);

        const skull = new THREE.Mesh(this.shared.skullGeo, this.shared.boneMat);
        skull.position.set(-0.06, 0.46, -0.28);
        slot.add(skull);
        const armBone = new THREE.Mesh(this.shared.boneGeo, this.shared.boneMat);
        armBone.rotation.set(Math.PI / 2, 0, 0.45);
        armBone.position.set(-0.18, 0.45, 0.18);
        slot.add(armBone);

        for (const hSide of [-1, 1]) {
          const handle = new THREE.Mesh(this.shared.chainRingGeo, this.shared.rustedIronMat);
          handle.rotation.y = Math.PI / 2;
          handle.position.set(hSide * 0.35 - 0.04, 0.24, 0);
          slot.add(handle);
        }

        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.88, minY: 0, maxY: 0.78, halfD: 0.86 });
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
          plank.castShadow = true;
          group.add(plank);
          animParts.push({ kind: 'drop_plank', mesh: plank, dir: p, progress: 0 });
        }
      }
      for (const side of [-3.82, 3.82]) {
        const post = new THREE.Mesh(this.shared.fencePostGeo, this.shared.woodMat);
        post.scale.y = 0.72;
        post.position.set(side, 0.5, 0);
        post.rotation.z = side < 0 ? 0.12 : -0.14;
        group.add(post);
      }
      boxes.push({ x: 0, halfW: 3.85, minY: -0.2, maxY: 0.22, halfD: 0.75 });
    } else if (type === 'abandoned_vehicle') {
      // Rusted abandoned vehicle wreck with crushed roof, shattered glass & splayed wheel
      severity = 0.44;
      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1.35);

        const chassisGroup = new THREE.Group();
        chassisGroup.rotation.z = 0.08;

        const chassis = new THREE.Mesh(this.shared.carChassisGeo, this.shared.rustedBodyMat);
        chassis.position.set(0, 0.42, 0);
        chassis.castShadow = true;
        chassisGroup.add(chassis);

        const cabin = new THREE.Mesh(this.shared.carCabinGeo, this.shared.rustedBodyMat);
        cabin.position.set(0, 0.9, -0.08);
        cabin.rotation.z = -0.04;
        cabin.castShadow = true;
        chassisGroup.add(cabin);

        const windshield = new THREE.Mesh(this.shared.fenceRailGeo, this.shared.darkGlassMat);
        windshield.scale.set(0.7, 2.2, 0.8);
        windshield.position.set(0, 0.86, 0.49);
        windshield.rotation.x = -0.35;
        chassisGroup.add(windshield);

        for (const bSide of [-1, 1]) {
          const bumper = new THREE.Mesh(this.shared.carBumperGeo, this.shared.rustedIronMat);
          bumper.position.set(0, 0.24, bSide * 1.12);
          bumper.rotation.z = bSide > 0 ? 0.12 : -0.05;
          chassisGroup.add(bumper);
        }

        const wheelCoords = [
          [-0.68, 0.28, -0.72, 0],
          [0.68, 0.28, -0.72, 0],
          [-0.68, 0.28, 0.72, 0],
          [0.68, 0.26, 0.72, 0.35],
        ];
        for (const [wx, wy, wz, twist] of wheelCoords) {
          const wheel = new THREE.Mesh(this.shared.carWheelGeo, this.shared.tireMat);
          wheel.rotation.set(0, twist, Math.PI / 2);
          wheel.position.set(wx, wy, wz);
          wheel.castShadow = true;
          chassisGroup.add(wheel);
        }

        slot.add(chassisGroup);
        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.8, minY: 0, maxY: 1.24, halfD: 1.16 });
      }
    } else if (type === 'broken_cart') {
      // Collapsed wooden village wagon tilted onto snapped axle with cargo barrel
      severity = 0.38;
      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1.1);

        const wagon = new THREE.Group();
        wagon.rotation.set(0.06, 0.1, -0.18);
        wagon.position.set(0, 0.42, 0);

        const bed = new THREE.Mesh(this.shared.cartBedGeo, this.shared.woodMat);
        bed.castShadow = true;
        wagon.add(bed);

        for (const sideX of [-0.62, 0.62]) {
          const wall = new THREE.Mesh(this.shared.cartWallGeo, this.shared.woodMat);
          wall.position.set(sideX, 0.22, 0);
          wall.castShadow = true;
          wagon.add(wall);
        }

        const barrel = new THREE.Mesh(this.shared.barrelGeo, this.shared.barkMat);
        barrel.rotation.set(0.32, 0, 0.45);
        barrel.position.set(-0.18, 0.36, -0.18);
        barrel.castShadow = true;
        wagon.add(barrel);

        // Intact left spoked wheel
        const wheelLeft = new THREE.Group();
        wheelLeft.position.set(-0.7, 0.02, 0);
        wheelLeft.rotation.y = Math.PI / 2;
        const rimL = new THREE.Mesh(this.shared.cartWheelRimGeo, this.shared.rustedIronMat);
        rimL.castShadow = true;
        wheelLeft.add(rimL);
        for (let sp = 0; sp < 3; sp++) {
          const spoke = new THREE.Mesh(this.shared.cartSpokeGeo, this.shared.woodMat);
          spoke.rotation.z = (sp * Math.PI) / 3;
          wheelLeft.add(spoke);
        }
        wagon.add(wheelLeft);

        slot.add(wagon);

        // Collapsed detached right wheel lying beside cart
        const brokenWheel = new THREE.Group();
        brokenWheel.position.set(0.42, 0.18, 0.22);
        brokenWheel.rotation.set(Math.PI / 2 - 0.35, 0.2, 0.15);
        const rimR = new THREE.Mesh(this.shared.cartWheelRimGeo, this.shared.rustedIronMat);
        rimR.castShadow = true;
        brokenWheel.add(rimR);
        for (let sp = 0; sp < 2; sp++) {
          const spoke = new THREE.Mesh(this.shared.cartSpokeGeo, this.shared.woodMat);
          spoke.rotation.z = (sp * Math.PI) / 2;
          brokenWheel.add(spoke);
        }
        slot.add(brokenWheel);

        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.78, minY: 0, maxY: 1.18, halfD: 0.84 });
      }
    } else if (type === 'wrecked_carriage') {
      // Tilted gothic estate carriage with broken tall wheels & hanging ember lantern
      severity = 0.44;
      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1.25);

        const bodyGroup = new THREE.Group();
        bodyGroup.rotation.z = 0.13;

        const cab = new THREE.Mesh(this.shared.carriageBodyGeo, this.shared.carriageMat);
        cab.position.set(0, 1.02, -0.05);
        cab.castShadow = true;
        bodyGroup.add(cab);

        const roof = new THREE.Mesh(this.shared.carriageRoofGeo, this.shared.rustedIronMat);
        roof.position.set(0, 1.7, -0.05);
        roof.castShadow = true;
        bodyGroup.add(roof);

        const seat = new THREE.Mesh(this.shared.carriageSeatGeo, this.shared.woodMat);
        seat.position.set(0, 0.82, 0.84);
        seat.castShadow = true;
        bodyGroup.add(seat);

        const windowGlass = new THREE.Mesh(this.shared.fenceRailGeo, this.shared.darkGlassMat);
        windowGlass.scale.set(0.45, 3.2, 0.8);
        windowGlass.position.set(0, 1.18, 0.72);
        bodyGroup.add(windowGlass);

        const sideLantern = new THREE.Mesh(this.shared.lampBulbGeo, this.shared.lampGlowMat);
        sideLantern.position.set(-0.72, 1.38, 0.65);
        bodyGroup.add(sideLantern);
        animParts.push({ kind: 'lamp_flicker', mesh: sideLantern, phase: s * 1.7 });
        animParts.push({ kind: 'carriage_creak', mesh: bodyGroup, phase: s * 1.9 });

        for (const wSide of [-1, 1]) {
          const rWheel = new THREE.Group();
          rWheel.position.set(wSide * 0.72, 0.56, -0.42);
          rWheel.rotation.y = Math.PI / 2;
          if (wSide > 0) rWheel.rotation.x = 0.28;
          const rim = new THREE.Mesh(this.shared.carriageRearWheelGeo, this.shared.rustedIronMat);
          rim.castShadow = true;
          rWheel.add(rim);
          for (let sp = 0; sp < 4; sp++) {
            const spoke = new THREE.Mesh(this.shared.cartSpokeGeo, this.shared.woodMat);
            spoke.scale.y = 1.24;
            spoke.rotation.z = (sp * Math.PI) / 4;
            rWheel.add(spoke);
          }
          bodyGroup.add(rWheel);
        }

        slot.add(bodyGroup);
        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.86, minY: 0, maxY: 1.98, halfD: 1.02 });
      }
    } else if (type === 'damaged_lamp') {
      // Roadside cast-iron street lamp snapped at curb & leaning into outer lane with flickering lantern
      severity = 0.4;
      const slot = new THREE.Group();
      this._addWarningPad(slot, 0, 0, 1.0);
      group.add(slot);
      slots.push(slot);

      const curbBase = new THREE.Mesh(this.shared.lampBaseGeo, this.shared.ironMat);
      curbBase.position.set(-3.65, 0.23, 0);
      curbBase.castShadow = true;
      group.add(curbBase);

      const pivot = new THREE.Group();
      pivot.position.set(-3.65, 0.35, 0);

      const pole = new THREE.Mesh(this.shared.lampPoleGeo, this.shared.rustedIronMat);
      pole.position.y = 1.275;
      pole.castShadow = true;
      pivot.add(pole);

      const lanternPivot = new THREE.Group();
      lanternPivot.position.set(0.18, 2.38, 0);

      const lanternHead = new THREE.Mesh(this.shared.lampHeadGeo, this.shared.ironMat);
      lanternHead.castShadow = true;
      lanternPivot.add(lanternHead);

      const bulb = new THREE.Mesh(this.shared.lampBulbGeo, this.shared.lampGlowMat);
      bulb.position.y = -0.03;
      lanternPivot.add(bulb);

      pivot.add(lanternPivot);
      group.add(pivot);
      animParts.push({
        kind: 'lamp_control',
        curbBase,
        pivot,
        lanternPivot,
        bulb,
        baseLanternRz: 0.94,
        phase: Math.random() * Math.PI * 2,
      });
      boxes.push({ x: 0, halfW: 0.84, minY: 0, maxY: 1.88, halfD: 0.36 });
    } else if (type === 'fallen_structure') {
      // Collapsed ruined masonry wall & shattered roof rafters blocking 2 lanes with lit clear path
      severity = 0.46;
      safeIndicator = new THREE.Group();
      this._addSafeIndicator(safeIndicator, 0);
      group.add(safeIndicator);

      for (let s = 0; s < 2; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1.15);

        const wall = new THREE.Mesh(this.shared.ruinWallGeo, this.shared.crackedStoneMat);
        wall.position.set(0, 0.74, 0);
        wall.rotation.z = s === 0 ? 0.08 : -0.07;
        wall.castShadow = true;
        slot.add(wall);

        const beamA = new THREE.Mesh(this.shared.ruinBeamGeo, this.shared.woodMat);
        beamA.position.set(0, 1.62, 0.14);
        beamA.rotation.set(0.15, 0, -0.22);
        beamA.castShadow = true;
        slot.add(beamA);

        const beamB = new THREE.Mesh(this.shared.ruinBeamGeo, this.shared.barkMat);
        beamB.position.set(0, 1.72, -0.18);
        beamB.rotation.set(-0.12, 0, 0.28);
        beamB.castShadow = true;
        slot.add(beamB);

        for (let r = -1; r <= 1; r++) {
          const rock = new THREE.Mesh(this.shared.rubbleGeo, this.shared.stoneMat);
          rock.scale.setScalar(1.35);
          rock.position.set(r * 0.55, 0.2, (r % 2 === 0 ? 1 : -1) * 0.42);
          rock.rotation.set(r, r * 0.5, 0.4);
          slot.add(rock);
        }

        group.add(slot);
        slots.push(slot);
        boxes.push({ x: 0, halfW: 0.88, minY: 0, maxY: 2.08, halfD: 0.58 });
      }
    } else if (type === 'swinging_lanterns') {
      // Heavy iron lanterns suspended on swaying chains with flickering oil core
      posture = 'slide';
      severity = 0.4;
      const beam = new THREE.Mesh(this.shared.chainBeamGeo, this.shared.ironMat);
      beam.position.set(0, 3.4, 0);
      group.add(beam);
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(this.shared.shadowPostGeo, this.shared.stoneMat);
        post.scale.y = 1.25;
        post.position.set(side * 3.85, 1.75, 0);
        group.add(post);
      }

      for (let s = 0; s < 3; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 0.9);
        const pivot = new THREE.Group();
        pivot.position.set(0, 3.35, 0);

        for (let r = 0; r < 5; r++) {
          const ring = new THREE.Mesh(this.shared.chainRingGeo, this.shared.rustedIronMat);
          ring.position.y = -0.22 - r * 0.31;
          ring.rotation.y = r * (Math.PI / 2);
          pivot.add(ring);
        }

        const lantern = new THREE.Group();
        lantern.position.y = -1.96;
        const cage = new THREE.Mesh(this.shared.lanternCageGeo, this.shared.rustedIronMat);
        cage.castShadow = true;
        lantern.add(cage);
        const cap = new THREE.Mesh(this.shared.lanternCapGeo, this.shared.ironMat);
        cap.position.y = 0.32;
        lantern.add(cap);
        const bulb = new THREE.Mesh(this.shared.lampBulbGeo, this.shared.lampGlowMat);
        bulb.scale.setScalar(1.25);
        lantern.add(bulb);
        pivot.add(lantern);
        slot.add(pivot);
        this._addSlideGuide(slot);

        group.add(slot);
        slots.push(slot);
        const boxRef = { x: 0, baseX: 0, halfW: 0.56, minY: 1.08, maxY: 3.3, halfD: 0.4 };
        animParts.push({
          kind: 'swing_lantern',
          pivot,
          lantern,
          bulb,
          box: boxRef,
          phase: s * 1.4,
        });
        boxes.push(boxRef);
      }
    } else if (type === 'hanging_branches') {
      // Low gnarled dead tree limbs draped in swaying dark moss (slide cleanly beneath)
      posture = 'slide';
      severity = 0.38;
      for (const side of [-1, 1]) {
        const trunk = new THREE.Mesh(this.shared.shadowPostGeo, this.shared.barkMat);
        trunk.scale.set(1.5, 1.32, 1.5);
        trunk.position.set(side * 3.85, 1.85, 0);
        group.add(trunk);
      }
      const canopySpan = new THREE.Mesh(this.shared.chainBeamGeo, this.shared.barkMat);
      canopySpan.position.set(0, 2.86, 0);
      group.add(canopySpan);

      for (let s = 0; s < 3; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 0.95);

        const bough = new THREE.Group();
        bough.position.set(0, 2.02, 0);

        const mainLimb = new THREE.Mesh(this.shared.boughMainGeo, this.shared.barkMat);
        mainLimb.rotation.z = Math.PI / 2 + (s % 2 === 0 ? 0.08 : -0.08);
        mainLimb.castShadow = true;
        bough.add(mainLimb);

        for (const kSide of [-0.62, 0.62]) {
          const anchorLimb = new THREE.Mesh(this.shared.treeBranchGeo, this.shared.barkMat);
          anchorLimb.scale.set(1.05, 0.72, 1.05);
          anchorLimb.position.set(kSide, 0.44, 0);
          anchorLimb.rotation.z = kSide * -0.22;
          bough.add(anchorLimb);
        }

        const mossList = [];
        const twigList = [];
        for (let t = -0.58; t <= 0.58; t += 0.58) {
          const twig = new THREE.Mesh(this.shared.treeTwigGeo, this.shared.barkMat);
          twig.position.set(t, -0.45, 0.06);
          twig.rotation.z = t * 0.35;
          twig.castShadow = true;
          bough.add(twig);
          twigList.push({ mesh: twig, baseRz: t * 0.35, offset: t });

          const moss = new THREE.Mesh(this.shared.mossStripGeo, this.shared.mossMat);
          moss.scale.y = 1.25;
          moss.position.set(t + 0.16, -0.52, -0.05);
          bough.add(moss);
          mossList.push({ mesh: moss, offset: t + 0.5 });
        }

        slot.add(bough);
        this._addSlideGuide(slot);

        group.add(slot);
        slots.push(slot);
        animParts.push({ kind: 'sway_branch', bough, mossList, twigList, phase: s * 1.25 });
        boxes.push({ x: 0, halfW: 0.88, minY: 1.1, maxY: 2.9, halfD: 0.44 });
      }
    } else if (type === 'suspended_beam') {
      // Heavy charred wooden timber log suspended on swinging chains from a tall gallows frame
      posture = 'slide';
      severity = 0.46;
      const topLintel = new THREE.Mesh(this.shared.chainBeamGeo, this.shared.woodMat);
      topLintel.position.set(0, 3.45, 0);
      group.add(topLintel);
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(this.shared.shadowPostGeo, this.shared.woodMat);
        post.scale.y = 1.3;
        post.position.set(side * 3.85, 1.82, 0);
        group.add(post);
      }

      for (let s = 0; s < 3; s++) {
        const slot = new THREE.Group();
        this._addWarningPad(slot, 0, 0, 1.15);

        const chainRig = new THREE.Group();
        chainRig.position.set(0, 3.4, 0);
        for (const cSide of [-0.68, 0.68]) {
          const chain = new THREE.Mesh(this.shared.suspendChainGeo, this.shared.rustedIronMat);
          chain.position.set(cSide, -0.91, 0);
          chainRig.add(chain);
        }
        slot.add(chainRig);

        const beamGroup = new THREE.Group();
        beamGroup.position.set(0, 1.58, 0);
        const log = new THREE.Mesh(this.shared.suspendedBeamGeo, this.shared.woodMat);
        log.castShadow = true;
        beamGroup.add(log);
        for (const cSide of [-0.68, 0.68]) {
          const clamp = new THREE.Mesh(this.shared.beamClampGeo, this.shared.rustedIronMat);
          clamp.position.set(cSide, 0, 0);
          beamGroup.add(clamp);
        }
        slot.add(beamGroup);
        this._addSlideGuide(slot);

        group.add(slot);
        slots.push(slot);
        animParts.push({ kind: 'pendulum_beam', chainRig, beamGroup, phase: s * 1.1 });
        boxes.push({
          x: 0,
          halfW: 0.9,
          minY: 1.16,
          maxY: 2.18,
          halfD: 0.32,
          followMesh: beamGroup,
        });
      }
    }

    this._enableObstacleShadows(group);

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

    const spawnZ = this.getSpawnZ(speed);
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
      } else if (part.kind === 'erupt_spikes') {
        part.progress = 0;
        part.mesh.position.y = -0.85;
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

    let nextSafeLanes = [0, 1, 2];

    if (
      type === 'fire_wall' ||
      type === 'spiked_barricade' ||
      type === 'underground_crystal' ||
      type === 'cracked_road' ||
      type === 'broken_stairs' ||
      type === 'abandoned_vehicle' ||
      type === 'broken_cart' ||
      type === 'wrecked_carriage'
    ) {
      const twoLaneChance = this._smoothstep(0.14, 0.85, difficulty) * 0.78;
      const count = Math.random() < twoLaneChance ? 2 : 1;
      const { blocked, safe } = this._pickBlockedLanes(count);
      nextSafeLanes = safe;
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
    } else if (type === 'damaged_lamp') {
      const preferLeft =
        this.lastSafeLanes.length === 1 && this.lastSafeLanes[0] === 0
          ? false
          : this.lastSafeLanes.length === 1 && this.lastSafeLanes[0] === 2
          ? true
          : Math.random() < 0.5;
      const side = preferLeft ? -1 : 1;
      const blockedLane = side < 0 ? 0 : 2;
      nextSafeLanes = side < 0 ? [1, 2] : [0, 1];
      const lx = CONFIG.LANES[blockedLane];
      ev.slots[0].position.x = lx;
      ev.allBoxes[0].x = lx;
      ev.boxes.push(ev.allBoxes[0]);
      const lampAnim = ev.animParts[0];
      lampAnim.curbBase.position.x = side * 3.65;
      lampAnim.pivot.position.set(side * 3.65, 0.35, 0);
      lampAnim.pivot.rotation.z = side * 0.94;
      lampAnim.baseLanternRz = -side * 0.94;
      lampAnim.lanternPivot.position.set(-side * 0.16, 2.38, 0);
      lampAnim.lanternPivot.rotation.z = lampAnim.baseLanternRz;
    } else if (type === 'falling_pillar' || type === 'rolling_stone') {
      const { blocked, safe } = this._pickBlockedLanes(1);
      nextSafeLanes = safe;
      const lx = CONFIG.LANES[blocked[0]];
      ev.slots[0].position.x = lx;
      if (type === 'falling_pillar') {
        const sideSign = lx <= 0 ? -1 : 1;
        ev.animParts[0].sideSign = sideSign;
        ev.animParts[0].pivot.position.set(sideSign * 0.96, 0.36, 0);
      }
      ev.allBoxes[0].x = lx;
      ev.boxes.push(ev.allBoxes[0]);
    } else if (
      type === 'shadow_barrier' ||
      type === 'hanging_chains' ||
      type === 'swinging_lanterns' ||
      type === 'hanging_branches' ||
      type === 'suspended_beam'
    ) {
      const spanAllChance = 0.42 + this._smoothstep(0.05, 0.48, difficulty) * 0.58;
      const spanAll = Math.random() < spanAllChance;
      let lanes;
      if (spanAll) {
        lanes = [0, 1, 2];
        nextSafeLanes = [0, 1, 2];
      } else {
        const picked = this._pickBlockedLanes(2);
        lanes = picked.blocked;
        nextSafeLanes = [0, 1, 2]; // All lanes also passable via slide
      }
      for (let i = 0; i < ev.slots.length; i++) {
        const active = i < lanes.length;
        ev.slots[i].visible = active;
        if (active) {
          const lx = CONFIG.LANES[lanes[i]];
          ev.slots[i].position.x = lx;
          ev.allBoxes[i].x = lx;
          ev.allBoxes[i].baseX = lx;
          ev.boxes.push(ev.allBoxes[i]);
        }
      }
    } else if (type === 'falling_tree') {
      const preferLeft =
        this.lastSafeLanes.length === 1 && this.lastSafeLanes[0] === 0
          ? false
          : this.lastSafeLanes.length === 1 && this.lastSafeLanes[0] === 2
          ? true
          : Math.random() < 0.5;
      const side = preferLeft ? -1 : 1;
      const twoLaneTreeChance = this._smoothstep(0.22, 0.9, difficulty) * 0.72;
      const blockedCount = Math.random() < twoLaneTreeChance ? 2 : 1;
      const blocked =
        side < 0
          ? blockedCount === 2
            ? [0, 1]
            : [0]
          : blockedCount === 2
          ? [1, 2]
          : [2];
      nextSafeLanes = [0, 1, 2].filter((idx) => !blocked.includes(idx));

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
      treeAnim.pivot.position.set(side * 4.2, 0.32, 0);
      const scaleY = blockedCount === 2 ? 1 : 0.62;
      treeAnim.trunk.scale.y = scaleY;
      treeAnim.trunk.position.y = 2.15 * scaleY;
      treeAnim.limbGroup.scale.set(side < 0 ? 1 : -1, scaleY, 1);
    } else if (
      type === 'collapsing_tunnel' ||
      type === 'cursed_statue' ||
      type === 'ancient_gate' ||
      type === 'narrow_passage' ||
      type === 'collapsing_platform' ||
      type === 'fallen_structure'
    ) {
      const { blocked, safe } = this._pickBlockedLanes(2);
      nextSafeLanes = safe;
      ev.safeIndicator.position.x = CONFIG.LANES[safe[0]];
      for (let i = 0; i < ev.slots.length; i++) {
        const lx = CONFIG.LANES[blocked[i]];
        ev.slots[i].position.x = lx;
        ev.allBoxes[i].x = lx;
        ev.boxes.push(ev.allBoxes[i]);
      }
    } else if (type === 'broken_bridge' || type === 'iron_spikes' || type === 'falling_wood_bridge') {
      ev.boxes.push(ev.allBoxes[0]);
      nextSafeLanes = [0, 1, 2];
    }

    this.scene.add(ev.group);
    this.activeEvents.push(ev);
    this.lastPosture = ev.posture;
    this.lastEventType = type;
    this.lastSafeLanes = nextSafeLanes;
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
      } else if (part.kind === 'flame_small') {
        const s = 0.86 + Math.sin(this.elapsed * 15 + part.phase * 1.9) * 0.22;
        part.mesh.scale.set(0.42, 0.24 * s, 0.42);
      } else if (part.kind === 'sway_gate') {
        part.mesh.position.y =
          part.baseY + Math.sin(this.elapsed * 3.8 + part.phase) * 0.025;
        part.mesh.rotation.x = Math.sin(this.elapsed * 2.5 + part.phase) * 0.04;
        part.mesh.rotation.z = Math.cos(this.elapsed * 1.9 + part.phase) * 0.025;
      } else if (part.kind === 'coil_tremor') {
        part.mesh.rotation.z = Math.sin(this.elapsed * 4.5 + part.phase) * 0.045;
      } else if (part.kind === 'rail_creak') {
        part.mesh.rotation.z =
          part.baseRz + Math.sin(this.elapsed * 2.1 + part.phase) * 0.025;
      } else if (part.kind === 'carriage_creak') {
        part.mesh.rotation.z = 0.13 + Math.sin(this.elapsed * 1.6 + part.phase) * 0.018;
      } else if (part.kind === 'pulse_y') {
        part.mesh.position.y =
          part.baseY + Math.sin(this.elapsed * 5) * part.amp;
      } else if (part.kind === 'hover') {
        part.mesh.position.y =
          part.baseY + Math.sin(this.elapsed * 4.2 + part.phase) * 0.14;
      } else if (part.kind === 'swing_chain') {
        const theta =
          0.22 * Math.sin(this.elapsed * 2.7 + part.phase) +
          0.045 * Math.sin(this.elapsed * 5.6 + part.phase * 0.7);
        part.pivot.rotation.z = theta;
        if (part.censer) {
          part.censer.rotation.z = theta * 0.45;
        }
        if (part.box && part.box.baseX !== undefined) {
          part.box.x = part.box.baseX + Math.sin(theta) * 1.15;
        }
      } else if (part.kind === 'swing_lantern') {
        const theta =
          0.24 * Math.sin(this.elapsed * 2.3 + part.phase) +
          0.05 * Math.cos(this.elapsed * 4.9 + part.phase);
        part.pivot.rotation.z = theta;
        part.lantern.rotation.z = theta * 0.42;
        const pulse = 0.72 + 0.38 * Math.sin(this.elapsed * 19 + part.phase * 2.1);
        part.bulb.scale.setScalar(pulse > 0.35 ? pulse * 1.25 : 0.4);
        if (part.box && part.box.baseX !== undefined) {
          part.box.x = part.box.baseX + Math.sin(theta) * 1.35;
        }
      } else if (part.kind === 'sway_branch') {
        const swayZ =
          Math.sin(this.elapsed * 1.85 + part.phase) * 0.055 +
          Math.sin(this.elapsed * 4.1 + part.phase) * 0.015;
        const swayX = Math.cos(this.elapsed * 1.4 + part.phase) * 0.04;
        part.bough.rotation.set(swayX, 0, swayZ);
        if (part.mossList) {
          for (const item of part.mossList) {
            item.mesh.rotation.z =
              Math.sin(this.elapsed * 4.4 + part.phase + item.offset) * 0.14;
            item.mesh.rotation.x =
              Math.cos(this.elapsed * 3.1 + item.offset) * 0.08;
          }
        }
        if (part.twigList) {
          for (const item of part.twigList) {
            item.mesh.rotation.z =
              item.baseRz + Math.sin(this.elapsed * 3.6 + part.phase + item.offset) * 0.05;
          }
        }
      } else if (part.kind === 'pendulum_beam') {
        const theta = 0.24 * Math.sin(this.elapsed * 2.4 + part.phase);
        part.beamGroup.position.z = 1.82 * Math.sin(theta);
        part.beamGroup.position.y = 3.4 - 1.82 * Math.cos(theta);
        part.beamGroup.rotation.x = -theta * 0.55;
        part.chainRig.rotation.x = -theta;
      } else if (part.kind === 'fall_pillar') {
        const triggerZ = -Math.max(40, speed * 2.2);
        if (z > triggerZ && part.progress < 1) {
          if (part.progress === 0 && !ev.triggerSoundPlayed) {
            ev.triggerSoundPlayed = true;
            this.onObstacleTrigger(ev.type);
          }
          part.progress = Math.min(1, part.progress + dt * 2.5);
          const eased =
            part.progress < 0.88
              ? (part.progress / 0.88) * (part.progress / 0.88)
              : 1 - Math.sin(((part.progress - 0.88) / 0.12) * Math.PI) * 0.035;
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
          const eased =
            part.progress < 0.88
              ? (part.progress / 0.88) * (part.progress / 0.88)
              : 1 - Math.sin(((part.progress - 0.88) / 0.12) * Math.PI) * 0.035;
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
          const eased =
            part.progress < 0.9
              ? (part.progress / 0.9) * (part.progress / 0.9)
              : 1 - Math.sin(((part.progress - 0.9) / 0.1) * Math.PI) * 0.03;
          const startY = ev.type === 'ancient_gate' ? 4.0 : 4.4;
          part.mesh.position.y = THREE.MathUtils.lerp(startY, 1.38, eased);
        }
      } else if (part.kind === 'erupt_spikes') {
        const triggerZ = -Math.max(34, speed * 1.6);
        if (z > triggerZ && part.progress < 1) {
          if (part.progress === 0 && !ev.triggerSoundPlayed) {
            ev.triggerSoundPlayed = true;
            this.onObstacleTrigger(ev.type);
          }
          part.progress = Math.min(1, part.progress + dt * 3.0);
          part.mesh.position.y = THREE.MathUtils.lerp(-0.85, 0.08, part.progress);
        }
      } else if (part.kind === 'roll_stone') {
        if (z > -45) {
          if (!ev.triggerSoundPlayed) {
            ev.triggerSoundPlayed = true;
            this.onObstacleTrigger(ev.type);
          }
          part.mesh.position.z += speed * 0.16 * dt;
        }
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
      } else if (part.kind === 'lamp_flicker') {
        const pulse = 0.6 + 0.5 * Math.sin(this.elapsed * 21 + part.phase);
        part.mesh.scale.setScalar(pulse > 0.25 ? pulse : 0.15);
      } else if (part.kind === 'lamp_control') {
        if (part.lanternPivot) {
          const baseRz = part.baseLanternRz ?? -0.94;
          part.lanternPivot.rotation.z =
            baseRz + Math.sin(this.elapsed * 3.1 + part.phase) * 0.09;
          part.lanternPivot.rotation.x =
            Math.cos(this.elapsed * 2.4 + part.phase) * 0.06;
        }
        const sputter =
          Math.sin(this.elapsed * 24 + part.phase) *
          Math.sin(this.elapsed * 7.3 + part.phase * 1.4);
        const pulse = 0.65 + 0.45 * sputter;
        part.bulb.scale.setScalar(pulse > 0.3 ? pulse : 0.12);
      }
    }

    if (
      !ev.triggerSoundPlayed &&
      z > -36 &&
      (ev.type === 'fire_wall' ||
        ev.type === 'shadow_barrier' ||
        ev.type === 'spiked_barricade' ||
        ev.type === 'cursed_statue' ||
        ev.type === 'broken_bridge' ||
        ev.type === 'hanging_chains' ||
        ev.type === 'narrow_passage' ||
        ev.type === 'underground_crystal' ||
        ev.type === 'cracked_road' ||
        ev.type === 'broken_stairs' ||
        ev.type === 'abandoned_vehicle' ||
        ev.type === 'broken_cart' ||
        ev.type === 'wrecked_carriage' ||
        ev.type === 'damaged_lamp' ||
        ev.type === 'fallen_structure' ||
        ev.type === 'swinging_lanterns' ||
        ev.type === 'hanging_branches' ||
        ev.type === 'suspended_beam')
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
        const evZ = ev.group.position.z;
        for (const box of ev.boxes) {
          const boxCenterZ = box.followMesh ? evZ + box.followMesh.position.z : evZ;
          if (Math.abs(boxCenterZ - zPos) > Math.max(6.0, box.halfD + 5.2)) continue;
          if (Math.abs(lx - box.x) <= box.halfW + 0.25) {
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
   * Used by EnemyManager and spawn spacing to prevent any overlap across active obstacles & dynamic boulders.
   */
  hasEventNearZ(zPos, margin = 13) {
    for (const ev of this.activeEvents) {
      const evZ = ev.group.position.z;
      const baseExtent = ev.type === 'branching_route' ? 3.0 : 0.8;
      if (Math.abs(evZ - zPos) <= margin + baseExtent) {
        return true;
      }
      for (const box of ev.boxes) {
        const boxCenterZ = box.followMesh ? evZ + box.followMesh.position.z : evZ;
        if (Math.abs(boxCenterZ - zPos) <= margin + box.halfD) {
          return true;
        }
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
    if (!this.activeRoute) {
      this.distanceSinceBranch += speed * dt;
    }

    if (
      this.activeEvents.length < 2 &&
      this.distanceSinceLastSpawn >= this.nextSpawnDistance
    ) {
      const spawnZ = this.getSpawnZ(speed);
      const minObstacleSep = Math.max(
        22,
        speed * THREE.MathUtils.lerp(2.05, 1.12, difficulty)
      );
      const blockedByEnemy = hasEnemyNearZ ? hasEnemyNearZ(spawnZ, 16) : false;
      const blockedByObstacle = this.hasEventNearZ(spawnZ, minObstacleSep);

      if (blockedByEnemy || blockedByObstacle) {
        this.distanceSinceLastSpawn = this.nextSpawnDistance - 5;
      } else {
        let nextType;
        let isComboStep = false;
        let isComboEnd = false;
        if (
          !this.activeRoute &&
          this.pendingComboQueue.length === 0 &&
          this.distanceSinceBranch >= this.nextBranchDistance
        ) {
          nextType = 'branching_route';
          this.distanceSinceBranch = 0;
          this.nextBranchDistance = 120;
        } else {
          const planned = this._planNextEvent(
            totalDistance,
            difficulty,
            biomeId,
            effectiveTime
          );
          nextType = planned.type;
          isComboStep = planned.isComboStep;
          isComboEnd = planned.isComboEnd;
        }

        this._spawnEvent(nextType, difficulty, speed);
        this.distanceSinceLastSpawn = 0;

        // Progressive time-based reaction window (2.72s -> 1.24s solo; 2.22s -> 1.16s combo links) + combo breather
        const baseReaction = isComboStep && !isComboEnd
          ? THREE.MathUtils.lerp(2.22, 1.16, difficulty)
          : THREE.MathUtils.lerp(2.72, 1.24, difficulty);
        const breatherSec = isComboEnd ? 0.28 : 0;
        const reactionSeconds = baseReaction + breatherSec;
        const postureBonus =
          this.lastPosture === 'jump'
            ? 6.2
            : this.lastPosture === 'slide'
            ? 5.2
            : nextType === 'rolling_stone'
            ? 3.0
            : nextType === 'branching_route'
            ? 4.5
            : 0;
        this.nextSpawnDistance = Math.max(
          24,
          speed * reactionSeconds + postureBonus
        );
      }
    }

    for (let i = this.activeEvents.length - 1; i >= 0; i--) {
      const ev = this.activeEvents[i];
      const prevEvZ = ev.group.position.z;
      for (const box of ev.boxes) {
        if (box.followMesh) {
          box._prevFollowZ = box.followMesh.position.z;
        }
      }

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
        this.distanceSinceBranch = 0;
        this.onRouteSelect(chosenId, ROUTE_CONFIGS[chosenId].label);
      }

      // Exact Swept-Z AABB collision & near-miss check (prevents high-speed tunneling)
      if (!ev.hit && ev.boxes.length > 0) {
        for (const box of ev.boxes) {
          const curBoxZ = box.followMesh
            ? evZ + box.followMesh.position.z
            : evZ;
          const prevBoxZ = box.followMesh
            ? prevEvZ + (box._prevFollowZ ?? box.followMesh.position.z)
            : prevEvZ;
          const sweptMinZ = Math.min(prevBoxZ, curBoxZ) - box.halfD;
          const sweptMaxZ = Math.max(prevBoxZ, curBoxZ) + box.halfD;
          if (sweptMaxZ < -0.52 || sweptMinZ > 0.52) continue;

          this._tempMin.set(
            box.x - box.halfW,
            box.minY,
            sweptMinZ
          );
          this._tempMax.set(
            box.x + box.halfW,
            box.maxY,
            sweptMaxZ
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
    this.lastEventType = null;
    this.lastSafeLanes = [0, 1, 2];
    this.pendingComboQueue = [];
    this.comboCooldown = 0;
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
