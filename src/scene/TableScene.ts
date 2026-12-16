import * as THREE from 'three';
import type { CardType, ClientViewState, PlayerId } from '../engine/types.js';
import { Animator, easeOutCubic } from './Animator.js';
import { BackgroundEnvironment } from './BackgroundEnvironment.js';
import { CARD_THICKNESS, CardMesh } from './CardMesh.js';
import type { CharacterPose } from './CharacterRig.js';
import { StoryCutsceneLayer } from './StoryCutsceneLayer.js';
import { getDuelBoardTexture } from './cardTextures.js';
import type { StoryCutsceneBeat } from '../story/storyData.js';

export interface TableSceneCallbacks {
  onCardHover?: (cardId: string | null) => void;
  onCardClick?: (cardId: string) => void;
}

export class TableScene {
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: TableSceneCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly animator = new Animator();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly maxAnisotropy: number;

  private readonly spotlight: THREE.SpotLight;
  private readonly p1RimLight: THREE.PointLight;
  private readonly p2RimLight: THREE.PointLight;

  private readonly dynamicGroup = new THREE.Group();
  private readonly backgroundEnv: BackgroundEnvironment;
  private readonly storyLayer: StoryCutsceneLayer;
  private readonly p1RoleBeacon: THREE.Mesh;
  private readonly p2RoleBeacon: THREE.Mesh;
  private readonly p1SetBeacon: THREE.Mesh;
  private readonly p2SetBeacon: THREE.Mesh;

