import * as THREE from 'three';
import { CONFIG } from './config.js';

function createSeededRandom(seedInit) {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/**
 * Generates a realistic weathered stone flagstone & 3-lane track texture
 * with moss seams, ancient border trims, and worn runner paths.
 */
function createRoadTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = createSeededRandom(1337);

  ctx.fillStyle = '#202229';
  ctx.fillRect(0, 0, size, size);

  // Subtle stone grain speckle
  for (let i = 0; i < 2800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 2 + rand() * 10;
    const h = 2 + rand() * 10;
    const shade = Math.floor(24 + rand() * 28);
    ctx.fillStyle = `rgb(${shade + 2}, ${shade + 1}, ${shade})`;
    ctx.fillRect(x, y, w, h);
  }

  // Flagstone blocks with weathered bevels & mortar
  const rows = 14;
  const cols = 10;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cellW + offset;
      const y = r * cellH;
      const tone = Math.floor(34 + rand() * 22);
      const warm = Math.floor(rand() * 8);
      ctx.fillStyle = `rgba(${tone + warm}, ${tone + 3}, ${tone + 2}, 0.65)`;
      ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);

      // Highlight bevel top/left
      ctx.strokeStyle = 'rgba(95, 102, 114, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 2.5, y + 2.5, cellW - 5, cellH - 5);

      // Deep dark mortar seam
      ctx.strokeStyle = 'rgba(8, 10, 14, 0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, cellW - 2, cellH - 2);

      // Occasional creeping moss along outer flagstones
      if ((c <= 1 || c >= cols - 2) && rand() > 0.58) {
        ctx.fillStyle = 'rgba(32, 62, 36, 0.42)';
        ctx.beginPath();
        ctx.arc(x + rand() * cellW, y + rand() * cellH, 6 + rand() * 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Worn 3-lane runner tracks
  const laneCenters = [0.202, 0.5, 0.798];
  for (const cxRatio of laneCenters) {
    const cx = cxRatio * size;
    const grad = ctx.createLinearGradient(cx - 46, 0, cx + 46, 0);
    grad.addColorStop(0, 'rgba(12, 13, 18, 0)');
    grad.addColorStop(0.5, 'rgba(72, 78, 92, 0.34)');
    grad.addColorStop(1, 'rgba(12, 13, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 46, 0, 92, size);
  }

  // Carved lane divider grooves
  const dividers = [0.351, 0.649];
  for (const dxRatio of dividers) {
    const dx = dxRatio * size;
    ctx.fillStyle = 'rgba(7, 9, 13, 0.88)';
    ctx.fillRect(dx - 4, 0, 8, size);
    ctx.fillStyle = 'rgba(96, 106, 128, 0.35)';
    ctx.fillRect(dx - 1, 0, 2, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 3);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Dedicated grayscale heightmap for crisp stone bump relief.
 */
function createStoneBumpTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = createSeededRandom(2048);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1200; i++) {
    const v = Math.floor(90 + rand() * 80);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 6, 2 + rand() * 6);
  }

  const rows = 14;
  const cols = 10;
  const cellW = size / cols;
  const cellH = size / rows;
  ctx.strokeStyle = '#202020';
  ctx.lineWidth = 2;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c++) {
      ctx.strokeRect(c * cellW + offset, r * cellH, cellW, cellH);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 3);
  return texture;
}

/**
 * Ancient carved stone wall texture with chiseled reliefs & moss patches.
 */
function createCarvedStoneTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = createSeededRandom(3191);

  ctx.fillStyle = '#2b2e38';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 900; i++) {
    const shade = Math.floor(32 + rand() * 26);
    ctx.fillStyle = `rgb(${shade + 4}, ${shade + 2}, ${shade})`;
    ctx.fillRect(rand() * size, rand() * size, 3 + rand() * 9, 3 + rand() * 9);
  }

  // Carved horizontal temple frieze bands & geometric glyphs
  ctx.strokeStyle = 'rgba(12, 14, 18, 0.85)';
  ctx.lineWidth = 2;
  for (let y = 0; y < size; y += 64) {
    ctx.strokeRect(2, y + 2, size - 4, 60);
    ctx.strokeStyle = 'rgba(98, 94, 84, 0.35)';
    for (let x = 16; x < size - 16; x += 32) {
      ctx.strokeRect(x, y + 14, 18, 34);
      ctx.strokeRect(x + 5, y + 20, 8, 22);
    }
    ctx.strokeStyle = 'rgba(12, 14, 18, 0.85)';
  }

  // Weathered moss spots
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = 'rgba(34, 66, 38, 0.38)';
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 6 + rand() * 14, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Realistic wood plank & bark grain texture.
 */
function createWoodTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = createSeededRandom(5501);

  ctx.fillStyle = '#33241b';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const w = 1 + rand() * 3;
    const r = Math.floor(38 + rand() * 28);
    const g = Math.floor(24 + rand() * 18);
    const b = Math.floor(16 + rand() * 14);
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.65)`;
    ctx.fillRect(x, 0, w, size);
  }

  ctx.strokeStyle = 'rgba(14, 9, 6, 0.78)';
  ctx.lineWidth = 2;
  for (let x = 0; x < size; x += 64) {
    ctx.strokeRect(x, 0, 64, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Natural jungle/forest ground texture with layered earth, moss, and leaf litter.
 */
function createOuterGroundTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = createSeededRandom(4242);

  ctx.fillStyle = '#111613';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 2 + rand() * 9;
    const moss = rand() > 0.45;
    const g = Math.floor(18 + rand() * 22);
    ctx.fillStyle = moss
      ? `rgba(${Math.floor(g * 0.7)}, ${g + 12}, ${Math.floor(g * 0.75)}, 0.55)`
      : `rgba(${g + 10}, ${g + 4}, ${Math.floor(g * 0.7)}, 0.5)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(10, 4);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createWaterReflectionTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = createSeededRandom(7717);

  ctx.fillStyle = '#071520';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 14 + rand() * 42;
    const h = 2 + rand() * 4;
    const cyan = rand() > 0.4;
    ctx.fillStyle = cyan
      ? 'rgba(85, 215, 255, 0.24)'
      : 'rgba(180, 130, 255, 0.18)';
    ctx.fillRect(x, y, w, h);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 3);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Modular, pooled, InstancedMesh-accelerated procedural environment system.
 * Creates multi-layered Temple Run 2 / adventure depth across 5 biomes.
 */
export class ProceduralEnvironment {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    this.scene = scene;
    this.disposables = [];

