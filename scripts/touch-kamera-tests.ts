import * as THREE from "three";
import { TwoFingerTracker, twoFingerDelta, sampleTwoFingers } from "../client/src/input/twoFingerCam.ts";

let failures = 0;
function check(ok: boolean, message: string): void {
  if (ok) console.log(`ok   ${message}`);
  else {
    failures++;
    console.log(`FAIL ${message}`);
  }
}

type P = { id: number; x: number; y: number };
const pair = (cx: number, cy: number, d: number, ang: number): [P, P] => [
  { id: 1, x: cx - (Math.cos(ang) * d) / 2, y: cy - (Math.sin(ang) * d) / 2 },
  { id: 2, x: cx + (Math.cos(ang) * d) / 2, y: cy + (Math.sin(ang) * d) / 2 },
];

// Camera state integrated from deltas.
function run(path: (t: number) => [P, P], n = 120) {
  const tracker = new TwoFingerTracker();
  tracker.update(path(0));
  const cam = { az: 0, polar: 0.9, dist: 200, pan: 0 };
  const frames: typeof cam[] = [{ ...cam }];
  for (let i = 1; i <= n; i++) {
    const d = tracker.update(path(i / n));
    cam.az += d.dAzimuth;
    cam.polar += d.dPolar;
    cam.dist *= d.zoom;
    cam.pan += d.panX;
    frames.push({ ...cam });
  }
  return frames;
}

function maxStep(frames: { az: number; polar: number; dist: number; pan: number }[], key: "az" | "polar" | "pan"): number {
  let m = 0;
  for (let i = 1; i < frames.length; i++) m = Math.max(m, Math.abs(frames[i][key] - frames[i - 1][key]));
  return m;
}
function maxLogStep(frames: { dist: number }[]): number {
  let m = 0;
  for (let i = 1; i < frames.length; i++) m = Math.max(m, Math.abs(Math.log(frames[i].dist / frames[i - 1].dist)));
  return m;
}

// 1) Twist + pinch + midpoint drift (used to jump in azimuth when tilt mode flipped).
{
  const f = run((t) => pair(180 + t * 30, 300 + t * 50, 160 + t * 60, t * 0.9));
  const end = f[f.length - 1];
  check(Math.abs(end.az - 0.9) < 1e-6, `twist+pinch: azimuth folgt dem Twist (0.9), ist ${end.az.toFixed(3)}`);
  check(Math.abs(end.dist - 200 * (160 / 220)) < 1e-6, `twist+pinch: Zoom folgt dem Fingerabstand, ist ${end.dist.toFixed(1)}`);
  check(maxStep(f, "az") < 0.02 && maxLogStep(f) < 0.01, "twist+pinch: keine Sprünge");
}

// 1b) What the player sees: a spot on the ground goes round the screen the same way as the fingers.
{
  const spotAngle = (az: number): number => {
    const camera = new THREE.PerspectiveCamera(45, 1, 1, 1000);
    camera.position.set(Math.sin(az) * 60, 90, Math.cos(az) * 60);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const spot = new THREE.Vector3(20, 0, 5).project(camera);
    return Math.atan2(-spot.y, spot.x); // screen y runs down, as for the fingers
  };
  for (const turn of [0.2, -0.2]) {
    const end = run((t) => pair(180, 300, 160, 0.4 + t * turn)).at(-1)!;
    check(Math.sign(spotAngle(0.7 + end.az) - spotAngle(0.7)) === Math.sign(turn), `Boden dreht mit den Fingern (${turn > 0 ? "rechtsherum" : "linksherum"})`);
  }
}

// 2) Vertical slide + pinch (used to snap pitch back).
{
  const f = run((t) => [
    { id: 1, x: 150, y: 300 + t * 120 },
    { id: 2, x: 150, y: 460 + t * 240 },
  ]);
  let mono = true;
  for (let i = 1; i < f.length; i++) if (f[i].polar > f[i - 1].polar + 1e-9) mono = false;
  check(mono && f[f.length - 1].polar < 0.9 - 0.5, "senkrecht+pinch: Neigung läuft gleichmäßig weiter, kein Rücksprung");
}

// 3) Horizontal slide + twist (used to snap pan back).
{
  const f = run((t) => pair(180 + t * 80, 300, 160, t * 0.3));
  let mono = true;
  for (let i = 1; i < f.length; i++) if (f[i].pan < f[i - 1].pan - 1e-9) mono = false;
  check(mono && Math.abs(f[f.length - 1].pan - 80) < 1e-6, "waagerecht+twist: Schieben läuft gleichmäßig, kein Rücksprung");
}

// 4) Twist past ±π.
{
  const f = run((t) => pair(180, 300, 160, 2.5 + t * 2));
  check(Math.abs(f[f.length - 1].az - 2) < 1e-6 && maxStep(f, "az") < 0.03, "Twist über ±π: kein Winkelsprung");
}

// 5) Finger order swapped in the event list: same result.
{
  const a = run((t) => pair(180, 300, 160, t * 0.8));
  const b = run((t) => {
    const [p, q] = pair(180, 300, 160, t * 0.8);
    return [q, p];
  });
  check(Math.abs(a[a.length - 1].az - b[b.length - 1].az) < 1e-9, "Finger-Reihenfolge egal");
}

// 6) Fingers very close: no wild twist/zoom.
{
  const d = twoFingerDelta(sampleTwoFingers({ x: 0, y: 0 }, { x: 10, y: 0 }), sampleTwoFingers({ x: 0, y: 0 }, { x: 1, y: 6 }));
  check(d.zoom === 1 && d.dAzimuth === 0, "sehr kleiner Fingerabstand: Zoom/Twist pausiert");
}

// 7) Finger lifted and put down again / pair change: no jump.
{
  const tracker = new TwoFingerTracker();
  tracker.update(pair(180, 300, 160, 0));
  tracker.update(pair(180, 300, 160, 0.3));
  const lifted = tracker.update([{ id: 1, x: 100, y: 300 }]);
  check(!tracker.active && lifted.dAzimuth === 0, "ein Finger übrig: Geste beendet");
  const again = tracker.update([
    { id: 1, x: 100, y: 300 },
    { id: 7, x: 300, y: 420 },
  ]);
  check(again.dAzimuth === 0 && again.zoom === 1 && again.dPolar === 0 && again.panX === 0, "neuer zweiter Finger: neue Basis, kein Sprung");
  const moved = tracker.update([
    { id: 1, x: 100, y: 300 },
    { id: 7, x: 300, y: 430 },
  ]);
  check(Math.abs(moved.dPolar) > 0 && Math.abs(moved.dPolar) < 0.05, "danach folgt die Kamera wieder Schritt für Schritt");
}

if (failures) {
  console.log(`${failures} Fehler`);
  process.exit(1);
}
console.log("alle ok");