  private interactiveCards: CardMesh[] = [];
  private activeCardMeshes: CardMesh[] = [];
  private chipMeshes: THREE.Mesh[] = [];
  private readonly chipGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.045, 20);
  private readonly goldChipMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.35,
    metalness: 0.7,
  });
  private readonly crimsonChipMat = new THREE.MeshStandardMaterial({
    color: 0xb3262a,
    roughness: 0.4,
    metalness: 0.45,
  });
  private hoveredCardId: string | null = null;
  private selectedCardId: string | null = null;
  private lastSignature = '';
  private lastRevealKey = '';
  private prevPlacedSet: Record<PlayerId, boolean> = { p1: false, p2: false };
  private activeSetBeacon: PlayerId | null = null;
  private currentSeatView: PlayerId | 'SHARED' = 'p1';
  private inStoryCutscene = false;

  private camTargetPos = new THREE.Vector3(0, 5.1, 6.2);
  private camTargetLook = new THREE.Vector3(0, 0.05, 0.25);
  private camCurrentLook = new THREE.Vector3(0, 0.05, 0.25);

  private rafId = 0;
  private lastTime = performance.now();
  private elapsedPulse = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: TableSceneCallbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06070a);
    this.scene.fog = new THREE.FogExp2(0x06070a, 0.03);

    this.camera = new THREE.PerspectiveCamera(44, 1, 0.1, 75);
    this.camera.position.copy(this.camTargetPos);
    this.camera.lookAt(this.camTargetLook);

    // Underground VIP Room Lighting
    const ambient = new THREE.AmbientLight(0x2d3240, 1.3);
    this.scene.add(ambient);

    this.spotlight = new THREE.SpotLight(0xffe6ba, 62, 24, Math.PI / 4.2, 0.48, 1.4);
    this.spotlight.position.set(0, 8.2, 0.3);
    this.spotlight.castShadow = true;
    this.spotlight.shadow.mapSize.set(1024, 1024);
    this.spotlight.shadow.bias = -0.0005;
    this.scene.add(this.spotlight);
    this.scene.add(this.spotlight.target);

    this.p1RimLight = new THREE.PointLight(0xd4af37, 6, 12);
    this.p1RimLight.position.set(0, 2.8, 4.4);
    this.scene.add(this.p1RimLight);

    this.p2RimLight = new THREE.PointLight(0xc92a2a, 6, 12);
    this.p2RimLight.position.set(0, 2.8, -4.4);
    this.scene.add(this.p2RimLight);

    // Table geometry
    const tableGroup = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x1a120d,
      roughness: 0.42,
      metalness: 0.18,
    });
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.36, 9.2), woodMat);
    tableTop.position.set(0, -0.2, 0);
    tableTop.receiveShadow = true;
    tableGroup.add(tableTop);

    const brassTrimMat = new THREE.MeshStandardMaterial({
      color: 0x9f7e34,
      roughness: 0.35,
      metalness: 0.78,
    });
    const duelBoard = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.04, 4.4),
      new THREE.MeshStandardMaterial({
        map: getDuelBoardTexture(this.maxAnisotropy),
        roughness: 0.72,
        metalness: 0.08,
      }),
    );
    duelBoard.position.set(0, 0.0, 0);
    duelBoard.receiveShadow = true;
    tableGroup.add(duelBoard);

    const frameRim = new THREE.Mesh(new THREE.BoxGeometry(4.52, 0.03, 4.52), brassTrimMat);
    frameRim.position.set(0, -0.008, 0);
    frameRim.receiveShadow = true;
    tableGroup.add(frameRim);

    // Role side markers on the duel board edges
    const beaconGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.08, 24);
    this.p1RoleBeacon = new THREE.Mesh(
      beaconGeo,
      new THREE.MeshStandardMaterial({ color: 0xd4af37, emissive: 0x5c460e, metalness: 0.6, roughness: 0.3 }),
    );
    this.p1RoleBeacon.position.set(2.55, 0.02, 1.35);
    tableGroup.add(this.p1RoleBeacon);

    this.p2RoleBeacon = new THREE.Mesh(
      beaconGeo,
      new THREE.MeshStandardMaterial({ color: 0xc92a2a, emissive: 0x4f0e0e, metalness: 0.6, roughness: 0.3 }),
    );
    this.p2RoleBeacon.position.set(2.55, 0.02, -1.35);
    tableGroup.add(this.p2RoleBeacon);

    // Subtle SET zone indicator strips
    const setStripGeo = new THREE.BoxGeometry(1.16, 0.012, 0.08);
    this.p1SetBeacon = new THREE.Mesh(
      setStripGeo,
      new THREE.MeshStandardMaterial({ color: 0xd4af37, emissive: 0x000000 }),
    );
    this.p1SetBeacon.position.set(0, 0.022, 1.98);
    tableGroup.add(this.p1SetBeacon);

    this.p2SetBeacon = new THREE.Mesh(
      setStripGeo,
      new THREE.MeshStandardMaterial({ color: 0xd4af37, emissive: 0x000000 }),
    );
    this.p2SetBeacon.position.set(0, 0.022, -1.98);
    tableGroup.add(this.p2SetBeacon);

    this.backgroundEnv = new BackgroundEnvironment();
    this.storyLayer = new StoryCutsceneLayer(this.maxAnisotropy);
    this.scene.add(this.backgroundEnv.group);
    this.scene.add(tableGroup);
    this.scene.add(this.dynamicGroup);
    this.scene.add(this.storyLayer.group);

    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);

    this.rafId = requestAnimationFrame(this.tick);
  }

  private handleResize = (): void => {
    const parent = this.canvas.parentElement;
    const width = parent?.clientWidth || window.innerWidth;
    const height = parent?.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = Math.max(0.4, width / Math.max(1, height));
    this.camera.fov = this.camera.aspect < 0.85 ? 56 : 44;
    this.camera.updateProjectionMatrix();
  };

  private updatePointer(event: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickInteractiveCard(event: PointerEvent): string | null {
    if (this.interactiveCards.length === 0) return null;
    this.updatePointer(event);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const meshes = this.interactiveCards.map((c) => c.mesh);
    const hits = this.raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    return (hits[0].object.userData.cardId as string | undefined) ?? null;
  }

  private handlePointerMove = (event: PointerEvent): void => {
    const picked = this.pickInteractiveCard(event);
    if (picked !== this.hoveredCardId) {
      this.hoveredCardId = picked;
      this.canvas.style.cursor = picked ? 'pointer' : 'default';
      this.refreshHandHighlights();
      this.callbacks.onCardHover?.(picked);
    }
  };

  private handlePointerDown = (event: PointerEvent): void => {
    const picked = this.pickInteractiveCard(event);
    if (picked) {
      this.callbacks.onCardClick?.(picked);
    }
  };

  public setStoryBeat(beat: StoryCutsceneBeat | null): void {
    this.inStoryCutscene = beat !== null;
    this.storyLayer.setStoryBeat(beat);
    if (beat) {
      this.dynamicGroup.visible = beat.cue === 'DEAL_TABLE' || beat.cue === 'CHAMBER_WIDE';
      if (beat.cue === 'SLAVE_REBELLION') {
        this.p1RimLight.color.setHex(0x69a8ff);
        this.p1RimLight.intensity = 12;
        this.p2RimLight.intensity = 14;
        this.backgroundEnv.setTension('upset');
      } else if (beat.cue === 'TRIAD_ORBIT' || beat.cue === 'NEEDLE_STAKES') {
        this.p1RimLight.color.setHex(0xd4af37);
        this.p1RimLight.intensity = 6;
        this.p2RimLight.intensity = 6;
        this.backgroundEnv.setTension('high');
      } else {
        this.p1RimLight.color.setHex(0xd4af37);
        this.p1RimLight.intensity = 6;
        this.p2RimLight.intensity = 6;
        this.backgroundEnv.setTension('calm');
      }
    } else {
      this.dynamicGroup.visible = true;
      this.p1RimLight.color.setHex(0xd4af37);
      this.p1RimLight.intensity = 6;
      this.p2RimLight.intensity = 6;
      this.backgroundEnv.setTension('calm');
      this.storyLayer.syncMatchSeatVisibility(this.currentSeatView, false);
    }
  }

  public setPlayerPoses(poses: Partial<Record<PlayerId, CharacterPose>>): void {
    this.storyLayer.setPlayerPoses(poses);
  }

  public setOpponentPose(pose: CharacterPose): void {
    this.storyLayer.setOpponentPose(this.currentSeatView, pose);
  }

  public setSelectedCard(cardId: string | null): void {
    this.selectedCardId = cardId;
    this.refreshHandHighlights();
  }

  private refreshHandHighlights(): void {
    for (const card of this.interactiveCards) {
      const isSelected = card.cardId === this.selectedCardId;
      const isHovered = card.cardId === this.hoveredCardId;
      const targetY = isSelected ? 0.82 : isHovered ? 0.68 : 0.56;
      card.group.position.y = targetY;

      if (isSelected) {
        card.setEmissiveGlow(0xd4af37, 0.38);
      } else if (isHovered) {
        card.setEmissiveGlow(0xffffff, 0.16);
      } else {
        card.setEmissiveGlow(0x000000, 0);
      }
    }
  }

  private updateCameraForState(state: ClientViewState, isCurtained: boolean): void {
    const isPortrait = this.camera.aspect < 0.85;
    const zDist = isPortrait ? 7.8 : 6.45;
    const yDist = isPortrait ? 6.2 : 5.35;

    let seat: PlayerId | 'SHARED' = 'p1';
    if (state.myPlayerId) {
      seat = state.myPlayerId;
    } else if (
      state.phase === 'READY_TO_OPEN' ||
      state.phase === 'REVEAL' ||
      state.phase === 'ROUND_END' ||
      state.phase === 'MATCH_END'
    ) {
      seat = 'SHARED';
    } else if (state.activeActor) {
      seat = state.activeActor;
    }

    if (seat === 'p1') {
      this.camTargetPos.set(0, yDist, zDist);
      this.camTargetLook.set(0, 0.05, 0.55);
    } else if (seat === 'p2') {
      this.camTargetPos.set(0, yDist, -zDist);
      this.camTargetLook.set(0, 0.05, -0.55);
    } else {
      this.camTargetPos.set(2.9, 5.15, 4.15);
      this.camTargetLook.set(0, 0.08, 0);
    }

    this.currentSeatView = seat;
    this.storyLayer.syncMatchSeatVisibility(seat, isCurtained);

    if (isCurtained || this.animator.isReducedMotion()) {
      this.camera.position.copy(this.camTargetPos);
      this.camCurrentLook.copy(this.camTargetLook);
      this.camera.lookAt(this.camCurrentLook);
    }
  }

  private clearDynamicCards(): void {
    for (const card of this.activeCardMeshes) {
      this.dynamicGroup.remove(card.group);
      card.dispose();
    }
    for (const chip of this.chipMeshes) {
      this.dynamicGroup.remove(chip);
    }
    this.activeCardMeshes = [];
    this.interactiveCards = [];
    this.chipMeshes = [];
  }

  private updateBeacons(state: ClientViewState): void {
    const p1Mat = this.p1RoleBeacon.material as THREE.MeshStandardMaterial;
    const p2Mat = this.p2RoleBeacon.material as THREE.MeshStandardMaterial;
    if (state.roles.p1 === 'EMPEROR') {
      p1Mat.color.setHex(0xd4af37);
      p1Mat.emissive.setHex(0x694e0c);
      p2Mat.color.setHex(0xc92a2a);
      p2Mat.emissive.setHex(0x520b0b);
      this.p1RimLight.color.setHex(0xd4af37);
      this.p2RimLight.color.setHex(0xc92a2a);
    } else {
      p1Mat.color.setHex(0xc92a2a);
      p1Mat.emissive.setHex(0x520b0b);
      p2Mat.color.setHex(0xd4af37);
      p2Mat.emissive.setHex(0x694e0c);
      this.p1RimLight.color.setHex(0xc92a2a);
      this.p2RimLight.color.setHex(0xd4af37);
    }
  }

  public syncState(state: ClientViewState, isCurtained: boolean): void {
    this.updateCameraForState(state, isCurtained);
    this.updateBeacons(state);
    this.activeSetBeacon =
      state.phase === 'FIRST_PLACE' || state.phase === 'SECOND_PLACE' ? state.activeActor : null;

    if (state.lastReveal?.upset5x) {
      this.backgroundEnv.setTension('upset');
    } else if (
      state.phase === 'READY_TO_OPEN' ||
      state.turn >= 4 ||
      state.wagerYen >= 500_000
    ) {
      this.backgroundEnv.setTension('high');
    } else {
      this.backgroundEnv.setTension('calm');
    }

    const handSig = state.myHand.map((c) => `${c.id}:${c.type}`).join(',');
    const revealSig = state.lastReveal
      ? `${state.lastReveal.p1Card}-${state.lastReveal.p2Card}-${state.lastReveal.winner}`
      : 'none';
    const nextSignature = [
      state.round,
      state.turn,
      state.phase,
      state.myPlayerId ?? 'shared',
      isCurtained ? '1' : '0',
      handSig,
      state.handCounts.p1,
      state.handCounts.p2,
      state.placedSet.p1 ? '1' : '0',
      state.placedSet.p2 ? '1' : '0',
      state.discards.length,
      state.scores.p1,
      state.scores.p2,
      revealSig,
    ].join('|');

    if (nextSignature === this.lastSignature) return;
    this.lastSignature = nextSignature;

    this.animator.clear();
    this.clearDynamicCards();

    const canSelectCard =
      !isCurtained &&
      (state.phase === 'FIRST_PLACE' || state.phase === 'SECOND_PLACE') &&
      state.myPlayerId !== null &&
      state.activeActor === state.myPlayerId;

    // 1. Render Player 1 & Player 2 hands
    const renderHandForSeat = (seat: PlayerId) => {
      const isViewerSeat = state.myPlayerId === seat && !isCurtained;
      const count = isViewerSeat ? state.myHand.length : state.handCounts[seat];
      const zBase = isViewerSeat ? (seat === 'p1' ? 2.82 : -2.82) : seat === 'p1' ? 3.25 : -3.25;
      const facingY = seat === 'p1' ? 0 : Math.PI;
      const xSign = seat === 'p1' ? 1 : -1;
      const spacing = 1.18;

      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * spacing;
        const cardData = isViewerSeat ? state.myHand[i] : null;
        const cardId = cardData ? cardData.id : `${seat}-hidden-${i}`;
        const cardType = cardData ? cardData.type : null;

        const card = new CardMesh(cardId, cardType, this.maxAnisotropy);
        card.group.position.set(offset * xSign, isViewerSeat ? 0.62 : 0.14, zBase);
        card.group.rotation.y = facingY;
        card.mesh.rotation.x = isViewerSeat ? 0.62 : 0.08;
        card.mesh.rotation.z = isViewerSeat ? 0 : Math.PI; // Face up only for active viewer

        if (isViewerSeat && canSelectCard) {
          card.interactive = true;
          this.interactiveCards.push(card);
        }

        this.dynamicGroup.add(card.group);
        this.activeCardMeshes.push(card);
      }
    };

    renderHandForSeat('p1');
    renderHandForSeat('p2');
    this.refreshHandHighlights();

    // 2. Render Center SET Duel Slots
    const revealChanged = revealSig !== 'none' && revealSig !== this.lastRevealKey;
    if (revealSig !== 'none') {
      this.lastRevealKey = revealSig;
    } else {
      this.lastRevealKey = '';
    }

    const renderPlacedSlot = (seat: PlayerId, hasSet: boolean, revealedType: CardType | null) => {
      if (!hasSet && !revealedType) return;
      const zSlot = seat === 'p1' ? 1.02 : -1.02;
      const facingY = seat === 'p1' ? 0 : Math.PI;
      const card = new CardMesh(`set-${seat}`, revealedType, this.maxAnisotropy);
      card.group.position.set(0, 0.045, zSlot);
      card.group.rotation.y = facingY;

      const justPlaced = hasSet && !this.prevPlacedSet[seat] && !revealedType;

      if (revealedType && revealChanged) {
        // Animate dramatic simultaneous OPEN! flip safely above tabletop
        card.mesh.rotation.z = Math.PI;
        this.animator.tween({
          duration: 0.42,
          easing: easeOutCubic,
          onUpdate: (p) => {
            const clamped = Math.max(0, Math.min(1, p));
            const lift = Math.sin(clamped * Math.PI) * 0.68;
            card.group.position.y = 0.045 + lift;
            card.mesh.rotation.z = THREE.MathUtils.lerp(Math.PI, 0, clamped);
          },
          onComplete: () => {
            card.group.position.y = 0.045;
            card.mesh.rotation.z = 0;
          },
        });
      } else if (justPlaced) {
        card.mesh.rotation.z = Math.PI;
        card.group.position.set(0, 0.52, seat === 'p1' ? 2.1 : -2.1);
        this.animator.tweenTransform(
          card.group,
          new THREE.Vector3(0, 0.045, zSlot),
          new THREE.Euler(0, facingY, 0),
          0.26,
          easeOutCubic,
        );
      } else {
        card.mesh.rotation.z = revealedType ? 0 : Math.PI;
      }

      if (revealedType && state.lastReveal?.winner === seat) {
        const glowColor = state.lastReveal.upset5x ? 0xe03131 : 0xd4af37;
        card.setEmissiveGlow(glowColor, 0.34);
      }

      this.dynamicGroup.add(card.group);
      this.activeCardMeshes.push(card);
    };

    renderPlacedSlot('p1', state.placedSet.p1, state.lastReveal?.p1Card ?? null);
    renderPlacedSlot('p2', state.placedSet.p2, state.lastReveal?.p2Card ?? null);
    this.prevPlacedSet = { ...state.placedSet };

    // 3. Render Discarded Citizen Pairs (Turns 1..4) on Left Board Side
    state.discards.forEach((pair, idx) => {
      const zRow = -1.35 + idx * 0.9;
      const p1Discard = new CardMesh(`disc-p1-${pair.turn}`, pair.p1, this.maxAnisotropy);
      p1Discard.group.position.set(-3.15, 0.02 + idx * CARD_THICKNESS, zRow);
      p1Discard.group.scale.setScalar(0.56);
      this.dynamicGroup.add(p1Discard.group);
      this.activeCardMeshes.push(p1Discard);

      const p2Discard = new CardMesh(`disc-p2-${pair.turn}`, pair.p2, this.maxAnisotropy);
      p2Discard.group.position.set(-3.92, 0.02 + idx * CARD_THICKNESS, zRow);
      p2Discard.group.scale.setScalar(0.56);
      this.dynamicGroup.add(p2Discard.group);
      this.activeCardMeshes.push(p2Discard);
    });

    // 4. Render 3D Yen Chip Stacks for both seats on right side of the board
    const renderChips = (seat: PlayerId, yen: number) => {
      const zSeat = seat === 'p1' ? 1.55 : -1.55;
      const units = Math.max(0, Math.min(20, Math.round(yen / 250_000)));
      const mat = yen < 0 ? this.crimsonChipMat : this.goldChipMat;
      const chips = Math.max(1, units);
      for (let i = 0; i < chips; i++) {
        const col = Math.floor(i / 10);
        const row = i % 10;
        const chip = new THREE.Mesh(this.chipGeo, mat);
        chip.position.set(3.25 + col * 0.42, 0.025 + row * 0.048, zSeat);
        chip.castShadow = true;
        chip.receiveShadow = true;
        this.dynamicGroup.add(chip);
        this.chipMeshes.push(chip);
      }
    };

    renderChips('p1', state.scores.p1);
    renderChips('p2', state.scores.p2);
  }

  private tick = (now: number): void => {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.elapsedPulse += dt;

    this.animator.update(dt);
    const reduced = this.animator.isReducedMotion();
    this.backgroundEnv.update(dt, this.elapsedPulse, reduced);
    this.storyLayer.update(dt, this.elapsedPulse, reduced);

    if (this.inStoryCutscene) {
      const cutsceneCam = this.storyLayer.getCutsceneCameraTarget(
        this.elapsedPulse,
        this.camera.aspect < 0.85,
        reduced,
      );
      if (cutsceneCam) {
        this.camTargetPos.copy(cutsceneCam.pos);
        this.camTargetLook.copy(cutsceneCam.look);
      }
    }

    // Smooth camera chase
    if (!reduced) {
      const lerpAlpha = 1 - Math.exp(-dt * (this.inStoryCutscene ? 4.2 : 6.5));
      this.camera.position.lerp(this.camTargetPos, lerpAlpha);
      this.camCurrentLook.lerp(this.camTargetLook, lerpAlpha);
      this.camera.lookAt(this.camCurrentLook);
    } else {
      this.camera.position.copy(this.camTargetPos);
      this.camCurrentLook.copy(this.camTargetLook);
      this.camera.lookAt(this.camCurrentLook);
    }

    // Subtle beacon pulse on active SET slot
    const pulse = 0.35 + 0.4 * Math.sin(this.elapsedPulse * 4.5);
    const p1SetMat = this.p1SetBeacon.material as THREE.MeshStandardMaterial;
    const p2SetMat = this.p2SetBeacon.material as THREE.MeshStandardMaterial;
    p1SetMat.emissive.setHex(this.activeSetBeacon === 'p1' ? 0xd4af37 : 0x000000);
    p1SetMat.emissiveIntensity = this.activeSetBeacon === 'p1' ? pulse : 0;
    p2SetMat.emissive.setHex(this.activeSetBeacon === 'p2' ? 0xd4af37 : 0x000000);
    p2SetMat.emissiveIntensity = this.activeSetBeacon === 'p2' ? pulse : 0;

    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.tick);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.clearDynamicCards();
    this.backgroundEnv.dispose();
    this.storyLayer.dispose();
    this.chipGeo.dispose();
    this.goldChipMat.dispose();
    this.crimsonChipMat.dispose();
    this.renderer.dispose();
  }
}
