/**
 * Two-finger camera on phones: separate pinch-zoom, twist-orbit and vertical tilt
 * so a clear up/down slide actually pitches instead of only yawing.
 */

export interface TwoFingerSample {
  dist: number;
  midX: number;
  midY: number;
  angle: number;
}

export interface TwoFingerCamStart extends TwoFingerSample {
  distance: number;
  azimuth: number;
  polar: number;
  lookX: number;
  lookZ: number;
}

export interface TwoFingerCamResult {
  distance: number;
  azimuth: number;
  polar: number;
  /** World pan in screen-ish units (pass to camera.nudge / scene.pan). */
  panX: number;
  panY: number;
  /** True when the gesture is mainly tilting (for HUD/debug). */
  tilting: boolean;
}

function wrapAngle(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function sampleTwoFingers(a: { x: number; y: number }, b: { x: number; y: number }): TwoFingerSample {
  return {
    dist: Math.hypot(b.x - a.x, b.y - a.y),
    midX: (a.x + b.x) / 2,
    midY: (a.y + b.y) / 2,
    angle: Math.atan2(b.y - a.y, b.x - a.x),
  };
}

/**
 * Map the current two-finger pose to camera yaw/pitch/zoom relative to gesture start.
 * Prefers tilt when the midpoint moves mostly vertically — even with a bit of finger twist.
 */
export function resolveTwoFingerCam(start: TwoFingerCamStart, now: TwoFingerSample): TwoFingerCamResult {
  const scale = start.dist > 8 && now.dist > 8 ? start.dist / now.dist : 1;
  const dAngle = wrapAngle(now.angle - start.angle);
  const dMidX = now.midX - start.midX;
  const dMidY = now.midY - start.midY;
  const pinchLog = Math.abs(Math.log(Math.max(scale, 1e-4)));
  const twist = Math.abs(dAngle);
  const absX = Math.abs(dMidX);
  const absY = Math.abs(dMidY);
  const midSlide = Math.hypot(dMidX, dMidY);

  // Vertical midpoint slide = tilt intent. Allow more twist than before (fingers wobble).
  const tiltDominant =
    absY > 8 &&
    absY >= absX * 1.05 &&
    pinchLog < 0.14 &&
    (twist < 0.42 || absY > 18 + twist * 90);

  const rotateDominant = !tiltDominant && twist > 0.016 && twist > pinchLog * 2.2;

  const zoomGate =
    pinchLog > 0.028 && pinchLog > twist * 0.3 && !tiltDominant
      ? 1
      : Math.min(1, pinchLog / 0.08) * (tiltDominant ? 0.25 : 0.55);

  const rotateGate = tiltDominant
    ? Math.min(0.12, twist / 0.55)
    : rotateDominant
      ? 1
      : Math.min(1, twist / 0.022);

  const tiltGate = tiltDominant
    ? Math.min(1, (absY - 6) / 36)
    : absY > 22 && twist < 0.24 && pinchLog < 0.1
      ? 0.4
      : 0;

  const softScale = zoomGate > 0.05 ? 1 + (scale - 1) * (0.45 + 0.55 * zoomGate) : 1;
  const tiltRate = tiltDominant ? 0.0048 : 0.0026;

  const panGate =
    !tiltDominant && midSlide > 12 && twist < 0.22 && pinchLog < 0.1
      ? Math.min(1, (midSlide - 12) / 44)
      : tiltDominant && absX > 14
        ? Math.min(0.45, (absX - 14) / 50)
        : 0;

  return {
    distance: start.distance * softScale,
    azimuth: start.azimuth - dAngle * rotateGate * 0.92,
    polar: start.polar - dMidY * tiltRate * tiltGate,
    panX: -dMidX * 0.85 * panGate,
    panY: -dMidY * (tiltDominant ? 0.08 : 0.55) * panGate,
    tilting: tiltDominant && tiltGate > 0.2,
  };
}
