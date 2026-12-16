import * as THREE from 'three';

export type CharacterArchetype = 'KAIJI' | 'TONEGAWA';
export type CharacterPose = 'idle' | 'confident' | 'tense' | 'slam' | 'shocked' | 'victorious';

export class CharacterRig {
  public readonly group = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly leftArmGroup = new THREE.Group();
  private readonly rightArmGroup = new THREE.Group();
  private readonly glassesMesh: THREE.Mesh | null = null;
  private readonly sweatDrop: THREE.Mesh | null = null;

  private pose: CharacterPose = 'idle';
  private poseTimer = 0;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(public readonly archetype: CharacterArchetype) {
    const isKaiji = archetype === 'KAIJI';

    const skinMat = new THREE.MeshStandardMaterial({
      color: isKaiji ? 0xd9b394 : 0xd4b69c,
      roughness: 0.72,
      metalness: 0.05,
    });
    const suitMat = new THREE.MeshStandardMaterial({
      color: isKaiji ? 0x1a2842 : 0x1b1c22,
      roughness: 0.65,
      metalness: 0.12,
    });
    const shirtMat = new THREE.MeshStandardMaterial({
      color: isKaiji ? 0xcfd6e0 : 0xebedf2,
      roughness: 0.6,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: isKaiji ? 0x14161e : 0x262933,
      roughness: 0.55,
      metalness: 0.15,
    });
    const tieMat = new THREE.MeshStandardMaterial({
      color: isKaiji ? 0x3b4d70 : 0x9b1d20,
      roughness: 0.45,
    });

    this.disposables.push(skinMat, suitMat, shirtMat, hairMat, tieMat);

    // Torso
    const chestGeo = new THREE.CylinderGeometry(0.42, 0.34, 0.92, 6);
    const chest = new THREE.Mesh(chestGeo, suitMat);
    chest.position.y = 0.46;
    chest.scale.set(1.25, 1, 0.75);
    chest.castShadow = true;
    this.torsoGroup.add(chest);
    this.disposables.push(chestGeo);

    // Shirt collar V-front
    const collarGeo = new THREE.ConeGeometry(0.18, 0.38, 4);
    const collar = new THREE.Mesh(collarGeo, shirtMat);
    collar.position.set(0, 0.76, 0.2);
    collar.rotation.x = Math.PI;
    collar.scale.set(1.1, 1, 0.4);
    this.torsoGroup.add(collar);
    this.disposables.push(collarGeo);

    // Executive tie (Tonegawa) or jacket lapel accent (Kaiji)
    const tieGeo = new THREE.BoxGeometry(0.08, 0.34, 0.04);
    const tie = new THREE.Mesh(tieGeo, tieMat);
    tie.position.set(0, 0.65, 0.25);
    this.torsoGroup.add(tie);
    this.disposables.push(tieGeo);

    // Neck & Head
    const neckGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.18, 6);
    const neck = new THREE.Mesh(neckGeo, skinMat);
    neck.position.y = 0.98;
    this.torsoGroup.add(neck);
    this.disposables.push(neckGeo);

    this.headGroup.position.set(0, 1.24, 0.02);

    // Angular Kaiji-style faceted face
    const craniumGeo = new THREE.BoxGeometry(0.42, 0.44, 0.44);
    const cranium = new THREE.Mesh(craniumGeo, skinMat);
    cranium.castShadow = true;
    this.headGroup.add(cranium);
    this.disposables.push(craniumGeo);

    // Sharp pointed jaw / chin
    const jawGeo = new THREE.ConeGeometry(0.22, 0.26, 4);
    const jaw = new THREE.Mesh(jawGeo, skinMat);
    jaw.position.set(0, -0.25, 0.06);
    jaw.rotation.x = Math.PI;
    jaw.rotation.y = Math.PI / 4;
    this.headGroup.add(jaw);
    this.disposables.push(jawGeo);

