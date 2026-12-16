import * as THREE from 'three';
import type { PlayerId } from '../engine/types.js';
import type { CutsceneCue, StoryCutsceneBeat } from '../story/storyData.js';
import { CardMesh } from './CardMesh.js';
import { CharacterRig, type CharacterPose } from './CharacterRig.js';

export class StoryCutsceneLayer {
  public readonly group = new THREE.Group();
  public readonly kaijiRig = new CharacterRig('KAIJI');
  public readonly tonegawaRig = new CharacterRig('TONEGAWA');

  private readonly dustPoints: THREE.Points;
  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.PointsMaterial;

  private readonly needleGroup = new THREE.Group();
  private readonly needleShaft: THREE.Mesh;
  private readonly triadGroup = new THREE.Group();
  private readonly emperorCard: CardMesh;
  private readonly citizenCard: CardMesh;
  private readonly slaveCard: CardMesh;

  private readonly disposables: Array<{ dispose: () => void }> = [];

  private activeCue: CutsceneCue | null = null;
  private activeStoryMode = false;
  private cueElapsed = 0;

  constructor(maxAnisotropy = 8) {
    // Seated characters opposite each other across the underground table
    this.kaijiRig.group.position.set(0, -0.22, 4.45);
    this.kaijiRig.group.rotation.y = Math.PI;

    this.tonegawaRig.group.position.set(0, -0.22, -4.45);
    this.tonegawaRig.group.rotation.y = 0;

    this.group.add(this.kaijiRig.group, this.tonegawaRig.group);

    // Floating spotlight dust motes
    const moteCount = 110;
    const positions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 9.5;
      positions[i * 3 + 1] = 0.35 + Math.random() * 4.8;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 9.5;
    }
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.dustMat = new THREE.PointsMaterial({
      color: 0xf4d58d,
      size: 0.045,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    this.group.add(this.dustPoints);

    // 30mm Eardrum Needle Stakes Contraption (Cutscene Prop)
    const housingGeo = new THREE.BoxGeometry(0.95, 0.24, 0.36);
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xb9923b,
      roughness: 0.32,
      metalness: 0.8,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x262930,
      roughness: 0.4,
      metalness: 0.85,
    });
    const crimsonGaugeMat = new THREE.MeshStandardMaterial({
      color: 0xd9383a,
      emissive: 0x701012,
      roughness: 0.35,
    });
    const housing = new THREE.Mesh(housingGeo, darkSteelMat);
    housing.castShadow = true;

    const ringGeo = new THREE.TorusGeometry(0.22, 0.035, 10, 24);
    const ring = new THREE.Mesh(ringGeo, brassMat);
    ring.position.set(-0.62, 0, 0);
    ring.rotation.y = Math.PI / 2;

    const scaleBarGeo = new THREE.BoxGeometry(0.75, 0.04, 0.08);
    const scaleBar = new THREE.Mesh(scaleBarGeo, crimsonGaugeMat);
    scaleBar.position.set(0, 0.14, 0);

    const needleGeo = new THREE.ConeGeometry(0.042, 0.95, 8);
    this.needleShaft = new THREE.Mesh(needleGeo, brassMat);
    this.needleShaft.rotation.z = Math.PI / 2;
    this.needleShaft.position.set(-0.56, 0.02, 0);

    this.needleGroup.add(housing, ring, scaleBar, this.needleShaft);
    this.needleGroup.position.set(1.65, 0.36, 0.25);
    this.needleGroup.rotation.y = -0.35;
    this.needleGroup.visible = false;
    this.group.add(this.needleGroup);

    this.disposables.push(
      housingGeo,
      brassMat,
      darkSteelMat,
      crimsonGaugeMat,
      ringGeo,
      scaleBarGeo,
      needleGeo,
    );

    // 3 Orbiting Triad Monolith Cards (Cutscene Prop)
    this.emperorCard = new CardMesh('story-emperor', 'EMPEROR', maxAnisotropy);
    this.citizenCard = new CardMesh('story-citizen', 'CITIZEN', maxAnisotropy);
    this.slaveCard = new CardMesh('story-slave', 'SLAVE', maxAnisotropy);

