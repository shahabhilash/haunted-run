import { CONFIG } from './config.js';
import { HauntedScene } from './scene.js';
import { Player } from './player.js';
import { Ghost } from './ghost.js';
import { ObstacleManager } from './obstacles.js';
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
    this.rafId = null;
    this.lastTime = 0;
    this.touchStartX = null;
    this.touchStartY = null;
    this.activeTouchId = null;
    this.swipeHandled = false;

    this.currentSpeed = CONFIG.RUN_SPEED;
    this.distance = 0;
    this.currentBiomeId = CONFIG.BIOMES[0].id;
    this.currentBiomeName = CONFIG.BIOMES[0].name;
    this.hitCooldownTimer = 0;
    this.hitFlash = 0;
    this.eventAlert = null;
    this.eventAlertTimer = 0;

    this.audio = new SoundEffects();
    this.hauntedScene = new HauntedScene(canvas);
    this.player = new Player();
    this.ghost = new Ghost();
    this.hauntedScene.scene.add(this.player.group);
    this.hauntedScene.scene.add(this.ghost.group);

    this.obstacles = new ObstacleManager(this.hauntedScene.scene, {
      onGhostSummon: (_type, label) => {
        this.ghost.notifySummon();
        this.audio.playWarning();
        this.eventAlert = label;
        this.eventAlertTimer = 1.9;
      },
      onObstacleTrigger: (type) => this._playObstacleSound(type),
      onHit: (severity) => {
        this.hitCooldownTimer = 1.1;
        this.hitFlash = 1.0;
        this.audio.playStumble();
        this.ghost.registerMistake(severity);
      },
      onDodge: () => {
        this.ghost.registerCleanDodge(0.045);
      },
    });

    this._onResize = this._handleResize.bind(this);
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onTouchStart = this._handleTouchStart.bind(this);
    this._onTouchMove = this._handleTouchMove.bind(this);
    this._onTouchEnd = this._handleTouchEnd.bind(this);
    this._tick = this._loop.bind(this);

    window.addEventListener('resize', this._onResize);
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

  _playObstacleSound(type) {
    switch (type) {
      case 'fire_wall':
        this.audio.playFireWall();
        break;
      case 'falling_pillar':
      case 'collapsing_tunnel':
        this.audio.playStoneCrash();
        break;
      case 'falling_tree':
        this.audio.playTreeCrack();
        break;
      case 'shadow_barrier':
      case 'flying_spirits':
      case 'ghost_block':
        this.audio.playShadowWhoosh();
        break;
      case 'ghost_hands':
        this.audio.playGhostHands();
        break;
      case 'fog_attack':
        this.audio.playFogAttack();
        break;
      default:
        break;
    }
  }

  setMenuReady() {
    this.state = 'menu';
    this.player.reset();
    this.ghost.reset();
    this.obstacles.reset();
    this.onStateChange(this.state);
  }

  startRun() {
    this.audio.unlock();
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    this.currentSpeed = CONFIG.RUN_SPEED;
    this.distance = 0;
    this.currentBiomeId = CONFIG.BIOMES[0].id;
    this.currentBiomeName = CONFIG.BIOMES[0].name;
    this.hitCooldownTimer = 0;
    this.hitFlash = 0;
    this.eventAlert = null;
    this.eventAlertTimer = 0;

    this.player.reset();
    this.ghost.reset();
    this.obstacles.reset();
    this.hauntedScene.reset();
    this.state = 'playing';
    this.onStateChange(this.state);
  }

  returnToMenu() {
    this.state = 'menu';
    this.currentSpeed = CONFIG.RUN_SPEED;
    this.distance = 0;
    this.currentBiomeId = CONFIG.BIOMES[0].id;
    this.currentBiomeName = CONFIG.BIOMES[0].name;
    this.eventAlert = null;
    this.eventAlertTimer = 0;

    this.player.reset();
    this.ghost.reset();
    this.obstacles.reset();
    this.hauntedScene.reset();
    this.onStateChange(this.state);
  }

  _handleResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.hauntedScene.resize(width, height);
  }

  _handleKeyDown(event) {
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
        this.player.jump();
        this.audio.playJump();
        this.ghost.registerCleanDodge(0.02);
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        this.player.slide();
        this.audio.playSlide();
        this.ghost.registerCleanDodge(0.02);
      } else if (code === 'Escape') {
        this.returnToMenu();
      }
    } else if (
      (this.state === 'menu' || this.state === 'caught') &&
      (event.code === 'Enter' || event.code === 'Space')
    ) {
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
    if (this.state !== 'playing' || event.changedTouches.length === 0) return;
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
      this.player.jump();
      this.audio.playJump();
      this.ghost.registerCleanDodge(0.02);
    } else {
      this.player.slide();
      this.audio.playSlide();
      this.ghost.registerCleanDodge(0.02);
    }

    return true;
  }

  _handleTouchMove(event) {
    if (this.state !== 'playing' || this.activeTouchId === null) return;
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
    if (this.activeTouchId === null) return;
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
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    const isPlaying = this.state === 'playing';
    const isCatchSequence = isPlaying && this.ghost.aiState === 'caught';

    if (isPlaying && !isCatchSequence) {
      this.currentSpeed = Math.min(
        CONFIG.MAX_RUN_SPEED,
        this.currentSpeed + CONFIG.SPEED_RAMP_PER_SEC * dt
      );
      this.distance += this.currentSpeed * dt;
    }

    if (this.hitCooldownTimer > 0) {
      this.hitCooldownTimer = Math.max(0, this.hitCooldownTimer - dt);
    }
    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 2.4);
    }
    if (this.eventAlertTimer > 0) {
      this.eventAlertTimer = Math.max(0, this.eventAlertTimer - dt);
      if (this.eventAlertTimer === 0) {
        this.eventAlert = null;
      }
    }

    const activeBiome = this.hauntedScene.environment.getBiomeAtDistance(
      this.distance
    );
    if (isPlaying && activeBiome.id !== this.currentBiomeId) {
      this.currentBiomeId = activeBiome.id;
      this.currentBiomeName = activeBiome.name;
      this.eventAlert = `Entering ${activeBiome.name}`;
      this.eventAlertTimer = 2.4;
    }

    const speed = isPlaying && !isCatchSequence ? this.currentSpeed : 0;

    this.player.update(dt, isPlaying && !isCatchSequence);
    const playerBox = this.player.getCollisionBounds();

    this.obstacles.update(
      dt,
      speed,
      isPlaying && !isCatchSequence,
      this.distance,
      playerBox,
      this.hitCooldownTimer > 0,
      this.currentBiomeId
    );

    this.ghost.update(dt, isPlaying, this.player.group.position);
    this.hauntedScene.update(
      dt,
      speed,
      isPlaying,
      this.player.group.position,
      this.ghost.shakeIntensity,
      this.distance
    );
    this.hauntedScene.render();

    this.onHudUpdate({
      pressure: this.ghost.pressure,
      terrorIntensity: Math.max(this.ghost.terrorIntensity, this.hitFlash * 0.85),
      aiState: this.ghost.aiState,
      aggression: this.ghost.aggression,
      distance: this.distance,
      dodged: this.obstacles.dodgedCount,
      eventAlert: this.eventAlert,
      hitFlash: this.hitFlash,
      biomeName: this.currentBiomeName,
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
    window.removeEventListener('keydown', this._onKeyDown);
    this.canvas.removeEventListener('touchstart', this._onTouchStart);
    this.canvas.removeEventListener('touchmove', this._onTouchMove);
    this.canvas.removeEventListener('touchend', this._onTouchEnd);
    this.canvas.removeEventListener('touchcancel', this._onTouchEnd);
    this.player.dispose();
    this.ghost.dispose();
    this.obstacles.dispose();
    this.hauntedScene.dispose();
    this.audio.dispose();
  }
}
