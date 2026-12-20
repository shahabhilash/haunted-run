import * as THREE from 'three';
import { CONFIG } from './config.js';

export const ENEMY_TYPES = [
  'crawler',
  'phantom',
  'brute',
  'screamer',
  'shadow_twins',
];

/**
 * Modular enemy registry: add new ghost archetypes here without touching core loop.
 */
export const ENEMY_ROSTER = {
  crawler: {
    id: 'crawler',
    name: 'The Crawler',
    unlockDistance: 40,
    biomes: null, // Appears across all biomes, favors dark/forest/cave
    preferredBiomes: ['cursed_temple', 'haunted_forest', 'forbidden_cave'],
    warningLabel: 'The Crawler Ahead — Jump or Dodge!',
    severity: 0.58,
    maxHp: 1,
  },
  phantom: {
    id: 'phantom',
    name: 'The Phantom',
    unlockDistance: 115,
    biomes: null,
    preferredBiomes: ['haunted_forest', 'dead_village', 'haunted_palace'],
    warningLabel: 'The Phantom Shifting Lanes — Watch Its Path!',
    severity: 0.58,
    maxHp: 2,
  },
  screamer: {
    id: 'screamer',
    name: 'The Screamer',
    unlockDistance: 185,
    biomes: null,
    preferredBiomes: ['dead_village', 'haunted_forest', 'haunted_palace'],
    warningLabel: 'Banshee Presence Nearby!',
    severity: 0.14, // Visual/audio scare & minor Hunter rattle, never blocks lanes
    maxHp: 1,
  },
  brute: {
    id: 'brute',
    name: 'The Brute',
    unlockDistance: 255,
    biomes: ['cursed_temple', 'forbidden_cave', 'haunted_palace'],
    preferredBiomes: ['cursed_temple', 'forbidden_cave', 'haunted_palace'],
    warningLabel: 'The Brute Blocking Road — Switch Lanes!',
    severity: 0.75,
    maxHp: 3,
  },
  shadow_twins: {
    id: 'shadow_twins',
    name: 'The Shadow Twins',
    unlockDistance: 330,
    biomes: ['haunted_palace', 'cursed_temple', 'dead_village'],
    preferredBiomes: ['haunted_palace', 'cursed_temple', 'dead_village'],
    warningLabel: 'Shadow Twins Ahead — Take the Lit Lane!',
    severity: 0.65,
    maxHp: 2,
  },
};

