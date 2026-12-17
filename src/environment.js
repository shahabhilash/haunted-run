import * as THREE from 'three';
import { CONFIG } from './config.js';

/**
 * Generates an original procedural cobblestone and three-lane temple road texture
 * completely in memory using an offscreen HTML5 Canvas.
 */
function createRoadTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#181b23';
  ctx.fillRect(0, 0, size, size);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 4 + rand() * 14;
    const h = 4 + rand() * 14;
    const shade = Math.floor(20 + rand() * 24);
    ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 7})`;
    ctx.fillRect(x, y, w, h);
  }

  const rows = 16;
  const cols = 12;
  const cellW = size / cols;
  const cellH = size / rows;

  ctx.strokeStyle = 'rgba(6, 8, 13, 0.72)';
  ctx.lineWidth = 2;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cellW + offset;
      const y = r * cellH;
      const tone = Math.floor(28 + rand() * 18);
      ctx.fillStyle = `rgba(${tone}, ${tone + 3}, ${tone + 10}, 0.45)`;
      ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);
      ctx.strokeRect(x + 1, y + 1, cellW - 2, cellH - 2);
    }
  }

  const laneCenters = [0.202, 0.5, 0.798];
  for (const cxRatio of laneCenters) {
    const cx = cxRatio * size;
    const grad = ctx.createLinearGradient(cx - 48, 0, cx + 48, 0);
    grad.addColorStop(0, 'rgba(10, 12, 18, 0)');
    grad.addColorStop(0.5, 'rgba(58, 68, 88, 0.3)');
    grad.addColorStop(1, 'rgba(10, 12, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 48, 0, 96, size);
  }

  const dividers = [0.351, 0.649];
  for (const dxRatio of dividers) {
    const dx = dxRatio * size;
    ctx.fillStyle = 'rgba(6, 8, 12, 0.88)';
    ctx.fillRect(dx - 4, 0, 8, size);
    ctx.fillStyle = 'rgba(78, 92, 128, 0.36)';
    ctx.fillRect(dx - 1, 0, 2, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 3);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createWaterReflectionTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#07131e';
  ctx.fillRect(0, 0, size, size);

  let seed = 7717;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 180; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 16 + rand() * 44;
    const h = 2 + rand() * 4;
    const cyan = rand() > 0.4;
    ctx.fillStyle = cyan
      ? 'rgba(80, 210, 255, 0.22)'
      : 'rgba(170, 120, 255, 0.18)';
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
 * Generates an eerie procedural soil/moss texture for the flanking ground.
 */
function createOuterGroundTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0c0f16';
  ctx.fillRect(0, 0, size, size);

  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 2 + rand() * 8;
    const g = Math.floor(12 + rand() * 14);
    ctx.fillStyle = `rgba(${g}, ${g + 4}, ${g + 9}, 0.55)`;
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

/**
 * Modular, pooled procedural environment system supporting 5 distinct biomes.
 * Reuses all geometries and materials across segment variants to prevent memory leaks.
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

    this._initSharedAssets();
    this._buildDistantSilhouettes();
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
    const outerTexture = this._track(createOuterGroundTexture());
    this.waterTexture = this._track(createWaterReflectionTexture());

    this.shared = {
      // Base 3-lane track
      roadGeo: this._track(
        new THREE.PlaneGeometry(CONFIG.ROAD_WIDTH, CONFIG.SEGMENT_LENGTH)
      ),
      roadMat: this._track(
        new THREE.MeshStandardMaterial({
          map: roadTexture,
          bumpMap: roadTexture,
          bumpScale: 0.045,
          roughness: 0.78,
          metalness: 0.12,
        })
      ),
      outerGroundGeo: this._track(
        new THREE.PlaneGeometry(84, CONFIG.SEGMENT_LENGTH)
      ),
      outerGroundMat: this._track(
        new THREE.MeshStandardMaterial({
          map: outerTexture,
          roughness: 0.96,
          metalness: 0.02,
        })
      ),
      curbGeo: this._track(
        new THREE.BoxGeometry(0.45, 0.28, CONFIG.SEGMENT_LENGTH)
      ),
      curbMat: this._track(
        new THREE.MeshStandardMaterial({
          color: CONFIG.COLORS.STONE_CURB,
          roughness: 0.9,
        })
      ),
      laneStripGeo: this._track(
        new THREE.BoxGeometry(0.08, 0.02, CONFIG.SEGMENT_LENGTH)
      ),
      laneStripMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x3b4459,
          roughness: 0.75,
        })
      ),

      // Shared Stone, Wood, Iron, Flame, Crystal, Water, Spectral Materials
      templeStoneMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x262b38,
          roughness: 0.92,
          metalness: 0.05,
        })
      ),
      mossyStoneMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x1e2624,
          roughness: 0.95,
        })
      ),
      palaceMarbleMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x2b2438,
          roughness: 0.65,
          metalness: 0.15,
        })
      ),
      woodMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x2c201b,
          roughness: 0.94,
        })
      ),
      barkMat: this._track(
        new THREE.MeshStandardMaterial({
          color: CONFIG.COLORS.BARK,
          roughness: 0.96,
        })
      ),
      ironMat: this._track(
        new THREE.MeshStandardMaterial({
          color: CONFIG.COLORS.IRON,
          roughness: 0.6,
          metalness: 0.5,
        })
      ),
      flameGeo: this._track(new THREE.OctahedronGeometry(0.18, 0)),
      flameMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xffb35c,
          emissive: 0xff6b1c,
          emissiveIntensity: 2.5,
          roughness: 0.3,
        })
      ),
      ghostSilMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x6f8fb8,
          emissive: 0x2d4870,
          emissiveIntensity: 0.9,
          transparent: true,
          opacity: 0.45,
        })
      ),
      eyeMat: this._track(
        new THREE.MeshBasicMaterial({ color: 0xff364d })
      ),
      crystalCyanMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x6ee8ff,
          emissive: 0x1fa6ff,
          emissiveIntensity: 1.9,
          roughness: 0.25,
          metalness: 0.2,
        })
      ),
      crystalVioletMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xc880ff,
          emissive: 0x7b2cff,
          emissiveIntensity: 1.8,
          roughness: 0.25,
        })
      ),
      waterMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x0b1d2e,
          map: this.waterTexture,
          roughness: 0.1,
          metalness: 0.86,
        })
      ),
      trapRuneMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xc83bff,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
        })
      ),
      bannerMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x4b1322,
          roughness: 0.88,
          side: THREE.DoubleSide,
        })
      ),

      // Shared Geometries
      plinthGeo: this._track(new THREE.BoxGeometry(1.35, 0.5, 1.35)),
      columnFullGeo: this._track(new THREE.CylinderGeometry(0.38, 0.44, 5.4, 10)),
      columnBrokenGeo: this._track(new THREE.CylinderGeometry(0.4, 0.45, 2.6, 10)),
      columnDrumGeo: this._track(new THREE.CylinderGeometry(0.38, 0.4, 1.3, 10)),
      capitalGeo: this._track(new THREE.BoxGeometry(1.15, 0.38, 1.15)),
      archBeamGeo: this._track(new THREE.BoxGeometry(11.6, 0.85, 1.05)),
      templeWallGeo: this._track(new THREE.BoxGeometry(1.2, 4.2, 7.5)),
      statueBodyGeo: this._track(new THREE.CylinderGeometry(0.32, 0.52, 2.1, 7)),
      statueHeadGeo: this._track(new THREE.SphereGeometry(0.28, 8, 8)),
      torchStickGeo: this._track(new THREE.CylinderGeometry(0.06, 0.08, 1.1, 6)),

      trunkGeo: this._track(new THREE.CylinderGeometry(0.2, 0.48, 5.4, 7)),
      branchGeo: this._track(new THREE.CylinderGeometry(0.06, 0.16, 2.7, 5)),
      rootGeo: this._track(new THREE.CylinderGeometry(0.05, 0.18, 2.4, 6)),
      rockGeo: this._track(new THREE.DodecahedronGeometry(0.65, 0)),
      debrisBlockGeo: this._track(new THREE.BoxGeometry(0.65, 0.38, 0.52)),

      // Dead Village Geometries
      houseBodyGeo: this._track(new THREE.BoxGeometry(4.2, 3.8, 5.4)),
      houseRoofGeo: this._track(new THREE.ConeGeometry(3.6, 2.4, 4)),
      windowPaneGeo: this._track(new THREE.PlaneGeometry(0.75, 0.95)),
      cartBedGeo: this._track(new THREE.BoxGeometry(1.5, 0.45, 2.4)),
      wheelGeo: this._track(new THREE.CylinderGeometry(0.45, 0.45, 0.12, 10)),

      // Forbidden Cave Geometries
      caveRibGeo: this._track(new THREE.TorusGeometry(6.8, 1.05, 6, 12, Math.PI)),
      caveWallRockGeo: this._track(new THREE.DodecahedronGeometry(2.6, 0)),
      stalactiteGeo: this._track(new THREE.ConeGeometry(0.38, 1.9, 5)),
      crystalGeo: this._track(new THREE.ConeGeometry(0.34, 1.85, 5)),
      waterPoolGeo: this._track(new THREE.PlaneGeometry(6.5, 11.5)),

      // Haunted Palace Geometries
      movingWallGeo: this._track(new THREE.BoxGeometry(1.2, 4.4, 4.8)),
      palaceWallGeo: this._track(new THREE.BoxGeometry(1.0, 5.6, 9.0)),
      brokenSlabGeo: this._track(new THREE.BoxGeometry(1.4, 0.22, 1.8)),
      trapRingGeo: this._track(new THREE.RingGeometry(0.55, 0.85, 14)),
      pendulumRodGeo: this._track(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 5)),
      pendulumBladeGeo: this._track(new THREE.ConeGeometry(0.45, 0.9, 4)),

      // Hanging objects
      chainGeo: this._track(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 5)),
      cageRingGeo: this._track(new THREE.TorusGeometry(0.28, 0.03, 6, 10)),
      cageBarGeo: this._track(new THREE.CylinderGeometry(0.02, 0.02, 0.65, 5)),
      bannerGeo: this._track(new THREE.PlaneGeometry(0.65, 1.65)),
    };
  }

  _buildDistantSilhouettes() {
    this.silhouetteGroup = new THREE.Group();

    const silMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x0b0f1b,
        fog: true,
      })
    );

    const ridgeGeo = this._track(new THREE.ConeGeometry(18, 28, 5));
    const spireGeo = this._track(new THREE.ConeGeometry(4.2, 34, 4));
    const monolithGeo = this._track(new THREE.BoxGeometry(10, 26, 8));

    const peaks = [
      { geo: ridgeGeo, x: -58, y: 11, z: -122, sx: 1.4, sy: 1.15, ry: 0.4 },
      { geo: ridgeGeo, x: -30, y: 10, z: -132, sx: 1.1, sy: 0.95, ry: 1.1 },
      { geo: monolithGeo, x: -12, y: 11, z: -138, sx: 1.1, sy: 1.0, ry: 0.2 },
      { geo: spireGeo, x: 16, y: 15, z: -135, sx: 1.0, sy: 1.15, ry: 0.6 },
      { geo: ridgeGeo, x: 34, y: 11, z: -126, sx: 1.25, sy: 1.05, ry: 0.8 },
      { geo: ridgeGeo, x: 64, y: 12, z: -118, sx: 1.5, sy: 1.2, ry: 0.3 },
    ];

    for (const p of peaks) {
      const mesh = new THREE.Mesh(p.geo, silMat);
      mesh.position.set(p.x, p.y, p.z);
      mesh.scale.set(p.sx, p.sy, 1);
      mesh.rotation.y = p.ry;
      this.silhouetteGroup.add(mesh);
    }

    this.scene.add(this.silhouetteGroup);
  }

  _warmUpPool() {
    for (const entry of this.biomeKeys) {
      const pool = this.poolByKey.get(entry.key);
      const count = entry.biomeId === 'cursed_temple' ? 4 : 3;
      for (let i = 0; i < count; i++) {
        pool.push(this._createSegmentInstance(entry.biomeId, entry.variant, entry.key));
      }
    }
  }

  _createBaseTrack(group) {
    const outerGround = new THREE.Mesh(
      this.shared.outerGroundGeo,
      this.shared.outerGroundMat
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.02;
    outerGround.receiveShadow = true;
    group.add(outerGround);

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
      curb.castShadow = true;
      curb.receiveShadow = true;
      group.add(curb);
    }
  }

  _createPillar(broken = false, fallenDrumSide = 0, mat = this.shared.templeStoneMat) {
    const p = new THREE.Group();

    const plinth = new THREE.Mesh(this.shared.plinthGeo, mat);
    plinth.position.y = 0.25;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    p.add(plinth);

    if (broken) {
      const shaft = new THREE.Mesh(this.shared.columnBrokenGeo, mat);
      shaft.position.y = 1.7;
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
        drum.castShadow = true;
        p.add(drum);
      }
    } else {
      const shaft = new THREE.Mesh(this.shared.columnFullGeo, mat);
      shaft.position.y = 3.1;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      p.add(shaft);

      const cap = new THREE.Mesh(this.shared.capitalGeo, mat);
      cap.position.y = 5.85;
      cap.castShadow = true;
      p.add(cap);
    }
    return p;
  }

  _createTorch(flames, phase) {
    const t = new THREE.Group();
    const stick = new THREE.Mesh(this.shared.torchStickGeo, this.shared.woodMat);
    stick.position.y = 0.55;
    t.add(stick);

    const flame = new THREE.Mesh(this.shared.flameGeo, this.shared.flameMat);
    flame.position.y = 1.22;
    flame.scale.set(1.1, 1.5, 1.1);
    t.add(flame);
    flames.push({ mesh: flame, phase });
    return t;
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

  _createDeadTreeWithRoots(scale, mirror, withCage, hangables, phase) {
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
    b2.castShadow = true;
    tree.add(b2);

    for (let i = 0; i < 3; i++) {
      const root = new THREE.Mesh(this.shared.rootGeo, this.shared.barkMat);
      const angle = (i - 1) * 0.95 + (mirror > 0 ? 0 : Math.PI * 0.4);
      root.position.set(Math.cos(angle) * 0.85, 0.22, Math.sin(angle) * 0.85);
      root.rotation.z = 1.25;
      root.rotation.y = -angle;
      tree.add(root);
    }

    if (withCage) {
      const cage = this._createHangingCage(hangables, phase);
      cage.position.set(1.4 * mirror, 4.4, 0.15);
      tree.add(cage);
    }

    tree.scale.setScalar(scale);
    return tree;
  }

  _buildCursedTemple(group, variant, hangables, flames) {
    const pillarX = 5.3;

    if (variant === 0) {
      // Intact + collapsing temple gates with burning torches
      for (const side of [-1, 1]) {
        const p = this._createPillar(false, 0);
        p.position.set(side * pillarX, 0, 0);
        group.add(p);

        const torch = this._createTorch(flames, side + 1);
        torch.position.set(side * (pillarX - 0.52), 2.1, 0);
        group.add(torch);

        const wall = new THREE.Mesh(this.shared.templeWallGeo, this.shared.templeStoneMat);
        wall.position.set(side * 6.8, 2.1, -7.5);
        wall.castShadow = true;
        wall.receiveShadow = true;
        group.add(wall);
      }

      // Slightly tilted collapsing temple gate lintel high above camera sightline
      const beam = new THREE.Mesh(this.shared.archBeamGeo, this.shared.templeStoneMat);
      beam.position.set(0, 6.4, 0);
      beam.rotation.z = 0.06;
      beam.castShadow = true;
      group.add(beam);

      const banner = new THREE.Mesh(this.shared.bannerGeo, this.shared.bannerMat);
      banner.position.set(0, 5.1, 0);
      group.add(banner);
    } else {
      // Broken pillars + haunted stone sentinel statues + torches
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
        const statue = new THREE.Group();
        statue.position.set(side * 6.2, 0, 4.5 * side);

        const plinth = new THREE.Mesh(this.shared.plinthGeo, this.shared.templeStoneMat);
        plinth.position.y = 0.25;
        statue.add(plinth);

        const body = new THREE.Mesh(this.shared.statueBodyGeo, this.shared.mossyStoneMat);
        body.position.y = 1.55;
        body.castShadow = true;
        statue.add(body);

        const head = new THREE.Mesh(this.shared.statueHeadGeo, this.shared.mossyStoneMat);
        head.position.y = 2.85;
        statue.add(head);

        const eyeL = new THREE.Mesh(this.shared.flameGeo, this.shared.eyeMat);
        eyeL.scale.setScalar(0.26);
        eyeL.position.set(-0.08, 2.88, 0.24);
        const eyeR = new THREE.Mesh(this.shared.flameGeo, this.shared.eyeMat);
        eyeR.scale.setScalar(0.26);
        eyeR.position.set(0.08, 2.88, 0.24);
        statue.add(eyeL, eyeR);

        const torch = this._createTorch(flames, side + 3);
        torch.position.set(-side * 0.85, 0.6, 0);
        statue.add(torch);

        group.add(statue);
      }
    }

    const cage = this._createHangingCage(hangables, variant);
    cage.position.set(-3.5, 6.0, 0);
    group.add(cage);
  }

  _buildHauntedForest(group, variant, hangables) {
    const placements =
      variant === 0
        ? [
            { x: -6.4, z: -9.5, s: 1.35, m: 1, cage: true },
            { x: 6.6, z: -4.5, s: 1.25, m: -1, cage: false },
            { x: -7.0, z: 3.5, s: 1.42, m: 1, cage: false },
            { x: 6.5, z: 8.5, s: 1.3, m: -1, cage: true },
            { x: -11.5, z: -1, s: 1.55, m: -1, cage: false },
            { x: 11.8, z: -9, s: 1.5, m: 1, cage: false },
          ]
        : [
            { x: -6.8, z: -6.5, s: 1.4, m: -1, cage: false },
            { x: 6.4, z: -9.0, s: 1.28, m: 1, cage: true },
            { x: -6.5, z: 7.5, s: 1.32, m: 1, cage: true },
            { x: 7.2, z: 2.0, s: 1.45, m: -1, cage: false },
            { x: -12.0, z: 1.5, s: 1.5, m: 1, cage: false },
            { x: 12.2, z: 8.0, s: 1.55, m: -1, cage: false },
          ];

    placements.forEach((tr, i) => {
      const tree = this._createDeadTreeWithRoots(
        tr.s,
        tr.m,
        tr.cage,
        hangables,
        i * 1.1
      );
      tree.position.set(tr.x, 0, tr.z);
      group.add(tree);
    });

    // Ghostly silhouettes lurking among the mist and trees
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
  }

  _buildDeadVillage(group, variant, flames) {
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

      // Street-facing windows with ghost silhouettes or fire glow inside
      for (const wz of [-1.2, 1.2]) {
        const win = new THREE.Mesh(
          this.shared.windowPaneGeo,
          isBurning ? this.shared.flameMat : this.shared.ghostSilMat
        );
        win.position.set(-side * 2.12, 2.15, wz);
        win.rotation.y = -side * (Math.PI / 2);
        house.add(win);

        if (!isBurning) {
          // Ghost eyes peering from inside the window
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
        }
      }

      group.add(house);
    });

    // Broken wooden cart beside the narrow street curb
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
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(-cartSide * 0.78, -0.05, wz);
      cart.add(wheel);
    }

    group.add(cart);
  }

  _buildForbiddenCave(group, variant) {
    // Vaulted underground tunnel ribs high overhead (clear of camera)
    for (const zPos of [-8.0, 5.5]) {
      const rib = new THREE.Mesh(
        this.shared.caveRibGeo,
        this.shared.mossyStoneMat
      );
      rib.position.set(0, 1.8, zPos);
      rib.castShadow = true;
      group.add(rib);

      // Hanging stalactites along upper cavern rib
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

    // Narrow rocky passage walls & glowing cyan/violet crystals
    for (const side of [-1, 1]) {
      const wallRock = new THREE.Mesh(
        this.shared.caveWallRockGeo,
        this.shared.templeStoneMat
      );
      wallRock.position.set(side * 6.5, 1.8, variant === 0 ? -3 : 3);
      wallRock.scale.set(0.85, 1.35, 2.2);
      wallRock.castShadow = true;
      group.add(wallRock);

      // Glowing crystal clusters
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

      // Dark subterranean water pools flanking the narrow stone bridge
      const pool = new THREE.Mesh(this.shared.waterPoolGeo, this.shared.waterMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(side * 8.1, 0.01, 0);
      group.add(pool);
    }
  }

  _buildHauntedPalace(group, variant, hangables, movables, flames) {
    const wallX = 5.4;

    // Dark palace hallways + crimson banners
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(this.shared.palaceWallGeo, this.shared.palaceMarbleMat);
      wall.position.set(side * (wallX + 0.9), 2.8, -6.5);
      wall.castShadow = true;
      wall.receiveShadow = true;
      group.add(wall);

      const banner = new THREE.Mesh(this.shared.bannerGeo, this.shared.bannerMat);
      banner.position.set(side * (wallX + 0.35), 3.4, -6.5);
      group.add(banner);

      const torch = this._createTorch(flames, side + variant);
      torch.position.set(side * (wallX - 0.1), 2.4, -3.5);
      group.add(torch);
    }

    // Moving walls along corridor sides (breathe inward/outward without crossing lane curbs)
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

    // Broken floor slabs & glowing arcane supernatural traps along the shoulders
    for (const side of [-1, 1]) {
      const slab = new THREE.Mesh(
        this.shared.brokenSlabGeo,
        this.shared.templeStoneMat
      );
      slab.position.set(side * 4.5, 0.18, 1.5);
      slab.rotation.set(0.15, side * 0.3, side * 0.2);
      group.add(slab);

      const trapRing = new THREE.Mesh(this.shared.trapRingGeo, this.shared.trapRuneMat);
      trapRing.rotation.x = -Math.PI / 2;
      trapRing.position.set(side * 4.8, 0.04, -1.5);
      group.add(trapRing);
    }

    // Swinging pendulum trap mounted high overhead
    const arch = new THREE.Mesh(this.shared.archBeamGeo, this.shared.palaceMarbleMat);
    arch.position.set(0, 6.5, 2.0);
    group.add(arch);

    const pendulum = new THREE.Group();
    pendulum.position.set(0, 6.2, 2.0);
    const rod = new THREE.Mesh(this.shared.pendulumRodGeo, this.shared.ironMat);
    rod.position.y = -1.2;
    pendulum.add(rod);
    const blade = new THREE.Mesh(this.shared.pendulumBladeGeo, this.shared.crystalVioletMat);
    blade.position.y = -2.45;
    blade.rotation.x = Math.PI;
    pendulum.add(blade);
    group.add(pendulum);
    hangables.push({ pivot: pendulum, phase: variant * 1.3, amplitude: 0.55, speed: 2.4 });
  }

  _createSegmentInstance(biomeId, variant, key) {
    const group = new THREE.Group();
    const hangables = [];
    const flames = [];
    const movables = [];

    this._createBaseTrack(group);

    if (biomeId === 'cursed_temple') {
      this._buildCursedTemple(group, variant, hangables, flames);
    } else if (biomeId === 'haunted_forest') {
      this._buildHauntedForest(group, variant, hangables);
    } else if (biomeId === 'dead_village') {
      this._buildDeadVillage(group, variant, flames);
    } else if (biomeId === 'forbidden_cave') {
      this._buildForbiddenCave(group, variant);
    } else if (biomeId === 'haunted_palace') {
      this._buildHauntedPalace(group, variant, hangables, movables, flames);
    }

    return {
      key,
      biomeId,
      group,
      hangables,
      flames,
      movables,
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
    this.shared.roadMat.bumpScale = preset.shadows ? 0.045 : 0;
    this.shared.waterMat.map = preset.waterReflections ? this.waterTexture : null;
    this.shared.waterMat.roughness = preset.waterReflections ? 0.1 : 0.45;
    this.shared.waterMat.metalness = preset.waterReflections ? 0.86 : 0.25;
    this.shared.waterMat.needsUpdate = true;
  }

  reset() {
    while (this.activeSegments.length > 0) {
      const seg = this.activeSegments.pop();
      this._releaseSegment(seg);
    }

    this.spawnCounter = 0;
    for (let i = 0; i < CONFIG.SEGMENT_COUNT; i++) {
      // Initial 7 segments belong to the starting Cursed Temple biome
      const seg = this._acquireSegment(0);
      seg.group.position.set(0, 0, (1 - i) * CONFIG.SEGMENT_LENGTH);
      this.scene.add(seg.group);
      this.activeSegments.push(seg);
    }
  }

  /**
   * Scrolls active segments, transitions smoothly into upcoming biomes at the horizon,
   * and animates hanging objects, torches, and moving palace walls.
   * @param {number} dt
   * @param {number} speed
   * @param {boolean} isPlaying
   * @param {number} [distanceRun]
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

          // Spawn next segment tuned to the biome ahead on the horizon
          const horizonDist = distanceRun + Math.abs(minZ - CONFIG.SEGMENT_LENGTH);
          const nextSeg = this._acquireSegment(horizonDist);
          nextSeg.group.position.set(0, 0, minZ - CONFIG.SEGMENT_LENGTH);
          this.scene.add(nextSeg.group);
          this.activeSegments.push(nextSeg);
          minZ = nextSeg.group.position.z;
        }
      }
    }

    if (this.shared.waterMat.map) {
      this.waterTexture.offset.y -= dt * 0.18;
      this.waterTexture.offset.x = Math.sin(this.elapsed * 0.5) * 0.05;
    }

    for (const seg of this.activeSegments) {
      for (const h of seg.hangables) {
        h.pivot.rotation.z =
          Math.sin(this.elapsed * h.speed + h.phase) * h.amplitude;
      }
      for (const f of seg.flames) {
        const pulse = 1.0 + Math.sin(this.elapsed * 12 + f.phase * 1.9) * 0.22;
        f.mesh.scale.y = pulse * 1.5;
      }
      for (const m of seg.movables) {
        // Moving walls pulse gently along the outer corridor edges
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
