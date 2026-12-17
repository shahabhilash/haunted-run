import * as THREE from 'three';
import { Player } from '../player.js';

export const PLAYER_ATTACK_SPECS = {
  light1: {
    duration: 0.34,
    activeStart: 0.1,
    activeEnd: 0.22,
    damage: 11,
    staminaCost: 9,
    reach: 2.25,
    push: 2.5,
    heavy: false,
    breakGuard: false,
    kind: 'punch_l',
  },
  light2: {
    duration: 0.36,
    activeStart: 0.11,
    activeEnd: 0.24,
    damage: 14,
    staminaCost: 10,
    reach: 2.35,
    push: 3.2,
    heavy: false,
    breakGuard: false,
    kind: 'punch_r',
  },
  light3: {
    duration: 0.44,
    activeStart: 0.14,
    activeEnd: 0.28,
    damage: 19,
    staminaCost: 12,
    reach: 2.55,
    push: 5.0,
    heavy: false,
    breakGuard: false,
    kind: 'kick',
  },
  heavy: {
    duration: 0.62,
    activeStart: 0.24,
    activeEnd: 0.4,
    damage: 26,
    staminaCost: 22,
    reach: 2.75,
    push: 7.2,
    heavy: true,
    breakGuard: true,
    kind: 'heavy',
  },
  special: {
    duration: 0.56,
    activeStart: 0.18,
    activeEnd: 0.36,
    damage: 36,
    staminaCost: 30,
    reach: 3.1,
    push: 8.5,
    heavy: true,
    breakGuard: true,
    kind: 'special',
  },
};

/**
 * Wraps the realistic human Player protagonist for 3D arena 1v1 fighting.
 * Supports directional WASD/joystick locomotion, 3-hit light combos, heavy strikes,
 * directional dodge with i-frames, block/parry counterattacks, stamina, and hit detection windows.
 */
export class DuelPlayerController {
  constructor() {
    this.player = new Player();
    this.group = this.player.group;

    this.maxHp = 100;
    this.hp = 100;
    this.maxStamina = 100;
    this.stamina = 100;
    this.specialCooldown = 0;

    this.state = 'idle'; // idle | move | attack | block | dodge | hit | ko | victory
    this.attackId = 'light1';
    this.attackElapsed = 0;
    this.hasHitThisAttack = false;
    this.lightComboStep = 0;
    this.comboResetTimer = 0;

    this.comboHits = 0;
    this.comboTimer = 0;
    this.counterWindowTimer = 0;

    this.blockHeld = false;
    this.blockStartTime = 0;
    this.dodgeTimer = 0;
    this.dodgeInvulnTimer = 0;
    this.dodgeVx = 0;
    this.dodgeVz = 0;
    this.hitTimer = 0;
    this.velX = 0;
    this.velZ = 0;

    this.facingYaw = 0;
    this.stridePhase = 0;
    this.walkSpeed = 4.6;
  }

  reset(x = 0, z = 3.2) {
    this.player.reset();
    this.group.position.set(x, 0, z);
    this.facingYaw = 0; // faces -Z toward opponent
    this.group.rotation.set(0, this.facingYaw, 0);

    this.hp = this.maxHp;
    this.stamina = this.maxStamina;
    this.specialCooldown = 0;
    this.state = 'idle';
    this.attackElapsed = 0;
    this.hasHitThisAttack = false;
    this.lightComboStep = 0;
    this.comboResetTimer = 0;
    this.comboHits = 0;
    this.comboTimer = 0;
    this.counterWindowTimer = 0;
    this.blockHeld = false;
    this.dodgeTimer = 0;
    this.dodgeInvulnTimer = 0;
    this.hitTimer = 0;
    this.velX = 0;
    this.velZ = 0;
    this.stridePhase = 0;
  }

  setBlock(active) {
    const next = Boolean(active);
    if (next && !this.blockHeld && this.state !== 'ko' && this.state !== 'attack' && this.state !== 'dodge') {
      this.blockStartTime = this.player.animTime;
    }
    this.blockHeld = next;
  }

