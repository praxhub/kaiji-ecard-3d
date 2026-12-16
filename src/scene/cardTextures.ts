import * as THREE from 'three';
import type { CardType } from '../engine/types.js';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for procedural texture');
  }
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, maxAnisotropy = 8): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function drawCornerFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  outerColor: string,
  innerColor: string,
): void {
  ctx.strokeStyle = outerColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  ctx.strokeStyle = innerColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(34, 34, w - 68, h - 68);

  // Corner ornaments
  const corners: Array<[number, number]> = [
    [34, 34],
    [w - 34, 34],
    [34, h - 34],
    [w - 34, h - 34],
  ];
  ctx.fillStyle = outerColor;
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawEmperorArtwork(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#1f132b');
  grad.addColorStop(0.55, '#120b1a');
  grad.addColorStop(1, '#2a1b0d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Radial throne aura
  const aura = ctx.createRadialGradient(w / 2, h * 0.42, 16, w / 2, h * 0.42, 220);
  aura.addColorStop(0, 'rgba(245, 198, 76, 0.36)');
  aura.addColorStop(0.6, 'rgba(212, 152, 42, 0.12)');
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, w, h);

  drawCornerFrame(ctx, w, h, '#e3b94c', 'rgba(227, 185, 76, 0.5)');

  // Stylized imperial crown & sun rays
  ctx.save();
  ctx.translate(w / 2, h * 0.36);

  ctx.strokeStyle = 'rgba(245, 200, 82, 0.32)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * 58, Math.sin(angle) * 58);
    ctx.lineTo(Math.cos(angle) * 140, Math.sin(angle) * 140);
    ctx.stroke();
  }

  // Crown silhouette
  ctx.fillStyle = '#f2c95c';
  ctx.beginPath();
  ctx.moveTo(-92, 42);
  ctx.lineTo(-108, -36);
  ctx.lineTo(-50, 6);
  ctx.lineTo(0, -68);
  ctx.lineTo(50, 6);
  ctx.lineTo(108, -36);
  ctx.lineTo(92, 42);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#8b1e24';
  ctx.fillRect(-92, 48, 184, 20);
  ctx.strokeStyle = '#f2c95c';
  ctx.lineWidth = 3;
  ctx.strokeRect(-92, 48, 184, 20);
  ctx.restore();

  // Kanji & labels
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5d276';
  ctx.font = 'bold 116px "Noto Serif JP", "Hiragino Mincho ProN", Georgia, serif';
  ctx.fillText('皇帝', w / 2, h * 0.67);

  ctx.fillStyle = '#fff3cf';
  ctx.font = '700 36px Georgia, serif';
  ctx.fillText('EMPEROR', w / 2, h * 0.77);

  ctx.fillStyle = 'rgba(245, 210, 118, 0.85)';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('BEATS CITIZEN · 1× STAKE', w / 2, h * 0.86);
}

function drawCitizenArtwork(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#e8e4da');
  grad.addColorStop(0.6, '#d3cec2');
  grad.addColorStop(1, '#bcb7ab');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  drawCornerFrame(ctx, w, h, '#2c3440', '#5a6475');

  // Minimalist suited citizen bust silhouette
  ctx.save();
  ctx.translate(w / 2, h * 0.36);

  ctx.strokeStyle = 'rgba(44, 52, 64, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#242b35';
  // Head
  ctx.beginPath();
  ctx.arc(0, -48, 34, 0, Math.PI * 2);
  ctx.fill();
  // Shoulders / Suit
  ctx.beginPath();
  ctx.moveTo(-78, 72);
  ctx.quadraticCurveTo(-72, 2, -24, -4);
  ctx.lineTo(0, 34);
  ctx.lineTo(24, -4);
  ctx.quadraticCurveTo(72, 2, 78, 72);
  ctx.closePath();
  ctx.fill();

  // Tie
  ctx.fillStyle = '#7c2323';
  ctx.beginPath();
  ctx.moveTo(-8, -2);
  ctx.lineTo(8, -2);
  ctx.lineTo(12, 48);
  ctx.lineTo(0, 66);
  ctx.lineTo(-12, 48);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#1b2028';
  ctx.font = 'bold 116px "Noto Serif JP", "Hiragino Mincho ProN", Georgia, serif';
  ctx.fillText('市民', w / 2, h * 0.67);

  ctx.fillStyle = '#242b35';
  ctx.font = '700 36px Georgia, serif';
  ctx.fillText('CITIZEN', w / 2, h * 0.77);

  ctx.fillStyle = '#485262';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('BEATS SLAVE · TIES CITIZEN', w / 2, h * 0.86);
}