    for (const c of [this.emperorCard, this.citizenCard, this.slaveCard]) {
      c.group.scale.setScalar(1.25);
      c.mesh.rotation.x = Math.PI / 2 - 0.12;
      this.triadGroup.add(c.group);
    }
    this.triadGroup.visible = false;
    this.group.add(this.triadGroup);
  }

  public setStoryBeat(beat: StoryCutsceneBeat | null): void {
    this.activeStoryMode = beat !== null;
    if (!beat) {
      this.activeCue = null;
      this.needleGroup.visible = false;
      this.triadGroup.visible = false;
      return;
    }

    if (this.activeCue !== beat.cue) {
      this.activeCue = beat.cue;
      this.cueElapsed = 0;
    }

    this.kaijiRig.group.visible = true;
    this.tonegawaRig.group.visible = true;
    this.kaijiRig.setPose(beat.kaijiPose);
    this.tonegawaRig.setPose(beat.tonegawaPose);

    this.needleGroup.visible = beat.cue === 'NEEDLE_STAKES';
    this.triadGroup.visible = beat.cue === 'TRIAD_ORBIT' || beat.cue === 'SLAVE_REBELLION';
  }

  public syncMatchSeatVisibility(viewerSeat: PlayerId | 'SHARED', isCurtained: boolean): void {
    if (this.activeStoryMode) return;
    if (isCurtained) {
      this.kaijiRig.group.visible = false;
      this.tonegawaRig.group.visible = false;
      return;
    }
    if (viewerSeat === 'p1') {
      this.kaijiRig.group.visible = false;
      this.tonegawaRig.group.visible = true;
    } else if (viewerSeat === 'p2') {
      this.kaijiRig.group.visible = true;
      this.tonegawaRig.group.visible = false;
    } else {
      this.kaijiRig.group.visible = true;
      this.tonegawaRig.group.visible = true;
    }
  }

  public setPlayerPoses(poses: Partial<Record<PlayerId, CharacterPose>>): void {
    if (poses.p1) this.kaijiRig.setPose(poses.p1);
    if (poses.p2) this.tonegawaRig.setPose(poses.p2);
  }

  public setOpponentPose(viewerSeat: PlayerId | 'SHARED', pose: CharacterPose): void {
    if (viewerSeat === 'p1') {
      this.tonegawaRig.setPose(pose);
    } else if (viewerSeat === 'p2') {
      this.kaijiRig.setPose(pose);
    } else {
      this.tonegawaRig.setPose(pose);
    }
  }

  public getCutsceneCameraTarget(
    elapsed: number,
    isPortrait: boolean,
    reducedMotion: boolean,
  ): { pos: THREE.Vector3; look: THREE.Vector3 } | null {
    if (!this.activeStoryMode || !this.activeCue) return null;

    const drift = reducedMotion ? 0 : Math.sin(elapsed * 0.45) * 0.3;
    switch (this.activeCue) {
      case 'CHAMBER_WIDE':
        return {
          pos: new THREE.Vector3(isPortrait ? 8.8 : 7.6 + drift, 3.85, 0.8),
          look: new THREE.Vector3(0, 0.35, 0),
        };
      case 'TONEGAWA_CLOSE':
        return {
          pos: new THREE.Vector3(1.65 + drift * 0.5, 1.85, -1.25),
          look: new THREE.Vector3(0, 0.9, -4.25),
        };
      case 'NEEDLE_STAKES':
        return {
          pos: new THREE.Vector3(3.2 + drift * 0.4, 2.05, 1.75),
          look: new THREE.Vector3(1.45, 0.38, 0.18),
        };
      case 'TRIAD_ORBIT': {
        const angle = reducedMotion ? 0.5 : this.cueElapsed * 0.38;
        const radius = isPortrait ? 6.4 : 5.2;
        return {
          pos: new THREE.Vector3(Math.sin(angle) * radius, 2.75, Math.cos(angle) * radius),
          look: new THREE.Vector3(0, 1.2, 0),
        };
      }
      case 'SLAVE_REBELLION':
        return {
          pos: new THREE.Vector3(-3.6, 2.1, -0.7),
          look: new THREE.Vector3(0.05, 0.9, 1.25),
        };
      case 'DEAL_TABLE':
        return {
          pos: new THREE.Vector3(0, isPortrait ? 6.2 : 5.35, isPortrait ? 7.8 : 6.45),
          look: new THREE.Vector3(0, 0.05, 0.55),
        };
    }
  }

  public update(dt: number, elapsed: number, reducedMotion: boolean): void {
    this.cueElapsed += dt;
    this.kaijiRig.update(dt, elapsed, reducedMotion);
    this.tonegawaRig.update(dt, elapsed, reducedMotion);

    this.dustPoints.visible = !reducedMotion;
    if (!reducedMotion) {
      this.dustPoints.rotation.y = elapsed * 0.025;
      this.dustMat.opacity = this.activeStoryMode ? 0.52 : 0.22;
    }

    if (this.needleGroup.visible) {
      const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(elapsed * 2.2);
      this.needleShaft.position.x = -0.45 - pulse * 0.25;
    }

    if (this.triadGroup.visible) {
      if (this.activeCue === 'TRIAD_ORBIT') {
        const cards = [this.emperorCard, this.citizenCard, this.slaveCard];
        cards.forEach((card, i) => {
          const theta = (reducedMotion ? 0 : elapsed * 0.65) + (i * Math.PI * 2) / 3;
          card.group.position.set(Math.cos(theta) * 1.7, 1.35 + Math.sin(elapsed * 1.8 + i) * 0.1, Math.sin(theta) * 1.7);
          card.group.rotation.y = -theta + Math.PI / 2;
          card.setEmissiveGlow(i === 0 ? 0xd4af37 : i === 2 ? 0xd9383a : 0x5f6b7c, 0.25);
        });
      } else if (this.activeCue === 'SLAVE_REBELLION') {
        const strike = reducedMotion ? 1 : Math.min(1, this.cueElapsed * 0.9);
        this.emperorCard.group.position.set(0.95, 1.25, -0.7);
        this.emperorCard.group.rotation.y = -0.35;
        this.emperorCard.setEmissiveGlow(0xd4af37, 0.22);

        this.citizenCard.group.position.set(-2.1, 0.9, -1.6);
        this.citizenCard.group.rotation.y = 0.5;
        this.citizenCard.setEmissiveGlow(0x000000, 0);

        this.slaveCard.group.position.set(
          THREE.MathUtils.lerp(-1.1, 0.35, strike),
          1.35 + Math.sin(strike * Math.PI) * 0.25,
          THREE.MathUtils.lerp(1.4, -0.15, strike),
        );
        this.slaveCard.group.rotation.y = -0.4;
        this.slaveCard.setEmissiveGlow(0xe03131, 0.55);
      }
    }
  }

  public dispose(): void {
    this.kaijiRig.dispose();
    this.tonegawaRig.dispose();
    this.emperorCard.dispose();
    this.citizenCard.dispose();
    this.slaveCard.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
