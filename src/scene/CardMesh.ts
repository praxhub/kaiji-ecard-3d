import * as THREE from 'three';
import type { CardType } from '../engine/types.js';
import { getCardBackTexture, getCardFaceTexture } from './cardTextures.js';

export const CARD_WIDTH = 1.05;
export const CARD_HEIGHT = 1.54;
export const CARD_THICKNESS = 0.026;

const sharedGeometry = new THREE.BoxGeometry(CARD_WIDTH, CARD_THICKNESS, CARD_HEIGHT);
const edgeMaterial = new THREE.MeshStandardMaterial({
  color: 0x7b6332,
  roughness: 0.45,
  metalness: 0.55,
});

export class CardMesh {
  public readonly group: THREE.Group;
  public readonly mesh: THREE.Mesh;
  public cardId: string;
  public cardType: CardType | null;
  public interactive = false;

  private readonly faceMat: THREE.MeshStandardMaterial;
  private readonly backMat: THREE.MeshStandardMaterial;

  constructor(cardId: string, cardType: CardType | null, maxAnisotropy = 8) {
    this.cardId = cardId;
    this.cardType = cardType;
    this.group = new THREE.Group();

    const backTex = getCardBackTexture(maxAnisotropy);
    this.backMat = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.5,
      metalness: 0.15,
    });

    const faceTex = cardType ? getCardFaceTexture(cardType, maxAnisotropy) : backTex;
    this.faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      roughness: 0.42,
      metalness: 0.12,
    });

    // BoxGeometry material order: +x, -x, +y (top/front), -y (bottom/back), +z, -z
    this.mesh = new THREE.Mesh(sharedGeometry, [
      edgeMaterial,
      edgeMaterial,
      this.faceMat,
      this.backMat,
      edgeMaterial,
      edgeMaterial,
    ]);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.userData.cardId = cardId;

    this.group.add(this.mesh);
  }

  public setCardType(cardType: CardType | null, maxAnisotropy = 8): void {
    if (this.cardType === cardType) return;
    this.cardType = cardType;
    const nextTex = cardType ? getCardFaceTexture(cardType, maxAnisotropy) : getCardBackTexture(maxAnisotropy);
    this.faceMat.map = nextTex;
    this.faceMat.needsUpdate = true;
  }

  public setEmissiveGlow(colorHex: number, intensity: number): void {
    this.faceMat.emissive.setHex(colorHex);
    this.faceMat.emissiveIntensity = intensity;
    this.backMat.emissive.setHex(colorHex);
    this.backMat.emissiveIntensity = intensity;
  }

  public dispose(): void {
    this.faceMat.dispose();
    this.backMat.dispose();
  }
}
