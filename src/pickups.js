import * as THREE from 'three';
import { CONFIG } from './config.js';

/**
 * Pooled collectible coins, ammo orbs, and temporary power-ups (Shield & Speed Boost).
 * Strictly in-memory; never persists state across sessions.
 */
export class PickupManager {
  /**
   * @param {THREE.Scene} scene
   * @param {{
   *   onCoin?: () => void,
   *   onAmmo?: (amount: number) => void,
   *   onPowerUp?: (kind: 'shield' | 'boost') => void
   * }} [callbacks]
   */
  constructor(scene, callbacks = {}) {
    this.scene = scene;
    this.onCoin = callbacks.onCoin || (() => {});
    this.onAmmo = callbacks.onAmmo || (() => {});
    this.onPowerUp = callbacks.onPowerUp || (() => {});

    this.disposables = [];
    this.activeItems = [];
    this.pool = {
      coin: [],
      ammo: [],
      shield: [],
      boost: [],
    };

    this.elapsed = 0;
    this.distanceSinceCoinWave = 0;
    this.nextCoinWaveDist = 18;
    this.distanceSinceAmmo = 0;
    this.nextAmmoDist = 52;
    this.distanceSincePowerUp = 0;
    this.nextPowerUpDist =
      CONFIG.PROGRESSION.BOOST_MIN_DISTANCE + Math.random() * 60;
    this.boostCooldownTimer = CONFIG.PROGRESSION.BOOST_COOLDOWN_SEC * 0.65;
    this.distanceSinceShield = 0;
    this.nextShieldDist =
      CONFIG.PROGRESSION.SHIELD_MIN_DISTANCE + Math.random() * 140;
    this.shieldCooldownTimer = CONFIG.PROGRESSION.SHIELD_COOLDOWN_SEC * 0.75;
    this.distanceSinceAnyPowerUp = CONFIG.PROGRESSION.ANY_POWERUP_MIN_GAP_M;
    this.anyPowerUpCooldownTimer = 0;

    this._tempBox = new THREE.Box3();
    this._tempMin = new THREE.Vector3();
    this._tempMax = new THREE.Vector3();

    this._initSharedAssets();
    this._warmUpPools();
  }

  _track(resource) {
    this.disposables.push(resource);
    return resource;
  }

