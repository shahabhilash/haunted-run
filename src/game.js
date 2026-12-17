import { CONFIG } from './config.js';
import { HauntedScene } from './scene.js';
import { Player } from './player.js';

export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{ onStateChange?: (state: string) => void }} [callbacks]
   */
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.onStateChange = callbacks.onStateChange || (() => {});

    // Purely in-memory state (never persisted)
    this.state = 'loading';
    this.rafId = null;
    this.lastTime = 0;
    this.touchStartX = null;
    this.touchStartY = null;

    this.hauntedScene = new HauntedScene(canvas);
    this.player = new Player();
    this.hauntedScene.scene.add(this.player.group);

    this._onResize = this._handleResize.bind(this);
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onTouchStart = this._handleTouchStart.bind(this);
    this._onTouchEnd = this._handleTouchEnd.bind(this);
    this._tick = this._loop.bind(this);

    window.addEventListener('resize', this._onResize);
    window.addEventListener('keydown', this._onKeyDown);
    this.canvas.addEventListener('touchstart', this._onTouchStart, {
      passive: true,
    });
    this.canvas.addEventListener('touchend', this._onTouchEnd, {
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

  setMenuReady() {
    this.state = 'menu';
    this.player.reset();
    this.onStateChange(this.state);
  }

  startRun() {
    this.player.reset();
    this.state = 'playing';
    this.onStateChange(this.state);
  }

  returnToMenu() {
    this.state = 'menu';
    this.player.reset();
    this.onStateChange(this.state);
  }

  _handleResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.hauntedScene.resize(width, height);
  }

  _handleKeyDown(event) {
    if (this.state === 'playing') {
      if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
        this.player.moveLeft();
      } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
        this.player.moveRight();
      } else if (event.code === 'Escape') {
        this.returnToMenu();
      }
    } else if (this.state === 'menu' && (event.code === 'Enter' || event.code === 'Space')) {
      event.preventDefault();
      this.startRun();
    }
  }

  _handleTouchStart(event) {
    if (this.state !== 'playing' || event.touches.length === 0) return;
    this.touchStartX = event.touches[0].clientX;
    this.touchStartY = event.touches[0].clientY;
  }

  _handleTouchEnd(event) {
    if (
      this.state !== 'playing' ||
      this.touchStartX === null ||
      event.changedTouches.length === 0
    ) {
      return;
    }

    const dx = event.changedTouches[0].clientX - this.touchStartX;
    const dy = event.changedTouches[0].clientY - this.touchStartY;
    this.touchStartX = null;
    this.touchStartY = null;

    // Require clear horizontal swipe
    if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) {
        this.player.moveLeft();
      } else {
        this.player.moveRight();
      }
    }
  }

  _loop(now) {
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    const isPlaying = this.state === 'playing';
    const speed = isPlaying ? CONFIG.RUN_SPEED : 0;

    this.player.update(dt, isPlaying);
    this.hauntedScene.update(
      dt,
      speed,
      isPlaying,
      this.player.group.position
    );
    this.hauntedScene.render();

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
    this.canvas.removeEventListener('touchend', this._onTouchEnd);
    this.player.dispose();
    this.hauntedScene.dispose();
  }
}
