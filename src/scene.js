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
    this.renderer.toneMappingExposure = 1.08;

    this.disposables = [];
    this.elapsed = 0;

    // Reusable target colors for smooth biome atmosphere transitions
    this._targetBg = new THREE.Color();
    this._targetFog = new THREE.Color();
    this._targetHemiSky = new THREE.Color();
    this._targetHemiGround = new THREE.Color();
    this._targetMoon = new THREE.Color();
    this._targetRim = new THREE.Color();
    this._skyBlend = 1;

    this._setupLighting();
    this._setupSkyBackdrop();
    this.environment = new ProceduralEnvironment(this.scene);
    this._setupDustParticles();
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

    // Cinematic moonlight casting long shadows across the temple road
    this.moonLight = new THREE.DirectionalLight(CONFIG.COLORS.MOONLIGHT, 1.5);
    this.moonLight.position.set(-16, 26, 12);
    this.moonLight.castShadow = true;

    const shadowRes = window.innerWidth > 768 ? 2048 : 1024;
    this.moonLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.moonLight.shadow.camera.near = 2;
    this.moonLight.shadow.camera.far = 85;
    const d = 26;
    this.moonLight.shadow.camera.left = -d;
    this.moonLight.shadow.camera.right = d;
    this.moonLight.shadow.camera.top = d;
    this.moonLight.shadow.camera.bottom = -d;
    this.moonLight.shadow.bias = -0.0005;
    this.scene.add(this.moonLight);

    this.rimLight = new THREE.DirectionalLight(CONFIG.COLORS.RIM_LIGHT, 0.48);
    this.rimLight.position.set(12, 9, -28);
    this.scene.add(this.rimLight);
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

  _setupDustParticles() {
    const count = 160;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 22;
      positions[i * 3 + 1] = 0.4 + Math.random() * 5.2;
      positions[i * 3 + 2] = 6 - Math.random() * 64;
    }

    const geo = this._track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = this._track(
      new THREE.PointsMaterial({
        color: 0x99b3e6,
        size: 0.08,
        transparent: true,
        opacity: 0.45,
      })
    );
    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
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

  _updateAtmosphere(dt, distanceRun) {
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
    this.scene.fog.density = THREE.MathUtils.lerp(
      this.scene.fog.density,
      biome.fogDensity,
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
      biome.moonIntensity,
      blend
    );
    this.rimLight.color.lerp(this._targetRim, blend);

    // Fade moon & stars underground in Forbidden Cave
    this._skyBlend = THREE.MathUtils.lerp(this._skyBlend, biome.skyVisible, blend);
    this.moonMat.opacity = this._skyBlend;
    this.haloMat.opacity = 0.16 * this._skyBlend;
    this.starMat.opacity = 0.65 * this._skyBlend;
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
   */
  update(dt, speed, isPlaying, playerPosition, shakeIntensity = 0, distanceRun = 0) {
    this.elapsed += dt;

    this.environment.update(dt, speed, isPlaying, distanceRun);
    if (isPlaying) {
      this._updateAtmosphere(dt, distanceRun);
    }

    // Drift dust motes through moonlight
    const posAttr = this.dustPoints.geometry.getAttribute('position');
    const arr = posAttr.array;
    const moteScroll = isPlaying ? speed * 0.65 : 0.4;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] += Math.sin(this.elapsed + i) * 0.12 * dt;
      arr[i + 1] += Math.cos(this.elapsed * 0.8 + i) * 0.08 * dt;
      arr[i + 2] += moteScroll * dt;
      if (arr[i + 2] > 8) {
        arr[i + 2] = -58;
        arr[i] = (Math.random() - 0.5) * 22;
      }
    }
    posAttr.needsUpdate = true;

    // Smooth third-person follow camera (tracks horizontal & vertical player movement)
    if (isPlaying) {
      this._desiredCamPos.set(
        playerPosition.x * 0.65 + CONFIG.CAMERA.PLAY_POS.x,
        playerPosition.y * 0.55 + CONFIG.CAMERA.PLAY_POS.y,
        CONFIG.CAMERA.PLAY_POS.z
      );
      this._desiredLookAt.set(
        playerPosition.x * 0.45 + CONFIG.CAMERA.PLAY_LOOK_AT.x,
        playerPosition.y * 0.45 + CONFIG.CAMERA.PLAY_LOOK_AT.y,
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

    const followRate = isPlaying ? 8.5 : CONFIG.CAMERA.TRANSITION_SPEED;
    const alpha = 1 - Math.exp(-followRate * dt);
    this.camera.position.lerp(this._desiredCamPos, alpha);
    this.cameraTarget.lerp(this._desiredLookAt, alpha);

    // Subtle camera micro-tremor during ghost lunges or curb stumbles
    if (isPlaying && shakeIntensity > 0.005) {
      const mag = shakeIntensity * 0.12;
      this.camera.position.x += Math.sin(this.elapsed * 53) * mag;
      this.camera.position.y += Math.cos(this.elapsed * 61) * mag * 0.7;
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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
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