function drawSlaveArtwork(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#2a090d');
  grad.addColorStop(0.55, '#170608');
  grad.addColorStop(1, '#0c0506');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w / 2, h * 0.38, 12, w / 2, h * 0.38, 210);
  glow.addColorStop(0, 'rgba(220, 48, 48, 0.4)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  drawCornerFrame(ctx, w, h, '#d9383a', 'rgba(217, 56, 58, 0.55)');

  // Broken shackles / rebellion emblem
  ctx.save();
  ctx.translate(w / 2, h * 0.36);
  ctx.strokeStyle = '#d94c4c';
  ctx.lineWidth = 10;

  // Left broken chain links
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(-72 - i * 26, 10 + i * 16, 20, 11, -0.4, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Right broken chain links
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(72 + i * 26, 10 + i * 16, 20, 11, 0.4, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Upward rebellion spike
  ctx.fillStyle = '#f25757';
  ctx.beginPath();
  ctx.moveTo(0, -76);
  ctx.lineTo(26, -10);
  ctx.lineTo(10, -10);
  ctx.lineTo(18, 48);
  ctx.lineTo(-18, 48);
  ctx.lineTo(-10, -10);
  ctx.lineTo(-26, -10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5a5f';
  ctx.font = 'bold 116px "Noto Serif JP", "Hiragino Mincho ProN", Georgia, serif';
  ctx.fillText('奴隷', w / 2, h * 0.67);

  ctx.fillStyle = '#ffe3e3';
  ctx.font = '700 36px Georgia, serif';
  ctx.fillText('SLAVE', w / 2, h * 0.77);

  ctx.fillStyle = '#ff8a8a';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText('CONQUERS EMPEROR · 5× UPSET', w / 2, h * 0.86);
}

function drawBackArtwork(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#120b0e';
  ctx.fillRect(0, 0, w, h);

  // Diagonal lattice
  ctx.strokeStyle = 'rgba(182, 134, 52, 0.16)';
  ctx.lineWidth = 2;
  for (let x = -h; x < w + h; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + h, h);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + h, 0);
    ctx.stroke();
  }

  drawCornerFrame(ctx, w, h, '#b88c3a', 'rgba(184, 140, 58, 0.5)');

  // Center geometric diamond emblem
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.fillStyle = '#241115';
  ctx.strokeStyle = '#d4aa4c';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, -130);
  ctx.lineTo(100, 0);
  ctx.lineTo(0, 130);
  ctx.lineTo(-100, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#e6c267';
  ctx.font = 'bold 104px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('E', 0, 4);
  ctx.restore();
}

export function getCardFaceTexture(type: CardType, maxAnisotropy = 8): THREE.CanvasTexture {
  const key = `face:${type}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(512, 768);
  if (type === 'EMPEROR') drawEmperorArtwork(ctx, 512, 768);
  else if (type === 'CITIZEN') drawCitizenArtwork(ctx, 512, 768);
  else drawSlaveArtwork(ctx, 512, 768);

  const tex = finalizeTexture(canvas, maxAnisotropy);
  textureCache.set(key, tex);
  return tex;
}

export function getCardBackTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const key = 'back';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(512, 768);
  drawBackArtwork(ctx, 512, 768);

  const tex = finalizeTexture(canvas, maxAnisotropy);
  textureCache.set(key, tex);
  return tex;
}

export function getDuelBoardTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const key = 'duel-board';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(1024, 1024);
  const w = 1024;
  const h = 1024;

  // Deep underground felt mat
  const bg = ctx.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, 680);
  bg.addColorStop(0, '#16241f');
  bg.addColorStop(1, '#0c1311');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Brass border
  ctx.strokeStyle = '#9d7c38';
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 42, w - 84, h - 84);

  // Center dividing duel line
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(96, h / 2);
  ctx.lineTo(w - 96, h / 2);
  ctx.stroke();

  // SET Card Slot Boxes (top = P2, bottom = P1)
  const slotW = 280;
  const slotH = 380;
  const drawSlot = (yCenter: number, label: string, upsideDown: boolean) => {
    const x = w / 2 - slotW / 2;
    const y = yCenter - slotH / 2;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.fillRect(x, y, slotW, slotH);
    ctx.strokeStyle = '#c59d45';
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, slotW, slotH);

    ctx.save();
    ctx.translate(w / 2, yCenter);
    if (upsideDown) ctx.rotate(Math.PI);
    ctx.fillStyle = 'rgba(229, 195, 107, 0.42)';
    ctx.font = 'bold 28px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  };

  drawSlot(h * 0.27, 'SET ZONE', true);
  drawSlot(h * 0.73, 'SET ZONE', false);

  const tex = finalizeTexture(canvas, maxAnisotropy);
  textureCache.set(key, tex);
  return tex;
}
