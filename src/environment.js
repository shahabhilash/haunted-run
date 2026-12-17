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

  // Ancient stone flagstone grid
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

  // Worn tracks for the 3 running lanes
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

  // Carved lane divider seams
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

const SEGMENT_ARCHETYPES = [
  'ancient_archway',
  'ruined_colonnade',
  'overgrown_roots',
  'shrine_debris',
];

/**
 * Modular, pooled procedural environment system.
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
    this.poolByType = new Map();
    for (const type of SEGMENT_ARCHETYPES) {
      this.poolByType.set(type, []);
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

  _initSharedAssets() {
    const roadTexture = this._track(createRoadTexture());
    const outerTexture = this._track(createOuterGroundTexture());

    this.shared = {
      // Ground & 3-lane track
      roadGeo: this._track(
        new THREE.PlaneGeometry(CONFIG.ROAD_WIDTH, CONFIG.SEGMENT_LENGTH)
      ),
      roadMat: this._track(
        new THREE.MeshStandardMaterial({
          map: roadTexture,
          roughness: 0.88,
          metalness: 0.08,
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

      // Ancient temple architecture & broken pillars
      templeStoneMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x252934,
          roughness: 0.92,
          metalness: 0.05,
        })
      ),
      mossyStoneMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x1e2524,
          roughness: 0.95,
        })
      ),
      plinthGeo: this._track(new THREE.BoxGeometry(1.35, 0.5, 1.35)),
      columnFullGeo: this._track(new THREE.CylinderGeometry(0.38, 0.44, 5.4, 10)),
      columnBrokenGeo: this._track(new THREE.CylinderGeometry(0.4, 0.45, 2.6, 10)),
      columnDrumGeo: this._track(new THREE.CylinderGeometry(0.38, 0.4, 1.3, 10)),
      capitalGeo: this._track(new THREE.BoxGeometry(1.15, 0.38, 1.15)),
      archBeamGeo: this._track(new THREE.BoxGeometry(11.6, 0.85, 1.05)),
      archCrestGeo: this._track(new THREE.BoxGeometry(12.2, 0.42, 1.25)),
      templeWallGeo: this._track(new THREE.BoxGeometry(1.2, 3.6, 6.2)),
      shrineBlockGeo: this._track(new THREE.BoxGeometry(1.8, 2.8, 1.8)),
      shrineRoofGeo: this._track(new THREE.ConeGeometry(1.65, 1.5, 4)),

      // Trees & roots
      barkMat: this._track(
        new THREE.MeshStandardMaterial({
          color: CONFIG.COLORS.BARK,
          roughness: 0.96,
        })
      ),
      trunkGeo: this._track(new THREE.CylinderGeometry(0.2, 0.48, 5.2, 7)),
      branchGeo: this._track(new THREE.CylinderGeometry(0.06, 0.16, 2.5, 5)),
      rootGeo: this._track(new THREE.CylinderGeometry(0.05, 0.18, 2.4, 6)),

      // Stones & debris
      rockGeo: this._track(new THREE.DodecahedronGeometry(0.55, 0)),
      debrisBlockGeo: this._track(new THREE.BoxGeometry(0.65, 0.38, 0.52)),

      // Hanging objects (chains, iron cages, swinging lanterns, tattered banners)
      ironMat: this._track(
        new THREE.MeshStandardMaterial({
          color: CONFIG.COLORS.IRON,
          roughness: 0.6,
          metalness: 0.5,
        })
      ),
      chainGeo: this._track(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 5)),
      cageRingGeo: this._track(new THREE.TorusGeometry(0.28, 0.03, 6, 10)),
      cageBarGeo: this._track(new THREE.CylinderGeometry(0.02, 0.02, 0.65, 5)),
      bannerGeo: this._track(new THREE.PlaneGeometry(0.65, 1.65)),
      bannerMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x3b141a,
          roughness: 0.9,
          side: THREE.DoubleSide,
        })
      ),
      flameGeo: this._track(new THREE.OctahedronGeometry(0.16, 0)),
      flameMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xffb35c,
          emissive: 0xff7b1c,
          emissiveIntensity: 2.3,
          roughness: 0.3,
        })
      ),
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
      { geo: spireGeo, x: -42, y: 14, z: -112, sx: 0.85, sy: 0.9, ry: 0.25 },
      { geo: monolithGeo, x: 48, y: 10, z: -116, sx: 0.9, sy: 0.95, ry: -0.3 },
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
    // Pre-allocate 2 pooled instances per archetype so runtime spawning creates zero garbage
    for (const type of SEGMENT_ARCHETYPES) {
      for (let i = 0; i < 2; i++) {
        this.poolByType.get(type).push(this._createSegmentInstance(type));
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

  _createPillar(broken = false, fallenDrumSide = 0) {
    const p = new THREE.Group();

    const plinth = new THREE.Mesh(
      this.shared.plinthGeo,
      this.shared.templeStoneMat
    );
    plinth.position.y = 0.25;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    p.add(plinth);

    if (broken) {
      const shaft = new THREE.Mesh(
        this.shared.columnBrokenGeo,
        this.shared.templeStoneMat
      );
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
        drum.receiveShadow = true;
        p.add(drum);
      }
    } else {
      const shaft = new THREE.Mesh(
        this.shared.columnFullGeo,
        this.shared.templeStoneMat
      );
      shaft.position.y = 3.1;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      p.add(shaft);

      const cap = new THREE.Mesh(
        this.shared.capitalGeo,
        this.shared.templeStoneMat
      );
      cap.position.y = 5.85;
      cap.castShadow = true;
      cap.receiveShadow = true;
      p.add(cap);
    }

    return p;
  }

  _createHangingLantern(hangables, lanternGlows, phase) {
    const pivot = new THREE.Group();

    const chain = new THREE.Mesh(this.shared.chainGeo, this.shared.ironMat);
    chain.position.y = -0.65;
    chain.castShadow = true;
    pivot.add(chain);

    const ring = new THREE.Mesh(this.shared.cageRingGeo, this.shared.ironMat);
    ring.position.y = -1.35;
    ring.rotation.x = Math.PI / 2;
    pivot.add(ring);

    const flame = new THREE.Mesh(this.shared.flameGeo, this.shared.flameMat);
    flame.position.y = -1.42;
    pivot.add(flame);

    lanternGlows.push(flame);
    hangables.push({ pivot, phase, amplitude: 0.14, speed: 1.8 });
    return pivot;
  }

  _createHangingCage(hangables, phase) {
    const pivot = new THREE.Group();

    const chain = new THREE.Mesh(this.shared.chainGeo, this.shared.ironMat);
    chain.position.y = -0.65;
    chain.castShadow = true;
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
      bar.castShadow = true;
      pivot.add(bar);
    }

    hangables.push({ pivot, phase, amplitude: 0.11, speed: 1.35 });
    return pivot;
  }

  _createHangingBanner(hangables, phase) {
    const pivot = new THREE.Group();
    const banner = new THREE.Mesh(this.shared.bannerGeo, this.shared.bannerMat);
    banner.position.y = -0.85;
    banner.castShadow = true;
    pivot.add(banner);

    hangables.push({ pivot, phase, amplitude: 0.18, speed: 2.2 });
    return pivot;
  }

  _createDeadTreeWithRoots(scale, mirror, withHangingObj, hangables, phase) {
    const tree = new THREE.Group();

    const trunk = new THREE.Mesh(this.shared.trunkGeo, this.shared.barkMat);
    trunk.position.y = 2.5;
    trunk.rotation.z = 0.08 * mirror;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tree.add(trunk);

    const b1 = new THREE.Mesh(this.shared.branchGeo, this.shared.barkMat);
    b1.position.set(0.8 * mirror, 3.8, 0.15);
    b1.rotation.z = -0.85 * mirror;
    b1.castShadow = true;
    tree.add(b1);

    const b2 = new THREE.Mesh(this.shared.branchGeo, this.shared.barkMat);
    b2.position.set(-0.65 * mirror, 4.3, -0.2);
    b2.rotation.z = 0.72 * mirror;
    b2.rotation.x = 0.25;
    b2.castShadow = true;
    tree.add(b2);

    // Exposed sprawling surface roots
    for (let i = 0; i < 3; i++) {
      const root = new THREE.Mesh(this.shared.rootGeo, this.shared.barkMat);
      const angle = (i - 1) * 0.95 + (mirror > 0 ? 0 : Math.PI * 0.4);
      root.position.set(Math.cos(angle) * 0.85, 0.22, Math.sin(angle) * 0.85);
      root.rotation.z = 1.25;
      root.rotation.y = -angle;
      root.castShadow = true;
      root.receiveShadow = true;
      tree.add(root);
    }

    if (withHangingObj) {
      const cage = this._createHangingCage(hangables, phase);
      cage.position.set(1.4 * mirror, 4.35, 0.15);
      tree.add(cage);
    }

    tree.scale.setScalar(scale);
    return tree;
  }

  _addStonesAndDebris(group, variantSeed) {
    const spots = [
      { x: -4.9, z: -9.5, s: 0.9 },
      { x: 5.1, z: -5.2, s: 1.15 },
      { x: -5.5, z: 3.4, s: 1.25 },
      { x: 4.8, z: 8.6, s: 0.85 },
      { x: -6.4, z: -2.0, s: 1.4 },
      { x: 6.7, z: 1.8, s: 1.3 },
    ];

    spots.forEach((sp, idx) => {
      const rock = new THREE.Mesh(this.shared.rockGeo, this.shared.mossyStoneMat);
      rock.position.set(sp.x, 0.22 * sp.s, sp.z);
      rock.scale.set(sp.s * 1.1, sp.s * 0.72, sp.s);
      rock.rotation.set(idx * 0.6, variantSeed + idx * 1.1, idx * 0.4);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);

      if ((idx + variantSeed) % 2 === 0) {
        const block = new THREE.Mesh(
          this.shared.debrisBlockGeo,
          this.shared.templeStoneMat
        );
        block.position.set(sp.x + (sp.x > 0 ? -0.55 : 0.55), 0.18, sp.z + 1.1);
        block.rotation.set(0.12, idx * 0.8, -0.15);
        block.castShadow = true;
        block.receiveShadow = true;
        group.add(block);
      }
    });
  }

  _createSegmentInstance(type) {
    const group = new THREE.Group();
    const hangables = [];
    const lanternGlows = [];

    this._createBaseTrack(group);

    const pillarX = 5.35;

    if (type === 'ancient_archway') {
      // Grand ancient temple stone archway spanning high overhead (well above camera sightline)
      const leftPillar = this._createPillar(false, 0);
      leftPillar.position.set(-pillarX, 0, 0);
      group.add(leftPillar);

      const rightPillar = this._createPillar(false, 0);
      rightPillar.position.set(pillarX, 0, 0);
      group.add(rightPillar);

      const beam = new THREE.Mesh(
        this.shared.archBeamGeo,
        this.shared.templeStoneMat
      );
      beam.position.set(0, 6.45, 0);
      beam.castShadow = true;
      beam.receiveShadow = true;
      group.add(beam);

      const crest = new THREE.Mesh(
        this.shared.archCrestGeo,
        this.shared.mossyStoneMat
      );
      crest.position.set(0, 7.05, 0);
      crest.castShadow = true;
      group.add(crest);

      // Hanging lanterns & tattered banners from the temple arch
      const l1 = this._createHangingLantern(hangables, lanternGlows, 0.4);
      l1.position.set(-3.4, 6.0, 0);
      group.add(l1);

      const l2 = this._createHangingLantern(hangables, lanternGlows, 1.9);
      l2.position.set(3.4, 6.0, 0);
      group.add(l2);

      const banner = this._createHangingBanner(hangables, 0.9);
      banner.position.set(0, 6.05, 0);
      group.add(banner);

      // Flanking trees
      const t1 = this._createDeadTreeWithRoots(1.2, 1, false, hangables, 0);
      t1.position.set(-9.5, 0, -8);
      group.add(t1);

      const t2 = this._createDeadTreeWithRoots(1.3, -1, true, hangables, 2.2);
      t2.position.set(9.8, 0, 7.5);
      group.add(t2);

      this._addStonesAndDebris(group, 1);
    } else if (type === 'ruined_colonnade') {
      // Alternating intact and broken pillars with fallen column drums
      const zStops = [-9.0, 0, 9.0];
      zStops.forEach((z, idx) => {
        const leftBroken = idx !== 1;
        const rightBroken = idx === 1;

        const lp = this._createPillar(leftBroken, leftBroken ? 1 : 0);
        lp.position.set(-pillarX, 0, z);
        group.add(lp);

        const rp = this._createPillar(rightBroken, rightBroken ? -1 : 0);
        rp.position.set(pillarX, 0, z);
        group.add(rp);

        if (!leftBroken) {
          const lamp = this._createHangingLantern(hangables, lanternGlows, idx);
          lamp.position.set(-4.35, 5.6, z);
          group.add(lamp);
        }
      });

      const t1 = this._createDeadTreeWithRoots(1.25, -1, true, hangables, 1.4);
      t1.position.set(-10.5, 0, -3.5);
      group.add(t1);

      const t2 = this._createDeadTreeWithRoots(1.15, 1, false, hangables, 0);
      t2.position.set(10.0, 0, -6.5);
      group.add(t2);

      this._addStonesAndDebris(group, 2);
    } else if (type === 'overgrown_roots') {
      // Dense gnarled trees with creeping roots reaching toward the stone curbs
      const trees = [
        { x: -6.9, z: -8.5, s: 1.3, m: 1, cage: true },
        { x: 7.1, z: -3.5, s: 1.22, m: -1, cage: false },
        { x: -7.4, z: 4.5, s: 1.38, m: 1, cage: false },
        { x: 6.8, z: 9.0, s: 1.25, m: -1, cage: true },
        { x: -12.5, z: 0, s: 1.5, m: -1, cage: false },
        { x: 12.8, z: -9.5, s: 1.45, m: 1, cage: false },
      ];

      trees.forEach((tr, i) => {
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

      // Single broken column engulfed by roots
      const bp = this._createPillar(true, -1);
      bp.position.set(pillarX, 0, -7.5);
      group.add(bp);

      this._addStonesAndDebris(group, 3);
    } else {
      // 'shrine_debris': Ancient ruined temple walls & guardian shrines
      for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(
          this.shared.templeWallGeo,
          this.shared.templeStoneMat
        );
        wall.position.set(side * 6.8, 1.8, -5.0);
        wall.castShadow = true;
        wall.receiveShadow = true;
        group.add(wall);

        const shrine = new THREE.Mesh(
          this.shared.shrineBlockGeo,
          this.shared.templeStoneMat
        );
        shrine.position.set(side * 6.3, 1.4, 6.5);
        shrine.castShadow = true;
        shrine.receiveShadow = true;
        group.add(shrine);

        const roof = new THREE.Mesh(
          this.shared.shrineRoofGeo,
          this.shared.mossyStoneMat
        );
        roof.position.set(side * 6.3, 3.55, 6.5);
        roof.rotation.y = Math.PI * 0.25;
        roof.castShadow = true;
        group.add(roof);

        const lantern = this._createHangingLantern(
          hangables,
          lanternGlows,
          side > 0 ? 1.5 : 0.3
        );
        lantern.position.set(side * 5.05, 3.45, 6.5);
        group.add(lantern);
      }

      const bp = this._createPillar(true, 1);
      bp.position.set(-pillarX, 0, 1.0);
      group.add(bp);

      const t = this._createDeadTreeWithRoots(1.3, 1, false, hangables, 0);
      t.position.set(11.5, 0, -1.0);
      group.add(t);

      this._addStonesAndDebris(group, 4);
    }

    return {
      type,
      group,
      hangables,
      lanternGlows,
    };
  }

  _acquireSegment() {
    const type =
      SEGMENT_ARCHETYPES[this.spawnCounter % SEGMENT_ARCHETYPES.length];
    this.spawnCounter += 1;

    const pool = this.poolByType.get(type);
    if (pool.length > 0) {
      return pool.pop();
    }
    // Fallback expansion only if active count exceeds pre-warmed pool
    return this._createSegmentInstance(type);
  }

  _releaseSegment(segment) {
    this.scene.remove(segment.group);
    const pool = this.poolByType.get(segment.type);
    if (pool) {
      pool.push(segment);
    }
  }

  /**
   * Resets active track segments cleanly back to the starting layout.
   */
  reset() {
    while (this.activeSegments.length > 0) {
      const seg = this.activeSegments.pop();
      this._releaseSegment(seg);
    }

    this.spawnCounter = 0;
    for (let i = 0; i < CONFIG.SEGMENT_COUNT; i++) {
      const seg = this._acquireSegment();
      seg.group.position.set(0, 0, (1 - i) * CONFIG.SEGMENT_LENGTH);
      this.scene.add(seg.group);
      this.activeSegments.push(seg);
    }
  }

  /**
   * Scrolls active segments, recycles old segments safely through the object pool,
   * and animates hanging objects and lantern glow.
   * @param {number} dt
   * @param {number} speed
   * @param {boolean} isPlaying
   */
  update(dt, speed, isPlaying) {
    this.elapsed += dt;

    if (isPlaying && speed > 0) {
      let minZ = Infinity;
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

          const nextSeg = this._acquireSegment();
          nextSeg.group.position.set(0, 0, minZ - CONFIG.SEGMENT_LENGTH);
          this.scene.add(nextSeg.group);
          this.activeSegments.push(nextSeg);
          minZ = nextSeg.group.position.z;
        }
      }
    }

    // Animate hanging cages, lanterns, and banners
    for (const seg of this.activeSegments) {
      for (const h of seg.hangables) {
        h.pivot.rotation.z =
          Math.sin(this.elapsed * h.speed + h.phase) * h.amplitude;
        h.pivot.rotation.x =
          Math.cos(this.elapsed * (h.speed * 0.7) + h.phase) *
          (h.amplitude * 0.45);
      }
      for (let i = 0; i < seg.lanternGlows.length; i++) {
        const pulse = 1.0 + Math.sin(this.elapsed * 6.5 + i * 1.7) * 0.14;
        seg.lanternGlows[i].scale.setScalar(pulse);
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