    // Signature sharp angular nose
    const noseGeo = new THREE.ConeGeometry(0.05, 0.22, 3);
    const nose = new THREE.Mesh(noseGeo, skinMat);
    nose.position.set(0, -0.02, 0.28);
    nose.rotation.x = Math.PI / 2.2;
    this.headGroup.add(nose);
    this.disposables.push(noseGeo);

    // Eyes
    const eyeGeo = new THREE.BoxGeometry(0.08, 0.032, 0.02);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0b0c10 });
    this.disposables.push(eyeGeo, eyeMat);
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.11, 0.06, 0.22);
    leftEye.rotation.z = isKaiji ? -0.14 : -0.06;
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.11, 0.06, 0.22);
    rightEye.rotation.z = isKaiji ? 0.14 : 0.06;
    this.headGroup.add(leftEye, rightEye);

    if (isKaiji) {
      // Spiky dark hair silhouette
      const spikeGeo = new THREE.ConeGeometry(0.14, 0.36, 4);
      this.disposables.push(spikeGeo);
      const spikes: Array<[number, number, number, number, number]> = [
        [0, 0.3, 0.02, -0.2, 0],
        [-0.16, 0.26, 0.04, -0.15, 0.45],
        [0.16, 0.26, 0.04, -0.15, -0.45],
        [-0.22, 0.14, -0.06, 0.2, 0.72],
        [0.22, 0.14, -0.06, 0.2, -0.72],
        [0, 0.24, -0.18, -0.55, 0],
      ];
      for (const [x, y, z, rx, rz] of spikes) {
        const spike = new THREE.Mesh(spikeGeo, hairMat);
        spike.position.set(x, y, z);
        spike.rotation.set(rx, 0, rz);
        this.headGroup.add(spike);
      }

      // Dramatic stylized sweat drop (shown when tense/shocked)
      const sweatGeo = new THREE.OctahedronGeometry(0.055, 0);
      const sweatMat = new THREE.MeshStandardMaterial({
        color: 0x9be7ff,
        emissive: 0x245573,
        roughness: 0.2,
      });
      this.sweatDrop = new THREE.Mesh(sweatGeo, sweatMat);
      this.sweatDrop.position.set(0.24, 0.12, 0.14);
      this.sweatDrop.scale.set(0.7, 1.4, 0.7);
      this.sweatDrop.visible = false;
      this.headGroup.add(this.sweatDrop);
      this.disposables.push(sweatGeo, sweatMat);
    } else {
      // Tonegawa slicked-back hair + rectangular glinting glasses
      const slickGeo = new THREE.BoxGeometry(0.45, 0.18, 0.48);
      const slick = new THREE.Mesh(slickGeo, hairMat);
      slick.position.set(0, 0.21, -0.02);
      slick.rotation.x = -0.14;
      this.headGroup.add(slick);
      this.disposables.push(slickGeo);

      const glassesGeo = new THREE.BoxGeometry(0.38, 0.085, 0.04);
      const glassesMat = new THREE.MeshStandardMaterial({
        color: 0xe6edf7,
        emissive: 0xd4af37,
        emissiveIntensity: 0.35,
        roughness: 0.12,
        metalness: 0.9,
      });
      this.glassesMesh = new THREE.Mesh(glassesGeo, glassesMat);
      this.glassesMesh.position.set(0, 0.06, 0.24);
      this.headGroup.add(this.glassesMesh);
      this.disposables.push(glassesGeo, glassesMat);
    }

    this.torsoGroup.add(this.headGroup);

    // Arms (for expressive gestures, table slams, folded poise)
    const armGeo = new THREE.BoxGeometry(0.15, 0.64, 0.16);
    const handGeo = new THREE.BoxGeometry(0.13, 0.14, 0.16);
    this.disposables.push(armGeo, handGeo);

    const buildArm = (armGroup: THREE.Group, side: -1 | 1) => {
      armGroup.position.set(side * 0.56, 0.82, 0.04);
      const sleeve = new THREE.Mesh(armGeo, suitMat);
      sleeve.position.y = -0.28;
      sleeve.castShadow = true;
      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.position.y = -0.62;
      armGroup.add(sleeve, hand);
      this.torsoGroup.add(armGroup);
    };

    buildArm(this.leftArmGroup, -1);
    buildArm(this.rightArmGroup, 1);

    this.group.add(this.torsoGroup);
  }

  public setPose(pose: CharacterPose): void {
    if (this.pose !== pose) {
      this.pose = pose;
      this.poseTimer = 0;
    }
    if (this.sweatDrop) {
      this.sweatDrop.visible = pose === 'tense' || pose === 'shocked';
    }
  }

  public update(dt: number, elapsed: number, reducedMotion: boolean): void {
    this.poseTimer += dt;
    const breath = reducedMotion ? 0 : Math.sin(elapsed * 2.1 + (this.archetype === 'KAIJI' ? 0 : 1.5)) * 0.018;

    let targetTorsoX = 0;
    let targetTorsoY = 0;
    let targetHeadX = 0;
    let targetHeadY = 0;
    let targetLeftArmX = -0.35;
    let targetRightArmX = -0.35;
    let targetLeftArmZ = 0.12;
    let targetRightArmZ = -0.12;

    switch (this.pose) {
      case 'idle':
        targetTorsoX = 0.04;
        targetHeadY = reducedMotion ? 0 : Math.sin(elapsed * 0.9) * 0.05;
        break;
      case 'confident':
        targetTorsoX = -0.1;
        targetHeadX = -0.08;
        targetLeftArmX = -0.7;
        targetRightArmX = -0.7;
        targetLeftArmZ = -0.38;
        targetRightArmZ = 0.38;
        break;
      case 'tense': {
        const shiver = reducedMotion ? 0 : Math.sin(elapsed * 18) * 0.015;
        targetTorsoX = 0.24;
        targetTorsoY = shiver;
        targetHeadX = 0.1;
        targetLeftArmX = -0.95;
        targetRightArmX = -0.95;
        break;
      }
      case 'slam': {
        const impact = Math.min(1, this.poseTimer * 5);
        targetTorsoX = 0.32 * impact;
        targetHeadX = 0.14;
        targetRightArmX = -1.25;
        targetLeftArmX = -0.45;
        break;
      }
      case 'shocked': {
        const jolt = reducedMotion ? 0 : Math.exp(-this.poseTimer * 3.5) * Math.sin(this.poseTimer * 28) * 0.08;
        targetTorsoX = -0.26 + jolt;
        targetHeadX = -0.22;
        targetLeftArmX = -0.85;
        targetRightArmX = -0.85;
        targetLeftArmZ = 0.45;
        targetRightArmZ = -0.45;
        break;
      }
      case 'victorious':
        targetTorsoX = -0.05;
        targetHeadX = -0.1;
        targetRightArmX = -2.35;
        targetRightArmZ = -0.2;
        targetLeftArmX = -0.5;
        break;
    }

    const alpha = reducedMotion ? 1 : 1 - Math.exp(-dt * 8);
    this.torsoGroup.position.y = breath;
    this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, targetTorsoX, alpha);
    this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, targetTorsoY, alpha);
    this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, targetHeadX, alpha);
    this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, targetHeadY, alpha);

    this.leftArmGroup.rotation.x = THREE.MathUtils.lerp(this.leftArmGroup.rotation.x, targetLeftArmX, alpha);
    this.rightArmGroup.rotation.x = THREE.MathUtils.lerp(this.rightArmGroup.rotation.x, targetRightArmX, alpha);
    this.leftArmGroup.rotation.z = THREE.MathUtils.lerp(this.leftArmGroup.rotation.z, targetLeftArmZ, alpha);
    this.rightArmGroup.rotation.z = THREE.MathUtils.lerp(this.rightArmGroup.rotation.z, targetRightArmZ, alpha);

    if (this.glassesMesh) {
      const mat = this.glassesMesh.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity =
        this.pose === 'confident' || this.pose === 'shocked'
          ? 0.55 + (reducedMotion ? 0 : 0.35 * Math.sin(elapsed * 6))
          : 0.25;
    }
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