  startLightAttack() {
    if (this.state === 'ko' || this.state === 'hit' || this.state === 'dodge') {
      return null;
    }
    // Allow crisp canceling near end of light attack for 3-hit punch->punch->kick combo
    if (this.state === 'attack') {
      const curSpec = PLAYER_ATTACK_SPECS[this.attackId];
      if (this.attackElapsed < curSpec.activeEnd || this.attackId === 'light3') {
        return null;
      }
    }

    const step = (this.lightComboStep % 3) + 1;
    const id = `light${step}`;
    const spec = PLAYER_ATTACK_SPECS[id];
    if (this.stamina < spec.staminaCost) return null;

    this.stamina -= spec.staminaCost;
    this.lightComboStep = step;
    this.comboResetTimer = 0.95;
    this.attackId = id;
    this.attackElapsed = 0;
    this.hasHitThisAttack = false;
    this.state = 'attack';
    return spec;
  }

  startHeavyAttack() {
    if (this.state === 'ko' || this.state === 'hit' || this.state === 'dodge' || this.state === 'attack') {
      return null;
    }
    const spec = PLAYER_ATTACK_SPECS.heavy;
    if (this.stamina < spec.staminaCost) return null;

    this.stamina -= spec.staminaCost;
    this.lightComboStep = 0;
    this.attackId = 'heavy';
    this.attackElapsed = 0;
    this.hasHitThisAttack = false;
    this.state = 'attack';
    return spec;
  }

  startSpecialAttack() {
    if (
      this.state === 'ko' ||
      this.state === 'hit' ||
      this.state === 'dodge' ||
      this.state === 'attack' ||
      this.specialCooldown > 0
    ) {
      return null;
    }
    const spec = PLAYER_ATTACK_SPECS.special;
    if (this.stamina < spec.staminaCost) return null;

    this.stamina -= spec.staminaCost;
    this.specialCooldown = 7.5;
    this.lightComboStep = 0;
    this.attackId = 'special';
    this.attackElapsed = 0;
    this.hasHitThisAttack = false;
    this.state = 'attack';

    // Surge forward along facing direction (-Z rotated by facingYaw)
    const fx = -Math.sin(this.facingYaw);
    const fz = -Math.cos(this.facingYaw);
    this.velX += fx * 6.5;
    this.velZ += fz * 6.5;
    return spec;
  }

