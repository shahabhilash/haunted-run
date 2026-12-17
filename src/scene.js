import * as THREE from 'three';
import { CONFIG } from './config.js';

/**
 * Generates an original procedural cobblestone and three-lane path texture
 * completely in memory using an offscreen HTML5 Canvas.
 */
function createRoadTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Base damp earth / slate stone
  ctx.fillStyle = '#1b1e26';
  ctx.fillRect(0, 0, size, size);

  // Subtle deterministic noise for worn stone texture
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
    const shade = Math.floor(22 + rand() * 24);
    ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 7})`;
    ctx.fillRect(x, y, w, h);
  }

  // Cobblestone tile grid across road width
  const rows = 16;
  const cols = 12;
  const cellW = size / cols;
  const cellH = size / rows;

  ctx.strokeStyle = 'rgba(8, 10, 15, 0.65)';
  ctx.lineWidth = 2;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cellW + offset;
      const y = r * cellH;
      const tone = Math.floor(30 + rand() * 16);
      ctx.fillStyle = `rgba(${tone}, ${tone + 3}, ${tone + 9}, 0.45)`;
      ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);
      ctx.strokeRect(x + 1, y + 1, cellW - 2, cellH - 2);
    }
  }

  // Three running lane worn tracks (left, center, right)
  const laneCenters = [0.202, 0.5, 0.798];
  for (const cxRatio of laneCenters) {
    const cx = cxRatio * size;
    const grad = ctx.createLinearGradient(cx - 48, 0, cx + 48, 0);
    grad.addColorStop(0, 'rgba(10, 12, 18, 0)');
    grad.addColorStop(0.5, 'rgba(54, 62, 78, 0.28)');
    grad.addColorStop(1, 'rgba(10, 12, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 48, 0, 96, size);
  }

  // Subtle carved divider grooves between the 3 lanes
  const dividers = [0.351, 0.649];
  for (const dxRatio of dividers) {
    const dx = dxRatio * size;
    ctx.fillStyle = 'rgba(8, 10, 15, 0.85)';
    ctx.fillRect(dx - 4, 0, 8, size);
    ctx.fillStyle = 'rgba(72, 86, 118, 0.35)';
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
 * Generates an eerie procedural soil/moss texture for the flanking graveyard ground.
 */
function createOuterGroundTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0e1118';
  ctx.fillRect(0, 0, size, size);

  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 1500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 2 + rand() * 8;
    const g = Math.floor(14 + rand() * 14);
    ctx.fillStyle = `rgba(${g}, ${g + 4}, ${g + 8}, 0.55)`;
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

export class HauntedScene {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(CONFIG.COLORS.SKY_BG);
    this.scene.fog = new THREE.FogExp2(
      CONFIG.COLORS.FOG,
      CONFIG.COLORS.FOG_DENSITY
    );

    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(
      CONFIG.CAMERA.FOV,
      width / height,
      CONFIG.CAMERA.NEAR,
      CONFIG.CAMERA.FAR
    );
    this.camera.position.set(
      CONFIG.CAMERA.MENU_POS.x,
      CONFIG.CAMERA.MENU_POS.y,
      CONFIG.CAMERA.MENU_POS.z
    );
    this.cameraTarget = new THREE.Vector3(
      CONFIG.CAMERA.MENU_LOOK_AT.x,
      CONFIG.CAMERA.MENU_LOOK_AT.y,
      CONFIG.CAMERA.MENU_LOOK_AT.z
    );
    this._desiredCamPos = new THREE.Vector3();
    this._desiredLookAt = new THREE.Vector3();
    this.camera.lookAt(this.cameraTarget);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.segments = [];
    this.lanternGlows = [];
    this.disposables = [];
    this.elapsed = 0;

    this._setupLighting();
    this._setupSkyBackdrop();
    this._setupSharedAssets();
    this._buildTrackSegments();
    this._setupDustParticles();
  }

  _track(resource) {
    this.disposables.push(resource);
    return resource;
  }

  _setupLighting() {
    const hemiLight = new THREE.HemisphereLight(
      CONFIG.COLORS.HEMI_SKY,
      CONFIG.COLORS.HEMI_GROUND,
      0.85
    );
    this.scene.add(hemiLight);

    this.moonLight = new THREE.DirectionalLight(CONFIG.COLORS.MOONLIGHT, 1.45);
    this.moonLight.position.set(-14, 24, 10);
    this.moonLight.castShadow = true;
    this.moonLight.shadow.mapSize.set(1024, 1024);
    this.moonLight.shadow.camera.near = 2;
    this.moonLight.shadow.camera.far = 70;
    const d = 22;
    this.moonLight.shadow.camera.left = -d;
    this.moonLight.shadow.camera.right = d;
    this.moonLight.shadow.camera.top = d;
    this.moonLight.shadow.camera.bottom = -d;
    this.moonLight.shadow.bias = -0.0006;
    this.scene.add(this.moonLight);

    const rimLight = new THREE.DirectionalLight(CONFIG.COLORS.RIM_LIGHT, 0.45);
    rimLight.position.set(10, 8, -24);
    this.scene.add(rimLight);
  }

  _setupSkyBackdrop() {
    // Full moon glowing through the night sky
    const moonGroup = new THREE.Group();
    moonGroup.position.set(-18, 28, -95);

    const moonGeo = this._track(new THREE.SphereGeometry(5.5, 24, 24));
    const moonMat = this._track(
      new THREE.MeshBasicMaterial({
        color: CONFIG.COLORS.MOON_DISC,
        fog: false,
      })
    );
    const moonMesh = new THREE.Mesh(moonGeo, moonMat);
    moonGroup.add(moonMesh);

    const haloGeo = this._track(new THREE.RingGeometry(5.6, 10.5, 32));
    const haloMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x6f8cc4,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        fog: false,
      })
    );
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    moonGroup.add(haloMesh);

    this.scene.add(moonGroup);

    // Subtle procedural starfield
    const starCount = 180;
    const starPositions = new Float32Array(starCount * 3);
    let seed = 9001;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (rand() - 0.5) * 180;
      starPositions[i * 3 + 1] = 14 + rand() * 55;
      starPositions[i * 3 + 2] = -70 - rand() * 60;
    }

    const starGeo = this._track(new THREE.BufferGeometry());
    starGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(starPositions, 3)
    );
    const starMat = this._track(
      new THREE.PointsMaterial({
        color: 0xc9d7f5,
        size: 0.35,
        transparent: true,
        opacity: 0.65,
        fog: false,
      })
    );
    const stars = new THREE.Points(starGeo, starMat);
    this.scene.add(stars);
  }

  _setupSharedAssets() {
    const roadTexture = this._track(createRoadTexture());
    const outerTexture = this._track(createOuterGroundTexture());

    this.shared = {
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
        new THREE.PlaneGeometry(76, CONFIG.SEGMENT_LENGTH)
      ),
      outerGroundMat: this._track(
        new THREE.MeshStandardMaterial({
          map: outerTexture,
          roughness: 0.96,
          metalness: 0.02,
        })
      ),
      curbGeo: this._track(
        new THREE.BoxGeometry(0.42, 0.24, CONFIG.SEGMENT_LENGTH)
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
      pillarGeo: this._track(new THREE.BoxGeometry(0.55, 2.2, 0.55)),
      pillarCapGeo: this._track(new THREE.ConeGeometry(0.48, 0.55, 4)),
      pillarMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x262933,
          roughness: 0.92,
        })
      ),
      ironPostGeo: this._track(new THREE.CylinderGeometry(0.07, 0.09, 3.2, 6)),
      ironArmGeo: this._track(new THREE.BoxGeometry(0.7, 0.08, 0.08)),
      ironMat: this._track(
        new THREE.MeshStandardMaterial({
          color: CONFIG.COLORS.IRON,
          roughness: 0.65,
          metalness: 0.45,
        })
      ),
      lanternEmissiveGeo: this._track(new THREE.OctahedronGeometry(0.18, 0)),
      lanternEmissiveMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xffb35c,
          emissive: 0xff7b1c,
          emissiveIntensity: 2.2,
          roughness: 0.3,
        })
      ),
      trunkGeo: this._track(new THREE.CylinderGeometry(0.18, 0.42, 4.6, 7)),
      branchGeo: this._track(new THREE.CylinderGeometry(0.06, 0.14, 2.2, 5)),
      barkMat: this._track(
        new THREE.MeshStandardMaterial({
          color: CONFIG.COLORS.BARK,
          roughness: 0.95,
        })
      ),
      tombGeo: this._track(new THREE.BoxGeometry(0.72, 1.25, 0.24)),
      tombMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x2d313d,
          roughness: 0.9,
        })
      ),
    };
  }

  _createDeadTree(scale = 1, mirror = 1) {
    const tree = new THREE.Group();

    const trunk = new THREE.Mesh(this.shared.trunkGeo, this.shared.barkMat);
    trunk.position.y = 2.2;
    trunk.rotation.z = 0.08 * mirror;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tree.add(trunk);

    const b1 = new THREE.Mesh(this.shared.branchGeo, this.shared.barkMat);
    b1.position.set(0.65 * mirror, 3.3, 0.15);
    b1.rotation.z = -0.78 * mirror;
    b1.castShadow = true;
    tree.add(b1);

    const b2 = new THREE.Mesh(this.shared.branchGeo, this.shared.barkMat);
    b2.position.set(-0.55 * mirror, 3.85, -0.2);
    b2.rotation.z = 0.7 * mirror;
    b2.rotation.x = 0.25;
    b2.castShadow = true;
    tree.add(b2);

    const b3 = new THREE.Mesh(this.shared.branchGeo, this.shared.barkMat);
    b3.position.set(0.25 * mirror, 4.35, -0.35);
    b3.rotation.z = -0.4 * mirror;
    b3.rotation.x = -0.45;
    b3.scale.setScalar(0.75);
    tree.add(b3);

    tree.scale.setScalar(scale);
    return tree;
  }

  _createStonePillarWithLamp(side, hasLamp) {
    const group = new THREE.Group();

    const pillar = new THREE.Mesh(
      this.shared.pillarGeo,
      this.shared.pillarMat
    );
    pillar.position.y = 1.1;
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);

    const cap = new THREE.Mesh(
      this.shared.pillarCapGeo,
      this.shared.pillarMat
    );
    cap.position.y = 2.45;
    cap.rotation.y = Math.PI * 0.25;
    cap.castShadow = true;
    group.add(cap);

    if (hasLamp) {
      const post = new THREE.Mesh(
        this.shared.ironPostGeo,
        this.shared.ironMat
      );
      post.position.set(-side * 0.15, 2.9, 0);
      post.castShadow = true;
      group.add(post);

      const arm = new THREE.Mesh(this.shared.ironArmGeo, this.shared.ironMat);
      arm.position.set(-side * 0.45, 4.4, 0);
      group.add(arm);

      const flame = new THREE.Mesh(
        this.shared.lanternEmissiveGeo,
        this.shared.lanternEmissiveMat
      );
      flame.position.set(-side * 0.72, 4.15, 0);
      group.add(flame);
      this.lanternGlows.push(flame);
    }

    return group;
  }

  _createSegment(index) {
    const segment = new THREE.Group();

    // Outer flanking ground
    const outerGround = new THREE.Mesh(
      this.shared.outerGroundGeo,
      this.shared.outerGroundMat
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.02;
    outerGround.receiveShadow = true;
    segment.add(outerGround);

    // Three-lane stone road
    const road = new THREE.Mesh(this.shared.roadGeo, this.shared.roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0;
    road.receiveShadow = true;
    segment.add(road);

    // Subtle 3D lane divider strips between left/center and center/right
    const dividerOffsets = [-CONFIG.LANE_WIDTH * 0.5, CONFIG.LANE_WIDTH * 0.5];
    for (const x of dividerOffsets) {
      const strip = new THREE.Mesh(
        this.shared.laneStripGeo,
        this.shared.laneStripMat
      );
      strip.position.set(x, 0.01, 0);
      strip.receiveShadow = true;
      segment.add(strip);
    }

    // Left and right stone road curbs
    const curbX = CONFIG.ROAD_WIDTH * 0.5 - 0.1;
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(this.shared.curbGeo, this.shared.curbMat);
      curb.position.set(side * curbX, 0.1, 0);
      curb.castShadow = true;
      curb.receiveShadow = true;
      segment.add(curb);
    }

    // Stone pillars & eerie streetlamps along the road borders
    const pillarZPositions = [-CONFIG.SEGMENT_LENGTH * 0.25, CONFIG.SEGMENT_LENGTH * 0.25];
    pillarZPositions.forEach((zPos, pIdx) => {
      for (const side of [-1, 1]) {
        const showLamp = (index + pIdx + (side > 0 ? 1 : 0)) % 2 === 0;
        const pillar = this._createStonePillarWithLamp(side, showLamp);
        pillar.position.set(side * (curbX + 0.55), 0, zPos);
        segment.add(pillar);
      }
    });

    // Twisted dead trees & crooked gravestones outside the path
    const treePlacements = [
      { x: -7.5, z: -8, scale: 1.15, mirror: 1 },
      { x: 8.2, z: -4, scale: 1.0, mirror: -1 },
      { x: -10.5, z: 5, scale: 1.35, mirror: -1 },
      { x: 9.8, z: 9, scale: 1.22, mirror: 1 },
      { x: -14.5, z: -1, scale: 1.5, mirror: 1 },
      { x: 15.0, z: -10, scale: 1.4, mirror: -1 },
    ];

    for (const tp of treePlacements) {
      const tree = this._createDeadTree(tp.scale, tp.mirror);
      tree.position.set(tp.x, 0, tp.z);
      tree.rotation.y = (index * 1.1 + tp.x) * 0.35;
      segment.add(tree);
    }

    const tombPlacements = [
      { x: -6.1, z: -1.5, tilt: 0.08 },
      { x: 6.4, z: 3.2, tilt: -0.1 },
      { x: -7.2, z: 9.5, tilt: -0.05 },
      { x: 6.9, z: -9.8, tilt: 0.07 },
    ];

    for (const tb of tombPlacements) {
      const tomb = new THREE.Mesh(this.shared.tombGeo, this.shared.tombMat);
      tomb.position.set(tb.x, 0.58, tb.z);
      tomb.rotation.z = tb.tilt;
      tomb.rotation.y = (tb.x > 0 ? -0.18 : 0.18) + (index % 2) * 0.08;
      tomb.castShadow = true;
      tomb.receiveShadow = true;
      segment.add(tomb);
    }

    return segment;
  }

  _buildTrackSegments() {
    for (let i = 0; i < CONFIG.SEGMENT_COUNT; i++) {
      const segment = this._createSegment(i);
      // Place one segment behind camera (z = +28) and the rest extending forward (-Z)
      segment.position.z = (1 - i) * CONFIG.SEGMENT_LENGTH;
      this.scene.add(segment);
      this.segments.push(segment);
    }
  }

  _setupDustParticles() {
    const count = 160;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 22;
      positions[i * 3 + 1] = 0.4 + Math.random() * 5.2;
      positions[i * 3 + 2] = 6 - Math.random() * 64;
    }

    const geo = this._track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = this._track(
      new THREE.PointsMaterial({
        color: 0x99b3e6,
        size: 0.08,
        transparent: true,
        opacity: 0.45,
      })
    );
    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
  }

  /**
   * Updates scrolling environment, atmospheric particles, and camera framing.
   * @param {number} dt
   * @param {number} speed
   * @param {boolean} isPlaying
   * @param {THREE.Vector3} playerPosition
   */
  update(dt, speed, isPlaying, playerPosition) {
    this.elapsed += dt;

    // Scroll track segments seamlessly when running
    if (isPlaying && speed > 0) {
      let minZ = Infinity;
      for (const seg of this.segments) {
        seg.position.z += speed * dt;
        if (seg.position.z < minZ) {
          minZ = seg.position.z;
        }
      }
      const recycleThreshold = CONFIG.SEGMENT_LENGTH * 1.35;
      for (const seg of this.segments) {
        if (seg.position.z > recycleThreshold) {
          seg.position.z = minZ - CONFIG.SEGMENT_LENGTH;
          minZ = seg.position.z;
        }
      }
    }

    // Subtle lamp flicker
    for (let i = 0; i < this.lanternGlows.length; i++) {
      const pulse =
        1.0 + Math.sin(this.elapsed * 6.5 + i * 1.7) * 0.14;
      this.lanternGlows[i].scale.setScalar(pulse);
    }

    // Drift dust motes through moonlight
    const posAttr = this.dustPoints.geometry.getAttribute('position');
    const arr = posAttr.array;
    const moteScroll = isPlaying ? speed * 0.65 : 0.4;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] += Math.sin(this.elapsed + i) * 0.12 * dt;
      arr[i + 1] += Math.cos(this.elapsed * 0.8 + i) * 0.08 * dt;
      arr[i + 2] += moteScroll * dt;
      if (arr[i + 2] > 8) {
        arr[i + 2] = -58;
        arr[i] = (Math.random() - 0.5) * 22;
      }
    }
    posAttr.needsUpdate = true;

    // Smooth third-person follow camera (tracks horizontal & vertical player movement)
    if (isPlaying) {
      this._desiredCamPos.set(
        playerPosition.x * 0.65 + CONFIG.CAMERA.PLAY_POS.x,
        playerPosition.y * 0.55 + CONFIG.CAMERA.PLAY_POS.y,
        CONFIG.CAMERA.PLAY_POS.z
      );
      this._desiredLookAt.set(
        playerPosition.x * 0.45 + CONFIG.CAMERA.PLAY_LOOK_AT.x,
        playerPosition.y * 0.45 + CONFIG.CAMERA.PLAY_LOOK_AT.y,
        CONFIG.CAMERA.PLAY_LOOK_AT.z
      );
    } else {
      this._desiredCamPos.set(
        CONFIG.CAMERA.MENU_POS.x,
        CONFIG.CAMERA.MENU_POS.y,
        CONFIG.CAMERA.MENU_POS.z
      );
      this._desiredLookAt.set(
        CONFIG.CAMERA.MENU_LOOK_AT.x,
        CONFIG.CAMERA.MENU_LOOK_AT.y,
        CONFIG.CAMERA.MENU_LOOK_AT.z
      );
    }

    const followRate = isPlaying ? 8.5 : CONFIG.CAMERA.TRANSITION_SPEED;
    const alpha = 1 - Math.exp(-followRate * dt);
    this.camera.position.lerp(this._desiredCamPos, alpha);
    this.cameraTarget.lerp(this._desiredLookAt, alpha);
    this.camera.lookAt(this.cameraTarget);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  resize(width, height) {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
  }

  dispose() {
    for (const item of this.disposables) {
      if (item && typeof item.dispose === 'function') {
        item.dispose();
      }
    }
    this.renderer.dispose();
  }
}
