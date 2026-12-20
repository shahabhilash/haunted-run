import * as THREE from 'three';
import { CONFIG } from './config.js';
import { ProceduralEnvironment } from './environment.js';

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
    this.renderer.toneMappingExposure = 1.12;

    this.disposables = [];
    this.elapsed = 0;
    this.graphicsLevel = CONFIG.DEFAULT_GRAPHICS;
    this.graphicsPreset = CONFIG.GRAPHICS_PRESETS[this.graphicsLevel];

    // Reusable target colors for smooth biome atmosphere transitions
    this._targetBg = new THREE.Color();
    this._targetFog = new THREE.Color();
    this._targetHemiSky = new THREE.Color();
    this._targetHemiGround = new THREE.Color();
    this._targetMoon = new THREE.Color();
    this._targetRim = new THREE.Color();
    this._targetDisc = new THREE.Color();
    this._sunDiscColor = new THREE.Color(0xffdfa8);
    this._moonDiscColor = new THREE.Color(CONFIG.COLORS.MOON_DISC);
    this._torchTargets = [new THREE.Vector3(), new THREE.Vector3()];
    this._skyBlend = 1;

    this._setupLighting();
    this._setupSkyBackdrop();
    this.environment = new ProceduralEnvironment(this.scene);
    this._setupAtmosphericParticles();
    this.activeDustCount = this.maxDustCount;
    this.activeEmberCount = this.maxEmberCount;
    this.activeSmokeCount = this.maxSmokeCount;
    this.activeLeafCount = this.maxLeafCount;
    this.setGraphicsQuality(this.graphicsLevel);
  }

  _track(resource) {
    this.disposables.push(resource);
    return resource;
  }

  _setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(
      CONFIG.COLORS.HEMI_SKY,
      CONFIG.COLORS.HEMI_GROUND,
      0.85
    );
    this.scene.add(this.hemiLight);

    // Cinematic moonlight casting long shadows across the approaching road
    this.moonLight = new THREE.DirectionalLight(CONFIG.COLORS.MOONLIGHT, 1.55);
    this.moonLight.position.set(-16, 28, -2);
    this.moonLight.target.position.set(0, 0, -14);
    this.scene.add(this.moonLight.target);
    this.moonLight.castShadow = true;

    const shadowRes = window.innerWidth > 768 ? 2048 : 1024;
    this.moonLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.moonLight.shadow.camera.near = 2;
    this.moonLight.shadow.camera.far = 96;
    const d = 34;
    this.moonLight.shadow.camera.left = -d;
    this.moonLight.shadow.camera.right = d;
    this.moonLight.shadow.camera.top = d;
    this.moonLight.shadow.camera.bottom = -d;
    this.moonLight.shadow.bias = -0.0005;
    this.scene.add(this.moonLight);

    // Cold atmospheric rim light to separate dark horror obstacle silhouettes against night fog
    this.rimLight = new THREE.DirectionalLight(CONFIG.COLORS.RIM_LIGHT, 0.78);
    this.rimLight.position.set(10, 9, -32);
    this.rimLight.target.position.set(0, 1, 0);
    this.scene.add(this.rimLight.target);
    this.scene.add(this.rimLight);

    // Dramatic chase-sequence crimson accent light behind the runner
    this.chaseLight = new THREE.PointLight(0xff1b33, 0, 18, 1.5);
    this.chaseLight.position.set(0, 3.2, 3.5);
    this.scene.add(this.chaseLight);

    // 2 pooled warm flickering torch lights that leapfrog onto nearby torches
    this.torchLights = [];
    for (let i = 0; i < 2; i++) {
      const tl = new THREE.PointLight(0xff8c38, 2.2, 13, 1.6);
      tl.position.set(i === 0 ? -4.5 : 4.5, 3.2, -6);
      this.scene.add(tl);
      this.torchLights.push(tl);
    }
  }

  _setupSkyBackdrop() {
    // Full moon glowing above the distant silhouettes
    this.moonGroup = new THREE.Group();
    this.moonGroup.position.set(-18, 28, -95);

    const moonGeo = this._track(new THREE.SphereGeometry(5.5, 24, 24));
    this.moonMat = this._track(
      new THREE.MeshBasicMaterial({
        color: CONFIG.COLORS.MOON_DISC,
        transparent: true,
        opacity: 1,
        fog: false,
      })
    );
    const moonMesh = new THREE.Mesh(moonGeo, this.moonMat);
    this.moonGroup.add(moonMesh);

    const haloGeo = this._track(new THREE.RingGeometry(5.6, 11.0, 32));
    this.haloMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x6f8cc4,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        fog: false,
      })
    );
    const haloMesh = new THREE.Mesh(haloGeo, this.haloMat);
    this.moonGroup.add(haloMesh);

    this.scene.add(this.moonGroup);

    // Procedural starfield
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
    this.starMat = this._track(
      new THREE.PointsMaterial({
        color: 0xc9d7f5,
        size: 0.35,
        transparent: true,
        opacity: 0.65,
        fog: false,
      })
    );
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.scene.add(this.stars);
  }

  _setupAtmosphericParticles() {
    // 1. Subtle moonlit dust motes (kept sparse to preserve clear track visibility)
    this.maxDustCount = 90;
    const dustPos = new Float32Array(this.maxDustCount * 3);
    for (let i = 0; i < this.maxDustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 22;
      dustPos[i * 3 + 1] = 0.4 + Math.random() * 5.2;
      dustPos[i * 3 + 2] = 6 - Math.random() * 64;
    }

    const dustGeo = this._track(new THREE.BufferGeometry());
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = this._track(
      new THREE.PointsMaterial({
        color: 0x99b3e6,
        size: 0.075,
        transparent: true,
        opacity: 0.3,
      })
    );
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.scene.add(this.dustPoints);

    // 2. Rising fire embers
    this.maxEmberCount = 48;
    const emberPos = new Float32Array(this.maxEmberCount * 3);
    for (let i = 0; i < this.maxEmberCount; i++) {
      emberPos[i * 3] = (Math.random() > 0.5 ? 1 : -1) * (4.4 + Math.random() * 4.2);
      emberPos[i * 3 + 1] = 0.3 + Math.random() * 4.5;
      emberPos[i * 3 + 2] = 4 - Math.random() * 52;
    }
    const emberGeo = this._track(new THREE.BufferGeometry());
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    const emberMat = this._track(
      new THREE.PointsMaterial({
        color: 0xff8d3b,
        size: 0.1,
        transparent: true,
        opacity: 0.58,
      })
    );
    this.emberPoints = new THREE.Points(emberGeo, emberMat);
    this.scene.add(this.emberPoints);

    // 3. Light low mist wisps
    this.maxSmokeCount = 28;
    const smokePos = new Float32Array(this.maxSmokeCount * 3);
    for (let i = 0; i < this.maxSmokeCount; i++) {
      smokePos[i * 3] = (Math.random() - 0.5) * 16;
      smokePos[i * 3 + 1] = 0.25 + Math.random() * 1.4;
      smokePos[i * 3 + 2] = 4 - Math.random() * 50;
    }
    const smokeGeo = this._track(new THREE.BufferGeometry());
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
    const smokeMat = this._track(
      new THREE.PointsMaterial({
        color: 0x3b4459,
        size: 0.55,
        transparent: true,
        opacity: 0.1,
        depthWrite: false,
      })
    );
    this.smokePoints = new THREE.Points(smokeGeo, smokeMat);
    this.scene.add(this.smokePoints);

    // 4. Falling foliage leaves
    this.maxLeafCount = 32;
    const leafPos = new Float32Array(this.maxLeafCount * 3);
    for (let i = 0; i < this.maxLeafCount; i++) {
      leafPos[i * 3] = (Math.random() - 0.5) * 20;
      leafPos[i * 3 + 1] = 0.5 + Math.random() * 6.5;
      leafPos[i * 3 + 2] = 4 - Math.random() * 54;
    }
    const leafGeo = this._track(new THREE.BufferGeometry());
    leafGeo.setAttribute('position', new THREE.BufferAttribute(leafPos, 3));
    const leafMat = this._track(
      new THREE.PointsMaterial({
        color: 0x5c8c58,
        size: 0.15,
        transparent: true,
        opacity: 0.55,
      })
    );
    this.leafPoints = new THREE.Points(leafGeo, leafMat);
    this.scene.add(this.leafPoints);
  }

  /**
   * Switches graphics preset ('low' | 'medium' | 'high') in memory without dropping frames.
   * @param {'low' | 'medium' | 'high'} level
   */
  setGraphicsQuality(level) {
    const preset = CONFIG.GRAPHICS_PRESETS[level] || CONFIG.GRAPHICS_PRESETS.medium;
    this.graphicsLevel = preset.id;
    this.graphicsPreset = preset;

    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap)
    );
    this.renderer.shadowMap.enabled = preset.shadows;
    this.moonLight.castShadow = preset.shadows;

    if (this.moonLight.shadow.mapSize.x !== preset.shadowSize) {
      this.moonLight.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
      if (this.moonLight.shadow.map) {
        this.moonLight.shadow.map.dispose();
        this.moonLight.shadow.map = null;
      }
    }

    this.activeDustCount = Math.max(20, Math.floor(this.maxDustCount * preset.particleScale));
    this.activeEmberCount = Math.max(12, Math.floor(this.maxEmberCount * preset.particleScale));
    this.activeSmokeCount = Math.max(8, Math.floor(this.maxSmokeCount * preset.particleScale));
    this.activeLeafCount = Math.max(10, Math.floor(this.maxLeafCount * preset.particleScale));

    this.dustPoints.geometry.setDrawRange(0, this.activeDustCount);
    this.emberPoints.geometry.setDrawRange(0, this.activeEmberCount);
    this.smokePoints.geometry.setDrawRange(0, this.activeSmokeCount);
    this.leafPoints.geometry.setDrawRange(0, this.activeLeafCount);

    for (const tl of this.torchLights) {
      tl.visible = preset.id !== 'low';
    }

    if (!preset.cameraFovEffects && this.camera.fov !== CONFIG.CAMERA.FOV) {
      this.camera.fov = CONFIG.CAMERA.FOV;
      this.camera.updateProjectionMatrix();
    }

    this.environment.setGraphicsQuality(preset);
  }

  reset() {
    this.environment.reset();
    const startBiome = CONFIG.BIOMES[0];
    this.scene.background.setHex(startBiome.skyBg);
    this.scene.fog.color.setHex(startBiome.fogColor);
    this.scene.fog.density = startBiome.fogDensity;
    this.hemiLight.color.setHex(startBiome.hemiSky);
    this.hemiLight.groundColor.setHex(startBiome.hemiGround);
    this.hemiLight.intensity = startBiome.hemiIntensity;
    this.moonLight.color.setHex(startBiome.moonColor);
    this.moonLight.intensity = startBiome.moonIntensity;
    this.rimLight.color.setHex(startBiome.rimColor);
    this._skyBlend = startBiome.skyVisible;
    this.moonMat.opacity = 1;
    this.haloMat.opacity = 0.16;
    this.starMat.opacity = 0.65;
    this.moonGroup.visible = true;
    this.stars.visible = true;
  }

  _updateAtmosphere(dt, distanceRun, chaseFactor) {
    const biome = this.environment.getBiomeAtDistance(distanceRun);
    const blend = 1 - Math.exp(-1.8 * dt);

    this._targetBg.setHex(biome.skyBg);
    this._targetFog.setHex(biome.fogColor);
    this._targetHemiSky.setHex(biome.hemiSky);
    this._targetHemiGround.setHex(biome.hemiGround);
    this._targetMoon.setHex(biome.moonColor);
    this._targetRim.setHex(biome.rimColor);

    this.scene.background.lerp(this._targetBg, blend);
    this.scene.fog.color.lerp(this._targetFog, blend);

    // Distance-based fog thickening (gentle so hazards remain crisp)
    const distFogBoost = THREE.MathUtils.clamp(distanceRun / 1100, 0, 0.004);
    const targetFogDensity =
      biome.fogDensity + distFogBoost + chaseFactor * 0.002;
    this.scene.fog.density = THREE.MathUtils.lerp(
      this.scene.fog.density,
      targetFogDensity,
      blend
    );

    this.hemiLight.color.lerp(this._targetHemiSky, blend);
    this.hemiLight.groundColor.lerp(this._targetHemiGround, blend);
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      this.hemiLight.intensity,
      biome.hemiIntensity,
      blend
    );

    this.moonLight.color.lerp(this._targetMoon, blend);
    this.moonLight.intensity = THREE.MathUtils.lerp(
      this.moonLight.intensity,
      biome.moonIntensity * (1 - chaseFactor * 0.2),
      blend
    );
    this.rimLight.color.lerp(this._targetRim, blend);

    // Dramatic pulsing crimson lighting during chase sequences & high danger
    const targetChaseIntensity =
      chaseFactor > 0.25
        ? chaseFactor * (3.2 + Math.sin(this.elapsed * 9.0) * 0.85)
        : 0;
    this.chaseLight.intensity = THREE.MathUtils.lerp(
      this.chaseLight.intensity,
      targetChaseIntensity,
      1 - Math.exp(-6 * dt)
    );

    // Fade moon/sun underground & blend dusk sunlight vs silver moonlight
    const sunBlend = biome.sunGlow || 0;
    this._targetDisc.copy(this._moonDiscColor).lerp(this._sunDiscColor, sunBlend);
    this.moonMat.color.lerp(this._targetDisc, blend);

    this._skyBlend = THREE.MathUtils.lerp(this._skyBlend, biome.skyVisible, blend);
    this.moonMat.opacity = this._skyBlend;
    this.haloMat.opacity = (0.16 + sunBlend * 0.1) * this._skyBlend;
    this.starMat.opacity = 0.65 * (1 - sunBlend * 0.7) * this._skyBlend;
    const showSky = this._skyBlend > 0.02;
    this.moonGroup.visible = showSky;
    this.stars.visible = showSky;
  }

  /**
   * Updates scrolling environment, biome atmosphere, particles, and third-person camera.
   * @param {number} dt
   * @param {number} speed
   * @param {boolean} isPlaying
   * @param {THREE.Vector3} playerPosition
   * @param {number} [shakeIntensity]
   * @param {number} [distanceRun]
   * @param {{ chaseFactor?: number, boostActive?: boolean, isCatchSequence?: boolean }} [fx]
   */
  update(
    dt,
    speed,
    isPlaying,
    playerPosition,
    shakeIntensity = 0,
    distanceRun = 0,
    fx = {}
  ) {
    this.elapsed += dt;
    const chaseFactor = fx.chaseFactor || 0;

    this.environment.update(dt, speed, isPlaying, distanceRun);
    if (isPlaying) {
      this._updateAtmosphere(dt, distanceRun, chaseFactor);
    } else {
      this.chaseLight.intensity = THREE.MathUtils.lerp(
        this.chaseLight.intensity,
        0,
        1 - Math.exp(-6 * dt)
      );
    }

    // Drift dust motes through moonlight (only update active drawRange count)
    const dustAttr = this.dustPoints.geometry.getAttribute('position');
    const dustArr = dustAttr.array;
    const dustLimit = this.activeDustCount * 3;
    const moteScroll = isPlaying ? speed * 0.65 : 0.4;
    for (let i = 0; i < dustLimit; i += 3) {
      dustArr[i] += Math.sin(this.elapsed + i) * 0.12 * dt;
      dustArr[i + 1] += Math.cos(this.elapsed * 0.8 + i) * 0.08 * dt;
      dustArr[i + 2] += moteScroll * dt;
      if (dustArr[i + 2] > 8) {
        dustArr[i + 2] = -58;
        dustArr[i] = (Math.random() - 0.5) * 22;
      }
    }
    dustAttr.needsUpdate = true;

    // Rise & swirl fire embers
    const emberAttr = this.emberPoints.geometry.getAttribute('position');
    const emberArr = emberAttr.array;
    const emberLimit = this.activeEmberCount * 3;
    for (let i = 0; i < emberLimit; i += 3) {
      emberArr[i] += Math.sin(this.elapsed * 3.1 + i) * 0.35 * dt;
      emberArr[i + 1] += (0.85 + (i % 3) * 0.2) * dt;
      emberArr[i + 2] += (isPlaying ? speed * 0.85 : 0.2) * dt;
      if (emberArr[i + 1] > 5.5 || emberArr[i + 2] > 6) {
        emberArr[i] = (Math.random() > 0.5 ? 1 : -1) * (4.2 + Math.random() * 4.5);
        emberArr[i + 1] = 0.25;
        emberArr[i + 2] = -46 * Math.random();
      }
    }
    emberAttr.needsUpdate = true;

    // Low smoke & ground fog wisps
    const smokeAttr = this.smokePoints.geometry.getAttribute('position');
    const smokeArr = smokeAttr.array;
    const smokeLimit = this.activeSmokeCount * 3;
    for (let i = 0; i < smokeLimit; i += 3) {
      smokeArr[i] += Math.cos(this.elapsed * 0.9 + i) * 0.28 * dt;
      smokeArr[i + 2] += (isPlaying ? speed * 0.72 : 0.35) * dt;
      if (smokeArr[i + 2] > 6) {
        smokeArr[i] = (Math.random() - 0.5) * 16;
        smokeArr[i + 2] = -48;
      }
    }
    smokeAttr.needsUpdate = true;

    // Falling leaves drifting diagonally through the breeze
    const leafAttr = this.leafPoints.geometry.getAttribute('position');
    const leafArr = leafAttr.array;
    const leafLimit = this.activeLeafCount * 3;
    for (let i = 0; i < leafLimit; i += 3) {
      leafArr[i] += Math.sin(this.elapsed * 2.2 + i) * 0.75 * dt;
      leafArr[i + 1] -= (0.65 + (i % 3) * 0.2) * dt;
      leafArr[i + 2] += (isPlaying ? speed * 0.85 : 0.45) * dt;
      if (leafArr[i + 1] < 0.15 || leafArr[i + 2] > 6) {
        leafArr[i] = (Math.random() - 0.5) * 20;
        leafArr[i + 1] = 5.5 + Math.random() * 2.2;
        leafArr[i + 2] = -48 * Math.random();
      }
    }
    leafAttr.needsUpdate = true;

    // Update 2 pooled warm flickering torch lights on nearest active torches
    if (this.graphicsPreset.id !== 'low') {
      const torchCount = this.environment.getNearestTorchPositions(this._torchTargets);
      for (let i = 0; i < this.torchLights.length; i++) {
        const tl = this.torchLights[i];
        if (i < torchCount) {
          tl.position.copy(this._torchTargets[i]);
          tl.intensity = 2.4 + Math.sin(this.elapsed * 14 + i * 2.3) * 0.55;
        } else {
          tl.intensity = THREE.MathUtils.lerp(tl.intensity, 0, 0.15);
        }
      }
    }

    // Smooth third-person follow camera: full human body visible + jump/combat responsiveness
    if (isPlaying) {
      const combatShiftZ = fx.combatActive ? -0.55 : 0;
      const combatShiftX = fx.combatActive ? 0.16 : 0;
      const jumpLift = Math.max(0, playerPosition.y);

      this._desiredCamPos.set(
        playerPosition.x * 0.68 + CONFIG.CAMERA.PLAY_POS.x + combatShiftX,
        jumpLift * 0.48 + CONFIG.CAMERA.PLAY_POS.y - (fx.combatActive ? 0.18 : 0),
        CONFIG.CAMERA.PLAY_POS.z + combatShiftZ
      );
      this._desiredLookAt.set(
        playerPosition.x * 0.48 + CONFIG.CAMERA.PLAY_LOOK_AT.x,
        jumpLift * 0.35 + CONFIG.CAMERA.PLAY_LOOK_AT.y,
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

    const followRate = isPlaying ? 7.8 : CONFIG.CAMERA.TRANSITION_SPEED;
    const alpha = 1 - Math.exp(-followRate * dt);
    this.camera.position.lerp(this._desiredCamPos, alpha);
    this.cameraTarget.lerp(this._desiredLookAt, alpha);

    // Subtle camera micro-tremor during ghost lunges, combat strikes, or stumbles
    if (isPlaying && shakeIntensity > 0.005) {
      const mag = shakeIntensity * 0.075;
      this.camera.position.x += Math.sin(this.elapsed * 53) * mag;
      this.camera.position.y += Math.cos(this.elapsed * 61) * mag * 0.7;
    }

    // Consistent third-person FOV dynamics during boost / combat / catch
    if (this.graphicsPreset.cameraFovEffects) {
      const targetFov = !isPlaying
        ? CONFIG.CAMERA.FOV
        : fx.isCatchSequence
        ? 56.5
        : fx.boostActive
        ? 63
        : fx.combatActive
        ? 58.5
        : CONFIG.CAMERA.FOV;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(
          this.camera.fov,
          targetFov,
          1 - Math.exp(-5.5 * dt)
        );
        this.camera.updateProjectionMatrix();
      }
    }

    this.camera.lookAt(this.cameraTarget);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  resize(width, height) {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const cap = this.graphicsPreset ? this.graphicsPreset.pixelRatioCap : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    this.renderer.setSize(width, height, false);
  }

  dispose() {
    this.environment.dispose();
    for (const item of this.disposables) {
      if (item && typeof item.dispose === 'function') {
        item.dispose();
      }
    }
    this.renderer.dispose();
  }
}