  _initSharedAssets() {
    this.shared = {
      coinGeo: this._track(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 10)),
      coinMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xffd35a,
          emissive: 0xc97b12,
          emissiveIntensity: 1.35,
          roughness: 0.25,
          metalness: 0.75,
        })
      ),

      shieldCoreGeo: this._track(new THREE.OctahedronGeometry(0.36, 1)),
      shieldRingGeo: this._track(new THREE.TorusGeometry(0.52, 0.045, 8, 18)),
      shieldMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x9ad8e8,
          emissive: 0x2c6e85,
          emissiveIntensity: 1.35,
          transparent: true,
          opacity: 0.85,
          roughness: 0.25,
        })
      ),

      boostCoreGeo: this._track(new THREE.OctahedronGeometry(0.38, 0)),
      boostWingGeo: this._track(new THREE.ConeGeometry(0.18, 0.65, 4)),
      boostMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xff9d3b,
          emissive: 0xff451a,
          emissiveIntensity: 2.1,
          roughness: 0.2,
          metalness: 0.3,
        })
      ),

      ammoCoreGeo: this._track(new THREE.CylinderGeometry(0.14, 0.14, 0.44, 10)),
      ammoRingGeo: this._track(new THREE.TorusGeometry(0.36, 0.032, 6, 14)),
      ammoMat: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xdccaa4,
          emissive: 0x735122,
          emissiveIntensity: 0.95,
          roughness: 0.28,
          metalness: 0.72,
        })
      ),
    };
  }

  _createItemMesh(kind) {
    const group = new THREE.Group();

    if (kind === 'coin') {
      const coin = new THREE.Mesh(this.shared.coinGeo, this.shared.coinMat);
      coin.rotation.x = Math.PI / 2;
      group.add(coin);
    } else if (kind === 'ammo') {
      const core = new THREE.Mesh(this.shared.ammoCoreGeo, this.shared.ammoMat);
      const ring = new THREE.Mesh(this.shared.ammoRingGeo, this.shared.ammoMat);
      ring.rotation.x = Math.PI / 3;
      group.add(core, ring);
    } else if (kind === 'shield') {
      const core = new THREE.Mesh(this.shared.shieldCoreGeo, this.shared.shieldMat);
      const ring = new THREE.Mesh(this.shared.shieldRingGeo, this.shared.shieldMat);
      group.add(core, ring);
    } else {
      const core = new THREE.Mesh(this.shared.boostCoreGeo, this.shared.boostMat);
      const top = new THREE.Mesh(this.shared.boostWingGeo, this.shared.boostMat);
      top.position.y = 0.45;
      const bot = new THREE.Mesh(this.shared.boostWingGeo, this.shared.boostMat);
      bot.position.y = -0.45;
      bot.rotation.x = Math.PI;
      group.add(core, top, bot);
    }

    return {
      kind,
      group,
      baseY: kind === 'coin' ? 0.95 : 1.15,
      phase: Math.random() * Math.PI * 2,
      collected: false,
    };
  }

  _warmUpPools() {
    for (let i = 0; i < 24; i++) {
      this.pool.coin.push(this._createItemMesh('coin'));
    }
    for (let i = 0; i < 8; i++) {
      this.pool.ammo.push(this._createItemMesh('ammo'));
    }
    for (let i = 0; i < 4; i++) {
      this.pool.shield.push(this._createItemMesh('shield'));
      this.pool.boost.push(this._createItemMesh('boost'));
    }
  }

  _acquire(kind) {
    const list = this.pool[kind];
    const item = list.length > 0 ? list.pop() : this._createItemMesh(kind);
    item.collected = false;
    return item;
  }

  _release(item) {
    this.scene.remove(item.group);
    this.pool[item.kind].push(item);
  }

  _hasItemNear(laneX, zPos, minGap = 2.2) {
    for (const item of this.activeItems) {
      if (
        Math.abs(item.group.position.x - laneX) < 0.8 &&
        Math.abs(item.group.position.z - zPos) < minGap
      ) {
        return true;
      }
    }
    return false;
  }

  _spawnCoinLine(safeLaneIdx, startZ, count = 4) {
    const lx = CONFIG.LANES[safeLaneIdx];
    for (let i = 0; i < count; i++) {
      const item = this._acquire('coin');
      item.baseY = 0.92;
      item.phase = i * 0.45;
      item.group.position.set(lx, item.baseY, startZ - i * 2.4);
      this.scene.add(item.group);
      this.activeItems.push(item);
    }
  }

  _spawnPowerUp(kind, laneIdx, zPos) {
    const item = this._acquire(kind);
    item.baseY = 1.15;
    item.phase = Math.random() * Math.PI * 2;
    item.group.position.set(CONFIG.LANES[laneIdx], item.baseY, zPos);
    this.scene.add(item.group);
    this.activeItems.push(item);
  }

  /**
   * Spawns coins/power-ups in safe lanes and checks pickup collection.
   * @param {number} dt
   * @param {number} speed
   * @param {boolean} isPlaying
   * @param {THREE.Box3} playerBox
   * @param {(z: number) => number[]} [getSafeLanesAtZ]
   * @param {boolean | { hasActiveShield?: boolean, hasActiveBoost?: boolean }} [activeState]
   */
  update(dt, speed, isPlaying, playerBox, getSafeLanesAtZ = null, activeState = false) {
    this.elapsed += dt;
    if (!isPlaying || speed <= 0) return;

    const hasActiveShield =
      typeof activeState === 'object' && activeState !== null
        ? Boolean(activeState.hasActiveShield)
        : Boolean(activeState);
    const hasActiveBoost =
      typeof activeState === 'object' && activeState !== null
        ? Boolean(activeState.hasActiveBoost)
        : false;

    // Spawn pickups slightly closer than ObstacleManager.getSpawnZ (-max(72, speed * 4.1))
    // so any obstacle occupying spawnZ has already been placed before getSafeLanesAtZ runs
    const spawnZ = -Math.max(60, speed * 3.65);

    // Periodic coin lines
    this.distanceSinceCoinWave += speed * dt;
    if (this.distanceSinceCoinWave >= this.nextCoinWaveDist) {
      this.distanceSinceCoinWave = 0;
      this.nextCoinWaveDist = 18 + Math.random() * 12;

      const count = 3 + Math.floor(Math.random() * 3);
      const tailZ = spawnZ - (count - 1) * 2.4;
      const safeLanes = getSafeLanesAtZ
        ? getSafeLanesAtZ(spawnZ).filter((laneIdx) => {
            const tailSafe = getSafeLanesAtZ(tailZ);
            if (!tailSafe.includes(laneIdx)) return false;
            const lx = CONFIG.LANES[laneIdx];
            return !this._hasItemNear(lx, spawnZ, 2.2) && !this._hasItemNear(lx, tailZ, 2.2);
          })
        : [0, 1, 2].filter((laneIdx) => !this._hasItemNear(CONFIG.LANES[laneIdx], spawnZ, 2.2));
      if (safeLanes.length > 0) {
        const chosenLane =
          safeLanes[Math.floor(Math.random() * safeLanes.length)];
        this._spawnCoinLine(chosenLane, spawnZ, count);
      }
    }

    // Periodic supernatural ammo pickups (uncommon enough to reward accurate aiming)
    this.distanceSinceAmmo += speed * dt;
    if (this.distanceSinceAmmo >= this.nextAmmoDist) {
      this.distanceSinceAmmo = 0;
      this.nextAmmoDist = 52 + Math.random() * 28;

      const ammoZ = spawnZ - 1.5;
      const safeLanes = (getSafeLanesAtZ ? getSafeLanesAtZ(ammoZ) : [0, 1, 2]).filter(
        (laneIdx) => !this._hasItemNear(CONFIG.LANES[laneIdx], ammoZ, 2.4)
      );
      if (safeLanes.length > 0) {
        const chosenLane =
          safeLanes[Math.floor(Math.random() * safeLanes.length)];
        this._spawnPowerUp('ammo', chosenLane, ammoZ);
      }
    }

    // Cross-powerup spacing timers keep boosts & safety balls well separated
    this.distanceSinceAnyPowerUp += speed * dt;
    if (this.anyPowerUpCooldownTimer > 0) {
      this.anyPowerUpCooldownTimer = Math.max(0, this.anyPowerUpCooldownTimer - dt);
    }
    const powerUpOnTrack = this.activeItems.some(
      (item) => item.kind === 'boost' || item.kind === 'shield'
    );
    const crossSpacingReady =
      !powerUpOnTrack &&
      this.anyPowerUpCooldownTimer <= 0 &&
      this.distanceSinceAnyPowerUp >= CONFIG.PROGRESSION.ANY_POWERUP_MIN_GAP_M;

    // Periodic Speed Boost power-ups (uncommon burst; never grants obstacle invincibility)
    this.distanceSincePowerUp += speed * dt;
    if (hasActiveBoost) {
      this.boostCooldownTimer = Math.max(this.boostCooldownTimer, 5.0);
    } else if (this.boostCooldownTimer > 0) {
      this.boostCooldownTimer = Math.max(0, this.boostCooldownTimer - dt);
    }

    const minBoostDist = Math.max(
      CONFIG.PROGRESSION.BOOST_MIN_DISTANCE,
      this.nextPowerUpDist
    );
    if (
      this.boostCooldownTimer <= 0 &&
      this.distanceSincePowerUp >= minBoostDist
    ) {
      const blockedByActive = hasActiveBoost || hasActiveShield || !crossSpacingReady;
      const powerZ = spawnZ - 3;
      const safeLanes = blockedByActive
        ? []
        : (getSafeLanesAtZ ? getSafeLanesAtZ(powerZ) : [0, 1, 2]).filter(
            (laneIdx) => !this._hasItemNear(CONFIG.LANES[laneIdx], powerZ, 2.6)
          );
      if (safeLanes.length > 0) {
        const chosenLane =
          safeLanes[Math.floor(Math.random() * safeLanes.length)];
        this._spawnPowerUp('boost', chosenLane, powerZ);
        this.distanceSincePowerUp = 0;
        this.nextPowerUpDist =
          CONFIG.PROGRESSION.BOOST_MIN_DISTANCE +
          Math.random() * CONFIG.PROGRESSION.BOOST_MAX_EXTRA_DISTANCE;
        this.boostCooldownTimer = CONFIG.PROGRESSION.BOOST_COOLDOWN_SEC;
        this.distanceSinceAnyPowerUp = 0;
        this.anyPowerUpCooldownTimer = CONFIG.PROGRESSION.ANY_POWERUP_COOLDOWN_SEC;
      } else {
        this.distanceSincePowerUp = minBoostDist - 20;
      }
    }

    // Rare Safety Ball (Shield) collectible: strict time cooldown, minimum distance & active ward gate
    this.distanceSinceShield += speed * dt;
    if (hasActiveShield) {
      this.shieldCooldownTimer = Math.max(this.shieldCooldownTimer, 8.0);
    } else if (this.shieldCooldownTimer > 0) {
      this.shieldCooldownTimer = Math.max(0, this.shieldCooldownTimer - dt);
    }

    const minShieldDist = Math.max(
      CONFIG.PROGRESSION.SHIELD_MIN_DISTANCE,
      this.nextShieldDist
    );
    if (
      this.shieldCooldownTimer <= 0 &&
      this.distanceSinceShield >= minShieldDist
    ) {
      const shieldAlreadyOut =
        hasActiveShield ||
        hasActiveBoost ||
        !crossSpacingReady;
      const shieldZ = spawnZ - 4.5;
      const safeLanes = shieldAlreadyOut
        ? []
        : (getSafeLanesAtZ ? getSafeLanesAtZ(shieldZ) : [0, 1, 2]).filter(
            (laneIdx) => !this._hasItemNear(CONFIG.LANES[laneIdx], shieldZ, 2.8)
          );
      if (safeLanes.length > 0) {
        const chosenLane =
          safeLanes[Math.floor(Math.random() * safeLanes.length)];
        this._spawnPowerUp('shield', chosenLane, shieldZ);
        this.distanceSinceShield = 0;
        this.nextShieldDist =
          CONFIG.PROGRESSION.SHIELD_MIN_DISTANCE +
          Math.random() * CONFIG.PROGRESSION.SHIELD_MAX_EXTRA_DISTANCE;
        this.shieldCooldownTimer = CONFIG.PROGRESSION.SHIELD_COOLDOWN_SEC;
        this.distanceSinceAnyPowerUp = 0;
        this.anyPowerUpCooldownTimer = CONFIG.PROGRESSION.ANY_POWERUP_COOLDOWN_SEC;
      } else {
        this.distanceSinceShield = minShieldDist - 25;
      }
    }

    // Move, animate, collect (swept Z prevents tunneling on high speed/frame drops), and recycle
    for (let i = this.activeItems.length - 1; i >= 0; i--) {
      const item = this.activeItems[i];
      const prevZ = item.group.position.z;
      item.group.position.z += speed * dt;
      item.group.rotation.y += dt * (item.kind === 'coin' ? 3.2 : 2.2);
      item.group.position.y =
        item.baseY + Math.sin(this.elapsed * 4.5 + item.phase) * 0.14;

      const p = item.group.position;
      const r = item.kind === 'coin' ? 0.55 : 0.72;
      const sweptMinZ = Math.min(prevZ, p.z) - r;
      const sweptMaxZ = Math.max(prevZ, p.z) + r;
      if (!item.collected && sweptMaxZ >= -0.65 && sweptMinZ <= 0.65) {
        this._tempMin.set(p.x - r, p.y - r, sweptMinZ);
        this._tempMax.set(p.x + r, p.y + r, sweptMaxZ);
        this._tempBox.set(this._tempMin, this._tempMax);

        if (playerBox.intersectsBox(this._tempBox)) {
          item.collected = true;
          if (item.kind === 'coin') {
            this.onCoin();
          } else if (item.kind === 'ammo') {
            this.onAmmo(CONFIG.COMBAT.AMMO_PICKUP_AMOUNT);
          } else {
            this.onPowerUp(item.kind);
          }
          this.activeItems.splice(i, 1);
          this._release(item);
          continue;
        }
      }

      if (p.z > 10) {
        this.activeItems.splice(i, 1);
        this._release(item);
      }
    }
  }

  reset() {
    while (this.activeItems.length > 0) {
      const item = this.activeItems.pop();
      this._release(item);
    }
    this.distanceSinceCoinWave = 0;
    this.nextCoinWaveDist = 18;
    this.distanceSinceAmmo = 0;
    this.nextAmmoDist = 52;
    this.distanceSincePowerUp = 0;
    this.nextPowerUpDist =
      CONFIG.PROGRESSION.BOOST_MIN_DISTANCE + Math.random() * 60;
    this.boostCooldownTimer = CONFIG.PROGRESSION.BOOST_COOLDOWN_SEC * 0.65;
    this.distanceSinceShield = 0;
    this.nextShieldDist =
      CONFIG.PROGRESSION.SHIELD_MIN_DISTANCE + Math.random() * 140;
    this.shieldCooldownTimer = CONFIG.PROGRESSION.SHIELD_COOLDOWN_SEC * 0.75;
    this.distanceSinceAnyPowerUp = CONFIG.PROGRESSION.ANY_POWERUP_MIN_GAP_M;
    this.anyPowerUpCooldownTimer = 0;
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