function createShadowMistTexture() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    8,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, 'rgba(20, 18, 17, 0.72)');
  grad.addColorStop(0.55, 'rgba(42, 38, 34, 0.32)');
  grad.addColorStop(1, 'rgba(10, 10, 12, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createCreatureSkinTexture(baseHex = '#a69c8e') {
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
  for (let i = 0; i < 340; i++) {
    ctx.fillStyle =
      Math.random() > 0.45 ? 'rgba(40, 30, 26, 0.16)' : 'rgba(195, 186, 174, 0.16)';
    ctx.fillRect(
      Math.random() * size,
      Math.random() * size,
      2 + Math.random() * 5,
      2 + Math.random() * 5
    );
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Modular Supernatural Enemy Manager.
 * Complements The Hunter (Ghost) with pooled, environment-aware enemies.
 */
export class EnemyManager {
  /**
   * @param {THREE.Scene} scene
   * @param {{
   *   onEnemyWarning?: (id: string, label: string) => void,
   *   onEnemyAction?: (id: string) => void,
   *   onEnemyHit?: (severity: number, id: string) => void,
   *   onEnemyDodge?: (id: string) => void,
   *   onScreamerScare?: (intensity: number) => void
   * }} [callbacks]
   */
  constructor(scene, callbacks = {}) {
    this.scene = scene;
    this.onEnemyWarning = callbacks.onEnemyWarning || (() => {});
    this.onEnemyAction = callbacks.onEnemyAction || (() => {});
    this.onEnemyHit = callbacks.onEnemyHit || (() => {});
    this.onEnemyDodge = callbacks.onEnemyDodge || (() => {});
    this.onScreamerScare = callbacks.onScreamerScare || (() => {});

    this.disposables = [];
    this.activeEnemies = [];
    this.poolByType = new Map();
    for (const id of ENEMY_TYPES) {
      this.poolByType.set(id, []);
    }

    this.elapsed = 0;
    this.distanceSinceSpawn = 0;
    this.nextSpawnDistance = 38;
    this.scareIntensity = 0;
    this.shakeIntensity = 0;

    this._tempBox = new THREE.Box3();
    this._tempMin = new THREE.Vector3();
    this._tempMax = new THREE.Vector3();

    this._initSharedAssets();
    this._warmUpPool();
  }

  _track(resource) {
    if (resource) this.disposables.push(resource);
    return resource;
  }

  _initSharedAssets() {
    const mistTex = this._track(createShadowMistTexture());
    const skinTex = this._track(createCreatureSkinTexture('#a89d8e'));
    const bruteSkinTex = this._track(createCreatureSkinTexture('#786f66'));

    this.shared = {
      auraMat: this._track(
        new THREE.MeshBasicMaterial({
          map: mistTex,
          color: 0x2a2622,
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      ),
      warningRingGeo: this._track(new THREE.RingGeometry(0.62, 0.92, 16)),
      warningPadMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x9c1e26,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
        })
      ),
      safeStripGeo: this._track(new THREE.PlaneGeometry(1.15, 4.6)),
      safeStripMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xc2ab7e,
          transparent: true,
          opacity: 0.52,
          side: THREE.DoubleSide,
        })
      ),
      auraPlaneGeo: this._track(new THREE.PlaneGeometry(1.85, 2.1)),

      // Shared dark hollow socket & subtle dead pupil materials (no bright neon orbs)
      socketMat: this._track(new THREE.MeshBasicMaterial({ color: 0x050405 })),
      deadEyeMat: this._track(new THREE.MeshBasicMaterial({ color: 0xc4bca8 })),
      bruteEyeMat: this._track(new THREE.MeshBasicMaterial({ color: 0xb08b72 })),
      socketGeo: this._track(new THREE.SphereGeometry(0.038, 7, 7)),
      eyeGeo: this._track(new THREE.SphereGeometry(0.016, 6, 6)),
      ragMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x231f1c,
          roughness: 0.95,
          side: THREE.DoubleSide,
        })
      ),

      // Crawler: emaciated pale crawling figure in filthy rags
      crawlerBodyMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x9e9283,
          map: skinTex,
          roughness: 0.88,
        })
      ),
      crawlerBodyGeo: this._track(new THREE.CylinderGeometry(0.18, 0.14, 1.05, 8)),
      crawlerHeadGeo: this._track(new THREE.SphereGeometry(0.17, 10, 8)),
      crawlerLimbGeo: this._track(new THREE.CylinderGeometry(0.045, 0.032, 0.62, 6)),
      spineGeo: this._track(new THREE.BoxGeometry(0.09, 0.14, 0.14)),

      // Phantom: pale shrouded burial apparition (no cyan/purple glow)
      phantomMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x9c968d,
          map: skinTex,
          roughness: 0.92,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
        })
      ),
      phantomBodyGeo: this._track(new THREE.CylinderGeometry(0.2, 0.38, 1.68, 8)),
      phantomHeadGeo: this._track(new THREE.SphereGeometry(0.165, 10, 9)),

      // Brute: hulking battered pale-grey humanoid giant with stained rags (no cartoon horns)
      bruteBodyMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x7a7066,
          map: bruteSkinTex,
          roughness: 0.88,
        })
      ),
      bruteTorsoGeo: this._track(new THREE.CylinderGeometry(0.56, 0.38, 1.38, 8)),
      bruteLegGeo: this._track(new THREE.CylinderGeometry(0.17, 0.13, 0.98, 7)),
      bruteArmGeo: this._track(new THREE.CylinderGeometry(0.14, 0.11, 1.18, 7)),
      bruteHeadGeo: this._track(new THREE.SphereGeometry(0.25, 10, 9)),
      bruteShoulderGeo: this._track(new THREE.BoxGeometry(1.18, 0.34, 0.56)),

      // Screamer: hollow pale corpse figure in tattered dark shroud
      screamerMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xafa496,
          map: skinTex,
          roughness: 0.86,
        })
      ),
      screamerJawGeo: this._track(new THREE.BoxGeometry(0.11, 0.12, 0.12)),

      // Shadow Twins: dark hunched twin stalkers with pale scarred faces
      twinsMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x1b191b,
          roughness: 0.94,
          transparent: true,
          opacity: 0.95,
        })
      ),
      twinsFaceMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xa4998a,
          map: skinTex,
          roughness: 0.88,
        })
      ),
      twinsTetherMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x151416,
          transparent: true,
          opacity: 0.55,
        })
      ),
      twinsTetherGeo: this._track(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 5)),

      // Restrained boss health indicator (Brute)
      hpBarBgGeo: this._track(new THREE.PlaneGeometry(0.96, 0.085)),
      hpBarFillGeo: this._track(new THREE.PlaneGeometry(0.9, 0.048)),
      hpBarBgMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x110b0c,
          side: THREE.DoubleSide,
        })
      ),
      hpBarFillMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xb0232e,
          side: THREE.DoubleSide,
        })
      ),
    };
  }

  _warmUpPool() {
    for (const id of ENEMY_TYPES) {
      this.poolByType.get(id).push(this._createEnemyInstance(id));
    }
  }

  _createEnemyInstance(id) {
    const group = new THREE.Group();
    const parts = {};
    const boxes = [];

    if (id === 'crawler') {
      const warn = new THREE.Mesh(
        this.shared.warningRingGeo,
        this.shared.warningPadMat
      );
      warn.rotation.x = -Math.PI / 2;
      warn.position.set(0, 0.03, 0.4);
      group.add(warn);

      const rig = new THREE.Group();
      const body = new THREE.Mesh(this.shared.crawlerBodyGeo, this.shared.crawlerBodyMat);
      body.rotation.x = Math.PI / 2;
      body.position.set(0, 0.42, 0);
      body.castShadow = true;
      rig.add(body);

      // Torn mud-stained cloth draped over spine + sharp protruding vertebrae
      for (let i = -1; i <= 1; i++) {
        const sp = new THREE.Mesh(this.shared.spineGeo, this.shared.ragMat);
        sp.position.set(0, 0.58, i * 0.3);
        rig.add(sp);
      }

      const head = new THREE.Mesh(this.shared.crawlerHeadGeo, this.shared.crawlerBodyMat);
      head.scale.set(0.88, 1.05, 0.96);
      head.position.set(0, 0.44, 0.62);
      rig.add(head);

      // Dark sunken sockets & pale pinprick pupils + crooked mouth cavity
      for (const s of [-1, 1]) {
        const sock = new THREE.Mesh(this.shared.socketGeo, this.shared.socketMat);
        sock.position.set(s * 0.062, 0.47, 0.76);
        const eye = new THREE.Mesh(this.shared.eyeGeo, this.shared.deadEyeMat);
        eye.position.set(s * 0.062, 0.47, 0.785);
        rig.add(sock, eye);
      }
      const mouth = new THREE.Mesh(this.shared.screamerJawGeo, this.shared.socketMat);
      mouth.scale.set(0.7, 0.45, 0.4);
      mouth.position.set(0, 0.38, 0.76);
      rig.add(mouth);

      const limbs = [];
      for (const side of [-1, 1]) {
        for (const zOff of [-0.36, 0.32]) {
          const limb = new THREE.Mesh(
            this.shared.crawlerLimbGeo,
            this.shared.crawlerBodyMat
          );
          limb.position.set(side * 0.38, 0.28, zOff);
          limb.rotation.z = side * 0.42;
          rig.add(limb);
          limbs.push({ mesh: limb, side, zOff });
        }
      }

      group.add(rig);
      parts.rig = rig;
      parts.limbs = limbs;
      parts.warn = warn;
      boxes.push({ x: 0, halfW: 0.68, minY: 0, maxY: 0.84, halfD: 0.7, followMesh: rig });
    } else if (id === 'phantom') {
      const warn = new THREE.Mesh(
        this.shared.warningRingGeo,
        this.shared.warningPadMat
      );
      warn.rotation.x = -Math.PI / 2;
      warn.position.set(0, 0.03, 0);
      group.add(warn);

      const rig = new THREE.Group();
      const body = new THREE.Mesh(this.shared.phantomBodyGeo, this.shared.ragMat);
      body.position.y = 1.05;
      body.castShadow = true;
      rig.add(body);

      // Torn pale shroud cape over hunched shoulders
      const shawl = new THREE.Mesh(this.shared.bruteShoulderGeo, this.shared.phantomMat);
      shawl.scale.set(0.55, 0.75, 0.65);
      shawl.position.set(0, 1.78, 0);
      rig.add(shawl);

      const head = new THREE.Mesh(this.shared.phantomHeadGeo, this.shared.phantomMat);
      head.scale.set(0.86, 1.15, 0.94);
      head.position.set(0, 2.06, -0.02);
      rig.add(head);

      for (const s of [-1, 1]) {
        const sock = new THREE.Mesh(this.shared.socketGeo, this.shared.socketMat);
        sock.position.set(s * 0.058, 2.08, 0.12);
        const eye = new THREE.Mesh(this.shared.eyeGeo, this.shared.deadEyeMat);
        eye.position.set(s * 0.058, 2.08, 0.142);
        rig.add(sock, eye);
      }

      const aura = new THREE.Mesh(this.shared.auraPlaneGeo, this.shared.auraMat);
      aura.position.y = 1.15;
      rig.add(aura);

      group.add(rig);
      parts.rig = rig;
      parts.warn = warn;
      parts.startX = 0;
      parts.endX = 0;
      boxes.push({ x: 0, halfW: 0.68, minY: 0.15, maxY: 2.35, halfD: 0.55, followMesh: rig });
    } else if (id === 'brute') {
      const warn = new THREE.Mesh(
        this.shared.warningRingGeo,
        this.shared.warningPadMat
      );
      warn.rotation.x = -Math.PI / 2;
      warn.scale.setScalar(1.35);
      warn.position.set(0, 0.03, 0);
      group.add(warn);

      const rig = new THREE.Group();
      const torso = new THREE.Mesh(this.shared.bruteTorsoGeo, this.shared.bruteBodyMat);
      torso.position.y = 1.72;
      torso.scale.set(1.08, 1, 0.72);
      torso.castShadow = true;
      rig.add(torso);

      // Torn butcher apron / ragged waist wrap
      const apron = new THREE.Mesh(this.shared.bruteShoulderGeo, this.shared.ragMat);
      apron.scale.set(0.85, 2.2, 0.9);
      apron.position.set(0, 1.32, 0.06);
      rig.add(apron);

      const head = new THREE.Mesh(this.shared.bruteHeadGeo, this.shared.bruteBodyMat);
      head.scale.set(0.92, 1.12, 0.96);
      head.position.set(0, 2.6, 0.08);
      rig.add(head);

      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(this.shared.bruteLegGeo, this.shared.ragMat);
        leg.position.set(side * 0.34, 0.5, 0);
        rig.add(leg);

        const sock = new THREE.Mesh(this.shared.socketGeo, this.shared.socketMat);
        sock.scale.setScalar(1.25);
        sock.position.set(side * 0.09, 2.64, 0.28);
        rig.add(sock);

        const eye = new THREE.Mesh(this.shared.eyeGeo, this.shared.bruteEyeMat);
        eye.position.set(side * 0.09, 2.64, 0.31);
        rig.add(eye);
      }

      const armL = new THREE.Mesh(this.shared.bruteArmGeo, this.shared.bruteBodyMat);
      armL.position.set(-0.78, 1.62, 0.1);
      armL.castShadow = true;
      const armR = new THREE.Mesh(this.shared.bruteArmGeo, this.shared.bruteBodyMat);
      armR.position.set(0.78, 1.62, 0.1);
      armR.castShadow = true;
      rig.add(armL, armR);

      group.add(rig);

      const hpBarGroup = new THREE.Group();
      hpBarGroup.position.set(0, 3.35, 0);
      const hpBg = new THREE.Mesh(
        this.shared.hpBarBgGeo,
        this.shared.hpBarBgMat
      );
      const hpFill = new THREE.Mesh(
        this.shared.hpBarFillGeo,
        this.shared.hpBarFillMat
      );
      hpFill.position.z = 0.01;
      hpBarGroup.add(hpBg, hpFill);
      group.add(hpBarGroup);

      parts.rig = rig;
      parts.armL = armL;
      parts.armR = armR;
      parts.slamDone = false;
      parts.hpBarGroup = hpBarGroup;
      parts.hpFill = hpFill;
      boxes.push({ x: 0, halfW: 0.85, minY: 0, maxY: 2.9, halfD: 0.65 });
    } else if (id === 'screamer') {
      const rig = new THREE.Group();
      const body = new THREE.Mesh(this.shared.phantomBodyGeo, this.shared.ragMat);
      body.position.y = 1.05;
      rig.add(body);

      const head = new THREE.Mesh(this.shared.phantomHeadGeo, this.shared.screamerMat);
      head.scale.set(0.86, 1.15, 0.94);
      head.position.y = 2.06;
      rig.add(head);

      const jaw = new THREE.Mesh(this.shared.screamerJawGeo, this.shared.screamerMat);
      jaw.position.set(0.01, 1.9, 0.12);
      jaw.rotation.z = -0.1;
      rig.add(jaw);

      for (const side of [-1, 1]) {
        const sock = new THREE.Mesh(this.shared.socketGeo, this.shared.socketMat);
        sock.position.set(side * 0.058, 2.09, 0.12);
        const eye = new THREE.Mesh(this.shared.eyeGeo, this.shared.deadEyeMat);
        eye.position.set(side * 0.058, 2.09, 0.142);
        rig.add(sock, eye);
      }

      group.add(rig);
      parts.rig = rig;
      parts.jaw = jaw;
      parts.screamTriggered = false;
      boxes.push({ x: 0, halfW: 0.72, minY: 0.2, maxY: 2.35, halfD: 0.65, shootOnly: true });
    } else if (id === 'shadow_twins') {
      const safeStrip = new THREE.Mesh(
        this.shared.safeStripGeo,
        this.shared.safeStripMat
      );
      safeStrip.rotation.x = -Math.PI / 2;
      safeStrip.position.set(0, 0.03, 0);
      group.add(safeStrip);

      const twins = [];
      for (let t = 0; t < 2; t++) {
        const slot = new THREE.Group();
        const warn = new THREE.Mesh(
          this.shared.warningRingGeo,
          this.shared.warningPadMat
        );
        warn.rotation.x = -Math.PI / 2;
        warn.position.y = 0.03;
        slot.add(warn);

        const body = new THREE.Mesh(this.shared.phantomBodyGeo, this.shared.twinsMat);
        body.position.y = 1.05;
        body.castShadow = true;
        slot.add(body);

        const head = new THREE.Mesh(this.shared.phantomHeadGeo, this.shared.twinsFaceMat);
        head.scale.set(0.86, 1.14, 0.94);
        head.position.y = 2.06;
        slot.add(head);

        for (const s of [-1, 1]) {
          const sock = new THREE.Mesh(this.shared.socketGeo, this.shared.socketMat);
          sock.position.set(s * 0.058, 2.08, 0.12);
          const eye = new THREE.Mesh(this.shared.eyeGeo, this.shared.deadEyeMat);
          eye.position.set(s * 0.058, 2.08, 0.142);
          slot.add(sock, eye);
        }

        group.add(slot);
        twins.push(slot);
        boxes.push({ x: 0, halfW: 0.72, minY: 0, maxY: 2.35, halfD: 0.52 });
      }

      const tether = new THREE.Mesh(this.shared.twinsTetherGeo, this.shared.twinsTetherMat);
      tether.rotation.z = Math.PI / 2;
      tether.position.y = 1.45;
      group.add(tether);

      parts.twins = twins;
      parts.twinHp = [1, 1];
      parts.safeStrip = safeStrip;
      parts.tether = tether;
    }

    const maxHp = ENEMY_ROSTER[id].maxHp || 1;
    return {
      id,
      group,
      parts,
      boxes,
      maxHp,
      hp: maxHp,
      hitFlashTimer: 0,
      dissolving: false,
      dissolveTimer: 0,
      phaseVanishTimer: 0,
      hit: false,
      dodged: false,
      warned: false,
    };
  }

  _selectEnemyId(distance, biomeId) {
    const eligible = ENEMY_TYPES.filter((id) => {
      const cfg = ENEMY_ROSTER[id];
      if (distance < cfg.unlockDistance) return false;
      if (cfg.biomes && biomeId && !cfg.biomes.includes(biomeId)) return false;
      return true;
    });

    if (eligible.length === 0) return null;

    // Weight preferred enemies for the active biome slightly higher
    const weighted = [];
    for (const id of eligible) {
      weighted.push(id);
      const cfg = ENEMY_ROSTER[id];
      if (biomeId && cfg.preferredBiomes.includes(biomeId)) {
        weighted.push(id);
      }
    }
    return weighted[Math.floor(Math.random() * weighted.length)];
  }

  _spawnEnemy(id, speed) {
    const pool = this.poolByType.get(id);
    const enemy =
      pool && pool.length > 0 ? pool.pop() : this._createEnemyInstance(id);

    const spawnZ = -Math.max(66, speed * 4.0);
    enemy.group.position.set(0, 0, spawnZ);
    enemy.group.scale.set(1, 1, 1);
    enemy.group.rotation.set(0, 0, 0);
    if (enemy.parts.rig) {
      enemy.parts.rig.rotation.set(0, 0, 0);
    }
    enemy.group.visible = true;
    enemy.hp = enemy.maxHp;
    enemy.hitFlashTimer = 0;
    enemy.dissolving = false;
    enemy.dissolveTimer = 0;
    enemy.phaseVanishTimer = 0;
    enemy.hit = false;
    enemy.dodged = false;
    enemy.warned = false;
    for (const box of enemy.boxes) {
      box.disabled = false;
    }

    if (id === 'crawler') {
      const laneIdx = Math.floor(Math.random() * 3);
      const lx = CONFIG.LANES[laneIdx];
      enemy.parts.rig.position.set(0, 0, 0);
      enemy.parts.warn.position.set(0, 0.03, 0.8);
      enemy.group.position.x = lx;
      enemy.boxes[0].x = lx;
    } else if (id === 'phantom') {
      const startIdx = Math.floor(Math.random() * 3);
      const candidates = [0, 1, 2].filter((idx) => idx !== startIdx);
      const endIdx = candidates[Math.floor(Math.random() * candidates.length)];
      const startX = CONFIG.LANES[startIdx];
      const endX = CONFIG.LANES[endIdx];
      enemy.parts.startX = startX;
      enemy.parts.endX = endX;
      enemy.parts.rig.visible = true;
      enemy.parts.rig.position.set(startX, 0, 0);
      enemy.parts.warn.visible = true;
      enemy.parts.warn.position.set(endX, 0.03, 0);
      enemy.boxes[0].x = endX;
    } else if (id === 'brute') {
      const laneIdx = Math.floor(Math.random() * 3);
      const lx = CONFIG.LANES[laneIdx];
      enemy.group.position.x = lx;
      enemy.parts.slamDone = false;
      enemy.parts.armL.rotation.x = 0;
      enemy.parts.armR.rotation.x = 0;
      enemy.parts.hpBarGroup.visible = true;
      enemy.parts.hpFill.scale.x = 1;
      enemy.parts.hpFill.position.x = 0;
      enemy.boxes[0].x = lx;
    } else if (id === 'screamer') {
      const side = Math.random() < 0.5 ? -1 : 1;
      enemy.group.position.x = side * 3.4;
      enemy.parts.rig.rotation.y = -side * 0.65;
      enemy.parts.jaw.position.y = 1.98;
      enemy.parts.screamTriggered = false;
      enemy.boxes[0].x = side * 3.4;
    } else if (id === 'shadow_twins') {
      const indices = [0, 1, 2];
      const safeIdx = Math.floor(Math.random() * 3);
      const blocked = indices.filter((idx) => idx !== safeIdx);
      enemy.parts.safeStrip.position.x = CONFIG.LANES[safeIdx];
      const x0 = CONFIG.LANES[blocked[0]];
      const x1 = CONFIG.LANES[blocked[1]];
      enemy.parts.twinHp = [1, 1];
      enemy.parts.twins[0].visible = true;
      enemy.parts.twins[1].visible = true;
      enemy.parts.twins[0].position.set(x0, 0, 0);
      enemy.parts.twins[1].position.set(x1, 0, 0);
      enemy.boxes[0].x = x0;
      enemy.boxes[1].x = x1;
      enemy.parts.tether.visible = true;
      enemy.parts.tether.position.x = (x0 + x1) * 0.5;
      enemy.parts.tether.scale.y = Math.abs(x1 - x0);
    }

    this.scene.add(enemy.group);
    this.activeEnemies.push(enemy);

    const cfg = ENEMY_ROSTER[id];
    this.onEnemyWarning(id, cfg.warningLabel);
  }

  _releaseEnemy(enemy) {
    this.scene.remove(enemy.group);
    const pool = this.poolByType.get(enemy.id);
    if (pool) {
      pool.push(enemy);
    }
  }

  /**
   * Used by ObstacleManager to ensure enemies and obstacles never overlap unfairly.
   */
  hasEnemyNearZ(zPos, margin = 13) {
    for (const enemy of this.activeEnemies) {
      if (Math.abs(enemy.group.position.z - zPos) <= margin) {
        return true;
      }
    }
    return false;
  }

  _animateEnemy(enemy, dt, speed) {
    if (enemy.dissolving) {
      // Believable creature defeat: buckle & collapse into dark ground mist rather than cartoon spin
      enemy.dissolveTimer += dt;
      const p = Math.min(1, enemy.dissolveTimer / 0.38);
      enemy.group.position.y = -p * 1.15;
      enemy.group.scale.set(1 - p * 0.15, Math.max(0.18, 1 - p * 0.82), 1 - p * 0.15);
      if (enemy.parts.rig) {
        enemy.parts.rig.rotation.x = p * 0.92;
      }
      return;
    }

    if (enemy.phaseVanishTimer > 0) {
      enemy.phaseVanishTimer = Math.max(0, enemy.phaseVanishTimer - dt);
      if (enemy.id === 'phantom') {
        enemy.parts.rig.visible = enemy.phaseVanishTimer <= 0;
      }
    }

    // Grounded physical recoil & temporary loss of balance on bullet impact
    if (enemy.hitFlashTimer > 0) {
      enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
      const tNorm = enemy.hitFlashTimer / 0.22;
      const jolt = Math.sin(tNorm * Math.PI);
      if (enemy.parts.rig) {
        enemy.parts.rig.rotation.x = -0.32 * jolt;
        enemy.parts.rig.rotation.z = (enemy.id === 'phantom' ? 0.22 : -0.22) * jolt;
      }
    } else if (enemy.parts.rig && enemy.id !== 'screamer') {
      enemy.parts.rig.rotation.x = 0;
      enemy.parts.rig.rotation.z = 0;
    }

    const z = enemy.group.position.z;

    if (enemy.id === 'crawler') {
      enemy.parts.rig.position.z += speed * 0.12 * dt;
      enemy.parts.warn.position.z = enemy.parts.rig.position.z + 1.0;
      for (const l of enemy.parts.limbs) {
        l.mesh.rotation.x =
          Math.sin(this.elapsed * 22 + l.zOff * 4) * 0.55 * l.side;
      }
      if (!enemy.warned && z > -42) {
        enemy.warned = true;
        this.onEnemyAction('crawler');
      }
    } else if (enemy.id === 'phantom') {
      // Emerge from fog & glide smoothly from startX to endX before z = -14
      const t = THREE.MathUtils.clamp((z + 44) / 28, 0, 1);
      const eased = t * t * (3 - 2 * t);
      const curX = THREE.MathUtils.lerp(enemy.parts.startX, enemy.parts.endX, eased);
      enemy.parts.rig.position.x = curX;
      enemy.parts.rig.position.y = Math.sin(this.elapsed * 4.5) * 0.16;
      enemy.boxes[0].x = curX;

      if (!enemy.warned && z > -40) {
        enemy.warned = true;
        this.onEnemyAction('phantom');
      }
    } else if (enemy.id === 'brute') {
      if (z > -38 && !enemy.parts.slamDone) {
        enemy.parts.slamDone = true;
        enemy.parts.armL.rotation.x = 1.1;
        enemy.parts.armR.rotation.x = 1.1;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.38);
        this.onEnemyAction('brute');
      } else if (!enemy.parts.slamDone) {
        enemy.parts.armL.rotation.x = -0.35 + Math.sin(this.elapsed * 5) * 0.12;
        enemy.parts.armR.rotation.x = -0.35 - Math.sin(this.elapsed * 5) * 0.12;
      }
    } else if (enemy.id === 'screamer') {
      enemy.parts.rig.position.y = Math.sin(this.elapsed * 6) * 0.12;
      if (z > -20 && !enemy.parts.screamTriggered) {
        enemy.parts.screamTriggered = true;
        enemy.parts.jaw.position.y = 1.84;
        this.scareIntensity = 0.85;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.42);
        this.onEnemyAction('screamer');
        this.onScreamerScare(ENEMY_ROSTER.screamer.severity);
      }
    } else if (enemy.id === 'shadow_twins') {
      for (let i = 0; i < enemy.parts.twins.length; i++) {
        enemy.parts.twins[i].position.y =
          Math.sin(this.elapsed * 4.8 + i * Math.PI) * 0.12;
      }
      if (!enemy.warned && z > -38) {
        enemy.warned = true;
        this.onEnemyAction('shadow_twins');
      }
    }
  }

  /**
   * Updates enemy spawning, progressive difficulty, animations, and exact collision checks.
   */
  update(
    dt,
    speed,
    isPlaying,
    totalDistance,
    playerBox,
    isInvulnerable,
    biomeId = null,
    hasObstacleNearZ = null
  ) {
    this.elapsed += dt;
    this.scareIntensity = Math.max(0, this.scareIntensity - dt * 1.4);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.5);

    if (!isPlaying || speed <= 0) return;

    this.distanceSinceSpawn += speed * dt;
    // Limit to one active ghost encounter at a time, scaling frequency smoothly with elapsed difficulty
    if (
      this.activeEnemies.length === 0 &&
      this.distanceSinceSpawn >= this.nextSpawnDistance
    ) {
      const spawnZ = -Math.max(66, speed * 4.0);
      const blockedByObstacle = hasObstacleNearZ
        ? hasObstacleNearZ(spawnZ, 16)
        : false;

      if (!blockedByObstacle) {
        const chosenId = this._selectEnemyId(totalDistance, biomeId);
        if (chosenId) {
          this._spawnEnemy(chosenId, speed);
          this.distanceSinceSpawn = 0;
          const difficulty = THREE.MathUtils.clamp(totalDistance / 900, 0, 1);
          this.nextSpawnDistance = THREE.MathUtils.lerp(46, 28, difficulty);
        }
      } else {
        // Delay slightly to maintain fair separation from nearby obstacles
        this.distanceSinceSpawn = this.nextSpawnDistance - 6;
      }
    }

    for (let i = this.activeEnemies.length - 1; i >= 0; i--) {
      const enemy = this.activeEnemies[i];
      enemy.group.position.z += speed * dt;
      this._animateEnemy(enemy, dt, speed);

      if (enemy.dissolving) {
        if (enemy.dissolveTimer >= 0.38) {
          this.activeEnemies.splice(i, 1);
          this._releaseEnemy(enemy);
        }
        continue;
      }

      const ez = enemy.group.position.z;

      if (
        !enemy.hit &&
        !isInvulnerable &&
        enemy.phaseVanishTimer <= 0 &&
        enemy.boxes.length > 0
      ) {
        for (const box of enemy.boxes) {
          if (box.shootOnly || box.disabled) continue;
          const boxCenterZ = box.followMesh
            ? ez + box.followMesh.position.z
            : ez;
          if (Math.abs(boxCenterZ) > box.halfD + 0.5) continue;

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

          if (playerBox.intersectsBox(this._tempBox)) {
            enemy.hit = true;
            this.onEnemyHit(ENEMY_ROSTER[enemy.id].severity, enemy.id);
            break;
          }
        }
      }

      if (!enemy.hit && !enemy.dodged && ez > 2.0) {
        enemy.dodged = true;
        this.onEnemyDodge(enemy.id);
      }

      if (ez > 12) {
        this.activeEnemies.splice(i, 1);
        this._releaseEnemy(enemy);
      }
    }
  }

  /**
   * Checks whether an airborne supernatural projectile hits any active enemy ahead.
   * Returns hit metadata (enemyId, defeated, vanished, isBoss, impact coords) or null.
   */
  checkProjectileHit(projBox) {
    for (const enemy of this.activeEnemies) {
      if (enemy.dissolving || enemy.phaseVanishTimer > 0) continue;
      const ez = enemy.group.position.z;
      if (ez > 1.2 || ez < -82) continue;

      for (let b = 0; b < enemy.boxes.length; b++) {
        const box = enemy.boxes[b];
        if (box.disabled) continue;
        const boxCenterZ = box.followMesh
          ? ez + box.followMesh.position.z
          : ez;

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

        if (!projBox.intersectsBox(this._tempBox)) continue;

        enemy.hp = Math.max(0, enemy.hp - 1);
        enemy.hitFlashTimer = 0.22;

        if (enemy.id === 'brute' && enemy.parts.hpFill) {
          const ratio = enemy.hp / enemy.maxHp;
          enemy.parts.hpFill.scale.x = Math.max(0.001, ratio);
          enemy.parts.hpFill.position.x = -0.45 * (1 - ratio);
          if (enemy.hp <= 0) {
            enemy.parts.hpBarGroup.visible = false;
          }
        }

        if (enemy.id === 'shadow_twins') {
          enemy.parts.twinHp[b] = 0;
          enemy.parts.twins[b].visible = false;
          box.disabled = true;
          enemy.parts.tether.visible = false;
        }

        let vanished = false;
        if (enemy.id === 'phantom' && enemy.hp > 0) {
          // Temporarily vanish and flicker to a neighboring lane
          enemy.phaseVanishTimer = 0.45;
          vanished = true;
          enemy.parts.rig.visible = false;
          const others = CONFIG.LANES.filter(
            (lx) => Math.abs(lx - enemy.parts.endX) > 0.5
          );
          if (others.length > 0) {
            const nextX = others[Math.floor(Math.random() * others.length)];
            enemy.parts.startX = nextX;
            enemy.parts.endX = nextX;
            enemy.parts.warn.position.x = nextX;
            enemy.boxes[0].x = nextX;
          }
        }

        const defeated = enemy.hp <= 0;
        if (defeated) {
          enemy.dissolving = true;
          enemy.dissolveTimer = 0;
          enemy.hit = true;
          if (enemy.id === 'phantom' && enemy.parts.warn) {
            enemy.parts.warn.visible = false;
          }
        }

        return {
          enemyId: enemy.id,
          enemyName: ENEMY_ROSTER[enemy.id].name,
          defeated,
          vanished,
          isBoss: enemy.id === 'brute',
          remainingHp: enemy.hp,
          maxHp: enemy.maxHp,
          hitX: box.x,
          hitY: (box.minY + box.maxY) * 0.55,
          hitZ: boxCenterZ,
        };
      }
    }
    return null;
  }

  hasActiveType(enemyId) {
    return this.activeEnemies.some(
      (enemy) => enemy.id === enemyId && !enemy.dissolving
    );
  }

  reset() {
    while (this.activeEnemies.length > 0) {
      const enemy = this.activeEnemies.pop();
      this._releaseEnemy(enemy);
    }
    this.distanceSinceSpawn = 0;
    this.nextSpawnDistance = 38;
    this.scareIntensity = 0;
    this.shakeIntensity = 0;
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
