/** Behind the snowmobile: the driver comes, pulls up and down the run, the rope behaves, the pose is cleaned. */
import { TOW_REACH, TOW_ROPE, TowDriver, TowRope } from "../client/src/walk/snowTowPhysics.ts";
import { cleanTow, pisteNear, pistePoint, RUN_STEP, type SkiRunRoute } from "../shared/src/index.ts";

let bad = 0;
let good = 0;
const check = (ok: boolean, text: string): void => {
  if (ok) good += 1;
  else {
    bad += 1;
    console.error(`FEHLER: ${text}`);
  }
};

// A run of 200 m with a gentle bend; it goes down towards +z
const n = Math.round(200 / RUN_STEP) + 1;
const path = { x: new Float32Array(n), z: new Float32Array(n), yaw: new Float32Array(n), length: 200 };
for (let i = 0; i < n; i += 1) {
  const s = i * RUN_STEP;
  path.x[i] = Math.sin(s / 45) * 8;
  path.z[i] = -s;
  path.yaw[i] = Math.atan2(-Math.cos(s / 45) * (8 / 45), 1);
}
const route = { path, liftCell: 0 } as unknown as SkiRunRoute;

for (const dt of [1 / 60, 1 / 22]) for (const start of [15, 180]) {
  const at = pistePoint(route, start);
  const me = { x: at.x, z: at.z, vx: 0, vz: 0, yaw: 0 };
  const driver = new TowDriver(route, () => true, me);
  let t = 0;
  while (t < 25 && !(Math.hypot(driver.x - me.x, driver.z - me.z) < 14 && driver.speed < 4)) {
    driver.step(dt, me, null);
    t += dt;
  }
  check(t < 9, `der Fahrer ist bald da (${t.toFixed(1)} s, Start ${start})`);
  check(Math.hypot(driver.x - me.x, driver.z - me.z) < TOW_REACH, "und steht in Reichweite");
  const rope = new TowRope();
  rope.take(driver, me);
  let torn = false;
  let far = 0;
  let off = 0;
  let [low, high, fast, jerk, rides] = [999, 0, 0, 0, 0];
  for (let s = 0; s < 70; s += dt) {
    driver.step(dt, me, rope.gap, rope.tight < 0.5);
    const before = Math.hypot(me.vx, me.vz);
    if (!rope.pull(dt, driver, me, 0, true)) torn = true;
    // Like the board: only along the nose, with some drag
    const speed = Math.max(0, me.vx * Math.sin(me.yaw) + me.vz * Math.cos(me.yaw) - (1.5 + before * 0.1) * dt);
    const grip = Math.min(1, dt * 9);
    me.vx += (Math.sin(me.yaw) * speed - me.vx) * grip;
    me.vz += (Math.cos(me.yaw) * speed - me.vz) * grip;
    me.x += me.vx * dt;
    me.z += me.vz * dt;
    const now = Math.hypot(me.vx, me.vz);
    const near = pisteNear(route, me.x, me.z);
    if (s > 4) {
      far = Math.max(far, rope.gap);
      off = Math.max(off, near.dist);
      low = Math.min(low, near.along);
      high = Math.max(high, near.along);
      jerk = Math.max(jerk, (now - before) / dt);
    }
    fast = Math.max(fast, now);
    rides += now * dt;
  }
  check(!torn, "das Seil hält ohne Zutun");
  check(far < TOW_ROPE + 4, `der Abstand bleibt am Seil: ${far.toFixed(1)}`);
  check(off < 16, `die Fahrt bleibt auf der Piste: ${off.toFixed(1)}`);
  check(high > 165 && low < 35, `es geht hoch und wieder runter: ${low}–${high}`);
  check(fast > 11 && fast < 26, `flott, aber nicht irre: ${fast.toFixed(1)}`);
  check(jerk < 40, `kein harter Ruck: ${jerk.toFixed(0)}`);
  check(rides > 500, `weit gekommen: ${rides.toFixed(0)}`);
}

