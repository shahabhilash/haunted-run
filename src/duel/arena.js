import * as THREE from 'three';

function createArenaFloorTexture() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#18191e';
  ctx.fillRect(0, 0, size, size);

  // Flagstone slabs & dark mortar cracks
  const rows = 12;
  const cols = 12;
  const cw = size / cols;
  const ch = size / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const shade = 26 + ((r * 7 + c * 13) % 16);
      ctx.fillStyle = `rgb(${shade + 2}, ${shade + 1}, ${shade})`;
      ctx.fillRect(c * cw + off + 2, r * ch + 2, cw - 4, ch - 4);
      ctx.strokeStyle = 'rgba(6, 7, 10, 0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(c * cw + off + 1, r * ch + 1, cw - 2, ch - 2);
    }
  }

  // Carved subtle circular ritual ring in temple stones
  if (typeof ctx.arc === 'function' && typeof ctx.beginPath === 'function') {
    ctx.strokeStyle = 'rgba(135, 34, 42, 0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.36, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Abandoned Moonlit Temple Arena for Nightmare Duel (1v1 Horror Combat).
 * Contains carved stone ring, broken pillars, burning torches, atmospheric fog, and moonlight.
 */
export class DuelArena {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06070c);
    this.scene.fog = new THREE.FogExp2(0x0a0b11, 0.032);

    this.disposables = [];
    this.flames = [];
    this.torchLights = [];
    this.elapsed = 0;
    this.arenaRadius = 8.0;

    this._buildLighting();
    this._buildTempleArena();
    this._buildMistParticles();
  }

  _track(resource) {
    if (resource) this.disposables.push(resource);
    return resource;
  }

  _buildLighting() {
    const hemi = new THREE.HemisphereLight(0x526488, 0x100e12, 0.72);
    this.scene.add(hemi);

    // Cold moonlit shadows sweeping across the fighting circle
    this.moonLight = new THREE.DirectionalLight(0xa6bfff, 1.45);
    this.moonLight.position.set(-14, 22, 10);
    this.moonLight.castShadow = true;
    const shadowSize =
      typeof window !== 'undefined' && window.innerWidth > 768 ? 1024 : 512;
    this.moonLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.moonLight.shadow.camera.near = 2;
    this.moonLight.shadow.camera.far = 60;
    const d = 14;
    this.moonLight.shadow.camera.left = -d;
    this.moonLight.shadow.camera.right = d;
    this.moonLight.shadow.camera.top = d;
    this.moonLight.shadow.camera.bottom = -d;
    this.moonLight.shadow.bias = -0.0006;
    this.scene.add(this.moonLight);

    const rim = new THREE.DirectionalLight(0x6e4942, 0.48);
    rim.position.set(10, 8, -18);
    this.scene.add(rim);

    // Distant full moon above ruined colonnade
    const moon = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(3.8, 18, 18)),
      this._track(new THREE.MeshBasicMaterial({ color: 0xd2def5, fog: false }))
    );
    moon.position.set(-16, 22, -62);
    this.scene.add(moon);
  }

  _buildTempleArena() {
    const floorTex = this._track(createArenaFloorTexture());
    const stoneMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x3b3d44,
        map: floorTex,
        roughness: 0.9,
        metalness: 0.06,
      })
    );
    const ruinStoneMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x2a2c32,
        roughness: 0.92,
      })
    );
    const ironMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x191b1f,
        roughness: 0.52,
        metalness: 0.7,
      })
    );
    const flameMat = this._track(
      new THREE.MeshBasicMaterial({ color: 0xff9f3c })
    );

    // Outer earth void + sculpted circular temple dueling floor
    const outerGround = new THREE.Mesh(
      this._track(new THREE.PlaneGeometry(110, 110)),
      this._track(new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.98 }))
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.05;
    this.scene.add(outerGround);

    const floor = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(11.5, 12.2, 0.28, 36)),
      stoneMat
    );
    floor.position.y = -0.14;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Low weathered outer ring curb keeping combat zone grounded
    const ringCurb = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(8.55, 0.16, 6, 40)),
      ruinStoneMat
    );
    ringCurb.rotation.x = Math.PI / 2;
    ringCurb.position.y = 0.04;
    ringCurb.receiveShadow = true;
    this.scene.add(ringCurb);

    // 8 Perimeter Ancient & Broken Temple Pillars + Fallen Rubble
    const pillarGeo = this._track(new THREE.CylinderGeometry(0.46, 0.54, 5.2, 10));
    const capGeo = this._track(new THREE.BoxGeometry(1.3, 0.4, 1.3));
    const rubbleGeo = this._track(new THREE.DodecahedronGeometry(0.42, 0));

    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + 0.2;
      const dist = 9.8;
      const px = Math.cos(angle) * dist;
      const pz = Math.sin(angle) * dist;
      const broken = i % 2 === 1;

      const pillar = new THREE.Mesh(pillarGeo, ruinStoneMat);
      pillar.scale.y = broken ? 0.52 : 1.0;
      pillar.position.set(px, broken ? 1.3 : 2.6, pz);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.scene.add(pillar);

      if (!broken) {
        const cap = new THREE.Mesh(capGeo, ruinStoneMat);
        cap.position.set(px, 5.3, pz);
        this.scene.add(cap);
      } else {
        const chunk = new THREE.Mesh(rubbleGeo, ruinStoneMat);
        chunk.position.set(px * 0.9, 0.24, pz * 0.9);
        chunk.rotation.set(i, i * 0.7, 0.3);
        this.scene.add(chunk);
      }
    }

    // 4 Burning Braziers around the fighting circle
    const bowlGeo = this._track(new THREE.CylinderGeometry(0.45, 0.22, 0.45, 8));
    const standGeo = this._track(new THREE.CylinderGeometry(0.14, 0.2, 1.25, 8));
    const flameGeo = this._track(new THREE.ConeGeometry(0.24, 0.65, 6));

    for (let b = 0; b < 4; b++) {
      const angle = (b / 4) * Math.PI * 2 + Math.PI / 4;
      const bx = Math.cos(angle) * 8.9;
      const bz = Math.sin(angle) * 8.9;

      const stand = new THREE.Mesh(standGeo, ironMat);
      stand.position.set(bx, 0.62, bz);
      const bowl = new THREE.Mesh(bowlGeo, ironMat);
      bowl.position.set(bx, 1.35, bz);
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(bx, 1.75, bz);
      this.scene.add(stand, bowl, flame);
      this.flames.push({ mesh: flame, phase: b * 1.6 });

      if (b < 2) {
        const tl = new THREE.PointLight(0xff7e2b, 2.8, 16, 1.6);
        tl.position.set(bx, 2.1, bz);
        this.scene.add(tl);
        this.torchLights.push(tl);
      }
    }

    // Distant jagged forest/ruins silhouette ring for horror horizon depth
    const silGeo = this._track(new THREE.ConeGeometry(2.6, 12, 6));
    const silMat = this._track(
      new THREE.MeshBasicMaterial({ color: 0x090b10 })
    );
    for (let s = 0; s < 14; s++) {
      const a = (s / 14) * Math.PI * 2;
      const mesh = new THREE.Mesh(silGeo, silMat);
      mesh.position.set(Math.cos(a) * 32, 5.5, Math.sin(a) * 32);
      mesh.scale.setScalar(0.8 + (s % 3) * 0.35);
      this.scene.add(mesh);
    }
  }

  _buildMistParticles() {
    this.mistCount = 50;
    const pos = new Float32Array(this.mistCount * 3);
    for (let i = 0; i < this.mistCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.5 + Math.random() * 8.5;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = 0.12 + Math.random() * 0.9;
      pos[i * 3 + 2] = Math.sin(a) * r;
    }
    const geo = this._track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = this._track(
      new THREE.PointsMaterial({
        color: 0x626b7a,
        size: 0.32,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      })
    );
    this.mistPoints = new THREE.Points(geo, mat);
    this.scene.add(this.mistPoints);
  }

  update(dt) {
    this.elapsed += dt;
    for (const f of this.flames) {
      const flick = 0.85 + Math.sin(this.elapsed * 14 + f.phase) * 0.22;
      f.mesh.scale.set(0.95, flick, 0.95);
    }
    for (let i = 0; i < this.torchLights.length; i++) {
      this.torchLights[i].intensity =
        2.5 + Math.sin(this.elapsed * 12 + i * 2.1) * 0.48;
    }
    this.mistPoints.rotation.y += dt * 0.04;
  }

  dispose() {
    for (const item of this.disposables) {
      if (item && typeof item.dispose === 'function') {
        item.dispose();
      }
    }
    this.disposables.length = 0;
  }
}
