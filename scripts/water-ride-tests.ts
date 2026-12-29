/** Jetski, dolphin, kite and sailing boat: speed, wind, jumps, falls, shores. */
import { WATER_KINDS, WaterBody, windCourse, type WaterEvent, type WaterInput, type WaterKind, type WaterWorld } from "../client/src/walk/waterPhysics.ts";

let bad = 0;
let good = 0;
const check = (ok: boolean, text: string): void => {
  if (ok) good += 1;
  else {
    bad += 1;
    console.error(`FEHLER: ${text}`);
  }
};
const flat = (over: Partial<WaterWorld> = {}): WaterWorld => ({ height: () => 0, free: () => true, wind: { x: 1, z: 0, power: 0.8 }, ...over });
const none: WaterInput = { steer: 0, gas: 0, jump: false, grab: false };
const run = (b: WaterBody, world: WaterWorld, seconds: number, input: Partial<WaterInput>, dt = 1 / 60): WaterEvent[] => {
  for (let t = 0; t < seconds; t += dt) b.step(dt, { ...none, ...input }, world);
  return b.events.splice(0);
};
const make = (kind: WaterKind, world: WaterWorld, yaw = 0): WaterBody => {
  const b = new WaterBody(kind);
  b.place(0, 0, yaw, world);
  return b;
};

const kinds = Object.keys(WATER_KINDS) as WaterKind[];
for (const kind of kinds) for (const dt of [1 / 60, 1 / 25]) {
  const sea = flat();
  const b = make(kind, sea);
  run(b, sea, 8, { gas: 1 }, dt);
  check(b.speed > WATER_KINDS[kind].top * 0.6 && b.speed <= WATER_KINDS[kind].top * 1.01, `${kind} wird schnell: ${b.speed.toFixed(1)}`);
  check(b.z > 30 && b.mode === "water", `${kind} fährt nach vorn`);
  const yaw = b.yaw;
  run(b, sea, 0.5, { gas: 1, steer: 1 }, dt);
  check(b.yaw < yaw && b.roll > -0.35, `${kind} lenkt nach rechts`);
  check(Number.isFinite(b.x + b.y + b.z + b.pitch + b.roll), `${kind} rechnet sauber`);
}

// The wind: nothing straight into it, best from the side
const wind = { x: 1, z: 0 };
check(windCourse(-Math.PI / 2, wind) === 0, "gegen den Wind geht nichts");
check(windCourse(0, wind) > 0.95 && windCourse(Math.PI, wind) > 0.95, "Halbwind am besten");
check(windCourse(Math.PI / 2, wind) < 0.8 && windCourse(Math.PI / 2, wind) > 0.5, "vor dem Wind langsamer");
{
  const sea = flat();
  const b = make("sail", sea, -Math.PI / 2);
  run(b, sea, 6, { gas: 1 });
  check(b.speed > 0.8 && b.speed < 2, `Segelboot bleibt im Wind nicht stecken: ${b.speed.toFixed(1)}`);
  // Turning away from the wind gets it going, crossing the wind behind counts as a jibe
  b.place(0, 0, 0.6, sea);
  run(b, sea, 4, { gas: 1 });
  const seen: string[] = [];
  for (let i = 0; i < 12; i += 1) for (const e of run(b, sea, 0.5, { gas: 1, steer: -1 })) if (e.type === "trick") seen.push(e.name);
  check(seen.includes("Halse") && seen.includes("Wende"), `Wende und Halse: ${seen.join(", ")}`);
}

