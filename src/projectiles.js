import * as THREE from 'three';
import { CONFIG } from './config.js';

/**
 * Pooled Supernatural Energy Projectiles, Muzzle Releases, and Impact Bursts.
 * Zero runtime geometry/material allocations; strictly in-memory.
 */
export class ProjectileManager {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    this.scene = scene;
    this.disposables = [];

    this.activeProjectiles = [];
    this.projectilePool = [];

    this.activeMuzzles = [];
    this.muzzlePool = [];

    this.activeImpacts = [];
    this.impactPool = [];

    this._projBox = new THREE.Box3();
    this._projMin = new THREE.Vector3();
    this._projMax = new THREE.Vector3();

    this._initSharedAssets();
    this._warmUpPools();
  }

  _track(resource) {
    this.disposables.push(resource);
    return resource;
  }

  _initSharedAssets() {
    this.shared = {
      coreGeo: this._track(new THREE.SphereGeometry(0.18, 10, 10)),
      spearGeo: this._track(new THREE.ConeGeometry(0.22, 0.75, 6)),
      trailGeo: this._track(new THREE.SphereGeometry(0.11, 6, 6)),
      coreMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xf4fcff,
        })
      ),
      auraMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x3ad8ff,
          transparent: true,
          opacity: 0.78,
        })
      ),
      trailMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x60e8ff,
          transparent: true,
          opacity: 0.52,
        })
      ),

      muzzleRingGeo: this._track(new THREE.TorusGeometry(0.28, 0.045, 6, 14)),
      muzzleMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x8ef2ff,
          transparent: true,
          opacity: 0.9,
        })
      ),

      sparkGeo: this._track(new THREE.OctahedronGeometry(0.11, 0)),
      impactFlashGeo: this._track(new THREE.SphereGeometry(0.45, 8, 8)),
      impactMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xb8f8ff,
          transparent: true,
          opacity: 0.9,
        })
      ),
    };
  }

  _createProjectileInstance() {
    const group = new THREE.Group();

    const core = new THREE.Mesh(this.shared.coreGeo, this.shared.coreMat);
    group.add(core);

    const spear = new THREE.Mesh(this.shared.spearGeo, this.shared.auraMat);
    spear.rotation.x = -Math.PI / 2;
    spear.position.z = -0.2;
    group.add(spear);

    // 3 glowing trail wisps trailing behind (+Z)
    const trails = [];
    for (let i = 0; i < 3; i++) {
      const wisp = new THREE.Mesh(this.shared.trailGeo, this.shared.trailMat);
      wisp.position.z = 0.38 + i * 0.36;
      wisp.scale.setScalar(1 - i * 0.24);
      group.add(wisp);
      trails.push(wisp);
    }

    return { group, trails, prevZ: 0 };
  }

  _createMuzzleInstance() {
    const mat = this._track(this.shared.muzzleMat.clone());
    const mesh = new THREE.Mesh(this.shared.muzzleRingGeo, mat);
    return { mesh, mat, timer: 0 };
  }

  _createImpactInstance() {
    const group = new THREE.Group();
    const mat = this._track(this.shared.impactMat.clone());
    const flash = new THREE.Mesh(this.shared.impactFlashGeo, mat);
    group.add(flash);

    const sparks = [];
    for (let i = 0; i < 10; i++) {
      const shard = new THREE.Mesh(this.shared.sparkGeo, mat);
      const theta = (i / 10) * Math.PI * 2;
      const up = ((i % 3) - 1) * 0.65;
      group.add(shard);
      sparks.push({
        mesh: shard,
        vx: Math.cos(theta) * (3.8 + (i % 2) * 1.6),
        vy: up * 3.2 + 1.2,
        vz: Math.sin(theta) * (3.8 + (i % 3) * 1.2),
      });
    }

    return { group, flash, mat, sparks, timer: 0 };
  }

  _warmUpPools() {
    for (let i = 0; i < 8; i++) {
      this.projectilePool.push(this._createProjectileInstance());
    }
    for (let i = 0; i < 4; i++) {
      this.muzzlePool.push(this._createMuzzleInstance());
    }
    for (let i = 0; i < 6; i++) {
      this.impactPool.push(this._createImpactInstance());
    }
  }

  /**
   * Fires a supernatural projectile forward while the player keeps running.
   * @param {number} x
   * @param {number} y
   * @param {number} [z]
   */
  fire(x, y, z = -0.65) {
    const proj =
      this.projectilePool.length > 0
        ? this.projectilePool.pop()
        : this._createProjectileInstance();
    proj.group.position.set(x, y, z);
    proj.prevZ = z;
    this.scene.add(proj.group);
    this.activeProjectiles.push(proj);

    // Spawn muzzle energy-release ring
    const muzzle =
      this.muzzlePool.length > 0
        ? this.muzzlePool.pop()
        : this._createMuzzleInstance();
    muzzle.timer = 0.18;
    muzzle.mesh.position.set(x, y, z);
    muzzle.mesh.scale.setScalar(0.5);
    muzzle.mat.opacity = 0.92;
    this.scene.add(muzzle.mesh);
    this.activeMuzzles.push(muzzle);
  }

  spawnImpact(x, y, z) {
    const imp =
      this.impactPool.length > 0
        ? this.impactPool.pop()
        : this._createImpactInstance();
    imp.timer = 0.36;
    imp.group.position.set(x, y, z);
    imp.flash.scale.setScalar(0.6);
    imp.mat.opacity = 0.95;
    for (const sp of imp.sparks) {
      sp.mesh.position.set(0, 0, 0);
      sp.mesh.scale.setScalar(1);
    }
    this.scene.add(imp.group);
    this.activeImpacts.push(imp);
  }

  /**
   * Advances projectiles, tests hits against supernatural enemies, and animates trails/impacts.
   * @param {number} dt
   * @param {boolean} isPlaying
   * @param {{ checkProjectileHit?: (box: THREE.Box3) => any }} [enemyManager]
   * @param {(result: any) => void} [onHitEnemy]
   */
  update(dt, isPlaying, enemyManager = null, onHitEnemy = null) {
    // Update muzzle flashes
    for (let i = this.activeMuzzles.length - 1; i >= 0; i--) {
      const m = this.activeMuzzles[i];
      m.timer -= dt;
      const progress = 1 - Math.max(0, m.timer / 0.18);
      m.mesh.scale.setScalar(0.5 + progress * 1.9);
      m.mat.opacity = 0.92 * (1 - progress);
      if (m.timer <= 0) {
        this.scene.remove(m.mesh);
        this.activeMuzzles.splice(i, 1);
        this.muzzlePool.push(m);
      }
    }

    // Update impact particle bursts
    for (let i = this.activeImpacts.length - 1; i >= 0; i--) {
      const imp = this.activeImpacts[i];
      imp.timer -= dt;
      const progress = 1 - Math.max(0, imp.timer / 0.36);
      imp.flash.scale.setScalar(0.6 + progress * 2.1);
      imp.mat.opacity = 0.95 * (1 - progress);
      for (const sp of imp.sparks) {
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        sp.mesh.scale.setScalar(Math.max(0.1, 1 - progress));
      }
      if (imp.timer <= 0) {
        this.scene.remove(imp.group);
        this.activeImpacts.splice(i, 1);
        this.impactPool.push(imp);
      }
    }

    if (!isPlaying) return;

    // Advance projectiles along -Z and test supernatural enemy collisions
    for (let i = this.activeProjectiles.length - 1; i >= 0; i--) {
      const proj = this.activeProjectiles[i];
      const p = proj.group.position;
      proj.prevZ = p.z;
      p.z -= CONFIG.COMBAT.PROJECTILE_SPEED * dt;
      proj.group.rotation.z += dt * 12;

      if (enemyManager && typeof enemyManager.checkProjectileHit === 'function') {
        const minZ = Math.min(p.z, proj.prevZ) - 0.6;
        const maxZ = Math.max(p.z, proj.prevZ) + 0.6;
        this._projMin.set(p.x - 0.52, Math.max(0, p.y - 1.05), minZ);
        this._projMax.set(p.x + 0.52, p.y + 1.15, maxZ);
        this._projBox.set(this._projMin, this._projMax);

        const hitResult = enemyManager.checkProjectileHit(this._projBox);
        if (hitResult) {
          this.spawnImpact(hitResult.hitX, hitResult.hitY, hitResult.hitZ);
          if (onHitEnemy) onHitEnemy(hitResult);
          this.scene.remove(proj.group);
          this.activeProjectiles.splice(i, 1);
          this.projectilePool.push(proj);
          continue;
        }
      }

      if (p.z < CONFIG.COMBAT.PROJECTILE_MAX_Z) {
        this.scene.remove(proj.group);
        this.activeProjectiles.splice(i, 1);
        this.projectilePool.push(proj);
      }
    }
  }

  reset() {
    while (this.activeProjectiles.length > 0) {
      const proj = this.activeProjectiles.pop();
      this.scene.remove(proj.group);
      this.projectilePool.push(proj);
    }
    while (this.activeMuzzles.length > 0) {
      const m = this.activeMuzzles.pop();
      this.scene.remove(m.mesh);
      this.muzzlePool.push(m);
    }
    while (this.activeImpacts.length > 0) {
      const imp = this.activeImpacts.pop();
      this.scene.remove(imp.group);
      this.impactPool.push(imp);
    }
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
