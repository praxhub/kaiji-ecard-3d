import * as THREE from 'three';

export type BackgroundTension = 'calm' | 'high' | 'upset';

interface OrbitCardEntry {
  mesh: THREE.Mesh;
  radius: number;
  baseY: number;
  angle: number;
  speed: number;
  bobPhase: number;
  spinSpeedX: number;
  spinSpeedY: number;
}

interface ZawaSpriteEntry {
  sprite: THREE.Sprite;
  basePos: THREE.Vector3;
  phase: number;
  speed: number;
}

function createZawaTexture(text: string, color: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);
  ctx.font = '900 64px "Noto Serif JP", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChamberFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural tile grid
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.09)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class BackgroundEnvironment {
  public readonly group = new THREE.Group();

  private readonly pillarStripMats: THREE.MeshStandardMaterial[] = [];
  private readonly floorRings: THREE.Mesh[] = [];
  private readonly overheadRig = new THREE.Group();
  private readonly spotBeamMat: THREE.MeshBasicMaterial;
  private readonly crests: THREE.Mesh[] = [];
  private readonly orbitCards: OrbitCardEntry[] = [];
  private readonly zawaSprites: ZawaSpriteEntry[] = [];

  private readonly emberPoints: THREE.Points;
  private readonly emberPositions: Float32Array;
  private readonly emberSpeeds: Float32Array;
  private readonly sweepLightA: THREE.PointLight;
  private readonly sweepLightB: THREE.PointLight;

  private readonly disposables: Array<{ dispose: () => void }> = [];
  private tension: BackgroundTension = 'calm';
  private upsetShockTimer = 0;

  constructor() {
    // 1. Tiled Underground Chamber Floor
    const floorTex = createChamberFloorTexture();
    const floorGeo = new THREE.PlaneGeometry(42, 42);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.78,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.25;
    floor.receiveShadow = true;
    this.group.add(floor);
    this.disposables.push(floorTex, floorGeo, floorMat);

    // 2. Rotating Concentric Energy Rings Under the Table
    const ringConfigs = [
      { inner: 5.8, outer: 5.95, color: 0x9f7e34, y: -2.2 },
      { inner: 7.4, outer: 7.56, color: 0x8b1e24, y: -2.19 },
      { inner: 9.4, outer: 9.52, color: 0x6b5424, y: -2.18 },
    ];
    for (const cfg of ringConfigs) {
      const geo = new THREE.RingGeometry(cfg.inner, cfg.outer, 64);
      const mat = new THREE.MeshBasicMaterial({
        color: cfg.color,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(geo, mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = cfg.y;
      this.group.add(ring);
      this.floorRings.push(ring);
      this.disposables.push(geo, mat);
    }

    // 3. Eight Monumental Concrete Pillars with Pulsing Neon Strips
    const pillarGeo = new THREE.BoxGeometry(0.95, 11.5, 0.95);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x13161f,
      roughness: 0.85,
      metalness: 0.2,
    });
    const stripGeo = new THREE.BoxGeometry(0.12, 9.2, 0.08);
    this.disposables.push(pillarGeo, pillarMat, stripGeo);

    const pillarCount = 8;
    const pillarRadius = 10.6;
    for (let i = 0; i < pillarCount; i++) {
      const angle = (i / pillarCount) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(angle) * pillarRadius;
      const pz = Math.sin(angle) * pillarRadius;

      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(px, 3.2, pz);
      pillar.lookAt(0, 3.2, 0);
      this.group.add(pillar);

      const isOdd = i % 2 === 1;
      const stripMat = new THREE.MeshStandardMaterial({
        color: isOdd ? 0xd9383a : 0xd4af37,
        emissive: isOdd ? 0xb81d22 : 0xb38a24,
        emissiveIntensity: 0.85,
        roughness: 0.2,
      });
      this.pillarStripMats.push(stripMat);
      this.disposables.push(stripMat);

      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.position.set(
        Math.cos(angle) * (pillarRadius - 0.5),
        2.6,
        Math.sin(angle) * (pillarRadius - 0.5),
      );
      strip.lookAt(0, 2.6, 0);
      this.group.add(strip);
    }

    // 4. Overhead Rotating Chandelier Rig + Translucent Spotlight Beam Cone
    const hoopGeo = new THREE.TorusGeometry(3.8, 0.06, 12, 48);
    const hoopMat = new THREE.MeshStandardMaterial({
      color: 0x6f5928,
      metalness: 0.82,
      roughness: 0.3,
    });
    const hoop = new THREE.Mesh(hoopGeo, hoopMat);
    hoop.rotation.x = Math.PI / 2;
    this.overheadRig.add(hoop);

    const outerHoopGeo = new THREE.TorusGeometry(4.7, 0.04, 10, 48);
    const outerHoop = new THREE.Mesh(outerHoopGeo, hoopMat);
    outerHoop.rotation.x = Math.PI / 2;
    this.overheadRig.add(outerHoop);

    // 6 glowing ceiling bulbs around the rig
    const bulbGeo = new THREE.SphereGeometry(0.11, 10, 10);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffdca0 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(Math.cos(a) * 3.8, -0.05, Math.sin(a) * 3.8);
      this.overheadRig.add(bulb);
    }
    this.overheadRig.position.y = 6.4;
    this.group.add(this.overheadRig);
    this.disposables.push(hoopGeo, hoopMat, outerHoopGeo, bulbGeo, bulbMat);

    // Volumetric-feel light cone over the duel board
    const beamGeo = new THREE.ConeGeometry(4.2, 8.2, 32, 1, true);
    this.spotBeamMat = new THREE.MeshBasicMaterial({
      color: 0xffe0a6,
      transparent: true,
      opacity: 0.045,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.Mesh(beamGeo, this.spotBeamMat);
    beam.position.set(0, 4.1, 0);
    this.group.add(beam);
    this.disposables.push(beamGeo, this.spotBeamMat);

    // 5. Giant Rotating Wireframe Diamond Crests in the Deep Chamber Perimeter
    const crestGeo = new THREE.OctahedronGeometry(1.5, 0);
    const crestMatGold = new THREE.MeshBasicMaterial({
      color: 0xc99f3b,
      wireframe: true,
      transparent: true,
      opacity: 0.24,
    });
    const crestMatRed = new THREE.MeshBasicMaterial({
      color: 0xc92a2a,
      wireframe: true,
      transparent: true,
      opacity: 0.24,
    });
    this.disposables.push(crestGeo, crestMatGold, crestMatRed);

    const crestPositions: Array<[number, number, number, boolean]> = [
      [-9.5, 3.6, -9.5, false],
      [9.5, 3.6, -9.5, true],
      [-9.5, 3.6, 9.5, true],
      [9.5, 3.6, 9.5, false],
    ];
    for (const [x, y, z, isRed] of crestPositions) {
      const crest = new THREE.Mesh(crestGeo, isRed ? crestMatRed : crestMatGold);
      crest.position.set(x, y, z);
      this.group.add(crest);
      this.crests.push(crest);
    }

    // 6. Drifting Translucent Ghost Cards Orbiting the Dark Chamber Perimeter
    const ghostCardGeo = new THREE.BoxGeometry(0.75, 0.018, 1.1);
    const ghostMatGold = new THREE.MeshStandardMaterial({
      color: 0x261f12,
      emissive: 0x705618,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.42,
      roughness: 0.4,
    });
    const ghostMatCrimson = new THREE.MeshStandardMaterial({
      color: 0x2a1012,
      emissive: 0x75181c,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.42,
      roughness: 0.4,
    });
    this.disposables.push(ghostCardGeo, ghostMatGold, ghostMatCrimson);

    const ghostCount = 26;
    for (let i = 0; i < ghostCount; i++) {
      const mesh = new THREE.Mesh(ghostCardGeo, i % 3 === 0 ? ghostMatCrimson : ghostMatGold);
      const radius = 6.9 + (i % 5) * 1.15;
      const angle = (i / ghostCount) * Math.PI * 2;
      const baseY = 0.55 + (i % 4) * 1.1;
      mesh.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
      this.group.add(mesh);
      this.orbitCards.push({
        mesh,
        radius,
        baseY,
        angle,
        speed: (i % 2 === 0 ? 1 : -1) * (0.06 + (i % 4) * 0.025),
        bobPhase: i * 0.7,
        spinSpeedX: 0.3 + (i % 3) * 0.2,
        spinSpeedY: 0.4 + (i % 5) * 0.15,
      });
    }

    // 7. 3D Floating "ざわ…" Kanji Sprites Around Outer Columns
    const zawaTexWhite = createZawaTexture('ざわ…', 'rgba(235, 240, 250, 0.52)');
    const zawaTexRed = createZawaTexture('ざわ…', 'rgba(230, 72, 76, 0.58)');
    this.disposables.push(zawaTexWhite, zawaTexRed);

    const zawaCount = 12;
    for (let i = 0; i < zawaCount; i++) {
      const mat = new THREE.SpriteMaterial({
        map: i % 2 === 0 ? zawaTexWhite : zawaTexRed,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      this.disposables.push(mat);

      const sprite = new THREE.Sprite(mat);
      const a = (i / zawaCount) * Math.PI * 2;
      const r = 8.4 + (i % 3) * 1.1;
      const basePos = new THREE.Vector3(Math.cos(a) * r, 1.3 + (i % 4) * 0.85, Math.sin(a) * r);
      sprite.position.copy(basePos);
      sprite.scale.set(1.65, 0.82, 1);
      this.group.add(sprite);
      this.zawaSprites.push({
        sprite,
        basePos,
        phase: i * 0.9,
        speed: 0.7 + (i % 3) * 0.3,
      });
    }

    // 8. Rising Warm-Gold & Crimson Ember Particle Field
    const emberCount = 260;
    this.emberPositions = new Float32Array(emberCount * 3);
    this.emberSpeeds = new Float32Array(emberCount);
    for (let i = 0; i < emberCount; i++) {
      const r = 3.2 + Math.random() * 10.5;
      const a = Math.random() * Math.PI * 2;
      this.emberPositions[i * 3] = Math.cos(a) * r;
      this.emberPositions[i * 3 + 1] = -2.0 + Math.random() * 8.2;
      this.emberPositions[i * 3 + 2] = Math.sin(a) * r;
      this.emberSpeeds[i] = 0.25 + Math.random() * 0.55;
    }

    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(this.emberPositions, 3));
    const emberMat = new THREE.PointsMaterial({
      color: 0xf7cf78,
      size: 0.06,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.emberPoints = new THREE.Points(emberGeo, emberMat);
    this.group.add(this.emberPoints);
    this.disposables.push(emberGeo, emberMat);

    // 9. Orbiting Rim Accent Lights Sweeping the Columns
    this.sweepLightA = new THREE.PointLight(0xd4af37, 16, 18);
    this.sweepLightA.position.set(7.5, 2.5, 0);
    this.sweepLightB = new THREE.PointLight(0xd9383a, 18, 18);
    this.sweepLightB.position.set(-7.5, 2.5, 0);
    this.group.add(this.sweepLightA, this.sweepLightB);
  }

  public setTension(tension: BackgroundTension): void {
    if (tension === 'upset' && this.tension !== 'upset') {
      this.upsetShockTimer = 1.6;
    }
    this.tension = tension;
  }

  public update(dt: number, elapsed: number, reducedMotion: boolean): void {
    if (this.upsetShockTimer > 0) {
      this.upsetShockTimer = Math.max(0, this.upsetShockTimer - dt);
    }

    const speedMult = this.tension === 'upset' ? 2.4 : this.tension === 'high' ? 1.65 : 1.0;

    // Pulse neon pillar strips
    const pulseRate = this.tension === 'high' || this.tension === 'upset' ? 4.8 : 1.8;
    this.pillarStripMats.forEach((mat, i) => {
      const wave = reducedMotion ? 0.8 : 0.65 + 0.55 * Math.sin(elapsed * pulseRate + i * 0.7);
      mat.emissiveIntensity = this.upsetShockTimer > 0 ? 1.8 : wave;
    });

    // Update spot beam hue/opacity slightly on high tension
    this.spotBeamMat.color.setHex(
      this.tension === 'upset' ? 0xff7070 : this.tension === 'high' ? 0xffc68a : 0xffe0a6,
    );
    this.spotBeamMat.opacity = this.tension === 'upset' ? 0.085 : this.tension === 'high' ? 0.065 : 0.045;

    if (reducedMotion) return;

    // Rotate floor rings and overhead chandelier
    this.floorRings.forEach((ring, i) => {
      const dir = i % 2 === 0 ? 1 : -1;
      ring.rotation.z += dt * 0.08 * dir * speedMult;
    });
    this.overheadRig.rotation.y += dt * 0.09 * speedMult;

    // Rotate giant wireframe crests
    this.crests.forEach((crest, i) => {
      crest.rotation.y += dt * (0.28 + i * 0.05) * speedMult;
      crest.rotation.x += dt * 0.14 * speedMult;
    });

    // Orbit drifting background ghost cards
    for (const entry of this.orbitCards) {
      entry.angle += dt * entry.speed * speedMult;
      entry.mesh.position.x = Math.cos(entry.angle) * entry.radius;
      entry.mesh.position.z = Math.sin(entry.angle) * entry.radius;
      entry.mesh.position.y = entry.baseY + Math.sin(elapsed * 1.2 + entry.bobPhase) * 0.32;
      entry.mesh.rotation.x += dt * entry.spinSpeedX;
      entry.mesh.rotation.y += dt * entry.spinSpeedY;
    }

    // Drift 3D "ざわ…" sprites
    for (const entry of this.zawaSprites) {
      const bob = Math.sin(elapsed * entry.speed + entry.phase) * 0.45;
      entry.sprite.position.y = entry.basePos.y + bob;
      const mat = entry.sprite.material as THREE.SpriteMaterial;
      const baseOp = this.tension === 'calm' ? 0.18 : 0.42;
      mat.opacity = baseOp + 0.14 * Math.sin(elapsed * 2.2 + entry.phase);
    }

    // Rise & swirl ember particle field
    const count = this.emberSpeeds.length;
    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      this.emberPositions[idx + 1] += dt * this.emberSpeeds[i] * speedMult;
      if (this.emberPositions[idx + 1] > 6.2) {
        this.emberPositions[idx + 1] = -2.0;
      }
    }
    const posAttr = this.emberPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
    this.emberPoints.rotation.y += dt * 0.03 * speedMult;

    // Orbit perimeter rim lights
    const lightAngle = elapsed * 0.45 * speedMult;
    this.sweepLightA.position.set(Math.cos(lightAngle) * 7.8, 2.6, Math.sin(lightAngle) * 7.8);
    this.sweepLightB.position.set(
      Math.cos(lightAngle + Math.PI) * 7.8,
      2.6,
      Math.sin(lightAngle + Math.PI) * 7.8,
    );
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
