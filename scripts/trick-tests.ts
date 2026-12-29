/** Wakeboard course, trick chains and the pitbike ghost. No browser. npx tsx scripts/trick-tests.ts */
import { createCity } from "../shared/src/index.ts";
import { findOpenWaterLoop } from "../client/src/walk/wakeboardBoat.ts";
import { deckHeight } from "../shared/src/boatRoutes.ts";
import { planWakeCourse, wakeContact } from "../client/src/walk/wakeCourse.ts";
import { TrickChain, chainFactor } from "../client/src/walk/trickChain.ts";
import { LapRecorder, ghostAt, trackKey } from "../client/src/walk/pitbikeGhost.ts";

let failed = 0;
function ok(cond: boolean, label: string): void {
  console.log(`${cond ? "ok  " : "FAIL"} ${label}`);
  if (!cond) failed += 1;
}
for (const seed of [1, 42, 99]) {
  const city = createCity(128, 128, { seed });
  const course = planWakeCourse(city, findOpenWaterLoop(city, -1), 13.5);
  ok(course.length >= 4, `seed ${seed}: ${course.length} obstacles on the water`);
  ok(new Set(course.map((o) => o.kind)).size === 2 && new Set(course.map((o) => o.side)).size === 2, "both kinds, both sides");
  const o = course[0]!;
  const mid = wakeContact(course, o.x, o.z);
  ok(mid?.obstacle === o && Math.abs(mid.along - 0.5) < 1e-6 && Math.abs(mid.beside) < 1e-6, "standing on the middle");
  ok(wakeContact(course, o.x + Math.cos(o.yaw) * 4, o.z - Math.sin(o.yaw) * 4) === null, "beside it is water");
}
ok(deckHeight("kicker", 1) > 1.5 && deckHeight("kicker", 0) === 0 && Math.abs(deckHeight("slider", 1) - deckHeight("slider", 0.4)) < 1e-9, "kicker rises to the end, slider stays level");
const chain = new TrickChain(5);
ok(chain.land(100) === 100 && chain.land(100) === 150 && chain.land(100) === 200, "each trick counts more");
ok(chain.step(30, true) === 0 && chain.count === 3, "time stands still in the air");
ok(chain.step(5.1, false) === 450 && chain.count === 0, "after the time the chain is over");
ok(chainFactor(50) === 5, "at most five times");
const rec = new LapRecorder();
for (let t = 0; t <= 10; t += 1 / 60) rec.add(t, { x: t * 10, y: 0, z: 0, yaw: t < 5 ? 3.1 : -3.1, pitch: 0 });
const lap = rec.take(10);
const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
ok(Math.abs(ghostAt(lap, 4.23, pose).x - 42.3) < 0.4, "ghost is where the lap was");
ok(Math.abs(ghostAt(lap, 4.95, pose).yaw) > 3, "ghost turns the short way round");
ok(ghostAt(lap, 99, pose).x > 98, "ghost waits at the end");
ok(trackKey([{ x: 1, y: 0, z: 2 }]) !== trackKey([{ x: 1, y: 0.1, z: 2 }]), "a rebuilt track has no old ghost");
if (failed) process.exit(1);