// Steering swings out to the side and holds there
{
  const rope = new TowRope();
  const sled = { x: 0, z: 0, yaw: 0 };
  const me = { x: 0, z: -9.5, vx: 0, vz: 12, yaw: 0 };
  rope.take(sled, me);
  let side = 0;
  for (let i = 0; i < 240; i += 1) {
    sled.z += 13 / 60;
    me.yaw += 1.5 / 60;
    rope.pull(1 / 60, sled, me, 1, true);
    const speed = Math.max(0, me.vx * Math.sin(me.yaw) + me.vz * Math.cos(me.yaw));
    me.vx += (Math.sin(me.yaw) * speed - me.vx) * 0.15;
    me.vz += (Math.cos(me.yaw) * speed - me.vz) * 0.15;
    me.x += me.vx / 60;
    me.z += me.vz / 60;
    side = Math.max(side, me.x);
  }
  check(side > 3, `Lenken schwingt hinaus: ${side.toFixed(1)}`);
  check(Number.isFinite(me.x + me.z + me.yaw), "rechnet sauber");
  sled.z += 40;
  check(!rope.pull(1 / 60, sled, me, 0, true), "zu weit weg reißt es");
}

// No snow at the foot of the run: the sled turns before it
// Told where to go
for (const goal of ["up", "down", "top"] as const) {
  const at = pistePoint(route, 120);
  const me = { x: at.x, z: at.z };
  const driver = new TowDriver(route, () => true, me, goal);
  const follow = (): void => { me.x = driver.x - Math.sin(driver.yaw) * 8; me.z = driver.z - Math.cos(driver.yaw) * 8; };
  for (let t = 0; t < 6; t += 1 / 30) driver.step(1 / 30, me, null);
  const before = pisteNear(route, driver.x, driver.z).along;
  for (let t = 0; t < 4; t += 1 / 30) { driver.step(1 / 30, me, 8); follow(); }
  const after = pisteNear(route, driver.x, driver.z).along;
  check(goal === "down" ? after < before - 15 : after > before + 15, `${goal}: fährt in die gewünschte Richtung`);
  if (goal === "top") {
    for (let t = 0; t < 60 && !driver.arrived; t += 1 / 30) { driver.step(1 / 30, me, 8); follow(); }
    check(driver.arrived && pisteNear(route, driver.x, driver.z).along > path.length - 20, "am Gipfel lässt es los");
  } else {
    driver.steer(goal === "up" ? "down" : "up");
    for (let t = 0; t < 7; t += 1 / 30) { driver.step(1 / 30, me, 8); follow(); }
    const now = pisteNear(route, driver.x, driver.z).along;
    check(goal === "up" ? now < after : now > after, `${goal}: dreht unterwegs um`);
  }
}

{
  const me = { ...pistePoint(route, 100), vx: 0, vz: 0, yaw: 0 };
  const driver = new TowDriver(route, (_x, z) => z < -40, me);
  let low = 999;
  for (let s = 0; s < 80; s += 1 / 30) {
    driver.step(1 / 30, me, 8);
    if (s > 5) low = Math.min(low, pisteNear(route, driver.x, driver.z).along);
  }
  check(low > 25, `dreht vor dem Grünen um: ${low}`);
}

check(cleanTow({ x: 1, z: 2, yaw: 9, host: "abcdefgh1" })?.host === "abcdefgh1", "Freund kommt durch");
check(cleanTow({ x: 1e9, z: 2, yaw: 9 })?.x === 800, "weit draußen wird begrenzt");
check(cleanTow({ x: "1", z: 2, yaw: 0 }) === null && cleanTow(null) === null, "Unsinn nicht");
check(cleanTow({ x: 1, z: 2, yaw: 0, host: "<b>" })?.host === undefined, "kein fremder Text als Name");

console.log(`${good} ok, ${bad} Fehler`);
if (bad > 0) process.exit(1);
