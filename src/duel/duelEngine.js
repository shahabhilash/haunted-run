import * as THREE from 'three';
import { DuelArena } from './arena.js';
import { DuelPlayerController } from './fighter.js';
import { DuelOpponent } from './opponents.js';

/**
 * Standalone Controller for NIGHTMARE DUEL (1v1 Horror Arena Mode).
 * Shares only the WebGLRenderer and SoundEffects engine with Haunted Run;
 * keeps all arena, fighter, round, and combat state 100% separate and in-memory.
 */
export class DuelEngine {
  /**
   * @param {THREE.WebGLRenderer} renderer
   * @param {import('../audio.js').SoundEffects} audio
   * @param {{ onStateChange?: (s: string) => void, onHudUpdate?: (h: any) => void }} [callbacks]
   */
  constructor(renderer, audio, callbacks = {}) {
    this.renderer = renderer;
    this.audio = audio;
    this.onStateChange = callbacks.onStateChange || (() => {});
    this.onHudUpdate = callbacks.onHudUpdate || (() => {});

    this.active = false;
    this.state = 'idle'; // idle | round_intro | fighting | round_end | victory | defeat | paused
    this.rafId = null;
    this.lastTime = 0;

    this.arena = new DuelArena();
    this.camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.1, 160);
    this._camPos = new THREE.Vector3(0, 3.2, 7.6);
    this._camLookAt = new THREE.Vector3(0, 1.2, -1);
    this._desiredCamPos = new THREE.Vector3();
    this._desiredLook = new THREE.Vector3();

    this.fighter = new DuelPlayerController();
    this.arena.scene.add(this.fighter.group);

    this.selectedBossId = 'temple_guardian';
    this.opponent = null;

    // Best-of-three round state (purely in-memory)
    this.round = 1;
    this.playerWins = 0;
    this.enemyWins = 0;
    this.roundTimer = 45;
    this.phaseTimer = 0;
    this.bannerText = '';

    // Cinematic feel: hit-stop, camera shake, slow-motion finisher
    this.hitStopTimer = 0;
    this.shakeIntensity = 0;
    this.slowMoTimer = 0;
    this.timeScale = 1.0;

    // Pooled restrained impact spark/debris bursts
    this.hitSparks = [];
    this.sparkPool = [];
    this._initHitSparks();

    // Desktop & mobile virtual input state (in-memory)
    this.keys = new Set();
    this.virtualMove = { x: 0, z: 0 };