    this.activeSegments = [];
    this.poolByKey = new Map();
    this.biomeKeys = [];
    for (const biome of CONFIG.BIOMES) {
      for (let v = 0; v < 2; v++) {
        const key = `${biome.id}_${v}`;
        this.biomeKeys.push({ key, biomeId: biome.id, variant: v });
        this.poolByKey.set(key, []);
      }
    }

    this.spawnCounter = 0;
    this.elapsed = 0;
    this._dummy = new THREE.Object3D();
    this._worldTorchPos = new THREE.Vector3();

    this._initSharedAssets();
    this._buildBackgroundScenery();
    this._buildFlyingBirds();
    this._warmUpPool();
    this.reset();
  }

  _track(resource) {
    this.disposables.push(resource);
    return resource;
  }

  getBiomeAtDistance(distance) {
    const idx =
      Math.floor(Math.max(0, distance) / CONFIG.BIOME_SPAN_METERS) %
      CONFIG.BIOMES.length;
    return CONFIG.BIOMES[idx];
  }

  _initSharedAssets() {
    const roadTexture = this._track(createRoadTexture());
    this.stoneBump = this._track(createStoneBumpTexture());
    const carvedTex = this._track(createCarvedStoneTexture());
    const woodTex = this._track(createWoodTexture());
    const outerTexture = this._track(createOuterGroundTexture());
    this.waterTexture = this._track(createWaterReflectionTexture());

    this.shared = {
      // Road & Ground
      roadGeo: this._track(
        new THREE.PlaneGeometry(CONFIG.ROAD_WIDTH, CONFIG.SEGMENT_LENGTH)
      ),
      roadMat: this._track(
        new THREE.MeshStandardMaterial({
          map: roadTexture,
          bumpMap: this.stoneBump,
          bumpScale: 0.055,
          roughness: 0.74,
          metalness: 0.14,
        })
      ),
      outerGroundGeo: this._track(
        new THREE.PlaneGeometry(88, CONFIG.SEGMENT_LENGTH)
      ),
      outerGroundMat: this._track(
        new THREE.MeshStandardMaterial({
          map: outerTexture,
          roughness: 0.94,
          metalness: 0.02,
        })
      ),
      curbGeo: this._track(
        new THREE.BoxGeometry(0.48, 0.3, CONFIG.SEGMENT_LENGTH)
      ),
      curbMat: this._track(
        new THREE.MeshStandardMaterial({
          map: carvedTex,
          color: 0x6f7582,
          roughness: 0.88,
        })
      ),
      laneStripGeo: this._track(
        new THREE.BoxGeometry(0.08, 0.02, CONFIG.SEGMENT_LENGTH)
      ),
      laneStripMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x454d60,
          roughness: 0.75,
        })
      ),

      // Sculpted Materials (Stone, Carved Relief, Wood, Metal, Foliage, Vines, Water)
      templeStoneMat: this._track(
        new THREE.MeshStandardMaterial({
          map: carvedTex,
          bumpMap: this.stoneBump,
          bumpScale: 0.04,
          color: 0x787c8a,
          roughness: 0.86,
          metalness: 0.06,
        })
      ),
      mossyStoneMat: this._track(
        new THREE.MeshStandardMaterial({
          map: carvedTex,
          color: 0x4c5e54,
          roughness: 0.92,
        })
      ),
      palaceMarbleMat: this._track(
        new THREE.MeshStandardMaterial({
          map: carvedTex,
          color: 0x655880,
          roughness: 0.58,
          metalness: 0.18,
        })
      ),
      woodMat: this._track(
        new THREE.MeshStandardMaterial({
          map: woodTex,
          color: 0x9c7b63,
          roughness: 0.9,
        })
      ),
      barkMat: this._track(
        new THREE.MeshStandardMaterial({
          map: woodTex,
          color: 0x6a5547,
          roughness: 0.95,
        })
      ),
      foliageMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x244a32,
          roughness: 0.88,
        })
      ),
      bushMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x2b593a,
          roughness: 0.9,
        })
      ),
      vineMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x295434,
          roughness: 0.88,
        })
      ),
      ironMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x242833,
          roughness: 0.42,
          metalness: 0.78,
        })
      ),
      flameGeo: this._track(new THREE.OctahedronGeometry(0.19, 0)),
      flameMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xffc06a,
          emissive: 0xff6b1c,
          emissiveIntensity: 2.7,
          roughness: 0.25,
        })
      ),
      ghostSilMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x6f8fb8,
          emissive: 0x2d4870,
          emissiveIntensity: 0.95,
          transparent: true,
          opacity: 0.45,
        })
      ),
      eyeMat: this._track(new THREE.MeshBasicMaterial({ color: 0xff364d })),
      crystalCyanMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x6ee8ff,
          emissive: 0x1fa6ff,
          emissiveIntensity: 1.9,
          roughness: 0.22,
          metalness: 0.22,
        })
      ),
      crystalVioletMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xc880ff,
          emissive: 0x7b2cff,
          emissiveIntensity: 1.8,
          roughness: 0.22,
        })
      ),
      waterMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x0b1f30,
          map: this.waterTexture,
          roughness: 0.08,
          metalness: 0.88,
        })
      ),
      trapRuneMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xc83bff,
          transparent: true,
          opacity: 0.58,
          side: THREE.DoubleSide,
        })
      ),
      bannerMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x5c182a,
          roughness: 0.86,
          side: THREE.DoubleSide,
        })
      ),
      mistSheetMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x2e4057,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      ),

      // Sculpted Multi-Part Geometries
      plinthBaseGeo: this._track(new THREE.CylinderGeometry(0.78, 0.92, 0.45, 8)),
      columnFullGeo: this._track(new THREE.CylinderGeometry(0.36, 0.46, 5.4, 10)),
      columnBrokenGeo: this._track(new THREE.CylinderGeometry(0.4, 0.48, 2.5, 10)),
      columnDrumGeo: this._track(new THREE.CylinderGeometry(0.36, 0.4, 1.3, 10)),
      capitalGeo: this._track(new THREE.CylinderGeometry(0.72, 0.42, 0.48, 8)),
      archBeamGeo: this._track(new THREE.BoxGeometry(11.8, 0.85, 1.1)),
      archFriezeGeo: this._track(new THREE.BoxGeometry(12.4, 0.45, 1.3)),
      templeWallGeo: this._track(new THREE.BoxGeometry(1.2, 4.4, 7.6)),
      stairStepGeo: this._track(new THREE.BoxGeometry(2.2, 0.28, 0.7)),
      bridgeParapetGeo: this._track(new THREE.BoxGeometry(0.38, 0.95, 10.5)),
      bridgeButtressGeo: this._track(new THREE.CylinderGeometry(0.35, 0.55, 2.4, 6)),
      statueBodyGeo: this._track(new THREE.CylinderGeometry(0.32, 0.54, 2.1, 7)),
      statueHeadGeo: this._track(new THREE.SphereGeometry(0.28, 8, 8)),
      torchStickGeo: this._track(new THREE.CylinderGeometry(0.06, 0.09, 1.1, 6)),
      brazierBowlGeo: this._track(new THREE.CylinderGeometry(0.34, 0.16, 0.3, 8)),

      // Realistic Trees, Foliage, Vines, Rocks, Bushes, Mounds
      trunkGeo: this._track(new THREE.CylinderGeometry(0.18, 0.48, 5.4, 7)),
      branchGeo: this._track(new THREE.CylinderGeometry(0.06, 0.16, 2.7, 5)),
      rootGeo: this._track(new THREE.CylinderGeometry(0.05, 0.2, 2.6, 6)),
      canopyGeo: this._track(new THREE.DodecahedronGeometry(1.65, 1)),
      bushGeo: this._track(new THREE.DodecahedronGeometry(0.75, 0)),
      vineGeo: this._track(new THREE.CylinderGeometry(0.025, 0.055, 2.3, 5)),
      rockGeo: this._track(new THREE.DodecahedronGeometry(0.68, 0)),
      moundGeo: this._track(new THREE.ConeGeometry(4.2, 1.85, 6)),
      mistSheetGeo: this._track(new THREE.PlaneGeometry(14, 12)),

      // Dead Village
      houseBodyGeo: this._track(new THREE.BoxGeometry(4.2, 3.8, 5.4)),
      houseRoofGeo: this._track(new THREE.ConeGeometry(3.65, 2.5, 4)),
      chimneyGeo: this._track(new THREE.BoxGeometry(0.55, 1.6, 0.55)),
      windowPaneGeo: this._track(new THREE.PlaneGeometry(0.75, 0.95)),
      cartBedGeo: this._track(new THREE.BoxGeometry(1.5, 0.45, 2.4)),
      wheelGeo: this._track(new THREE.TorusGeometry(0.42, 0.065, 6, 12)),

      // Forbidden Cave
      caveRibGeo: this._track(new THREE.TorusGeometry(6.8, 1.15, 6, 12, Math.PI)),
      caveWallRockGeo: this._track(new THREE.DodecahedronGeometry(2.65, 0)),
      stalactiteGeo: this._track(new THREE.ConeGeometry(0.38, 1.9, 5)),
      crystalGeo: this._track(new THREE.ConeGeometry(0.34, 1.95, 5)),
      waterPoolGeo: this._track(new THREE.PlaneGeometry(7.2, 12.0)),

      // Haunted Palace
      movingWallGeo: this._track(new THREE.BoxGeometry(1.2, 4.4, 4.8)),
      palaceWallGeo: this._track(new THREE.BoxGeometry(1.0, 5.6, 9.0)),
      brokenSlabGeo: this._track(new THREE.BoxGeometry(1.4, 0.22, 1.8)),
      trapRingGeo: this._track(new THREE.RingGeometry(0.55, 0.85, 14)),
      pendulumRodGeo: this._track(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 5)),
      pendulumBladeGeo: this._track(new THREE.ConeGeometry(0.45, 0.9, 4)),

      // Hanging Props
      chainGeo: this._track(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 5)),
      cageRingGeo: this._track(new THREE.TorusGeometry(0.28, 0.03, 6, 10)),
      cageBarGeo: this._track(new THREE.CylinderGeometry(0.02, 0.02, 0.65, 5)),
      bannerGeo: this._track(new THREE.PlaneGeometry(0.68, 1.75)),
    };
  }

  /**
   * Multi-layered background scenery using THREE.InstancedMesh (mountains + distant ruins).
   */
  _buildBackgroundScenery() {
    this.silhouetteGroup = new THREE.Group();

    const mountainMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x161b29,
        roughness: 0.98,
        fog: true,
      })
    );
    const ruinMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x0c101b,
        fog: true,
      })
    );

    // 1. Instanced atmospheric background mountain range (18 peaks in 1 draw call)
    const peakGeo = this._track(new THREE.ConeGeometry(20, 34, 6));
    const mountainCount = 18;
    const mountains = new THREE.InstancedMesh(peakGeo, mountainMat, mountainCount);
    const rand = createSeededRandom(8842);

    for (let i = 0; i < mountainCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const band = Math.floor(i / 2);
      const x = side * (18 + band * 13 + rand() * 8);
      const z = -98 - rand() * 48;
      const scaleH = 0.75 + rand() * 0.9;
      const scaleW = 0.85 + rand() * 0.7;

      this._dummy.position.set(x, 12 * scaleH - 2, z);
      this._dummy.rotation.set(0, rand() * Math.PI, 0);
      this._dummy.scale.set(scaleW, scaleH, scaleW);
      this._dummy.updateMatrix();
      mountains.setMatrixAt(i, this._dummy.matrix);
    }
    mountains.instanceMatrix.needsUpdate = true;
    this.silhouetteGroup.add(mountains);

    // 2. Instanced distant temple spires & ruined towers (10 structures in 1 draw call)
    const spireGeo = this._track(new THREE.CylinderGeometry(1.6, 3.8, 28, 6));
    const ruinCount = 10;
    const ruins = new THREE.InstancedMesh(spireGeo, ruinMat, ruinCount);
    for (let i = 0; i < ruinCount; i++) {
      const x = -54 + i * 12 + (rand() - 0.5) * 4;
      const z = -82 - rand() * 34;
      const h = 0.65 + rand() * 0.7;
      this._dummy.position.set(x, 11 * h, z);
      this._dummy.rotation.set(0, rand() * 0.5, (rand() - 0.5) * 0.08);
      this._dummy.scale.set(0.8 + rand() * 0.5, h, 0.8 + rand() * 0.5);
      this._dummy.updateMatrix();
      ruins.setMatrixAt(i, this._dummy.matrix);
    }
    ruins.instanceMatrix.needsUpdate = true;
    this.silhouetteGroup.add(ruins);

    this.scene.add(this.silhouetteGroup);
  }

  /**
   * Procedural flying silhouette birds gliding across the upper temple horizon.
   */
  _buildFlyingBirds() {
    this.birdGroup = new THREE.Group();
    this.birds = [];

    const wingGeo = this._track(new THREE.BoxGeometry(0.42, 0.03, 0.16));
    const birdMat = this._track(
      new THREE.MeshBasicMaterial({ color: 0x090c14, fog: true })
    );

    for (let i = 0; i < 5; i++) {
      const bird = new THREE.Group();
      const leftWing = new THREE.Mesh(wingGeo, birdMat);
      leftWing.position.x = -0.2;
      const rightWing = new THREE.Mesh(wingGeo, birdMat);
      rightWing.position.x = 0.2;
      bird.add(leftWing, rightWing);

      const startX = -18 + i * 8;
      const startY = 8.5 + (i % 3) * 1.8;
      const startZ = -34 - i * 5.5;
      bird.position.set(startX, startY, startZ);

      this.birdGroup.add(bird);
      this.birds.push({
        group: bird,
        leftWing,
        rightWing,
        baseY: startY,
        phase: i * 1.25,
        speedX: 2.2 + (i % 2) * 0.9,
      });
    }

    this.scene.add(this.birdGroup);
  }

  _warmUpPool() {
    for (const entry of this.biomeKeys) {
      const pool = this.poolByKey.get(entry.key);
      const count = entry.biomeId === 'cursed_temple' ? 4 : 3;
      for (let i = 0; i < count; i++) {
        pool.push(
          this._createSegmentInstance(entry.biomeId, entry.variant, entry.key)
        );
      }
    }
  }

  _createBaseTrack(group, biomeId, variant) {
    // Outer natural ground
    const outerGround = new THREE.Mesh(
      this.shared.outerGroundGeo,
      this.shared.outerGroundMat
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.02;
    outerGround.receiveShadow = true;
    group.add(outerGround);

    // Uneven flanking terrain mounds/banks for natural depth
    for (const side of [-1, 1]) {
      const mound = new THREE.Mesh(
        this.shared.moundGeo,
        biomeId === 'haunted_forest'
          ? this.shared.bushMat
          : this.shared.mossyStoneMat
      );
      mound.position.set(side * 12.5, 0.45, variant === 0 ? -5.5 : 5.5);
      mound.scale.set(1.4, 0.75, 2.2);
      mound.receiveShadow = true;
      group.add(mound);
    }

    // Detailed 3-lane stone road
    const road = new THREE.Mesh(this.shared.roadGeo, this.shared.roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0;
    road.receiveShadow = true;
    group.add(road);

    const dividerOffsets = [-CONFIG.LANE_WIDTH * 0.5, CONFIG.LANE_WIDTH * 0.5];
    for (const x of dividerOffsets) {
      const strip = new THREE.Mesh(
        this.shared.laneStripGeo,
        this.shared.laneStripMat
      );
      strip.position.set(x, 0.01, 0);
      strip.receiveShadow = true;
      group.add(strip);
    }

    const curbX = CONFIG.ROAD_WIDTH * 0.5 - 0.1;
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(this.shared.curbGeo, this.shared.curbMat);
      curb.position.set(side * curbX, 0.12, 0);
      curb.receiveShadow = true;
      group.add(curb);
    }
  }

  /**
   * Adds instanced boulders, mossy bushes/ferns, and rocks per segment (only 2 draw calls!).
   */
  _addInstancedGroundClutter(group, seed, denseForest = false) {
    const rand = createSeededRandom(seed);

    // 1. Instanced Rocks (14 per segment in 1 draw call)
    const rockCount = 14;
    const rocks = new THREE.InstancedMesh(
      this.shared.rockGeo,
      this.shared.mossyStoneMat,
      rockCount
    );
    for (let i = 0; i < rockCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (4.9 + rand() * 6.5);
      const z = (rand() - 0.5) * 24;
      const s = 0.55 + rand() * 0.85;
      this._dummy.position.set(x, 0.18 * s, z);
      this._dummy.rotation.set(rand() * 2, rand() * 3, rand() * 2);
      this._dummy.scale.set(s * 1.15, s * 0.7, s);
      this._dummy.updateMatrix();
      rocks.setMatrixAt(i, this._dummy.matrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    group.add(rocks);

    // 2. Instanced Jungle Bushes & Ferns (18 in Forest, 10 elsewhere in 1 draw call)
    const bushCount = denseForest ? 22 : 10;
    const bushes = new THREE.InstancedMesh(
      this.shared.bushGeo,
      this.shared.bushMat,
      bushCount
    );
    for (let i = 0; i < bushCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (4.8 + rand() * 8.5);
      const z = (rand() - 0.5) * 25;
      const s = 0.65 + rand() * 0.95;
      this._dummy.position.set(x, 0.35 * s, z);
      this._dummy.rotation.set(0, rand() * Math.PI, 0);
      this._dummy.scale.set(s * 1.2, s * 0.78, s * 1.1);
      this._dummy.updateMatrix();
      bushes.setMatrixAt(i, this._dummy.matrix);
    }
    bushes.instanceMatrix.needsUpdate = true;
    group.add(bushes);
  }

  _createPillar(broken = false, fallenDrumSide = 0, mat = this.shared.templeStoneMat) {
    const p = new THREE.Group();

    const plinth = new THREE.Mesh(this.shared.plinthBaseGeo, mat);
    plinth.position.y = 0.22;
    plinth.receiveShadow = true;
    p.add(plinth);

    if (broken) {
      const shaft = new THREE.Mesh(this.shared.columnBrokenGeo, mat);
      shaft.position.y = 1.65;
      shaft.rotation.z = fallenDrumSide * 0.06;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      p.add(shaft);

      if (fallenDrumSide !== 0) {
        const drum = new THREE.Mesh(
          this.shared.columnDrumGeo,
          this.shared.mossyStoneMat
        );
        drum.position.set(fallenDrumSide * 1.15, 0.38, 0.65);
        drum.rotation.z = Math.PI / 2 - 0.15;
        drum.rotation.y = 0.45 * fallenDrumSide;
        p.add(drum);
      }
    } else {
      const shaft = new THREE.Mesh(this.shared.columnFullGeo, mat);
      shaft.position.y = 3.1;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      p.add(shaft);

      const cap = new THREE.Mesh(this.shared.capitalGeo, mat);
      cap.position.y = 5.88;
      p.add(cap);
    }
    return p;
  }

  _createTorch(flames, torchAnchors, phase) {
    const t = new THREE.Group();
    const stick = new THREE.Mesh(this.shared.torchStickGeo, this.shared.woodMat);
    stick.position.y = 0.55;
    t.add(stick);

    const bowl = new THREE.Mesh(this.shared.brazierBowlGeo, this.shared.ironMat);
    bowl.position.y = 1.08;
    t.add(bowl);

    const flame = new THREE.Mesh(this.shared.flameGeo, this.shared.flameMat);
    flame.position.y = 1.32;
    flame.scale.set(1.15, 1.55, 1.15);
    t.add(flame);

    flames.push({ mesh: flame, phase });
    torchAnchors.push(flame);
    return t;
  }

  _createHangingVine(hangables, phase) {
    const pivot = new THREE.Group();
    const vine = new THREE.Mesh(this.shared.vineGeo, this.shared.vineMat);
    vine.position.y = -1.15;
    pivot.add(vine);
    hangables.push({ pivot, phase, amplitude: 0.16, speed: 1.7 });
    return pivot;
  }

  _createHangingCage(hangables, phase) {
    const pivot = new THREE.Group();
    const chain = new THREE.Mesh(this.shared.chainGeo, this.shared.ironMat);
    chain.position.y = -0.65;
    pivot.add(chain);

    const topRing = new THREE.Mesh(this.shared.cageRingGeo, this.shared.ironMat);
    topRing.position.y = -1.3;
    topRing.rotation.x = Math.PI / 2;
    pivot.add(topRing);

    const botRing = new THREE.Mesh(this.shared.cageRingGeo, this.shared.ironMat);
    botRing.position.y = -1.95;
    botRing.rotation.x = Math.PI / 2;
    pivot.add(botRing);

    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      const bar = new THREE.Mesh(this.shared.cageBarGeo, this.shared.ironMat);
      bar.position.set(Math.cos(angle) * 0.27, -1.62, Math.sin(angle) * 0.27);
      pivot.add(bar);
    }

    hangables.push({ pivot, phase, amplitude: 0.12, speed: 1.4 });
    return pivot;
  }

  _createLayeredTree(scale, mirror, withFoliage, withCage, hangables, phase) {
    const tree = new THREE.Group();

    const trunk = new THREE.Mesh(this.shared.trunkGeo, this.shared.barkMat);
    trunk.position.y = 2.6;
    trunk.rotation.z = 0.08 * mirror;
    trunk.castShadow = true;
    tree.add(trunk);

    const b1 = new THREE.Mesh(this.shared.branchGeo, this.shared.barkMat);
    b1.position.set(0.85 * mirror, 3.9, 0.15);
    b1.rotation.z = -0.85 * mirror;
    b1.castShadow = true;
    tree.add(b1);

    const b2 = new THREE.Mesh(this.shared.branchGeo, this.shared.barkMat);
    b2.position.set(-0.65 * mirror, 4.4, -0.2);
    b2.rotation.z = 0.72 * mirror;
    tree.add(b2);

    // Buttress surface roots
    for (let i = 0; i < 3; i++) {
      const root = new THREE.Mesh(this.shared.rootGeo, this.shared.barkMat);
      const angle = (i - 1) * 0.95 + (mirror > 0 ? 0 : Math.PI * 0.4);
      root.position.set(Math.cos(angle) * 0.85, 0.22, Math.sin(angle) * 0.85);
      root.rotation.z = 1.25;
      root.rotation.y = -angle;
      tree.add(root);
    }

    // Layered jungle foliage crowns with gentle wind sway
    if (withFoliage) {
      const canopyGroup = new THREE.Group();
      canopyGroup.position.set(0.15 * mirror, 5.2, 0);

      const c1 = new THREE.Mesh(this.shared.canopyGeo, this.shared.foliageMat);
      c1.scale.set(1.25, 0.75, 1.15);
      canopyGroup.add(c1);

      const c2 = new THREE.Mesh(this.shared.canopyGeo, this.shared.bushMat);
      c2.position.set(1.1 * mirror, -0.6, 0.35);
      c2.scale.set(0.85, 0.65, 0.85);
      canopyGroup.add(c2);

      tree.add(canopyGroup);
      hangables.push({ pivot: canopyGroup, phase, amplitude: 0.055, speed: 1.5 });

      const vine = this._createHangingVine(hangables, phase + 0.8);
      vine.position.set(1.2 * mirror, 4.3, 0.15);
      tree.add(vine);
    }

    if (withCage) {
      const cage = this._createHangingCage(hangables, phase);
      cage.position.set(1.4 * mirror, 4.4, 0.15);
      tree.add(cage);
    }

    tree.scale.setScalar(scale);
    return tree;
  }

  _buildCursedTemple(group, variant, hangables, flames, torchAnchors) {
    const pillarX = 5.3;

    if (variant === 0) {
      // Ancient stone bridge & carved archway with hanging vines & torches
      for (const side of [-1, 1]) {
        const p = this._createPillar(false, 0);
        p.position.set(side * pillarX, 0, 0);
        group.add(p);

        const torch = this._createTorch(flames, torchAnchors, side + 1);
        torch.position.set(side * (pillarX - 0.56), 2.1, 0);
        group.add(torch);

        // Stone bridge parapet & buttresses flanking the path
        const parapet = new THREE.Mesh(
          this.shared.bridgeParapetGeo,
          this.shared.templeStoneMat
        );
        parapet.position.set(side * 4.55, 0.55, -7.2);
        parapet.receiveShadow = true;
        group.add(parapet);

        const buttress = new THREE.Mesh(
          this.shared.bridgeButtressGeo,
          this.shared.mossyStoneMat
        );
        buttress.position.set(side * 4.85, 0.8, -11.5);
        group.add(buttress);

        const wall = new THREE.Mesh(
          this.shared.templeWallGeo,
          this.shared.templeStoneMat
        );
        wall.position.set(side * 7.2, 2.2, 7.5);
        wall.castShadow = true;
        wall.receiveShadow = true;
        group.add(wall);
      }

      // Carved temple arch lintel & frieze
      const beam = new THREE.Mesh(
        this.shared.archBeamGeo,
        this.shared.templeStoneMat
      );
      beam.position.set(0, 6.45, 0);
      beam.rotation.z = 0.04;
      beam.castShadow = true;
      group.add(beam);

      const frieze = new THREE.Mesh(
        this.shared.archFriezeGeo,
        this.shared.mossyStoneMat
      );
      frieze.position.set(0, 7.05, 0);
      group.add(frieze);

      // Hanging vines & banner from arch
      for (const vx of [-2.8, 2.6]) {
        const vine = this._createHangingVine(hangables, vx);
        vine.position.set(vx, 6.1, 0.25);
        group.add(vine);
      }
      const banner = new THREE.Mesh(this.shared.bannerGeo, this.shared.bannerMat);
      banner.position.set(0, 5.15, 0);
      group.add(banner);
    } else {
      // Broken pillars, ancient flanking stone stairs, haunted sentinel statues & jungle edge trees
      [-8.5, 0, 8.5].forEach((z, idx) => {
        const leftBroken = idx !== 1;
        const lp = this._createPillar(leftBroken, leftBroken ? 1 : 0);
        lp.position.set(-pillarX, 0, z);
        group.add(lp);

        const rp = this._createPillar(!leftBroken, !leftBroken ? -1 : 0);
        rp.position.set(pillarX, 0, z);
        group.add(rp);
      });

      for (const side of [-1, 1]) {
        // Ancient flanking stone stairs
        for (let st = 0; st < 4; st++) {
          const step = new THREE.Mesh(
            this.shared.stairStepGeo,
            this.shared.templeStoneMat
          );
          step.position.set(side * (6.2 + st * 0.48), 0.14 + st * 0.26, -6.5);
          step.rotation.y = side * (Math.PI / 2);
          group.add(step);
        }

        // Haunted sentinel statue
        const statue = new THREE.Group();
        statue.position.set(side * 6.3, 0, 4.5 * side);

        const plinth = new THREE.Mesh(
          this.shared.plinthBaseGeo,
          this.shared.templeStoneMat
        );
        plinth.position.y = 0.22;
        statue.add(plinth);

        const body = new THREE.Mesh(
          this.shared.statueBodyGeo,
          this.shared.mossyStoneMat
        );
        body.position.y = 1.55;
        body.castShadow = true;
        statue.add(body);

        const head = new THREE.Mesh(
          this.shared.statueHeadGeo,
          this.shared.mossyStoneMat
        );
        head.position.y = 2.85;
        statue.add(head);

        const eyeL = new THREE.Mesh(this.shared.flameGeo, this.shared.eyeMat);
        eyeL.scale.setScalar(0.26);
        eyeL.position.set(-0.08, 2.88, 0.24);
        const eyeR = new THREE.Mesh(this.shared.flameGeo, this.shared.eyeMat);
        eyeR.scale.setScalar(0.26);
        eyeR.position.set(0.08, 2.88, 0.24);
        statue.add(eyeL, eyeR);

        const torch = this._createTorch(flames, torchAnchors, side + 3);
        torch.position.set(-side * 0.85, 0.6, 0);
        statue.add(torch);

        group.add(statue);

        const jungleTree = this._createLayeredTree(
          1.15,
          side,
          true,
          false,
          hangables,
          side
        );
        jungleTree.position.set(side * 10.2, 0, -2.5 * side);
        group.add(jungleTree);
      }
    }

    // Keep subtle ground mist strictly outside the running track shoulders
    const mist = new THREE.Mesh(this.shared.mistSheetGeo, this.shared.mistSheetMat);
    mist.rotation.x = -Math.PI / 2;
    mist.position.set(variant === 0 ? -7.8 : 7.8, 0.16, variant === 0 ? -4 : 4);
    group.add(mist);

    this._addInstancedGroundClutter(group, 100 + variant, false);
  }

  _buildHauntedForest(group, variant, hangables) {
    const placements =
      variant === 0
        ? [
            { x: -6.4, z: -9.5, s: 1.35, m: 1, foliage: true, cage: true },
            { x: 6.6, z: -4.5, s: 1.25, m: -1, foliage: true, cage: false },
            { x: -7.0, z: 3.5, s: 1.42, m: 1, foliage: true, cage: false },
            { x: 6.5, z: 8.5, s: 1.3, m: -1, foliage: true, cage: true },
            { x: -11.5, z: -1, s: 1.55, m: -1, foliage: true, cage: false },
            { x: 11.8, z: -9, s: 1.5, m: 1, foliage: true, cage: false },
          ]
        : [
            { x: -6.8, z: -6.5, s: 1.4, m: -1, foliage: true, cage: false },
            { x: 6.4, z: -9.0, s: 1.28, m: 1, foliage: true, cage: true },
            { x: -6.5, z: 7.5, s: 1.32, m: 1, foliage: true, cage: true },
            { x: 7.2, z: 2.0, s: 1.45, m: -1, foliage: true, cage: false },
            { x: -12.0, z: 1.5, s: 1.5, m: 1, foliage: true, cage: false },
            { x: 12.2, z: 8.0, s: 1.55, m: -1, foliage: true, cage: false },
          ];

    placements.forEach((tr, i) => {
      const tree = this._createLayeredTree(
        tr.s,
        tr.m,
        tr.foliage,
        tr.cage,
        hangables,
        i * 1.1
      );
      tree.position.set(tr.x, 0, tr.z);
      group.add(tree);
    });

    // Fallen mossy log / branch resting along the forest shoulder
    const fallenLog = new THREE.Mesh(this.shared.trunkGeo, this.shared.barkMat);
    fallenLog.position.set(variant === 0 ? -5.8 : 5.8, 0.3, 1.2);
    fallenLog.rotation.z = Math.PI / 2 - 0.12;
    fallenLog.rotation.y = variant === 0 ? 0.35 : -0.35;
    group.add(fallenLog);

    // Ghostly silhouettes lurking among the trees
    for (const side of [-1, 1]) {
      const sil = new THREE.Group();
      sil.position.set(side * 8.2, 0, variant === 0 ? -1.5 : 4.0);

      const body = new THREE.Mesh(this.shared.statueBodyGeo, this.shared.ghostSilMat);
      body.position.y = 1.35;
      sil.add(body);

      const head = new THREE.Mesh(this.shared.statueHeadGeo, this.shared.ghostSilMat);
      head.position.y = 2.65;
      sil.add(head);

      const e1 = new THREE.Mesh(this.shared.flameGeo, this.shared.eyeMat);
      e1.scale.setScalar(0.24);
      e1.position.set(-0.08, 2.68, 0.24);
      const e2 = new THREE.Mesh(this.shared.flameGeo, this.shared.eyeMat);
      e2.scale.setScalar(0.24);
      e2.position.set(0.08, 2.68, 0.24);
      sil.add(e1, e2);

      group.add(sil);
    }

    const mist = new THREE.Mesh(this.shared.mistSheetGeo, this.shared.mistSheetMat);
    mist.rotation.x = -Math.PI / 2;
    mist.position.set(variant === 0 ? 7.8 : -7.8, 0.2, 0);
    group.add(mist);

    this._addInstancedGroundClutter(group, 200 + variant, true);
  }

  _buildDeadVillage(group, variant, flames, torchAnchors) {
    const houseSides = variant === 0 ? [-1, 1] : [1, -1];
    houseSides.forEach((side, idx) => {
      const zPos = idx === 0 ? -6.5 : 6.0;
      const isBurning = (idx + variant) % 2 === 0;

      const house = new THREE.Group();
      house.position.set(side * 7.6, 0, zPos);
      house.rotation.y = side * -0.08;

      const body = new THREE.Mesh(this.shared.houseBodyGeo, this.shared.woodMat);
      body.position.y = 1.9;
      body.castShadow = true;
      body.receiveShadow = true;
      house.add(body);

      const roof = new THREE.Mesh(this.shared.houseRoofGeo, this.shared.barkMat);
      roof.position.y = 4.95;
      roof.rotation.y = Math.PI * 0.25;
      roof.castShadow = true;
      house.add(roof);

      const chimney = new THREE.Mesh(this.shared.chimneyGeo, this.shared.templeStoneMat);
      chimney.position.set(side * 0.9, 5.2, -0.8);
      house.add(chimney);

      for (const wz of [-1.2, 1.2]) {
        const win = new THREE.Mesh(
          this.shared.windowPaneGeo,
          isBurning ? this.shared.flameMat : this.shared.ghostSilMat
        );
        win.position.set(-side * 2.12, 2.15, wz);
        win.rotation.y = -side * (Math.PI / 2);
        house.add(win);

        if (!isBurning) {
          const eye = new THREE.Mesh(this.shared.flameGeo, this.shared.eyeMat);
          eye.scale.setScalar(0.22);
          eye.position.set(-side * 2.15, 2.25, wz);
          house.add(eye);
        }
      }

      if (isBurning) {
        for (let f = -1; f <= 1; f += 2) {
          const flame = new THREE.Mesh(this.shared.flameGeo, this.shared.flameMat);
          flame.position.set(-side * 0.4, 4.1, f * 1.4);
          flame.scale.set(2.4, 4.2, 2.4);
          house.add(flame);
          flames.push({ mesh: flame, phase: idx + f });
          torchAnchors.push(flame);
        }
      }

      group.add(house);
    });

    // Broken wooden cart with torus wheels
    const cartSide = variant === 0 ? 1 : -1;
    const cart = new THREE.Group();
    cart.position.set(cartSide * 5.2, 0.45, variant === 0 ? -5.0 : 4.5);
    cart.rotation.z = cartSide * 0.22;
    cart.rotation.y = 0.25 * cartSide;

    const bed = new THREE.Mesh(this.shared.cartBedGeo, this.shared.woodMat);
    bed.castShadow = true;
    cart.add(bed);

    for (const wz of [-0.85, 0.85]) {
      const wheel = new THREE.Mesh(this.shared.wheelGeo, this.shared.barkMat);
      wheel.rotation.y = Math.PI / 2;
      wheel.position.set(-cartSide * 0.78, -0.05, wz);
      cart.add(wheel);
    }
    group.add(cart);

    this._addInstancedGroundClutter(group, 300 + variant, false);
  }

  _buildForbiddenCave(group, variant) {
    for (const zPos of [-8.0, 5.5]) {
      const rib = new THREE.Mesh(
        this.shared.caveRibGeo,
        this.shared.mossyStoneMat
      );
      rib.position.set(0, 1.8, zPos);
      rib.castShadow = true;
      group.add(rib);

      for (const sx of [-3.6, 3.6]) {
        const stal = new THREE.Mesh(
          this.shared.stalactiteGeo,
          this.shared.templeStoneMat
        );
        stal.position.set(sx, 7.1, zPos);
        stal.rotation.x = Math.PI;
        group.add(stal);
      }
    }

    for (const side of [-1, 1]) {
      const wallRock = new THREE.Mesh(
        this.shared.caveWallRockGeo,
        this.shared.templeStoneMat
      );
      wallRock.position.set(side * 6.5, 1.8, variant === 0 ? -3 : 3);
      wallRock.scale.set(0.85, 1.35, 2.2);
      wallRock.castShadow = true;
      group.add(wallRock);

      const crystalMat =
        (side > 0) !== (variant === 1)
          ? this.shared.crystalCyanMat
          : this.shared.crystalVioletMat;

      for (let c = 0; c < 3; c++) {
        const crystal = new THREE.Mesh(this.shared.crystalGeo, crystalMat);
        crystal.position.set(side * (4.7 + c * 0.25), 0.7 + c * 0.15, (c - 1) * 4.5);
        crystal.rotation.z = -side * (0.25 + c * 0.14);
        crystal.scale.setScalar(0.8 + c * 0.2);
        group.add(crystal);
      }

      const pool = new THREE.Mesh(this.shared.waterPoolGeo, this.shared.waterMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(side * 8.1, 0.02, 0);
      group.add(pool);
    }

    this._addInstancedGroundClutter(group, 400 + variant, false);
  }

  _buildHauntedPalace(group, variant, hangables, movables, flames, torchAnchors) {
    const wallX = 5.4;

    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(
        this.shared.palaceWallGeo,
        this.shared.palaceMarbleMat
      );
      wall.position.set(side * (wallX + 0.9), 2.8, -6.5);
      wall.castShadow = true;
      wall.receiveShadow = true;
      group.add(wall);

      const banner = new THREE.Mesh(this.shared.bannerGeo, this.shared.bannerMat);
      banner.position.set(side * (wallX + 0.35), 3.4, -6.5);
      group.add(banner);

      const torch = this._createTorch(flames, torchAnchors, side + variant);
      torch.position.set(side * (wallX - 0.1), 2.4, -3.5);
      group.add(torch);
    }

    for (const side of [-1, 1]) {
      const movingWall = new THREE.Mesh(
        this.shared.movingWallGeo,
        this.shared.palaceMarbleMat
      );
      const baseX = side * 5.25;
      movingWall.position.set(baseX, 2.2, 5.5);
      movingWall.castShadow = true;
      group.add(movingWall);
      movables.push({
        mesh: movingWall,
        baseX,
        side,
        phase: variant + (side > 0 ? Math.PI : 0),
      });
    }

    for (const side of [-1, 1]) {
      const slab = new THREE.Mesh(
        this.shared.brokenSlabGeo,
        this.shared.templeStoneMat
      );
      slab.position.set(side * 4.5, 0.18, 1.5);
      slab.rotation.set(0.15, side * 0.3, side * 0.2);
      group.add(slab);

      const trapRing = new THREE.Mesh(
        this.shared.trapRingGeo,
        this.shared.trapRuneMat
      );
      trapRing.rotation.x = -Math.PI / 2;
      trapRing.position.set(side * 4.8, 0.04, -1.5);
      group.add(trapRing);
    }

    const arch = new THREE.Mesh(
      this.shared.archBeamGeo,
      this.shared.palaceMarbleMat
    );
    arch.position.set(0, 6.5, 2.0);
    group.add(arch);

    const pendulum = new THREE.Group();
    pendulum.position.set(0, 6.2, 2.0);
    const rod = new THREE.Mesh(this.shared.pendulumRodGeo, this.shared.ironMat);
    rod.position.y = -1.2;
    pendulum.add(rod);
    const blade = new THREE.Mesh(
      this.shared.pendulumBladeGeo,
      this.shared.crystalVioletMat
    );
    blade.position.y = -2.45;
    blade.rotation.x = Math.PI;
    pendulum.add(blade);
    group.add(pendulum);
    hangables.push({
      pivot: pendulum,
      phase: variant * 1.3,
      amplitude: 0.55,
      speed: 2.4,
    });

    this._addInstancedGroundClutter(group, 500 + variant, false);
  }

  _createSegmentInstance(biomeId, variant, key) {
    const group = new THREE.Group();
    const hangables = [];
    const flames = [];
    const movables = [];
    const torchAnchors = [];

    this._createBaseTrack(group, biomeId, variant);

    if (biomeId === 'cursed_temple') {
      this._buildCursedTemple(group, variant, hangables, flames, torchAnchors);
    } else if (biomeId === 'haunted_forest') {
      this._buildHauntedForest(group, variant, hangables);
    } else if (biomeId === 'dead_village') {
      this._buildDeadVillage(group, variant, flames, torchAnchors);
    } else if (biomeId === 'forbidden_cave') {
      this._buildForbiddenCave(group, variant);
    } else if (biomeId === 'haunted_palace') {
      this._buildHauntedPalace(
        group,
        variant,
        hangables,
        movables,
        flames,
        torchAnchors
      );
    }

    return {
      key,
      biomeId,
      group,
      hangables,
      flames,
      movables,
      torchAnchors,
    };
  }

  _acquireSegment(distanceHint) {
    const biome = this.getBiomeAtDistance(distanceHint);
    const variant = this.spawnCounter % 2;
    this.spawnCounter += 1;

    const key = `${biome.id}_${variant}`;
    const pool = this.poolByKey.get(key);
    if (pool && pool.length > 0) {
      return pool.pop();
    }
    return this._createSegmentInstance(biome.id, variant, key);
  }

  _releaseSegment(segment) {
    this.scene.remove(segment.group);
    const pool = this.poolByKey.get(segment.key);
    if (pool) {
      pool.push(segment);
    }
  }

  setGraphicsQuality(preset) {
    this.shared.roadMat.bumpScale = preset.shadows ? 0.055 : 0;
    this.shared.templeStoneMat.bumpScale = preset.shadows ? 0.04 : 0;
    this.shared.waterMat.map = preset.waterReflections ? this.waterTexture : null;
    this.shared.waterMat.roughness = preset.waterReflections ? 0.08 : 0.45;
    this.shared.waterMat.metalness = preset.waterReflections ? 0.88 : 0.25;
    this.shared.waterMat.needsUpdate = true;
  }

  /**
   * Returns world positions for up to 2 nearest active torches ahead of the player
   * so HauntedScene can reuse 2 pooled warm PointLights without spawning extra lights.
   * @param {THREE.Vector3[]} outTargets
   */
  getNearestTorchPositions(outTargets) {
    let found = 0;
    for (const seg of this.activeSegments) {
      const sz = seg.group.position.z;
      if (sz < -26 || sz > 10) continue;
      for (const anchor of seg.torchAnchors) {
        if (found >= outTargets.length) return found;
        anchor.getWorldPosition(this._worldTorchPos);
        if (this._worldTorchPos.z <= 5 && this._worldTorchPos.z >= -24) {
          outTargets[found].copy(this._worldTorchPos);
          found += 1;
        }
      }
    }
    return found;
  }

  reset() {
    while (this.activeSegments.length > 0) {
      const seg = this.activeSegments.pop();
      this._releaseSegment(seg);
    }

    this.spawnCounter = 0;
    for (let i = 0; i < CONFIG.SEGMENT_COUNT; i++) {
      const seg = this._acquireSegment(0);
      seg.group.position.set(0, 0, (1 - i) * CONFIG.SEGMENT_LENGTH);
      this.scene.add(seg.group);
      this.activeSegments.push(seg);
    }
  }

  /**
   * Scrolls active segments, updates water shimmer, flying birds, foliage/vines, and flames.
   */
  update(dt, speed, isPlaying, distanceRun = 0) {
    this.elapsed += dt;

    if (isPlaying && speed > 0) {
      let minZ = Infinity;
      if (this.shared.waterMat.map) {
        this.waterTexture.offset.y -= dt * 0.18;
        this.waterTexture.offset.x = Math.sin(this.elapsed * 0.5) * 0.05;
      }

      for (const seg of this.activeSegments) {
        seg.group.position.z += speed * dt;
        if (seg.group.position.z < minZ) {
          minZ = seg.group.position.z;
        }
      }

      const despawnZ = CONFIG.SEGMENT_LENGTH * 1.35;
      for (let i = this.activeSegments.length - 1; i >= 0; i--) {
        const seg = this.activeSegments[i];
        if (seg.group.position.z > despawnZ) {
          this.activeSegments.splice(i, 1);
          this._releaseSegment(seg);

          const horizonDist = distanceRun + Math.abs(minZ - CONFIG.SEGMENT_LENGTH);
          const nextSeg = this._acquireSegment(horizonDist);
          nextSeg.group.position.set(0, 0, minZ - CONFIG.SEGMENT_LENGTH);
          this.scene.add(nextSeg.group);
          this.activeSegments.push(nextSeg);
          minZ = nextSeg.group.position.z;
        }
      }
    }

    // Animate flying birds across the horizon sky
    for (const b of this.birds) {
      b.group.position.x += b.speedX * dt;
      if (b.group.position.x > 26) {
        b.group.position.x = -26;
      }
      b.group.position.y = b.baseY + Math.sin(this.elapsed * 1.8 + b.phase) * 0.6;
      const flap = Math.sin(this.elapsed * 9.5 + b.phase) * 0.55;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
    }

    for (const seg of this.activeSegments) {
      for (const h of seg.hangables) {
        h.pivot.rotation.z =
          Math.sin(this.elapsed * h.speed + h.phase) * h.amplitude;
      }
      for (const f of seg.flames) {
        const pulse = 1.0 + Math.sin(this.elapsed * 12 + f.phase * 1.9) * 0.22;
        f.mesh.scale.y = pulse * 1.55;
      }
      for (const m of seg.movables) {
        m.mesh.position.x =
          m.baseX - m.side * (0.45 + Math.sin(this.elapsed * 1.6 + m.phase) * 0.45);
      }
    }
  }

  dispose() {
    while (this.activeSegments.length > 0) {
      const seg = this.activeSegments.pop();
      this._releaseSegment(seg);
    }
    for (const item of this.disposables) {
      if (item && typeof item.dispose === 'function') {
        item.dispose();
      }
    }
    this.disposables.length = 0;
  }
}
