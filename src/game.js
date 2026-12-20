import * as THREE from 'three';
import { CONFIG } from './config.js';
import { HauntedScene } from './scene.js';
import { Player } from './player.js';
import { Ghost } from './ghost.js';
import { ObstacleManager } from './obstacles.js';
import { EnemyManager } from './enemies.js';
import { PickupManager } from './pickups.js';
import { ProjectileManager } from './projectiles.js';
import { SoundEffects } from './audio.js';

export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{
   *   onStateChange?: (state: string) => void,
   *   onHudUpdate?: (hud: {
   *     pressure: number,
   *     terrorIntensity: number,
   *     aiState: string,
   *     aggression: number,
   *     distance: number,
   *     dodged: number,
   *     eventAlert: string | null,
   *     hitFlash: number
   *   }) => void
   * }} [callbacks]
   */
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.onStateChange = callbacks.onStateChange || (() => {});
    this.onHudUpdate = callbacks.onHudUpdate || (() => {});

    // Purely in-memory state (never persisted)
    this.state = 'loading';
    this.gameMode = CONFIG.DEFAULT_MODE;
    this.externalSuspended = false;
    this.rafId = null;
    this.lastTime = 0;
    this.touchStartX = null;
    this.touchStartY = null;
    this.activeTouchId = null;
    this.swipeHandled = false;

    this.audio = new SoundEffects();
    this.hauntedScene = new HauntedScene(canvas);
    this.player = new Player();
    this.ghost = new Ghost({
      onStateEvent: (evt, gx) => {
        const pan = Math.max(-0.8, Math.min(0.8, (gx || 0) / 2.2));
        if (evt === 'vanish') {
          this.audio.playGhostVanish(pan);
        } else if (evt === 'reappear') {
          this.audio.playGhostReappear(pan);
        } else if (evt === 'lunge') {
          this.audio.playGhostLunge(pan);
        }
      },
    });
    this.hauntedScene.scene.add(this.player.group);
    this.hauntedScene.scene.add(this.ghost.group);

    this.obstacles = new ObstacleManager(this.hauntedScene.scene, {
      onGhostSummon: (_type, label) => {
        this.ghost.notifySummon();
        this.audio.playWarning();
        if (this.chaseSequenceTimer <= 0) {
          this.eventAlert = label;
          this.eventAlertTimer = 1.9;
        }
      },
      onObstacleTrigger: (type, obsX) => this._playObstacleSound(type, obsX),
      onHit: (severity) => this._handleObstacleHit(severity),
      onDodge: () => {
        this.combo += 1;
        this.score += CONFIG.PROGRESSION.DODGE_BONUS * this.getMultiplier();
        this.ghost.registerCleanDodge(0.045);
      },
      onNearMiss: () => {
        this.combo += 2;
        this.nearMisses += 1;
        const pts = CONFIG.PROGRESSION.NEAR_MISS_BONUS * this.getMultiplier();
        this.score += pts;
        this.audio.playNearMiss();
        this.ghost.registerCleanDodge(0.05);
        this.eventAlert = `Near Miss! +${pts}`;
        this.eventAlertTimer = 1.4;
      },
      onRouteSelect: (routeId, routeLabel) => {
        const pts = CONFIG.PROGRESSION.ROUTE_EXPLORER_BONUS * this.getMultiplier();
        this.score += pts;
        this.audio.playMilestone();
        this.ghost.registerCleanDodge(0.08);
        this.eventAlert = `${routeLabel} (+${pts})`;
        this.eventAlertTimer = 2.4;
      },
    });

    this.pickups = new PickupManager(this.hauntedScene.scene, {
      onCoin: () => {
        this.coins += 1;
        this.score += CONFIG.PROGRESSION.COIN_VALUE * this.getMultiplier();
        this.audio.playCoin(this.player.group.position.x / 3.5);
        this.ghost.registerCleanDodge(0.008);
      },
      onPowerUp: (kind) => {
        this.audio.playPowerUp();
        if (kind === 'shield') {
          this.shieldTimer = CONFIG.PROGRESSION.SHIELD_DURATION;
          this.eventAlert = 'Shield Ward Active!';
        } else {
          this.boostTimer = CONFIG.PROGRESSION.BOOST_DURATION;
          this.ghost.registerCleanDodge(0.1);
          this.eventAlert = 'Spectral Speed Boost!';
        }
        this.eventAlertTimer = 2.0;
      },
      onAmmo: (amount) => {
        const prev = this.ammo;
        this.ammo = Math.min(this.maxAmmo, this.ammo + amount);
        this.ammoEmptyFlash = 0;
        this.audio.playAmmoPickup(this.player.group.position.x / 3.5);
        const gained = this.ammo - prev;
        if (this.chaseSequenceTimer <= 0) {
          this.eventAlert =
            gained > 0
              ? `+${gained} Spirit Rounds Loaded`
              : 'Spirit Ammo Full!';
          this.eventAlertTimer = 1.4;
        }
      },
    });

    this.projectiles = new ProjectileManager(this.hauntedScene.scene);

    this.enemies = new EnemyManager(this.hauntedScene.scene, {
      onEnemyWarning: (_id, label) => {
        this.ghost.notifySummon();
        this.audio.playWarning();
        if (this.chaseSequenceTimer <= 0) {
          this.eventAlert = label;
          this.eventAlertTimer = 2.0;
        }
      },
      onEnemyAction: (id) => this._playEnemySound(id),
      onEnemyHit: (severity) => this._handleObstacleHit(severity),
      onEnemyDodge: () => {
        this.combo += 1;
        this.score += CONFIG.PROGRESSION.DODGE_BONUS * this.getMultiplier();
        this.ghost.registerCleanDodge(0.05);
      },
      onScreamerScare: (severity) => {
        this.ghost.registerMistake(severity);
        this.eventAlert = 'Banshee Shriek! The Hunter Heard You!';
        this.eventAlertTimer = 1.6;
      },
    });

    this._resetRunStats();

    this._onResize = this._handleResize.bind(this);
    this._onBlur = this._clearTouchState.bind(this);
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onTouchStart = this._handleTouchStart.bind(this);
    this._onTouchMove = this._handleTouchMove.bind(this);
    this._onTouchEnd = this._handleTouchEnd.bind(this);
    this._tick = this._loop.bind(this);

    window.addEventListener('resize', this._onResize);
    window.addEventListener('blur', this._onBlur);
    window.addEventListener('keydown', this._onKeyDown);
    this.canvas.addEventListener('touchstart', this._onTouchStart, {
      passive: true,
    });
    this.canvas.addEventListener('touchmove', this._onTouchMove, {
      passive: false,
    });
    this.canvas.addEventListener('touchend', this._onTouchEnd, {
      passive: true,
    });
    this.canvas.addEventListener('touchcancel', this._onTouchEnd, {
      passive: true,
    });
  }

  /**
   * Warms up the first render frame and starts the continuous loop.
   */
  init() {
    this._handleResize();
    this.hauntedScene.render();
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this._tick);
  }

  _playObstacleSound(type, obsX = 0) {
    const pan = Math.max(-0.8, Math.min(0.8, (obsX || 0) / 3.5));
    switch (type) {
      case 'fire_wall':
        this.audio.playFireWall(pan);
        break;
      case 'rolling_stone':
        this.audio.playFallingRocks(pan);
        break;
      case 'broken_bridge':
      case 'falling_wood_bridge':
        this.audio.playBreakingBridge(pan);
        break;
      case 'hanging_chains':
      case 'swinging_lanterns':
        this.audio.playChainsMoving(pan);
        break;
      case 'collapsing_tunnel':
      case 'ancient_gate':
      case 'narrow_passage':
        this.audio.playTunnelCollapse(pan);
        break;
      case 'falling_pillar':
      case 'collapsing_platform':
      case 'cracked_road':
      case 'broken_stairs':
        this.audio.playStoneCrash(pan);
        break;
      case 'falling_tree':
      case 'broken_cart':
      case 'hanging_branches':
      case 'suspended_beam':
        this.audio.playTreeCrack(pan);
        break;
      case 'shadow_barrier':
      case 'spiked_barricade':
        this.audio.playTreeCrack(pan);
        break;
      case 'iron_spikes':
      case 'cursed_statue':
      case 'underground_crystal':
      case 'fallen_structure':
        this.audio.playStoneCrash(pan);
        break;
      case 'abandoned_vehicle':
      case 'wrecked_carriage':
      case 'damaged_lamp':
        this.audio.playChainsMoving(pan, 0.75);
        break;
      default:
        break;
    }
  }

  _playEnemySound(id) {
    switch (id) {
      case 'crawler':
        this.audio.playCrawlerSkitter();
        break;
      case 'phantom':
        this.audio.playPhantomShift();
        break;
      case 'brute':
        this.audio.playBruteRoar();
        break;
      case 'screamer':
        this.audio.playScreamerShriek();
        break;
      case 'shadow_twins':
        this.audio.playTwinsWhisper();
        break;
      default:
        break;
    }
  }

  _clearTouchState() {
    this.activeTouchId = null;
    this.touchStartX = null;
    this.touchStartY = null;
    this.swipeHandled = false;
  }

  /**
   * Resets all temporary in-memory progression metrics (never saved).
   */
  _resetRunStats() {
    const modeCfg =
      CONFIG.GAME_MODES[this.gameMode] || CONFIG.GAME_MODES.standard;
    this.runElapsedTime = 0;
    this.lateChaseTriggered = false;
    this.meleeNextKick = false;
    this.meleeCooldownTimer = 0;
    this.currentSpeed = CONFIG.RUN_SPEED * modeCfg.speedScale;
    this.distance = 0;
    this.score = 0;
    this.coins = 0;
    this.combo = 0;
    this.nearMisses = 0;
    this.chapter = 1;
    this.nextMilestoneIndex = 0;
    this.nextRepeatMilestone = 1500;
    this.shieldTimer = 0;
    this.boostTimer = 0;
    this.chaseSequenceTimer = 0;
    this.currentBiomeId = CONFIG.BIOMES[0].id;
    this.currentBiomeName = CONFIG.BIOMES[0].name;
    this.hitCooldownTimer = 0;
    this.hitFlash = 0;
    this.ammo = CONFIG.COMBAT.INITIAL_AMMO;
    this.maxAmmo = CONFIG.COMBAT.MAX_AMMO;
    this.fireCooldownTimer = 0;
    this.banishFlash = 0;
    this.ammoEmptyFlash = 0;
    this.defeatedGhosts = 0;
    this.eventAlert = null;
    this.eventAlertTimer = 0;
    this.caughtAudioPlayed = false;
  }

  /**
   * Fires a supernatural energy bolt ahead along the player's current lane/position
   * without interrupting running, jumping, sliding, or lane transitions.
   */
  shoot() {
    if (this.state !== 'playing' || this.ghost.aiState === 'caught') {
      return false;
    }
    if (this.fireCooldownTimer > 0) {
      return false;
    }
    this.audio.unlock();

    if (this.ammo <= 0) {
      this.fireCooldownTimer = 0.2;
      this.ammoEmptyFlash = 1.0;
      this.audio.playAmmoEmpty();
      this.eventAlert = 'Out of Ammo! Collect Energy Orbs';
      this.eventAlertTimer = 1.5;
      return false;
    }

    this.ammo -= 1;
    this.fireCooldownTimer = CONFIG.COMBAT.FIRE_COOLDOWN;
    this.player.triggerShoot();
    this.audio.playShoot(this.player.group.position.x / 3.5);
    this.projectiles.fire(
      this.player.group.position.x,
      this.player.group.position.y + (this.player.isSliding ? 0.85 : 1.32),
      -0.65
    );
    return true;
  }

  /**
   * Executes a close-range punch or kick without breaking forward momentum.
   */
  meleeStrike() {
    if (
      this.state !== 'playing' ||
      this.ghost.aiState === 'caught' ||
      this.meleeCooldownTimer > 0
    ) {
      return false;
    }
    this.audio.unlock();
    this.meleeCooldownTimer = 0.35;
    if (this.meleeNextKick) {
      this.player.triggerKick();
    } else {
      this.player.triggerPunch();
    }
    this.meleeNextKick = !this.meleeNextKick;

    if (this.enemies && typeof this.enemies.checkProjectileHit === 'function') {
      if (!this._meleeBox) {
        this._meleeBox = new THREE.Box3();
        this._meleeMin = new THREE.Vector3();
        this._meleeMax = new THREE.Vector3();
      }
      const px = this.player.group.position.x;
      const py = this.player.group.position.y;
      this._meleeMin.set(px - 0.75, py, -3.4);
      this._meleeMax.set(px + 0.75, py + 2.1, 0.5);
      this._meleeBox.set(this._meleeMin, this._meleeMax);
      const hit = this.enemies.checkProjectileHit(this._meleeBox);
      if (hit) {
        this.projectiles.spawnImpact(hit.hitX, hit.hitY, hit.hitZ);
        if (hit.defeated) {
          this.defeatedGhosts += 1;
          this.combo += 1;
          this.score += CONFIG.COMBAT.KILL_BONUS_BASE * this.getMultiplier();
          this.banishFlash = 1.0;
          this.audio.playGhostDefeat(hit.isBoss, hit.hitX / 3.5);
          this.ghost.registerCleanDodge(CONFIG.COMBAT.BANISH_PRESSURE_RELIEF);
        } else {
          this.audio.playEnemyHit(hit.hitX / 3.5);
        }
      }
    }
    return true;
  }

  getMultiplier() {
    const comboMult = Math.min(
      CONFIG.PROGRESSION.MAX_COMBO_MULTIPLIER,
      1 + Math.floor(this.combo / CONFIG.PROGRESSION.COMBO_STEP_PER_MULTIPLIER)
    );
    return this.boostTimer > 0 ? comboMult * 2 : comboMult;
  }

  /**
   * Computes smooth time-based speed across the 5 survival phases (in-memory).
   */
  _computeTargetRunSpeed(elapsedSec, modeCfg) {
    let baseSpeed;
    if (elapsedSec < 120) {
      const phases = CONFIG.DIFFICULTY_PHASES;
      baseSpeed = CONFIG.EXTREME_START_SPEED;
      for (const p of phases) {
        if (elapsedSec >= p.startSec && elapsedSec < p.endSec) {
          const t = (elapsedSec - p.startSec) / (p.endSec - p.startSec);
          baseSpeed = p.startSpeed + (p.endSpeed - p.startSpeed) * t;
          break;
        }
      }
    } else {
      // 120s+ Extreme Survival: smoothly approach MAX_RUN_SPEED cap without sudden jumps
      const extra = elapsedSec - 120;
      const capSpan = CONFIG.MAX_RUN_SPEED - CONFIG.EXTREME_START_SPEED;
      baseSpeed =
        CONFIG.EXTREME_START_SPEED + capSpan * (1 - Math.exp(-extra / 35));
    }
    return baseSpeed * modeCfg.speedScale;
  }

  _handleObstacleHit(severity) {
    if (this.shieldTimer > 0) {
      // Shield absorbs 1 impact cleanly with brief anti-double-trigger cooldown
      this.shieldTimer = 0;
      this.hitCooldownTimer = CONFIG.PROGRESSION.HIT_COOLDOWN;
      this.audio.playShieldBreak();
      this.eventAlert = 'Shield Absorbed Impact!';
      this.eventAlertTimer = 1.6;
      return;
    }

    this.combo = 0;
    this.hitCooldownTimer = CONFIG.PROGRESSION.HIT_COOLDOWN;
    this.hitFlash = 1.0;
    this.player.triggerStumble();
    this.audio.playStumble();

    if (
      severity >= CONFIG.PROGRESSION.LETHAL_SEVERITY &&
      !(this.player && this.player.blockTimer > 0)
    ) {
      // Single serious collision ends the run via immediate ghost capture
      this.ghost.registerMistake(1.0);
    } else if (this.player && this.player.blockTimer > 0) {
      // Active block cushions impact from instant capture into a heavy stumble
      this.player.blockTimer = 0;
      this.ghost.registerMistake(severity * 0.6);
    } else {
      this.ghost.registerMistake(severity);
    }
  }

  setMenuReady() {
    this.state = 'menu';
    this.audio.setPaused(false);
    this._resetRunStats();
    this.player.reset();
    this.player.setPowerUpVisuals({ hasShield: false, hasBoost: false });
    this.ghost.reset();
    this.obstacles.reset();
    this.enemies.reset();
    this.pickups.reset();
    this.projectiles.reset();
    this.onStateChange(this.state);
  }

  startRun() {
    this.audio.unlock();
    if (typeof this.audio.setMode === 'function') this.audio.setMode('run');
    this.audio.setPaused(false);
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    this._resetRunStats();
    this.player.reset();
    this.player.setPowerUpVisuals({ hasShield: false, hasBoost: false });
    this.ghost.reset();
    this.obstacles.reset();
    this.enemies.reset();
    this.pickups.reset();
    this.projectiles.reset();
    this.hauntedScene.reset();
    this.state = 'playing';
    this.onStateChange(this.state);
  }

  pauseRun() {
    if (this.state !== 'playing' || this.ghost.aiState === 'caught') return;
    this.state = 'paused';
    this.audio.setPaused(true);
    this.onStateChange(this.state);
  }

  resumeRun() {
    if (this.state !== 'paused') return;
    this.audio.unlock();
    this.audio.setPaused(false);
    this.lastTime = performance.now();
    this.state = 'playing';
    this.onStateChange(this.state);
  }

  togglePause() {
    if (this.state === 'playing') {
      this.pauseRun();
    } else if (this.state === 'paused') {
      this.resumeRun();
    }
  }

  toggleMute() {
    return this.audio.toggleMute();
  }

  isMuted() {
    return this.audio.muted;
  }

  unlockAudio() {
    this.audio.unlock();
  }

  setMasterVolume(vol) {
    this.audio.unlock();
    return this.audio.setMasterVolume(vol);
  }

  setMusicVolume(vol) {
    this.audio.unlock();
    return this.audio.setMusicVolume(vol);
  }

  setSfxVolume(vol) {
    this.audio.unlock();
    return this.audio.setSfxVolume(vol);
  }

  getVolumes() {
    return this.audio.getVolumes();
  }

  _getCurrentSurface() {
    if (!this.obstacles || typeof this.obstacles.getSurfaceAt !== 'function') {
      return 'stone';
    }
    return this.obstacles.getSurfaceAt(
      this.player.group.position.x,
      0,
      this.currentBiomeId,
      this.distance
    );
  }

  returnToMenu() {
    this.state = 'menu';
    if (typeof this.audio.setMode === 'function') this.audio.setMode('run');
    this.audio.setPaused(false);
    this._resetRunStats();
    this.player.reset();
    this.player.setPowerUpVisuals({ hasShield: false, hasBoost: false });
    this.ghost.reset();
    this.obstacles.reset();
    this.enemies.reset();
    this.pickups.reset();
    this.projectiles.reset();
    this.hauntedScene.reset();
    this.onStateChange(this.state);
  }

  setGraphicsQuality(level) {
    this.hauntedScene.setGraphicsQuality(level);
  }

  getGraphicsQuality() {
    return this.hauntedScene.graphicsLevel;
  }

  setGameMode(modeId) {
    const cfg = CONFIG.GAME_MODES[modeId] || CONFIG.GAME_MODES.standard;
    this.gameMode = cfg.id;
    return this.gameMode;
  }

  getGameMode() {
    return this.gameMode;
  }

  /**
   * Cleanly suspends Haunted Run's RAF loop & inputs while Nightmare Duel renders on the shared renderer.
   */
  setExternalModeActive(active) {
    this.externalSuspended = Boolean(active);
    if (this.externalSuspended) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.state = 'external';
      this.onStateChange('external');
    } else if (this.rafId === null) {
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this._tick);
    }
  }

  _handleResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.hauntedScene.resize(width, height);
  }

  _handleKeyDown(event) {
    if (this.externalSuspended) return;
    if (this.state === 'playing') {
      const code = event.code;
      if (
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'Space'
      ) {
        event.preventDefault();
      }

      if (event.repeat) return;

      if (code === 'ArrowLeft' || code === 'KeyA') {
        this._handleLaneMove(-1);
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        this._handleLaneMove(1);
      } else if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        const surf = this._getCurrentSurface ? this._getCurrentSurface() : 'stone';
        const pan = this.player.group.position.x / 3.5;
        this.player.jump();
        this.audio.playJump(surf, pan);
        this.ghost.registerCleanDodge(0.02);
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        const surf = this._getCurrentSurface ? this._getCurrentSurface() : 'stone';
        const pan = this.player.group.position.x / 3.5;
        this.player.slide();
        this.audio.playSlide(surf, pan);
        this.ghost.registerCleanDodge(0.02);
      } else if (code === 'KeyE' || code === 'KeyF') {
        event.preventDefault();
        this.shoot();
      } else if (code === 'KeyQ') {
        event.preventDefault();
        this.meleeStrike();
      } else if (code === 'KeyC' || code === 'ShiftLeft') {
        this.player.triggerBlock(0.55);
      } else if (code === 'Escape' || code === 'KeyP') {
        this.pauseRun();
      }
    } else if (this.state === 'paused') {
      if (event.repeat) return;
      if (event.code === 'Escape' || event.code === 'KeyP' || event.code === 'Space') {
        event.preventDefault();
        this.resumeRun();
      }
    } else if (
      (this.state === 'menu' || this.state === 'caught') &&
      (event.code === 'Enter' || event.code === 'Space')
    ) {
      if (this.state === 'menu' && this.menuStartBlocked) return;
      event.preventDefault();
      this.startRun();
    }
  }

  _handleLaneMove(direction) {
    const moved =
      direction < 0 ? this.player.moveLeft() : this.player.moveRight();
    if (moved) {
      this.ghost.registerCleanDodge(0.025);
    } else {
      // Hitting outer road curb counts as a minor stumble mistake
      this.ghost.registerMistake(CONFIG.GHOST.MISTAKE_CURB_BUMP);
    }
  }

  _handleTouchStart(event) {
    if (
      this.externalSuspended ||
      this.state !== 'playing' ||
      event.changedTouches.length === 0
    ) {
      return;
    }
    this.audio.unlock();
    const touch = event.changedTouches[0];
    this.activeTouchId = touch.identifier;
    this.touchStartX = touch.clientX;
    this.touchStartY = touch.clientY;
    this.swipeHandled = false;
  }

  _findActiveTouch(touchList) {
    for (let i = 0; i < touchList.length; i++) {
      if (touchList[i].identifier === this.activeTouchId) {
        return touchList[i];
      }
    }
    return null;
  }

  _processSwipeDelta(dx, dy) {
    const threshold = CONFIG.SWIPE_THRESHOLD_PX;
    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) {
      return false;
    }

    if (Math.abs(dx) >= Math.abs(dy)) {
      if (dx < 0) {
        this._handleLaneMove(-1);
      } else {
        this._handleLaneMove(1);
      }
    } else if (dy < 0) {
      const surf = this._getCurrentSurface ? this._getCurrentSurface() : 'stone';
      const pan = this.player.group.position.x / 3.5;
      this.player.jump();
      this.audio.playJump(surf, pan);
      this.ghost.registerCleanDodge(0.02);
    } else {
      const surf = this._getCurrentSurface ? this._getCurrentSurface() : 'stone';
      const pan = this.player.group.position.x / 3.5;
      this.player.slide();
      this.audio.playSlide(surf, pan);
      this.ghost.registerCleanDodge(0.02);
    }

    return true;
  }

  _handleTouchMove(event) {
    if (
      this.externalSuspended ||
      this.state !== 'playing' ||
      this.activeTouchId === null
    ) {
      return;
    }
    event.preventDefault();

    if (this.swipeHandled) return;
    const touch = this._findActiveTouch(event.touches);
    if (!touch) return;

    const dx = touch.clientX - this.touchStartX;
    const dy = touch.clientY - this.touchStartY;
    if (this._processSwipeDelta(dx, dy)) {
      this.swipeHandled = true;
    }
  }

  _handleTouchEnd(event) {
    if (this.externalSuspended || this.activeTouchId === null) return;
    const touch = this._findActiveTouch(event.changedTouches);
    if (!touch) return;

    if (this.state === 'playing' && !this.swipeHandled) {
      const dx = touch.clientX - this.touchStartX;
      const dy = touch.clientY - this.touchStartY;
      this._processSwipeDelta(dx, dy);
    }

    this.activeTouchId = null;
    this.touchStartX = null;
    this.touchStartY = null;
    this.swipeHandled = false;
  }

  _loop(now) {
    if (this.externalSuspended) return;
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.state === 'paused') {
      this.hauntedScene.render();
      this.rafId = requestAnimationFrame(this._tick);
      return;
    }

    const isPlaying = this.state === 'playing';
    const isCatchSequence = isPlaying && this.ghost.aiState === 'caught';

    if (isCatchSequence && !this.caughtAudioPlayed) {
      this.caughtAudioPlayed = true;
      this.player.triggerFall();
      this.audio.playGameOver();
    }

    if (isPlaying && !isCatchSequence) {
      const modeCfg =
        CONFIG.GAME_MODES[this.gameMode] || CONFIG.GAME_MODES.standard;
      this.runElapsedTime += dt;
      this.currentSpeed = this._computeTargetRunSpeed(
        this.runElapsedTime,
        modeCfg
      );

      // 90-120s & 120s+: heighten ghost chase intensity
      if (!this.lateChaseTriggered && this.runElapsedTime >= 90) {
        this.lateChaseTriggered = true;
        this.chaseSequenceTimer = Math.max(
          this.chaseSequenceTimer,
          CONFIG.PROGRESSION.CHASE_SEQUENCE_DURATION
        );
      }

      if (modeCfg.pressureScale > 1 && this.ghost.aiState !== 'caught') {
        this.ghost.pressure = Math.min(
          0.98,
          this.ghost.pressure + 0.012 * (modeCfg.pressureScale - 1) * dt
        );
      }
      const effectiveSpeed =
        this.currentSpeed +
        (this.boostTimer > 0 ? CONFIG.PROGRESSION.BOOST_SPEED_BONUS : 0);
      const stepDist = effectiveSpeed * dt;
      this.distance += stepDist;
      this.score +=
        stepDist * CONFIG.PROGRESSION.SCORE_PER_METER * this.getMultiplier();
      if (this.shieldTimer > 0) {
        this.shieldTimer = Math.max(0, this.shieldTimer - dt);
        if (this.shieldTimer === 0) {
          this.eventAlert = 'Shield Ward Faded!';
          this.eventAlertTimer = 1.4;
        }
      }
      if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    }

    if (this.hitCooldownTimer > 0) {
      this.hitCooldownTimer = Math.max(0, this.hitCooldownTimer - dt);
    }
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 2.4);
    }
    if (this.fireCooldownTimer > 0) {
      this.fireCooldownTimer = Math.max(0, this.fireCooldownTimer - dt);
    }
    if (this.meleeCooldownTimer > 0) {
      this.meleeCooldownTimer = Math.max(0, this.meleeCooldownTimer - dt);
    }
    if (this.banishFlash > 0) {
      this.banishFlash = Math.max(0, this.banishFlash - dt * 2.6);
    }
    if (this.ammoEmptyFlash > 0) {
      this.ammoEmptyFlash = Math.max(0, this.ammoEmptyFlash - dt * 2.2);
    }
    if (this.eventAlertTimer > 0) {
      this.eventAlertTimer = Math.max(0, this.eventAlertTimer - dt);
      if (this.eventAlertTimer === 0) {
        this.eventAlert = null;
      }
    }

    // Chapter progression & intense chase sequences
    const activeBiome = this.hauntedScene.environment.getBiomeAtDistance(
      this.distance
    );
    const computedChapter =
      1 + Math.floor(this.distance / CONFIG.BIOME_SPAN_METERS);
    if (isPlaying && computedChapter > this.chapter) {
      this.chapter = computedChapter;
      this.currentBiomeId = activeBiome.id;
      this.currentBiomeName = activeBiome.name;
      this.chaseSequenceTimer = CONFIG.PROGRESSION.CHASE_SEQUENCE_DURATION;
      this.score += CONFIG.PROGRESSION.CHAPTER_BONUS * this.getMultiplier();
      this.audio.playMilestone();
      this.ghost.registerMistake(0.14);
      this.eventAlert = `Chapter ${this.chapter}: ${activeBiome.name} — Chase Surge!`;
      this.eventAlertTimer = 3.0;
    }

    // Distance milestone bonuses
    const milestones = CONFIG.PROGRESSION.MILESTONE_METERS;
    if (isPlaying) {
      const targetMilestone =
        this.nextMilestoneIndex < milestones.length
          ? milestones[this.nextMilestoneIndex]
          : this.nextRepeatMilestone;
      if (this.distance >= targetMilestone) {
        if (this.nextMilestoneIndex < milestones.length) {
          this.nextMilestoneIndex += 1;
        } else {
          this.nextRepeatMilestone += 500;
        }
        const bonus = 200 * this.getMultiplier();
        this.score += bonus;
        this.audio.playMilestone();
        if (this.chaseSequenceTimer <= 0) {
          this.eventAlert = `${targetMilestone}m Milestone! +${bonus}`;
          this.eventAlertTimer = 2.2;
        }
      }
    }

    if (this.chaseSequenceTimer > 0) {
      this.chaseSequenceTimer = Math.max(0, this.chaseSequenceTimer - dt);
    }

    const activeSpeed =
      isPlaying && !isCatchSequence
        ? this.currentSpeed +
          (this.boostTimer > 0 ? CONFIG.PROGRESSION.BOOST_SPEED_BONUS : 0)
        : 0;

    this.player.setPowerUpVisuals({
      hasShield: this.shieldTimer > 0,
      hasBoost: this.boostTimer > 0,
      shieldRemaining: this.shieldTimer,
    });
    this.player.update(dt, isPlaying && !isCatchSequence, activeSpeed);
    const currentSurface = this._getCurrentSurface();
    if (this.player.justLanded && isPlaying && !isCatchSequence) {
      this.audio.playLand(
        this.player.lastLandWasFast,
        currentSurface,
        this.player.group.position.x / 3.5
      );
    }
    const playerBox = this.player.getCollisionBounds();

    const isInvulnerable = this.hitCooldownTimer > 0;
    this.obstacles.update(
      dt,
      activeSpeed,
      isPlaying && !isCatchSequence,
      this.distance,
      playerBox,
      isInvulnerable,
      this.currentBiomeId,
      this.player.laneIndex,
      (z, m) => this.enemies.hasEnemyNearZ(z, m),
      this.runElapsedTime
    );

    this.enemies.update(
      dt,
      activeSpeed,
      isPlaying && !isCatchSequence,
      this.distance,
      playerBox,
      isInvulnerable,
      this.currentBiomeId,
      (z, m) => this.obstacles.hasEventNearZ(z, m)
    );

    this.pickups.update(
      dt,
      activeSpeed,
      isPlaying && !isCatchSequence,
      playerBox,
      (z) => {
        if (this.enemies.hasEnemyNearZ(z, 8)) return [];
        return this.obstacles.getSafeLanesAtZ(z);
      },
      {
        hasActiveShield: this.shieldTimer > 0,
        hasActiveBoost: this.boostTimer > 0,
      }
    );

    this.projectiles.update(
      dt,
      isPlaying && !isCatchSequence,
      this.enemies,
      (hit) => {
        if (hit.defeated) {
          this.defeatedGhosts += 1;
          this.combo += 1;
          const baseBonus = hit.isBoss
            ? CONFIG.COMBAT.BOSS_KILL_BONUS
            : CONFIG.COMBAT.KILL_BONUS_BASE;
          const bonus = baseBonus * this.getMultiplier();
          this.score += bonus;
          this.banishFlash = 1.0;
          this.audio.playGhostDefeat(hit.isBoss, hit.hitX / 3.5);
          this.ghost.registerCleanDodge(CONFIG.COMBAT.BANISH_PRESSURE_RELIEF);
          this.eventAlert = `${hit.enemyName} Banished! +${bonus}`;
          this.eventAlertTimer = 1.8;
        } else {
          this.audio.playEnemyHit(hit.hitX / 3.5);
          if (hit.vanished) {
            this.eventAlert = `${hit.enemyName} Phase-Shifted!`;
            this.eventAlertTimer = 1.3;
          } else if (hit.isBoss) {
            this.eventAlert = `${hit.enemyName} Hit (${hit.remainingHp}/${hit.maxHp} HP)`;
            this.eventAlertTimer = 1.1;
          }
        }
      }
    );

    this.ghost.update(dt, isPlaying, this.player.group.position);

    this.audio.updateContinuous(dt, {
      state: this.state,
      biomeId: this.currentBiomeId,
      surface: currentSurface,
      isPlaying: isPlaying && !isCatchSequence,
      isGrounded: this.player.isGrounded,
      speed: activeSpeed,
      pressure: this.ghost.pressure,
      chaseActive: this.chaseSequenceTimer > 0,
      ghostVisible: this.ghost.group.visible,
      ghostAiState: this.ghost.aiState,
      ghostX: this.ghost.group.position.x,
      bossActive: this.enemies.hasActiveType('brute'),
      playerX: this.player.group.position.x,
    });

    const chaseFactor = !isPlaying
      ? 0
      : Math.max(
          this.chaseSequenceTimer > 0 ? 0.85 : 0,
          this.ghost.pressure,
          this.ghost.aiState === 'lunging' || this.ghost.aiState === 'caught' ? 1 : 0
        );

    const combinedShake = Math.max(
      this.ghost.shakeIntensity,
      this.enemies.shakeIntensity
    );

    this.hauntedScene.update(
      dt,
      activeSpeed,
      isPlaying,
      this.player.group.position,
      combinedShake,
      this.distance,
      {
        chaseFactor,
        boostActive: this.boostTimer > 0,
        combatActive:
          this.player.combatStanceTimer > 0 || this.enemies.activeEnemies.length > 0,
        isCatchSequence,
      }
    );
    this.hauntedScene.render();

    const distortion = this.hauntedScene.graphicsPreset.postDistortion
      ? Math.min(
          0.42,
          Math.max(
            this.enemies.scareIntensity * 0.55,
            this.hitFlash * 0.45
          )
        )
      : 0;

    const dangerActive =
      this.ghost.pressure >= 0.46 ||
      this.ghost.aiState === 'lunging' ||
      this.ghost.aiState === 'reappearing' ||
      this.chaseSequenceTimer > 0;

    this.onHudUpdate({
      pressure: this.ghost.pressure,
      dangerActive,
      terrorIntensity: Math.max(
        this.ghost.terrorIntensity * 0.8,
        this.enemies.scareIntensity * 0.55,
        this.hitFlash * 0.75,
        this.chaseSequenceTimer > 0 ? 0.38 : 0
      ),
      distortionIntensity: distortion,
      aiState: this.ghost.aiState,
      aggression: this.ghost.aggression,
      distance: this.distance,
      score: Math.floor(this.score),
      coins: this.coins,
      combo: this.combo,
      multiplier: this.getMultiplier(),
      chapter: this.chapter,
      nearMisses: this.nearMisses,
      dodged: this.obstacles.dodgedCount,
      shieldTimer: this.shieldTimer,
      boostTimer: this.boostTimer,
      chaseActive: this.chaseSequenceTimer > 0,
      eventAlert: this.eventAlert,
      hitFlash: this.hitFlash,
      ammo: this.ammo,
      maxAmmo: this.maxAmmo,
      ammoEmptyFlash: this.ammoEmptyFlash,
      banishFlash: this.banishFlash,
      defeatedGhosts: this.defeatedGhosts,
      biomeName: this.currentBiomeName,
      activeRoute: this.obstacles.activeRoute,
      graphicsLevel: this.hauntedScene.graphicsLevel,
      gameMode: this.gameMode,
    });

    if (isCatchSequence && this.ghost.stateTimer <= 0) {
      this.state = 'caught';
      this.onStateChange(this.state);
    }

    this.rafId = requestAnimationFrame(this._tick);
  }

  dispose() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('blur', this._onBlur);
    window.removeEventListener('keydown', this._onKeyDown);
    this.canvas.removeEventListener('touchstart', this._onTouchStart);
    this.canvas.removeEventListener('touchmove', this._onTouchMove);
    this.canvas.removeEventListener('touchend', this._onTouchEnd);
    this.canvas.removeEventListener('touchcancel', this._onTouchEnd);
    this.player.dispose();
    this.ghost.dispose();
    this.obstacles.dispose();
    this.enemies.dispose();
    this.pickups.dispose();
    this.projectiles.dispose();
    this.hauntedScene.dispose();
    this.audio.dispose();
  }
}
