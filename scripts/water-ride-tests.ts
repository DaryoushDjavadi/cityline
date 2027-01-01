/** Jetski, dolphin, kite and sailing boat: speed, wind, jumps, falls, shores. */
import { WATER_KINDS, WaterBody, windCourse, type WaterEvent, type WaterInput, type WaterKind, type WaterWorld } from "../client/src/walk/waterPhysics.ts";
import { waterTrickGoal } from "../client/src/walk/waterTrickGoal.ts";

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

// --- Kitesurf: two-joystick kite control & wakeboard obstacles ---
import { wakeContact, type WakeObstacle } from "../client/src/walk/wakeCourse.ts";

// 1. Kite power zone (kiteY < 0) vs zenith depower (kiteY > 0)
{
  const sea = flat();
  const neutral = make("kite", sea);
  const power = make("kite", sea);
  const zenith = make("kite", sea);
  run(neutral, sea, 6, { gas: 1, kiteY: 0 });
  run(power, sea, 6, { gas: 1, kiteY: -1 });
  run(zenith, sea, 6, { gas: 1, kiteY: 1 });
  check(power.speed > neutral.speed * 1.05, `Kite in Powerzone schneller: ${power.speed.toFixed(1)} vs ${neutral.speed.toFixed(1)}`);
  check(zenith.speed < neutral.speed * 0.85, `Kite im Zenit bremst/depowert: ${zenith.speed.toFixed(1)} vs ${neutral.speed.toFixed(1)}`);
}

// 2. Right-stick Ollie & Nollie pop + zenith hangtime
{
  const popHeight = (power: number, airKiteY: number, nollie = false): { top: number; time: number; events: WaterEvent[] } => {
    const sea = flat();
    const b = make("kite", sea);
    run(b, sea, 4, { gas: 1 });
    b.step(1 / 60, { ...none, gas: 1, pop: power, nollie }, sea);
    const events = b.events.splice(0);
    let top = 0;
    let time = 0;
    while (b.mode === "air" && time < 8) {
      b.step(1 / 60, { ...none, kiteY: airKiteY }, sea);
      events.push(...b.events.splice(0));
      top = Math.max(top, b.y);
      time += 1 / 60;
    }
    return { top, time, events };
  };
  const small = popHeight(0.35, 0);
  const big = popHeight(1, 0);
  const floaty = popHeight(1, 1);
  const nollie = popHeight(0.75, 0, true);
  check(big.top > small.top * 1.3, `Ollie aus den Knien höher: ${big.top.toFixed(1)} vs ${small.top.toFixed(1)}`);
  check(floaty.time > big.time * 1.08 && floaty.top > big.top, `Schirm im Zenit gibt mehr Hangtime: ${floaty.time.toFixed(2)}s vs ${big.time.toFixed(2)}s`);
  check(nollie.events.some((e) => e.type === "trick" && e.name === "Nollie"), "Nollie zählt als Trick");
}

// 3. Kitesurfer rides wakeboard kickers (kicker & big)
{
  const kicker: WakeObstacle = { kind: "kicker", x: 0, z: 32, yaw: 0, side: 1 };
  const sea = flat({ contact: (x, z) => wakeContact([kicker], x, z) });
  const b = make("kite", sea, 0);
  run(b, sea, 2.2, { gas: 1 });
  let top = 0;
  let wentAir = false;
  const events: WaterEvent[] = [];
  for (let t = 0; t < 5; t += 1 / 60) {
    b.step(1 / 60, { ...none, gas: 1 }, sea);
    events.push(...b.events.splice(0));
    if (b.mode === "air") wentAir = true;
    top = Math.max(top, b.y);
  }
  check(wentAir && top > 3.2, `Kite springt über Wakeboard-Kicker: ${top.toFixed(1)} m`);
  check(events.some((e) => e.type === "trick" && e.name === "Kicker"), `Kicker-Trick ausgelöst: ${names(events)}`);
}

// 4. Kitesurfer grinds wakeboard rails & sliders, turns board across with kiteX, pops off
{
  const rail: WakeObstacle = { kind: "slider", x: 0, z: 35, yaw: 0, side: 1 };
  const sea = flat({ contact: (x, z) => wakeContact([rail], x, z) });
  const b = make("kite", sea, 0);
  let groundIt = false;
  const events: WaterEvent[] = [];
  for (let t = 0; t < 5; t += 1 / 60) {
    const kiteX = b.grinding ? 1 : 0;
    b.step(1 / 60, { ...none, gas: 1, kiteX }, sea);
    events.push(...b.events.splice(0));
    if (b.grinding) groundIt = true;
  }
  check(groundIt, "Kite grindet Wakeboard-Slider");
  check(events.some((e) => e.type === "grindStart"), "grindStart ausgelöst");
  check(events.some((e) => e.type === "grind" && /Boardslide|Lipslide/.test(e.name)), `Boardslide erkannt: ${events.filter((e) => e.type === "grind").map((e) => e.name).join(", ")}`);
  check(events.some((e) => e.type === "trick" && e.points >= 100), `Grind-Punkte gutgeschrieben: ${names(events)}`);
}

// 5. Kitesurfer can grind a table from the opposite direction and ollie off the rail
{
  const table: WakeObstacle = { kind: "table", x: 0, z: -35, yaw: 0, side: 1 };
  const sea = flat({ contact: (x, z) => wakeContact([table], x, z) });
  const b = make("kite", sea, Math.PI);
  let poppedOff = false;
  let grindTime = 0;
  for (let t = 0; t < 5; t += 1 / 60) {
    const doPop = b.grinding && grindTime > 0.35 && !poppedOff;
    if (b.grinding) grindTime += 1 / 60;
    b.step(1 / 60, { ...none, gas: 1, pop: doPop ? 0.8 : 0 }, sea);
    if (doPop && b.mode === "air") poppedOff = true;
  }
  check(grindTime > 0.3 && poppedOff, `Table aus Gegenrichtung gegrindet (${grindTime.toFixed(2)}s) & per Ollie abgesprungen`);
}

// 6. Kitesurfer can ollie onto a high rail and land directly into a grind
{
  const rail: WakeObstacle = { kind: "rail", x: 0, z: 48, yaw: 0, side: 1 };
  const sea = flat({ contact: (x, z) => wakeContact([rail], x, z) });
  const b = make("kite", sea, 0);
  run(b, sea, 2.2, { gas: 1 });
  let jumped = false;
  let caughtRail = false;
  for (let t = 0; t < 4; t += 1 / 60) {
    const popNow = !jumped && b.z > 24 && b.mode === "water";
    if (popNow) jumped = true;
    b.step(1 / 60, { ...none, gas: 1, pop: popNow ? 0.45 : 0 }, sea);
    if (jumped && b.grinding) caughtRail = true;
  }
  check(caughtRail, "Ollie auf ein Rail landet direkt im Grind");
}

{
  check(waterTrickGoal("360") === "spin" && waterTrickGoal("720") === "spin", "Drehung 360/720 zählt als spin");
  check(waterTrickGoal("Backflip") === "flip", "Flip zählt als flip");
  check(waterTrickGoal("ddd") === "grab" && waterTrickGoal("Wende") === "tack", "kein falsches spin auf Buchstaben");
}

console.log(`water-ride-tests: ${good} ok, ${bad} Fehler`);
if (bad) process.exit(1);
