/** Autos: weich bremsen, Vorfahrt an Kreuzungen. npx tsx scripts/car-drive-tests.ts */
import { driveSpeed, heading, laneLength, waysMeet } from "../client/src/render/carDrive.ts";

let ok = 0;
const check = (name: string, good: boolean): void => {
  if (!good) { console.error("FEHLER", name); process.exit(1); }
  ok += 1;
};
const [N, E, S, W] = [0, 1, 2, 3];
check("Norden", heading({ x: 0, z: 0 }, { x: 0, z: -10 }) === N);
check("Osten", heading({ x: 0, z: 0 }, { x: 10, z: 0 }) === E);
check("Gegenverkehr geradeaus", !waysMeet({ in: N!, out: N! }, { in: S!, out: S! }));
check("Querverkehr", waysMeet({ in: N!, out: N! }, { in: E!, out: E! }));
check("Linksabbieger gegen Gegenverkehr", waysMeet({ in: N!, out: W! }, { in: S!, out: S! }));
check("Zwei Linksabbieger gegenüber", !waysMeet({ in: N!, out: W! }, { in: S!, out: E! }));
check("Rechtsabbieger allein", !waysMeet({ in: N!, out: E! }, { in: W!, out: W! }));
check("Beide in dieselbe Straße", waysMeet({ in: N!, out: E! }, { in: E!, out: E! }));
check("Hintereinander", !waysMeet({ in: N!, out: E! }, { in: N!, out: N! }));

// Ein Hindernis 12 vor der Stoßstange: weich anhalten, davor stehen bleiben
let [speed, at, hard] = [8, 0, 0];
for (let i = 0; i < 300; i += 1) {
  const next = driveSpeed(speed, 8, 12 - at, 1 / 30);
  hard = Math.max(hard, Math.abs(next - speed) * 30);
  speed = next;
  at += speed / 30;
}
check("Steht vor dem Hindernis", at > 11 && at < 12.15 && speed < 0.05);
check("Ohne Ruck", hard < 15);
let start = 0;
for (let i = 0; i < 15; i += 1) start = driveSpeed(start, 8, 99, 1 / 30);
check("Fährt sanft an", start > 1.5 && start < 4);
const at0 = { x: 0, z: 0 };
const long = laneLength(at0, { x: 10, z: 0 }, 0.5, null, null);
check("Gerade: ganze Länge", Math.abs(long - 10) < 0.1);
console.log(`car-drive-tests: ${ok} ok`);
