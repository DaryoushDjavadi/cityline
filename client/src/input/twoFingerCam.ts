/**
 * Two-finger camera on phones: pinch-zoom, twist-orbit, vertical tilt and horizontal pan
 * at the same time. Every component is applied incrementally (step to step) and without
 * "dominant gesture" gates, so nothing snaps back when the gesture mix changes.
 */

export interface TwoFingerSample {
  dist: number;
  midX: number;
  midY: number;
  angle: number;
}

export interface TwoFingerDelta {
  /** Multiply the camera distance by this (fingers apart = zoom in = < 1). */
  zoom: number;
  /** Add to the camera azimuth (+twist: the ground turns the way the fingers turn). */
  dAzimuth: number;
  /** Add to the camera polar / park polarTilt. */
  dPolar: number;
  /** Horizontal midpoint slide in screen px (pass to camera.nudge / scene.pan). */
  panX: number;
  panY: number;
}

export interface TouchPoint {
  id: number;
  x: number;
  y: number;
}

/** Below this finger distance (CSS px) the twist angle gets noisy; twist and zoom pause, baseline keeps following. */
const MIN_RELIABLE_DIST = 24;
/** Max zoom change per step, guards against finger glitches. */
const MAX_STEP_ZOOM = 1.35;
/** Tilt per px of vertical midpoint slide (same as the old tilt-dominant rate). */
const TILT_RATE = 0.0048;
/** Horizontal pan per px of horizontal midpoint slide: the ground follows the fingers, as with one finger. */
const PAN_RATE = 1;

const ZERO: TwoFingerDelta = { zoom: 1, dAzimuth: 0, dPolar: 0, panX: 0, panY: 0 };

export function wrapAngle(delta: number): number {
  return Math.atan2(Math.sin(delta), Math.cos(delta));
}

export function sampleTwoFingers(a: { x: number; y: number }, b: { x: number; y: number }): TwoFingerSample {
  return {
    dist: Math.hypot(b.x - a.x, b.y - a.y),
    midX: (a.x + b.x) / 2,
    midY: (a.y + b.y) / 2,
    angle: Math.atan2(b.y - a.y, b.x - a.x),
  };
}

/** Step from the previous two-finger pose to the current one. */
export function twoFingerDelta(prev: TwoFingerSample, now: TwoFingerSample): TwoFingerDelta {
  const reliable = prev.dist >= MIN_RELIABLE_DIST && now.dist >= MIN_RELIABLE_DIST;
  let zoom = 1;
  let dAzimuth = 0;
  if (reliable) {
    zoom = Math.max(1 / MAX_STEP_ZOOM, Math.min(MAX_STEP_ZOOM, prev.dist / now.dist));
    dAzimuth = wrapAngle(now.angle - prev.angle);
  }
  const dMidX = now.midX - prev.midX;
  const dMidY = now.midY - prev.midY;
  return {
    zoom,
    dAzimuth,
    dPolar: -dMidY * TILT_RATE,
    panX: dMidX * PAN_RATE,
    panY: 0,
  };
}

/**
 * Tracks one two-finger gesture. Feed it the active touch pointers on every pointerdown/move/up.
 * When fewer than two fingers are down, or the finger pair changes (finger added/lifted/replaced),
 * the baseline is reset so the next step starts from the current pose (no jump).
 */
export class TwoFingerTracker {
  private prev: TwoFingerSample | null = null;
  private idA = -1;
  private idB = -1;

  reset(): void {
    this.prev = null;
    this.idA = -1;
    this.idB = -1;
  }

  get active(): boolean {
    return this.prev !== null;
  }

  update(points: readonly TouchPoint[]): TwoFingerDelta {
    if (points.length < 2) {
      this.reset();
      return ZERO;
    }
    // Stable pair: the two lowest pointer ids, ordered by id, so the finger vector never flips by π.
    let a = points[0];
    let b: TouchPoint | null = null;
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      if (p.id < a.id) {
        b = a;
        a = p;
      } else if (b === null || p.id < b.id) {
        b = p;
      }
    }
    if (b === null) {
      this.reset();
      return ZERO;
    }
    const sample = sampleTwoFingers(a, b);
    const same = this.prev !== null && this.idA === a.id && this.idB === b.id;
    const delta = same ? twoFingerDelta(this.prev!, sample) : ZERO;
    this.prev = sample;
    this.idA = a.id;
    this.idB = b.id;
    return delta;
  }
}
