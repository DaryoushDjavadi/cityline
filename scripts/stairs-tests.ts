/** The stairs of a home: holding "forward" leads up and out on the other floor, without jumps, and down again. */
import { homeBlocked, STAIRS, UP } from "../shared/src/index.ts";
import { HomeStairs, LIFT } from "../client/src/walk/homeStairs.ts";
let bad = 0;
const ok = (good: boolean, text: string): void => { if (!good) { bad += 1; console.log("FEHLER:", text); } };
const walk = (from: { x: number; z: number; yaw: number }, back = false): { x: number; y: number; z: number; yaw: number; frames: number } => {
  const stairs = new HomeStairs();
  let at = { ...from, y: 0 };
  let frames = 0;
  for (; frames < 900; frames += 1) {
    const sign = back ? -1 : 1;
    const go = { x: -Math.sin(at.yaw) * sign, z: -Math.cos(at.yaw) * sign, run: false };
    const next = stairs.step(1 / 60, at, go);
    if (!next) break;
    // Seen from the ground floor the way goes on evenly, also where the plan changes floors
    const real = (p: { x: number; y: number; z: number }): [number, number, number] => (p.x > UP / 2 ? [p.x - UP, p.y + LIFT, p.z] : [p.x, p.y, p.z]);
    const [a, b] = [real(at), real(next)];
    ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.12, `Sprung in Bild ${frames}`);
    at = { ...next };
  }
  return { ...at, frames };
};
const [low, high] = STAIRS;
for (const x of [low!.x - 0.5, low!.x + 0.2, low!.x + 0.55]) {
  const top = walk({ x, z: low!.z - 1.05, yaw: Math.PI });
  ok(top.x > UP / 2 && Math.abs(top.y) < 0.01 && !homeBlocked(top.x, top.z, STAIRS), `hinauf ab ${x}: ${JSON.stringify(top)}`);
  ok(top.frames > 60 && top.frames < 420, `hinauf dauert ${top.frames} Bilder`);
  ok(-Math.cos(top.yaw) < 0, "oben schaut man von der Treppe weg");
}
const down = walk({ x: high!.x - 0.06, z: high!.z - 1.05, yaw: Math.PI });
ok(down.x < UP / 2 && Math.abs(down.y) < 0.01 && !homeBlocked(down.x, down.z, STAIRS), `hinunter: ${JSON.stringify(down)}`);
ok(new HomeStairs().step(1 / 60, { x: low!.x, z: low!.z - 1.05, yaw: 0 }, { x: 0, z: -1, run: false }) === null, "wer weggeht, steigt nicht");
ok(new HomeStairs().step(1 / 60, { x: 0, z: 6, yaw: 0 }, { x: 0, z: 1, run: false }) === null, "anderswo gibt es keine Treppe");
console.log(bad ? `${bad} Fehler` : "Treppe in Ordnung");
process.exit(bad ? 1 : 0);