  startDodge(moveX = 0, moveZ = 1) {
    if (this.state === 'ko' || this.state === 'dodge' || this.state === 'hit') {
      return false;
    }
    if (this.stamina < 16) return false;
    this.stamina -= 16;
    this.state = 'dodge';
    this.dodgeTimer = 0.28;
    this.dodgeInvulnTimer = 0.26;

    // Move along world-relative input or step backward if stationary
    let dx = moveX;
    let dz = moveZ;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) {
      dx = Math.sin(this.facingYaw);
      dz = Math.cos(this.facingYaw);
    } else {
      dx /= len;
      dz /= len;
    }
    this.dodgeVx = dx * 9.5;
    this.dodgeVz = dz * 9.5;
    return true;
  }

  receiveHit({ damage, heavy, push, attackerPos }) {
    if (this.hp <= 0 || this.state === 'ko') return 'ko';
    if (this.dodgeInvulnTimer > 0) {
      this.counterWindowTimer = 0.75; // Timed dodge unlocks boosted counterattack
      return 'dodged';
    }

    const dx = this.group.position.x - attackerPos.x;
    const dz = this.group.position.z - attackerPos.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len;
    const nz = dz / len;

    if (this.state === 'block' || this.blockHeld) {
      const perfectBlock = this.player.animTime - this.blockStartTime < 0.26;
      const chip = perfectBlock ? 0 : Math.max(2, Math.round(damage * 0.2));
      this.hp = Math.max(0, this.hp - chip);
      this.stamina = Math.max(0, this.stamina - (heavy ? 18 : 8));
      this.velX += nx * (push * 0.35);
      this.velZ += nz * (push * 0.35);
      if (perfectBlock) {
        this.counterWindowTimer = 0.75;
      }
      if (this.hp <= 0) {
        this._enterKO();
        return 'ko';
      }
      return perfectBlock ? 'parried' : 'blocked';
    }

    this.hp = Math.max(0, this.hp - damage);
    this.comboHits = 0;
    this.velX += nx * push;
    this.velZ += nz * push;

    if (this.hp <= 0) {
      this._enterKO();
      return 'ko';
    }

    this.state = 'hit';
    this.hitTimer = heavy ? 0.34 : 0.2;
    this.player.triggerStumble();
    return 'hit';
  }

  _enterKO() {
    this.state = 'ko';
    this.player.triggerFall();
  }

  /**
   * Advances fighter movement, stamina regen, knockback, and animation-window strike checks.
   * Returns active attack hit info strictly inside [activeStart, activeEnd], else null.
   */
  update(dt, moveInput, opponentPos, arenaRadius = 8.0, canFight = true) {
    this.player.animTime += dt;
    if (this.specialCooldown > 0) this.specialCooldown = Math.max(0, this.specialCooldown - dt);
    if (this.comboResetTimer > 0) {
      this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
      if (this.comboResetTimer === 0) this.lightComboStep = 0;
    }
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.comboHits = 0;
    }
    if (this.counterWindowTimer > 0) {
      this.counterWindowTimer = Math.max(0, this.counterWindowTimer - dt);
    }
    if (this.dodgeInvulnTimer > 0) {
      this.dodgeInvulnTimer = Math.max(0, this.dodgeInvulnTimer - dt);
    }

    // Lantern ambient glow
    this.player.lanternLight.intensity = 3.2 + Math.sin(this.player.animTime * 9.5) * 0.3;

    // Knockback friction + circular boundary clamp
    const damp = Math.exp(-9.0 * dt);
    this.group.position.x += this.velX * dt;
    this.group.position.z += this.velZ * dt;
    this.velX *= damp;
    this.velZ *= damp;

    const r = Math.hypot(this.group.position.x, this.group.position.z);
    if (r > arenaRadius) {
      const s = arenaRadius / r;
      this.group.position.x *= s;
      this.group.position.z *= s;
    }

    if (this.state === 'ko') {
      this.player._updateFallingAnimation(dt);
      return null;
    }

    if (this.state === 'victory') {
      this._animateVictory(dt);
      return null;
    }

    // Auto-orient toward opponent cleanly during combat
    const toOppX = opponentPos.x - this.group.position.x;
    const toOppZ = opponentPos.z - this.group.position.z;
    const dist = Math.hypot(toOppX, toOppZ);
    const desiredYaw = Math.atan2(-toOppX, -toOppZ);
    let yawDiff = desiredYaw - this.facingYaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    this.facingYaw += yawDiff * Math.min(1, dt * 12);
    this.group.rotation.y = this.facingYaw;

    if (!canFight) {
      this.player._updateIdleAnimation(dt);
      return null;
    }

    // Stamina regeneration
    const isIdleOrMove = this.state === 'idle' || this.state === 'move';
    const isBlocking = this.state === 'block';
    if (isIdleOrMove) {
      this.stamina = Math.min(this.maxStamina, this.stamina + 23 * dt);
    } else if (isBlocking) {
      this.stamina = Math.min(this.maxStamina, this.stamina + 7 * dt);
    }

    let outgoingHit = null;
    let moving = false;

    if (this.state === 'dodge') {
      this.dodgeTimer -= dt;
      this.group.position.x += this.dodgeVx * dt;
      this.group.position.z += this.dodgeVz * dt;
      if (this.dodgeTimer <= 0) {
        this.state = 'idle';
      }
    } else if (this.state === 'hit') {
      this.hitTimer -= dt;
      if (this.hitTimer <= 0) {
        this.state = 'idle';
      }
    } else if (this.state === 'attack') {
      const spec = PLAYER_ATTACK_SPECS[this.attackId];
      this.attackElapsed += dt;

      // Subtle forward step-in on strike start
      if (this.attackElapsed < spec.activeStart && dist > 1.35) {
        const nx = toOppX / (dist || 1);
        const nz = toOppZ / (dist || 1);
        this.group.position.x += nx * 1.8 * dt;
        this.group.position.z += nz * 1.8 * dt;
      }

      // Animation-driven hit window check
      if (
        !this.hasHitThisAttack &&
        this.attackElapsed >= spec.activeStart &&
        this.attackElapsed <= spec.activeEnd &&
        dist <= spec.reach
      ) {
        this.hasHitThisAttack = true;
        const counterMult = this.counterWindowTimer > 0 ? 1.45 : 1.0;
        if (this.counterWindowTimer > 0) this.counterWindowTimer = 0;
        const comboBonus = 1 + Math.min(0.4, this.comboHits * 0.08);
        outgoingHit = {
          damage: Math.round(spec.damage * counterMult * comboBonus),
          heavy: spec.heavy,
          breakGuard: spec.breakGuard,
          push: spec.push,
          kind: spec.kind,
          wasCounter: counterMult > 1,
          attackerPos: this.group.position,
        };
      }

      if (this.attackElapsed >= spec.duration) {
        this.state = this.blockHeld ? 'block' : 'idle';
      }
    } else if (this.blockHeld) {
      this.state = 'block';
    } else {
      // Camera/arena-relative WASD locomotion
      const mag = Math.hypot(moveInput.x, moveInput.z);
      if (mag > 0.08) {
        moving = true;
        this.state = 'move';
        const nx = moveInput.x / Math.max(1, mag);
        const nz = moveInput.z / Math.max(1, mag);
        this.group.position.x += nx * this.walkSpeed * dt;
        this.group.position.z += nz * this.walkSpeed * dt;
        this.stridePhase += dt * this.walkSpeed * 2.2;
      } else {
        this.state = 'idle';
      }
    }

    // Clamp again after direct position step
    const postR = Math.hypot(this.group.position.x, this.group.position.z);
    if (postR > arenaRadius) {
      const s = arenaRadius / postR;
      this.group.position.x *= s;
      this.group.position.z *= s;
    }

    this._animateDuelStance(dt, moving);
    return outgoingHit;
  }

  _animateDuelStance(dt, moving) {
    const p = this.player;
    const blend = 1 - Math.exp(-20 * dt);

    if (this.state === 'attack') {
      const spec = PLAYER_ATTACK_SPECS[this.attackId];
      const norm = THREE.MathUtils.clamp(this.attackElapsed / spec.duration, 0, 1);
      const strike = Math.sin(norm * Math.PI);

      p.pelvisPivot.position.y = THREE.MathUtils.lerp(p.pelvisPivot.position.y, 0.88, blend);
      p.spinePivot.rotation.x = THREE.MathUtils.lerp(p.spinePivot.rotation.x, -0.22, blend);

      if (spec.kind === 'kick' || spec.kind === 'heavy') {
        // Snap kick / crushing heavy kick + torso counter-lean
        p.rightLeg.rotation.x = THREE.MathUtils.lerp(p.rightLeg.rotation.x, 1.25 * strike, blend);
        p.rightKnee.rotation.x = THREE.MathUtils.lerp(p.rightKnee.rotation.x, -0.15, blend);
        p.leftLeg.rotation.x = THREE.MathUtils.lerp(p.leftLeg.rotation.x, -0.18 * strike, blend);
        p.leftKnee.rotation.x = THREE.MathUtils.lerp(p.leftKnee.rotation.x, -0.25, blend);
        p.spinePivot.rotation.y = THREE.MathUtils.lerp(p.spinePivot.rotation.y, -0.45 * strike, blend);
        p.leftArm.rotation.x = THREE.MathUtils.lerp(p.leftArm.rotation.x, 0.65, blend);
        p.rightArm.rotation.x = THREE.MathUtils.lerp(p.rightArm.rotation.x, -0.25, blend);
      } else {
        // Punch / Special thrust jab + shoulder torque
        const useRight = spec.kind === 'punch_r' || spec.kind === 'special';
        p.spinePivot.rotation.y = THREE.MathUtils.lerp(
          p.spinePivot.rotation.y,
          (useRight ? -0.52 : 0.52) * strike,
          blend
        );
        if (useRight) {
          p.rightArm.rotation.x = THREE.MathUtils.lerp(p.rightArm.rotation.x, 1.62 * strike, blend);
          p.rightElbow.rotation.x = THREE.MathUtils.lerp(p.rightElbow.rotation.x, 0.1, blend);
          p.leftArm.rotation.x = THREE.MathUtils.lerp(p.leftArm.rotation.x, 0.85, blend);
        } else {
          p.leftArm.rotation.x = THREE.MathUtils.lerp(p.leftArm.rotation.x, 1.68 * strike, blend);
          p.leftElbow.rotation.x = THREE.MathUtils.lerp(p.leftElbow.rotation.x, 0.08, blend);
          p.rightArm.rotation.x = THREE.MathUtils.lerp(p.rightArm.rotation.x, 0.72, blend);
        }
      }
      return;
    }

    if (this.state === 'block') {
      p.pelvisPivot.position.y = THREE.MathUtils.lerp(p.pelvisPivot.position.y, 0.86, blend);
      p.spinePivot.rotation.x = THREE.MathUtils.lerp(p.spinePivot.rotation.x, -0.24, blend);
      p.spinePivot.rotation.y = THREE.MathUtils.lerp(p.spinePivot.rotation.y, -0.28, blend);
      p.leftArm.rotation.x = THREE.MathUtils.lerp(p.leftArm.rotation.x, 1.2, blend);
      p.leftArm.rotation.z = THREE.MathUtils.lerp(p.leftArm.rotation.z, 0.52, blend);
      p.leftElbow.rotation.x = THREE.MathUtils.lerp(p.leftElbow.rotation.x, 1.55, blend);
      p.rightArm.rotation.x = THREE.MathUtils.lerp(p.rightArm.rotation.x, 0.85, blend);
      p.rightElbow.rotation.x = THREE.MathUtils.lerp(p.rightElbow.rotation.x, 1.15, blend);
      return;
    }

    if (this.state === 'dodge') {
      p.pelvisPivot.position.y = THREE.MathUtils.lerp(p.pelvisPivot.position.y, 0.78, blend);
      p.spinePivot.rotation.x = THREE.MathUtils.lerp(p.spinePivot.rotation.x, -0.35, blend);
      p.leftKnee.rotation.x = THREE.MathUtils.lerp(p.leftKnee.rotation.x, -0.55, blend);
      p.rightKnee.rotation.x = THREE.MathUtils.lerp(p.rightKnee.rotation.x, -0.55, blend);
      return;
    }

    if (this.state === 'hit') {
      p.spinePivot.rotation.x = THREE.MathUtils.lerp(p.spinePivot.rotation.x, 0.36, blend);
      p.leftArm.rotation.x = THREE.MathUtils.lerp(p.leftArm.rotation.x, -0.45, blend);
      return;
    }

    // Combat Ready Guard Stance / Footwork Walk
    if (moving) {
      const s = Math.sin(this.stridePhase) * 0.45;
      p.pelvisPivot.position.y = THREE.MathUtils.lerp(
        p.pelvisPivot.position.y,
        0.9 + Math.abs(Math.sin(this.stridePhase)) * 0.03,
        blend
      );
      p.leftLeg.rotation.x = THREE.MathUtils.lerp(p.leftLeg.rotation.x, s, blend);
      p.rightLeg.rotation.x = THREE.MathUtils.lerp(p.rightLeg.rotation.x, -s, blend);
      p.leftKnee.rotation.x = THREE.MathUtils.lerp(
        p.leftKnee.rotation.x,
        -Math.max(0.1, Math.sin(this.stridePhase + 0.8) * 0.55),
        blend
      );
      p.rightKnee.rotation.x = THREE.MathUtils.lerp(
        p.rightKnee.rotation.x,
        -Math.max(0.1, Math.sin(this.stridePhase + Math.PI + 0.8) * 0.55),
        blend
      );
      p.leftAnkle.rotation.x = THREE.MathUtils.lerp(p.leftAnkle.rotation.x, -s * 0.25, blend);
      p.rightAnkle.rotation.x = THREE.MathUtils.lerp(p.rightAnkle.rotation.x, s * 0.25, blend);
    } else {
      // Grounded combat stance (feet planted, zero floating)
      p.pelvisPivot.position.y = THREE.MathUtils.lerp(p.pelvisPivot.position.y, 0.89, blend);
      p.leftLeg.rotation.x = THREE.MathUtils.lerp(p.leftLeg.rotation.x, 0.16, blend);
      p.leftKnee.rotation.x = THREE.MathUtils.lerp(p.leftKnee.rotation.x, -0.26, blend);
      p.leftAnkle.rotation.x = THREE.MathUtils.lerp(p.leftAnkle.rotation.x, 0.1, blend);
      p.rightLeg.rotation.x = THREE.MathUtils.lerp(p.rightLeg.rotation.x, -0.16, blend);
      p.rightKnee.rotation.x = THREE.MathUtils.lerp(p.rightKnee.rotation.x, -0.22, blend);
      p.rightAnkle.rotation.x = THREE.MathUtils.lerp(p.rightAnkle.rotation.x, 0.34, blend);
    }

    p.spinePivot.rotation.x = THREE.MathUtils.lerp(p.spinePivot.rotation.x, -0.14, blend);
    p.spinePivot.rotation.y = THREE.MathUtils.lerp(p.spinePivot.rotation.y, 0.24, blend);
    p.leftArm.rotation.x = THREE.MathUtils.lerp(p.leftArm.rotation.x, 0.92, blend);
    p.leftArm.rotation.z = THREE.MathUtils.lerp(p.leftArm.rotation.z, 0.08, blend);
    p.leftElbow.rotation.x = THREE.MathUtils.lerp(p.leftElbow.rotation.x, 1.25, blend);
    p.rightArm.rotation.x = THREE.MathUtils.lerp(p.rightArm.rotation.x, 0.82, blend);
    p.rightArm.rotation.z = THREE.MathUtils.lerp(p.rightArm.rotation.z, 0.06, blend);
    p.rightElbow.rotation.x = THREE.MathUtils.lerp(p.rightElbow.rotation.x, 1.05, blend);
    p.lanternGroup.rotation.x = THREE.MathUtils.lerp(p.lanternGroup.rotation.x, -1.15, blend);
    p.headGroup.rotation.y = THREE.MathUtils.lerp(p.headGroup.rotation.y, -0.18, blend);
  }

  _animateVictory(dt) {
    const p = this.player;
    const blend = 1 - Math.exp(-8 * dt);
    p.pelvisPivot.position.y = THREE.MathUtils.lerp(p.pelvisPivot.position.y, 0.918, blend);
    p.spinePivot.rotation.x = THREE.MathUtils.lerp(p.spinePivot.rotation.x, 0.06, blend);
    p.spinePivot.rotation.y = THREE.MathUtils.lerp(p.spinePivot.rotation.y, 0, blend);
    p.leftArm.rotation.x = THREE.MathUtils.lerp(p.leftArm.rotation.x, -0.08, blend);
    p.rightArm.rotation.x = THREE.MathUtils.lerp(p.rightArm.rotation.x, 0.95, blend); // Raises lantern high in triumph
    p.rightElbow.rotation.x = THREE.MathUtils.lerp(p.rightElbow.rotation.x, 0.35, blend);
  }

  dispose() {
    this.player.dispose();
  }
}
