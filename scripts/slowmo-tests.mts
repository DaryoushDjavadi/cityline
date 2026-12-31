/** Slow motion while riding, the replay ring and the camera that stays afterwards. */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import * as THREE from "three";

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith(".css")) return { format: "module", shortCircuit: true, source: "export default {}" };
    return nextLoad(url, context);
  },
});

class El {
  hidden = false;
  disabled = false;
  id = "";
  className = "";
  textContent = "";
  title = "";
  innerHTML = "";
  tagName = "DIV";
  dataset: Record<string, string> = {};
  children: El[] = [];
  style = {};
  classList = { toggle() {}, add() {}, remove() {} };
  setAttribute() {}
  addEventListener() {}
  append(...nodes: El[]) { this.children.push(...nodes); }
  remove() {}
  querySelector() { return new El(); }
  closest() { return null; }
  blur() {}
}
const listeners = new Map<string, ((e: unknown) => void)[]>();
(globalThis as unknown as { document: unknown }).document = {
  createElement: () => new El(),
  body: new El(),
};
(globalThis as unknown as { window: unknown }).window = {
  addEventListener(type: string, fn: (e: unknown) => void) {
    const all = listeners.get(type) ?? [];
    all.push(fn);
    listeners.set(type, all);
  },
};

const { RideReplay } = await import("../client/src/walk/rideReplay.ts");
const { SlowRide, SLOW_FACTOR } = await import("../client/src/walk/slowRide.ts");

let passed = 0;
const check = (name: string, ok: boolean): void => {
  assert.ok(ok, name);
  passed += 1;
};

const replay = new RideReplay({ figure() {}, floor: () => 0, curtain() {} });
const root = new THREE.Group();
const rider = new THREE.Group();
const line = new THREE.Line(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3)), new THREE.LineBasicMaterial());
root.add(rider, line);
const roots = [root];
const pose = (x: number, trick = "", airborne = false) => ({ x, y: 1, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 4, trick, grinding: false, airborne, lookSeed: 1 });
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 100);
camera.position.set(0, 4, 8);
camera.lookAt(0, 1, 0);

const slow = new SlowRide();
slow.replaying = () => replay.active;
slow.setRiding(true, roots, false);
check("normal 1×", slow.factor === 1);
slow.apply(camera, 0, 1, 0);
slow.toggle();
check("Zeitlupe bremst", slow.factor === SLOW_FACTOR && SLOW_FACTOR < 1);
slow.startOrbit(camera, 0, 1, 0);
slow.apply(camera, 0, 1, 0);

replay.entered = () => slow.startReplay(camera, 0, 1, 0, 0);
replay.camera = (cam, shown) => slow.apply(cam, shown.x, shown.y, shown.z);
replay.left = () => slow.hold(camera);

let initialBytes = 0;
for (let i = 0; i < 15 * 30; i += 1) {
  const x = i * 0.05;
  root.position.x = x;
  rider.rotation.x = i / 100;
  (line.geometry.getAttribute("position") as THREE.BufferAttribute).setY(0, i / 10);
  const trick = i >= 15 * 30 - 45 && i < 15 * 30 - 30;
  replay.record(pose(x, trick ? "Kickflip" : "", trick), 1 / 15, roots);
  if (i === 0) initialBytes = replay.models.byteLength;
}
check("nach genug Fahrt bereit", replay.ready);
check("Ringpuffer wächst nicht", replay.models.byteLength === initialBytes && initialBytes > 0);

const live = root.position.x;
replay.play();
check("Wiederholung startet", replay.active);
replay.step(0, camera);
const length = live - replay.x;
check("letzter Trick gewählt", length > 1 && length < 5);
check("tatsächliche Figur gezeigt", Math.abs(root.position.x - replay.x) < 1e-4);
check("Gliedmaßen und Leinen gezeigt", rider.rotation.x < 449 / 100 && (line.geometry.getAttribute("position") as THREE.BufferAttribute).getY(0) < 44.9);
replay.beforeUpdate();
check("Live-Zustand vor dem nächsten Schritt", Math.abs(root.position.x - live) < 1e-4);
replay.step(0.1, camera);
replay.end();
check("nach Wiederholung wieder live", !replay.active && Math.abs(root.position.x - live) < 1e-4);
check("Kamera bleibt", slow.holding);

const kept = camera.position.clone();
slow.apply(camera, 100, 1, 100);
check("behaltene Kamera unbewegt", camera.position.distanceTo(kept) < 1e-6);

slow.resetCamera();
check("Kamera zurückgesetzt", !slow.custom);
slow.apply(camera, 0, 1, 0);
const before = camera.position.clone();
slow.toggle();
check("Zeitlupe endet und Kamera bleibt", slow.factor === 1 && slow.holding);
slow.apply(camera, 5, 1, 0);
check("gleiche Ansicht nach Zeitlupe", camera.position.distanceTo(before) < 1e-6);

let stopped = false;
for (const fn of listeners.get("keydown") ?? []) fn({ code: "KeyC", repeat: false, target: new El(), preventDefault() {}, stopImmediatePropagation() { stopped = true; } });
check("C setzt Kamera zurück", stopped && !slow.custom);

slow.setRiding(false);
check("nach der Fahrt normal", slow.factor === 1 && !slow.holding);
replay.record(null, 0.02);
check("ohne Fahrt vergessen", !replay.ready);

console.log("slowmo-tests: " + passed + " ok");
