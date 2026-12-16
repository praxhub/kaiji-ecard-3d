import * as THREE from 'three';

interface ActiveTween {
  duration: number;
  elapsed: number;
  easing: (t: number) => number;
  onUpdate: (p: number) => void;
  onComplete?: () => void;
}

export function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export class Animator {
  private tweens: ActiveTween[] = [];
  private reducedMotionQuery: MediaQueryList | null = null;

  constructor() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    }
  }

  public isReducedMotion(): boolean {
    return this.reducedMotionQuery?.matches ?? false;
  }

  public tween(options: {
    duration: number;
    easing?: (t: number) => number;
    onUpdate: (progress: number) => void;
    onComplete?: () => void;
  }): void {
    if (this.isReducedMotion() || options.duration <= 0) {
      options.onUpdate(1);
      options.onComplete?.();
      return;
    }

    this.tweens.push({
      duration: options.duration,
      elapsed: 0,
      easing: options.easing ?? easeOutCubic,
      onUpdate: options.onUpdate,
      onComplete: options.onComplete,
    });
  }

  public tweenTransform(
    obj: THREE.Object3D,
    targetPos: THREE.Vector3,
    targetRot: THREE.Euler,
    duration = 0.28,
    easing: (t: number) => number = easeOutCubic,
  ): void {
    const startPos = obj.position.clone();
    const startRot = obj.rotation.clone();

    this.tween({
      duration,
      easing,
      onUpdate: (p) => {
        obj.position.lerpVectors(startPos, targetPos, p);
        obj.rotation.x = THREE.MathUtils.lerp(startRot.x, targetRot.x, p);
        obj.rotation.y = THREE.MathUtils.lerp(startRot.y, targetRot.y, p);
        obj.rotation.z = THREE.MathUtils.lerp(startRot.z, targetRot.z, p);
      },
    });
  }

  public clear(): void {
    this.tweens = [];
  }

  public update(dt: number): void {
    if (this.tweens.length === 0) return;
    const remaining: ActiveTween[] = [];
    for (const tween of this.tweens) {
      tween.elapsed += dt;
      const raw = Math.min(1, tween.elapsed / tween.duration);
      const eased = tween.easing(raw);
      tween.onUpdate(eased);
      if (raw >= 1) {
        tween.onComplete?.();
      } else {
        remaining.push(tween);
      }
    }
    this.tweens = remaining;
  }
}
