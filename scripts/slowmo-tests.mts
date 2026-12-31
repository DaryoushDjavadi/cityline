/** Slow motion while riding, the replay ring and the camera that stays afterwards. */
class El {
  hidden = false;
  id = "";
  className = "";
  textContent = "";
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
}
const body = new El();
(globalThis as unknown as { document: unknown }).document = {
  createElement: () => new El(),
  body,
};
(globalThis as unknown as { window: unknown }).window = { addEventListener() {} };

const { RideReplay } = await import("../client/src/walk/rideReplay.ts");
const { SlowRide, SLOW_FACTOR } = await import("../client/src/walk/slowRide.ts");

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, more: unknown = ""): void => {
  if (ok) passed += 1;
  else { failed += 1; console.error("FEHLER", name, more); }
};

const replay = new RideReplay({ figure() {}, floor: () => 0, curtain() {} });
const pose = (x: number, airborne = false) => ({ x, y: 1, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 4, trick: "", grinding: false, airborne, lookSeed: 1 });
for (let i = 0; i < 45 * 30; i += 1) replay.record(pose(i * 0.05, i % 90 < 40), 1 / 45);
check("nach genug Fahrt bereit", replay.ready);
replay.record(null, 0.02);
check("ohne Fahrt vergessen", !replay.ready);

const slow = new SlowRide();
slow.setRiding(true);
check("normal 1×", slow.factor === 1);
slow.toggle();
check("Zeitlupe bremst", slow.factor === SLOW_FACTOR && SLOW_FACTOR < 1);
slow.toggle();
check("wieder 1×", slow.factor === 1);
slow.setRiding(false);
check("nach der Fahrt normal", slow.factor === 1 && !slow.holding);

console.log(`slowmo-tests: ${passed} ok, ${failed} Fehler`);
if (failed) process.exit(1);