// Jumps: longer held, higher; dolphins dive first
for (const kind of ["jetski", "dolphin", "kite"] as const) {
  const high = [0.15, 1.2].map((hold) => {
    const sea = flat();
    const b = make(kind, sea);
    run(b, sea, 5, { gas: 1 });
    run(b, sea, hold, { gas: 1, jump: true });
    if (kind === "dolphin" && hold > 1) check(b.y < -1.2 && b.mode === "under", `Delfin taucht: ${b.y.toFixed(2)}`);
    let top = 0;
    let time = 0;
    b.step(1 / 60, none, sea);
    while (b.mode === "air" && time < 9) {
      b.step(1 / 60, none, sea);
      top = Math.max(top, b.y);
      time += 1 / 60;
    }
    check(b.mode === "water", `${kind} landet sauber: ${b.mode}`);
    check(time < 7, `${kind} kommt wieder herunter: ${time.toFixed(1)} s`);
    return top;
  });
  check(high[1]! > high[0]! * 1.4 && high[1]! < 13, `${kind} springt höher mit Anlauf: ${high.map((h) => h.toFixed(1)).join(" / ")}`);
  console.log(kind, high.map((h) => h.toFixed(1)).join(" / "), "m");
}

/** One jump with inputs in the air for a while. */
function jump(kind: WaterKind, air: Partial<WaterInput>, part: number): { b: WaterBody; events: WaterEvent[] } {
  const sea = flat();
  const b = make(kind, sea);
  run(b, sea, 5, { gas: 1 });
  run(b, sea, 1.2, { gas: 1, jump: true });
  b.step(1 / 60, none, sea);
  b.step(1 / 60, none, sea);
  const events: WaterEvent[] = [];
  let t = 0;
  while (b.mode === "air" || t === 0) {
    b.step(1 / 60, { ...none, ...(t < part ? air : {}) }, sea);
    events.push(...b.events.splice(0));
    t += 1 / 60;
  }
  return { b, events };
}
const names = (events: WaterEvent[]): string => events.map((e) => (e.type === "trick" ? e.name : e.type)).join(", ");
{
  const spin = jump("kite", { steer: 1 }, 1.2);
  check(/360/.test(names(spin.events)), `Kite dreht: ${names(spin.events)}`);
  const flip = jump("dolphin", { gas: -1 }, 0.95);
  check(/Backflip/.test(names(flip.events)), `Delfin Backflip: ${names(flip.events)}`);
  const fall = jump("dolphin", { gas: -1 }, 0.55);
  check(/bail/.test(names(fall.events)) && fall.b.mode === "crash", `halber Salto fällt: ${names(fall.events)}`);
  run(fall.b, flat(), 3, {});
  check(fall.b.mode === "water", "nach dem Sturz geht es weiter");
  const grab = jump("kite", { grab: true }, 1);
  check(/Indy/.test(names(grab.events)), `Grab zählt: ${names(grab.events)}`);
  // Full gas held from the ride must not roll the jetski over
  const sea = flat();
  const b = make("jetski", sea);
  run(b, sea, 5, { gas: 1 });
  run(b, sea, 0.8, { gas: 1, jump: true });
  const e = run(b, sea, 2.5, { gas: 1 });
  check(!/bail|flip/.test(names(e)), `gehaltenes Gas überschlägt nicht: ${names(e)}`);
}

// A wave throws the jetski into the air
{
  let t = 0;
  const wave = flat({ height: (x, z) => 2.6 * Math.exp(-(((z - 60) / 5) ** 2)) + x * 0 });
  const b = make("jetski", wave);
  let top = 0;
  for (; t < 6; t += 1 / 60) {
    b.step(1 / 60, { ...none, gas: 1 }, wave);
    if (b.mode === "air") top = Math.max(top, b.y);
  }
  check(top > 2.7, `Jetski springt von der Welle: ${top.toFixed(1)}`);
}
// Land stops everybody and nobody gets stuck or through
for (const kind of kinds) for (let i = 0; i < 12; i += 1) {
  const pool = flat({ free: (x, z) => Math.hypot(x, z) < 40 });
  const b = make(kind, pool, (i / 12) * Math.PI * 2);
  let far = 0;
  for (let k = 0; k < 900; k += 1) {
    b.step(1 / 40, { steer: Math.sin(k * 0.013 + i) , gas: 1, jump: k % 140 > 100, grab: false }, pool);
    far = Math.max(far, Math.hypot(b.x, b.z));
  }
  check(far < 40.001 && Number.isFinite(b.y), `${kind} bleibt im Wasser`);
}
console.log(`water-ride-tests: ${good} ok, ${bad} Fehler`);
if (bad) process.exit(1);
