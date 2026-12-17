import * as THREE from 'three';
import { CONFIG } from './config.js';

/**
 * Pooled Grounded Horror Combat Effects:
 * Warm tracer slugs, smoke trails, realistic muzzle flashes, and dark impact debris.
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
      // Sleek silver/amber slug tracer + natural smoke wisp trail
      slugGeo: this._track(new THREE.CylinderGeometry(0.032, 0.042, 0.48, 6)),
      tipGeo: this._track(new THREE.SphereGeometry(0.048, 6, 6)),
      trailGeo: this._track(new THREE.SphereGeometry(0.075, 6, 6)),
      slugMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xf0dcc0,
        })
      ),
      emberMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xffb35c,
          transparent: true,
          opacity: 0.88,
        })
      ),
      trailMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x767470,
          transparent: true,
          opacity: 0.36,
        })
      ),

      // Realistic directional muzzle flare + smoke puff
      muzzleConeGeo: this._track(new THREE.ConeGeometry(0.16, 0.42, 7)),
      muzzleCoreGeo: this._track(new THREE.SphereGeometry(0.11, 7, 7)),
      muzzleSmokeGeo: this._track(new THREE.SphereGeometry(0.18, 7, 7)),
      muzzleMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xffc978,
          transparent: true,
          opacity: 0.92,
        })
      ),
      smokeMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x6b6965,
          transparent: true,
          opacity: 0.42,
        })
      ),

      // Grounded dark ash/gore/stone impact chunks + brief spark
      debrisGeo: this._track(new THREE.BoxGeometry(0.065, 0.065, 0.065)),
      impactFlashGeo: this._track(new THREE.SphereGeometry(0.22, 7, 7)),
      impactMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0xffc272,
          transparent: true,
          opacity: 0.85,
        })
      ),
      debrisMat: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x2b1514,
          transparent: true,
          opacity: 0.92,
        })
      ),
    };
  }

  _createProjectileInstance() {
    const group = new THREE.Group();

    const slug = new THREE.Mesh(this.shared.slugGeo, this.shared.slugMat);
    slug.rotation.x = Math.PI / 2;
    group.add(slug);

    const tip = new THREE.Mesh(this.shared.tipGeo, this.shared.emberMat);
    tip.position.z = -0.22;
    group.add(tip);

    // Subtle smoke wisps trailing behind (+Z)
    const trails = [];
    for (let i = 0; i < 3; i++) {
      const wisp = new THREE.Mesh(this.shared.trailGeo, this.shared.trailMat);
      wisp.position.z = 0.34 + i * 0.38;
      wisp.scale.setScalar(1 - i * 0.2);
      group.add(wisp);
      trails.push(wisp);
    }

    return { group, trails, prevZ: 0 };
  }

  _createMuzzleInstance() {
    const group = new THREE.Group();
    const flareMat = this._track(this.shared.muzzleMat.clone());
    const smokeMat = this._track(this.shared.smokeMat.clone());

    const cone = new THREE.Mesh(this.shared.muzzleConeGeo, flareMat);
    cone.rotation.x = -Math.PI / 2;
    cone.position.z = -0.18;
    const core = new THREE.Mesh(this.shared.muzzleCoreGeo, flareMat);
    const smoke = new THREE.Mesh(this.shared.muzzleSmokeGeo, smokeMat);
    smoke.position.set(0, 0.05, -0.08);
    group.add(cone, core, smoke);

    return { group, mesh: group, flareMat, smokeMat, smoke, timer: 0 };
  }

  _createImpactInstance() {
    const group = new THREE.Group();
    const mat = this._track(this.shared.impactMat.clone());
    const debrisMat = this._track(this.shared.debrisMat.clone());
    const smokeMat = this._track(this.shared.smokeMat.clone());

    const flash = new THREE.Mesh(this.shared.impactFlashGeo, mat);
    const smoke = new THREE.Mesh(this.shared.muzzleSmokeGeo, smokeMat);
    group.add(flash, smoke);

    const sparks = [];
    for (let i = 0; i < 10; i++) {
      const chunk = new THREE.Mesh(this.shared.debrisGeo, debrisMat);
      const theta = (i / 10) * Math.PI * 2;
      const spread = 2.1 + (i % 3) * 1.1;
      group.add(chunk);
      sparks.push({
        mesh: chunk,
        vx: Math.cos(theta) * spread,
        vy: 1.4 + (i % 4) * 0.9,
        vz: Math.sin(theta) * spread,
      });
    }

    return { group, flash, smoke, mat, debrisMat, smokeMat, sparks, timer: 0 };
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
   * Fires a grounded tracer round ahead while the runner keeps sprinting.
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

    // Spawn realistic directional muzzle flash + subtle smoke puff
    const muzzle =
      this.muzzlePool.length > 0
        ? this.muzzlePool.pop()
        : this._createMuzzleInstance();
    muzzle.timer = 0.22;
    muzzle.group.position.set(x, y, z);
    muzzle.group.scale.setScalar(0.8);
    muzzle.flareMat.opacity = 0.92;
    muzzle.smokeMat.opacity = 0.4;
    muzzle.smoke.position.set(0, 0.04, -0.08);
    muzzle.smoke.scale.setScalar(0.65);
    this.scene.add(muzzle.group);
    this.activeMuzzles.push(muzzle);
  }

  spawnImpact(x, y, z) {
    const imp =
      this.impactPool.length > 0
        ? this.impactPool.pop()
        : this._createImpactInstance();
    imp.timer = 0.36;
    imp.group.position.set(x, y, z);
    imp.flash.scale.setScalar(0.5);
    imp.smoke.scale.setScalar(0.75);
    imp.mat.opacity = 0.85;
    imp.debrisMat.opacity = 0.92;
    imp.smokeMat.opacity = 0.42;
    for (let i = 0; i < imp.sparks.length; i++) {
      const sp = imp.sparks[i];
      sp.mesh.position.set(0, 0, 0);
      sp.mesh.rotation.set(i * 0.5, i * 0.8, 0);
      sp.mesh.scale.setScalar(1);
      sp.curVy = sp.vy;
    }
    this.scene.add(imp.group);
    this.activeImpacts.push(imp);
  }

  update(dt, isPlaying, enemyManager = null, onHitEnemy = null) {
    // Update muzzle flare & gunsmoke dissipation
    for (let i = this.activeMuzzles.length - 1; i >= 0; i--) {
      const m = this.activeMuzzles[i];
      m.timer -= dt;
      const p = 1 - Math.max(0, m.timer / 0.22);
      m.flareMat.opacity = Math.max(0, 0.92 * (1 - p * 2.4)); // fast sharp flash
      m.smokeMat.opacity = 0.4 * (1 - p);
      m.smoke.position.y += dt * 0.85;
      m.smoke.scale.setScalar(0.65 + p * 1.65);
      if (m.timer <= 0) {
        this.scene.remove(m.group);
        this.activeMuzzles.splice(i, 1);
        this.muzzlePool.push(m);
      }
    }

    // Update dark debris gravity arcs & subtle smoke dissipation
    for (let i = this.activeImpacts.length - 1; i >= 0; i--) {
      const imp = this.activeImpacts[i];
      imp.timer -= dt;
      const p = 1 - Math.max(0, imp.timer / 0.36);
      imp.flash.scale.setScalar(0.5 + p * 1.1);
      imp.mat.opacity = Math.max(0, 0.85 * (1 - p * 2.5));
      imp.smoke.scale.setScalar(0.75 + p * 2.2);
      imp.smokeMat.opacity = 0.42 * (1 - p);
      imp.debrisMat.opacity = 0.92 * (1 - p);

      for (const sp of imp.sparks) {
        sp.curVy -= 15.0 * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.curVy * dt;
        sp.mesh.position.z += sp.vz * dt;
        sp.mesh.rotation.x += dt * 8;
        sp.mesh.scale.setScalar(Math.max(0.2, 1 - p * 0.6));
      }
      if (imp.timer <= 0) {
        this.scene.remove(imp.group);
        this.activeImpacts.splice(i, 1);
        this.impactPool.push(imp);
      }
    }

    if (!isPlaying) return;

    // Advance projectiles along -Z and test creature collisions
    for (let i = this.activeProjectiles.length - 1; i >= 0; i--) {
      const proj = this.activeProjectiles[i];
      const p = proj.group.position;
      proj.prevZ = p.z;
      p.z -= CONFIG.COMBAT.PROJECTILE_SPEED * dt;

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
      this.scene.remove(m.group);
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