    this._tick = this._loop.bind(this);
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onBlur = this._handleBlur.bind(this);
    this._onMouseDown = this._handleMouseDown.bind(this);
    this._onContextMenu = (e) => {
      if (this.active && this.state === 'fighting') e.preventDefault();
    };
  }

  _initHitSparks() {
    this._sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
    this._sparkMat = new THREE.MeshBasicMaterial({
      color: 0xdcc29e,
      transparent: true,
      opacity: 0.9,
    });
    for (let i = 0; i < 6; i++) {
      const grp = new THREE.Group();
      const chunks = [];
      for (let c = 0; c < 7; c++) {
        const m = new THREE.Mesh(this._sparkGeo, this._sparkMat);
        grp.add(m);
        const a = (c / 7) * Math.PI * 2;
        chunks.push({ mesh: m, vx: Math.cos(a) * 3.2, vy: 2.0 + (c % 3) * 0.8, vz: Math.sin(a) * 3.2, curVy: 0 });
      }
      this.sparkPool.push({ grp, chunks, timer: 0 });
    }
  }

  _spawnHitSparks(x, y, z) {
    const fx = this.sparkPool.length > 0 ? this.sparkPool.pop() : null;
    if (!fx) return;
    fx.timer = 0.28;
    fx.grp.position.set(x, y, z);
    for (const c of fx.chunks) {
      c.mesh.position.set(0, 0, 0);
      c.curVy = c.vy;
    }
    this.arena.scene.add(fx.grp);
    this.hitSparks.push(fx);
  }

  setBoss(bossId) {
    this.selectedBossId = bossId;
  }

  _attachListeners() {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('contextmenu', this._onContextMenu);
  }

  _detachListeners() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('contextmenu', this._onContextMenu);
  }

  _handleBlur() {
    this.keys.clear();
    this.virtualMove.x = 0;
    this.virtualMove.z = 0;
    this.fighter.setBlock(false);
  }

  startMatch(bossId = this.selectedBossId) {
    this.selectedBossId = bossId;
    if (this.opponent) {
      this.arena.scene.remove(this.opponent.group);
      this.opponent.dispose();
    }
    this.opponent = new DuelOpponent(this.selectedBossId);
    this.arena.scene.add(this.opponent.group);

    this.active = true;
    this.round = 1;
    this.playerWins = 0;
    this.enemyWins = 0;
    this.keys.clear();
    this.virtualMove = { x: 0, z: 0 };

    this._attachListeners();
    this.audio.unlock();
    if (typeof this.audio.setMode === 'function') this.audio.setMode('duel');
    this.audio.setPaused(false);
    this.resize(window.innerWidth, window.innerHeight);

    this._beginRound();

    if (this.rafId === null) {
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this._tick);
    }
  }

  _beginRound() {
    this.fighter.reset(0, 3.2);
    this.opponent.reset(0, -3.4);
    this.roundTimer = 45;
    this.hitStopTimer = 0;
    this.slowMoTimer = 0;
    this.timeScale = 1.0;
    this.shakeIntensity = 0;
    this.state = 'round_intro';
    this.phaseTimer = 1.25;
    this.bannerText = `Round ${this.round}`;
    this.audio.playRoundBell();
    this.onStateChange(this.state);
  }

  stopMatch() {
    this.active = false;
    this.state = 'idle';
    this.round = 1;
    this.playerWins = 0;
    this.enemyWins = 0;
    this.roundTimer = 45;
    this.slowMoTimer = 0;
    this.timeScale = 1.0;
    this.hitStopTimer = 0;
    this.shakeIntensity = 0;
    this.keys.clear();
    this.virtualMove = { x: 0, z: 0 };
    while (this.hitSparks.length > 0) {
      const fx = this.hitSparks.pop();
      this.arena.scene.remove(fx.grp);
      this.sparkPool.push(fx);
    }
    this.fighter.reset(0, 3.2);
    if (typeof this.audio.setMode === 'function') this.audio.setMode('run');
    this._detachListeners();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.onStateChange('idle');
  }

  pauseMatch() {
    if (this.state !== 'fighting' && this.state !== 'round_intro') return;
    this._prePauseState = this.state;
    this.state = 'paused';
    this.audio.setPaused(true);
    this.onStateChange('paused');
  }

  resumeMatch() {
    if (this.state !== 'paused') return;
    this.audio.unlock();
    this.audio.setPaused(false);
    this.lastTime = performance.now();
    this.state = this._prePauseState || 'fighting';
    this.onStateChange(this.state);
  }

  resize(width, height) {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  // Public action triggers shared across Keyboard, Mouse, and Mobile Buttons
  triggerLightAttack() {
    if (!this.active || this.state !== 'fighting') return false;
    const spec = this.fighter.startLightAttack();
    if (spec && this.opponent) {
      this.opponent.reactToPlayerAttack(false);
    }
    return Boolean(spec);
  }

  triggerHeavyAttack() {
    if (!this.active || this.state !== 'fighting') return false;
    const spec = this.fighter.startHeavyAttack();
    if (spec && this.opponent) {
      this.opponent.reactToPlayerAttack(true);
    }
    return Boolean(spec);
  }

  triggerSpecialAttack() {
    if (!this.active || this.state !== 'fighting') return false;
    const spec = this.fighter.startSpecialAttack();
    if (spec) {
      this.audio.playSpecialStrike(0);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
      if (this.opponent) this.opponent.reactToPlayerAttack(true);
    }
    return Boolean(spec);
  }

  triggerDodge() {
    if (!this.active || this.state !== 'fighting') return false;
    const move = this._getMoveVector();
    const ok = this.fighter.startDodge(move.x, move.z);
    if (ok) this.audio.playDodgeWhoosh(0);
    return ok;
  }

  setBlock(active) {
    if (!this.active) return;
    this.fighter.setBlock(active);
  }

  setVirtualMove(x, z) {
    this.virtualMove.x = x;
    this.virtualMove.z = z;
  }

  _getMoveVector() {
    let x = this.virtualMove.x;
    let z = this.virtualMove.z;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    return { x, z };
  }

  _handleKeyDown(e) {
    if (!this.active) return;
    const code = e.code;

    if (code === 'Escape' || code === 'KeyP') {
      if (this.state === 'fighting' || this.state === 'round_intro') this.pauseMatch();
      else if (this.state === 'paused') this.resumeMatch();
      return;
    }

    if (
      (this.state === 'victory' || this.state === 'defeat') &&
      (code === 'Enter' || code === 'Space')
    ) {
      e.preventDefault();
      this.startMatch(this.selectedBossId);
      return;
    }

    if (this.state !== 'fighting') return;

    if (code === 'Space') {
      e.preventDefault();
      if (!e.repeat) this.triggerDodge();
    } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyL') {
      this.setBlock(true);
    } else if (!e.repeat && code === 'KeyJ') {
      this.triggerLightAttack();
    } else if (!e.repeat && code === 'KeyK') {
      this.triggerHeavyAttack();
    } else if (!e.repeat && code === 'KeyE') {
      this.triggerSpecialAttack();
    } else {
      this.keys.add(code);
    }
  }

  _handleKeyUp(e) {
    this.keys.delete(e.code);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL') {
      this.setBlock(false);
    }
  }

  _handleMouseDown(e) {
    if (!this.active || this.state !== 'fighting') return;
    // Ignore clicks on UI buttons (Pause, Sound, etc.)
    if (e.target && e.target.closest && e.target.closest('button, input, .menu-panel')) {
      return;
    }
    if (e.button === 0) {
      this.triggerLightAttack();
    } else if (e.button === 2) {
      this.triggerHeavyAttack();
    }
  }

  _loop(now) {
    if (!this.active) return;
    const rawDt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.state === 'paused') {
      this.renderer.render(this.arena.scene, this.camera);
      this.rafId = requestAnimationFrame(this._tick);
      return;
    }

    // Brief hit-stop freeze on solid combat impacts for weighty melee feedback
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
      this._updateCamera(rawDt);
      this.renderer.render(this.arena.scene, this.camera);
      this.rafId = requestAnimationFrame(this._tick);
      return;
    }

    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
      this.timeScale = this.slowMoTimer > 0 ? 0.28 : 1.0;
    } else {
      this.timeScale = 1.0;
    }

    const dt = rawDt * this.timeScale;
    this.arena.update(dt);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - rawDt * 2.2);

    // Update debris sparks
    for (let i = this.hitSparks.length - 1; i >= 0; i--) {
      const fx = this.hitSparks[i];
      fx.timer -= rawDt;
      for (const c of fx.chunks) {
        c.curVy -= 14 * rawDt;
        c.mesh.position.x += c.vx * rawDt;
        c.mesh.position.y += c.curVy * rawDt;
        c.mesh.position.z += c.vz * rawDt;
      }
      if (fx.timer <= 0) {
        this.arena.scene.remove(fx.grp);
        this.hitSparks.splice(i, 1);
        this.sparkPool.push(fx);
      }
    }

    if (this.state === 'round_intro') {
      this.phaseTimer -= rawDt;
      this.fighter.update(dt, { x: 0, z: 0 }, this.opponent.group.position, this.arena.arenaRadius, false);
      this.opponent.update(dt, this.fighter.group.position, this.arena.arenaRadius, false);
      if (this.phaseTimer <= 0) {
        this.state = 'fighting';
        this.bannerText = '';
        this.onStateChange('fighting');
      }
    } else if (this.state === 'fighting') {
      this.roundTimer = Math.max(0, this.roundTimer - dt);
      const move = this._getMoveVector();

      const pHit = this.fighter.update(
        dt,
        move,
        this.opponent.group.position,
        this.arena.arenaRadius,
        true
      );
      const eHit = this.opponent.update(
        dt,
        this.fighter.group.position,
        this.arena.arenaRadius,
        true,
        {
          onGrowl: (freq) => this.audio.playEnemyGrowl(freq, 0.25),
        }
      );

      // Resolve player outgoing strike against boss
      if (pHit) {
        const res = this.opponent.takeDamage({
          damage: pHit.damage,
          heavy: pHit.heavy,
          forceBreakGuard: pHit.breakGuard,
          attackerPos: pHit.attackerPos,
        });
        const ox = this.opponent.group.position.x;
        const oz = this.opponent.group.position.z;
        if (res === 'blocked') {
          this.audio.playBlockClang(0);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.2);
        } else if (res === 'dodged') {
          this.audio.playDodgeWhoosh(0);
        } else {
          this.fighter.comboHits += 1;
          this.fighter.comboTimer = 2.0;
          this.hitStopTimer = pHit.heavy ? 0.055 : 0.032;
          this.shakeIntensity = Math.max(this.shakeIntensity, pHit.heavy ? 0.45 : 0.25);
          this._spawnHitSparks(ox, 1.35, oz);
          if (pHit.kind === 'kick' || pHit.kind === 'heavy' || pHit.kind === 'special') {
            this.audio.playHeavyImpact(0);
          } else {
            this.audio.playPunchImpact(0);
          }
        }
      }

      // Resolve enemy outgoing strike against protagonist
      if (eHit && this.opponent.hp > 0) {
        const res = this.fighter.receiveHit(eHit);
        const px = this.fighter.group.position.x;
        const pz = this.fighter.group.position.z;
        if (res === 'blocked' || res === 'parried') {
          this.audio.playBlockClang(0);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
        } else if (res === 'dodged') {
          this.audio.playDodgeWhoosh(0);
        } else {
          this.hitStopTimer = eHit.heavy ? 0.05 : 0.03;
          this.shakeIntensity = Math.max(this.shakeIntensity, eHit.heavy ? 0.48 : 0.28);
          this._spawnHitSparks(px, 1.25, pz);
          if (eHit.heavy) this.audio.playHeavyImpact(0);
          else this.audio.playPunchImpact(0);
        }
      }

      // Soft body-separation push so fighters never clip inside one another
      const sepDx = this.opponent.group.position.x - this.fighter.group.position.x;
      const sepDz = this.opponent.group.position.z - this.fighter.group.position.z;
      const sepDist = Math.hypot(sepDx, sepDz);
      if (sepDist > 0.001 && sepDist < 1.15) {
        const pushOut = (1.15 - sepDist) * 0.5;
        const nx = sepDx / sepDist;
        const nz = sepDz / sepDist;
        this.fighter.group.position.x -= nx * pushOut;
        this.fighter.group.position.z -= nz * pushOut;
        this.opponent.group.position.x += nx * pushOut;
        this.opponent.group.position.z += nz * pushOut;
      }

      // Ambient combat horror music heartbeat pulse
      this.audio.updateContinuous(dt, {
        state: 'playing',
        biomeId: 'cursed_temple',
        surface: 'stone',
        isPlaying: true,
        isGrounded: true,
        speed: 0,
        pressure: Math.max(0.45, 1 - this.fighter.hp / 100),
        chaseActive: this.opponent.hp / this.opponent.maxHp < 0.5,
        ghostVisible: false,
        bossActive: true,
      });

      // Check round end condition (KO or round timer expired)
      if (this.opponent.hp <= 0 || this.fighter.hp <= 0 || this.roundTimer <= 0) {
        const playerWonRound =
          this.opponent.hp <= 0 ||
          (this.fighter.hp > 0 &&
            this.fighter.hp / this.fighter.maxHp >=
              this.opponent.hp / this.opponent.maxHp);

        if (playerWonRound) {
          this.playerWins += 1;
          this.fighter.state = 'victory';
          this.bannerText = this.playerWins >= 2 ? 'VICTORY' : 'ROUND WON';
          this.audio.playVictorySting();
        } else {
          this.enemyWins += 1;
          this.opponent.state = 'victory';
          this.bannerText = this.enemyWins >= 2 ? 'DEFEATED' : 'ROUND LOST';
          this.audio.playGameOver();
        }

        if (this.opponent.hp <= 0 || this.fighter.hp <= 0) {
          this.slowMoTimer = 0.78;
        }
        this.state = 'round_end';
        this.phaseTimer = 1.65;
        this.onStateChange('round_end');
      }
    } else if (this.state === 'round_end') {
      this.phaseTimer -= rawDt;
      this.fighter.update(dt, { x: 0, z: 0 }, this.opponent.group.position, this.arena.arenaRadius, false);
      this.opponent.update(dt, this.fighter.group.position, this.arena.arenaRadius, false);
      if (this.phaseTimer <= 0) {
        if (this.playerWins >= 2) {
          this.state = 'victory';
          this.onStateChange('victory');
        } else if (this.enemyWins >= 2) {
          this.state = 'defeat';
          this.onStateChange('defeat');
        } else {
          this.round += 1;
          this._beginRound();
        }
      }
    }

    this._updateCamera(rawDt);
    this.renderer.render(this.arena.scene, this.camera);

    this.onHudUpdate({
      state: this.state,
      round: this.round,
      roundTimer: this.roundTimer,
      playerHp: this.fighter.hp,
      playerMaxHp: this.fighter.maxHp,
      playerStamina: this.fighter.stamina,
      playerMaxStamina: this.fighter.maxStamina,
      specialCooldown: this.fighter.specialCooldown,
      playerWins: this.playerWins,
      enemyWins: this.enemyWins,
      enemyName: this.opponent ? this.opponent.cfg.name : '',
      enemyHp: this.opponent ? this.opponent.hp : 0,
      enemyMaxHp: this.opponent ? this.opponent.maxHp : 100,
      comboHits: this.fighter.comboHits,
      bannerText: this.bannerText,
    });

    this.rafId = requestAnimationFrame(this._tick);
  }

  _updateCamera(dt) {
    if (!this.opponent) return;
    const px = this.fighter.group.position.x;
    const pz = this.fighter.group.position.z;
    const ex = this.opponent.group.position.x;
    const ez = this.opponent.group.position.z;

    const midX = (px + ex) * 0.5;
    const midZ = (pz + ez) * 0.5;
    const dx = ex - px;
    const dz = ez - pz;
    const dist = Math.hypot(dx, dz) || 1;
    const dirX = dx / dist;
    const dirZ = dz / dist;

    // Over-right-shoulder cinematic framing keeping protagonist's full body AND towering boss visible
    const sideX = -dirZ;
    const sideZ = dirX;
    const camBack = this.slowMoTimer > 0 ? 4.2 : Math.max(4.8, 3.6 + dist * 0.35);

    this._desiredCamPos.set(
      px - dirX * camBack + sideX * 1.45,
      this.slowMoTimer > 0 ? 2.1 : 2.85,
      pz - dirZ * camBack + sideZ * 1.45
    );
    this._desiredLook.set(midX, 1.32, midZ);

    const alpha = 1 - Math.exp(-7.5 * dt);
    this._camPos.lerp(this._desiredCamPos, alpha);
    this._camLookAt.lerp(this._desiredLook, alpha);

    this.camera.position.copy(this._camPos);
    if (this.shakeIntensity > 0.01) {
      this.camera.position.x += Math.sin(this.arena.elapsed * 58) * this.shakeIntensity * 0.14;
      this.camera.position.y += Math.cos(this.arena.elapsed * 64) * this.shakeIntensity * 0.1;
    }
    this.camera.lookAt(this._camLookAt);
  }

  dispose() {
    this.stopMatch();
    if (this.opponent) {
      this.opponent.dispose();
      this.opponent = null;
    }
    this.fighter.dispose();
    this.arena.dispose();
    if (this._sparkGeo) this._sparkGeo.dispose();
    if (this._sparkMat) this._sparkMat.dispose();
  }
}
