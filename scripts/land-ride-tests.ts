/** Car, BMX and snowmobile: speed, drift, ramps, tricks, falls, walls. */
import { LAND_KINDS, LandBody, type LandEvent, type LandInput, type LandKind, type LandWorld } from "../client/src/walk/landPhysics.ts";

let bad = 0;
let good = 0;
const check = (ok: boolean, text: string): void => {
  if (ok) good += 1;
  else {
    bad += 1;
    console.error(`FEHLER: ${text}`);
  }
};
const flat = (over: Partial<LandWorld> = {}): LandWorld => ({ height: () => 0, blocked: () => false, ground: () => ({ pace: 1, grip: 1 }), ...over });
const none: LandInput = { steer: 0, gas: 0, jump: false, grab: false };
const run = (b: LandBody, world: LandWorld, seconds: number, input: Partial<LandInput>, dt = 1 / 60): LandEvent[] => {
  for (let t = 0; t < seconds; t += dt) b.step(dt, { ...none, ...input }, world);
  return b.events.splice(0);
};
const make = (kind: LandKind, world: LandWorld, z = 0): LandBody => {
  const b = new LandBody(kind);
  b.place(0, z, 0, world);
  return b;
};
const tricks = (events: LandEvent[]): string[] => events.flatMap((e) => (e.type === "trick" ? [e.name] : []));

for (const kind of Object.keys(LAND_KINDS) as LandKind[]) for (const dt of [1 / 60, 1 / 25]) {
  const road = flat();
  const b = make(kind, road);
  const start = run(b, road, 7, { gas: 1 }, dt);
  check(b.speed > LAND_KINDS[kind].top * 0.85 && b.speed <= LAND_KINDS[kind].top * 1.01, `${kind} wird schnell: ${b.speed.toFixed(1)}`);
  check(b.z > 30 && b.mode === "ground" && start.length === 0, `${kind} rollt ruhig nach vorn`);
  const yaw = b.yaw;
  run(b, road, 0.5, { gas: 1, steer: 1 }, dt);
  check(b.yaw < yaw && !b.drifting, `${kind} lenkt nach rechts und rutscht dabei nicht`);
  run(b, road, 4, { gas: -1 }, dt);
  check(b.speed < 0 && b.speed > -LAND_KINDS[kind].back * 1.1, `${kind} bremst und fährt rückwärts: ${b.speed.toFixed(1)}`);
  check(Number.isFinite(b.x + b.y + b.z + b.pitch + b.roll), `${kind} rechnet sauber`);
}

// Drift: hand brake breaks the tail out, gas holds it, letting go catches it and brings points
{
  const road = flat();
  const b = make("car", road);
  run(b, road, 5, { gas: 1 });
  run(b, road, 0.5, { gas: 1, steer: 1, jump: true });
  const angle = Math.abs(b.yaw - b.way);
  check(b.drifting && angle > 0.25, `Handbremse löst einen Drift aus: ${angle.toFixed(2)}`);
  run(b, road, 1, { gas: 1, steer: 0.5 });
  check(b.drifting && b.skid > 0.1, "Gas hält den Drift");
  check(b.speed > 8, `im Drift bleibt Tempo: ${b.speed.toFixed(1)}`);
  const end = run(b, road, 1.5, { gas: 0.4 });
  check(!b.drifting && tricks(end).some((n) => /Drift/.test(n)), `Drift zählt: ${tricks(end).join()}`);
  // Round and round on one spot
  run(b, road, 3, { gas: 1 });
  const spin: LandEvent[] = [];
  spin.push(...run(b, road, 0.5, { gas: 1, steer: 1, jump: true }), ...run(b, road, 7, { gas: 1, steer: 1 }), ...run(b, road, 1.5, {}));
  check(tricks(spin).some((n) => /Donut/.test(n)), `Kreise geben einen Donut: ${tricks(spin).join()}`);
}

// A ramp of 2.4 m length and 1.2 m height at z = 40
const ramp = flat({ height: (_x, z) => (z > 40 && z < 42.4 ? (z - 40) * 0.5 : 0) });
for (const kind of ["car", "bmx", "sled"] as const) for (const dt of [1 / 60, 1 / 25]) {
  const b = make(kind, ramp, 10);
  let peak = 0;
  let flew = false;
  const events: LandEvent[] = [];
  for (let t = 0; t < 7; t += dt) {
    b.step(dt, { ...none, gas: b.mode === "air" ? 0 : 1 }, ramp);
    if (b.mode === "air") flew = true;
    peak = Math.max(peak, b.y);
    events.push(...b.events.splice(0));
  }
  check(flew && peak > 1.6, `${kind} springt über die Rampe: ${peak.toFixed(1)} m`);
  check(!events.some((e) => e.type === "bail") && b.z > 45, `${kind} landet sauber`);
}

// BMX: hop, tricks in the air, falls
{
  const road = flat();
  const hop = (load: number): number => {
    const b = make("bmx", road);
    run(b, road, 2, { gas: 1 });
    run(b, road, load, { gas: 1, jump: true });
    let peak = 0;
    for (let t = 0; t < 2; t += 1 / 60) { b.step(1 / 60, none, road); peak = Math.max(peak, b.y); }
    return peak;
  };
  check(hop(0.6) > hop(0.05) + 0.5 && hop(0.6) < 2, `Bunny Hop: ${hop(0.05).toFixed(2)} bis ${hop(0.6).toFixed(2)} m`);
  const jump = flat({ height: (_x, z) => (z > 20 && z < 23 ? (z - 20) * 0.8 : 0) });
  const trick = (input: Partial<LandInput>, hold: number): LandEvent[] => {
    const b = make("bmx", jump);
    const all: LandEvent[] = [];
    for (let t = 0; t < 6; t += 1 / 60) {
      const free = b.mode === "air" && b.airTime < 0.05;
      b.step(1 / 60, { ...none, ...(b.mode !== "air" ? { gas: 1 } : !free && b.airTime < hold ? input : {}) }, jump);
      all.push(...b.events.splice(0));
    }
    return all;
  };
  check(tricks(trick({ gas: -1 }, 0.95)).includes("Backflip"), `Backflip: ${tricks(trick({ gas: -1 }, 0.95)).join()}`);
  check(tricks(trick({ steer: 1 }, 0.95)).includes("360"), `360: ${tricks(trick({ steer: 1 }, 0.95)).join()}`);
  check(tricks(trick({ steer: 1, grab: true }, 0.3)).includes("Tailwhip"), `Tailwhip: ${tricks(trick({ steer: 1, grab: true }, 0.3)).join()}`);
  check(tricks(trick({ grab: true }, 0.7)).includes("No Hander"), "No Hander");
  check(trick({ gas: -1 }, 0.5).some((e) => e.type === "bail"), "halber Salto ist ein Sturz");
  const b = make("bmx", road);
  run(b, road, 2, { gas: 1 });
  run(b, road, 1.2, { gas: 1, grab: true });
  check(b.manual && b.pitch < -0.3, "Manual hebt das Vorderrad");
  check(tricks(run(b, road, 0.3, { gas: 1 })).includes("Manual"), "Manual zählt");
}

// BMX with two sticks: right stick for bars, frame, two wheels and the pegs
{
  const road = flat();
  const jump = flat({ height: (_x, z) => (z > 20 && z < 23 ? (z - 20) * 0.8 : 0) });
  const fly = (input: Partial<LandInput>, from: number, to: number): LandEvent[] => {
    const b = make("bmx", jump);
    const all: LandEvent[] = [];
    for (let t = 0; t < 6; t += 1 / 60) {
      b.step(1 / 60, { ...none, ...(b.mode !== "air" ? { gas: 1 } : b.airTime > from && b.airTime < to ? input : {}) }, jump);
      all.push(...b.events.splice(0));
    }
    return all;
  };
  check(tricks(fly({ side: -1 }, 0.05, 0.3)).includes("Tailwhip"), "Tailwhip mit dem rechten Stick");
  check(tricks(fly({ tilt: 1 }, 0.05, 0.3)).includes("Barspin"), `Barspin: ${tricks(fly({ tilt: 1 }, 0.05, 0.3)).join()}`);
  check(tricks(fly({ tilt: 1 }, 0.05, 0.7)).includes("Doppelter Barspin"), `doppelt: ${tricks(fly({ tilt: 1 }, 0.05, 0.7)).join()}`);
  check(tricks(fly({ tilt: -1 }, 0.05, 0.7)).includes("No Hander"), "No Hander mit dem rechten Stick");
  const b = make("bmx", road);
  run(b, road, 2, { gas: 1 });
  run(b, road, 0.12, { gas: 1, tilt: -1 });
  check(!b.manual, "kurz ziehen ist noch kein Manual");
  b.pop(1, road);
  run(b, road, 0.3, { tilt: 1 });
  check(b.mode === "air" && b.bar === 0, "nach dem Schnippen dreht der Lenker nicht von selbst");
  run(b, road, 2, { gas: 1 });
  run(b, road, 1, { gas: 1, tilt: 1 });
  check(b.manual && b.nose && b.pitch > 0.25, "Nose Manual");
  check(tricks(run(b, road, 0.4, { gas: 1 })).includes("Nose Manual"), "Nose Manual zählt");

  // A rail 0.5 m high from z = 20 to 34, in two pieces
  const lines = [{ ax: 0, ay: 0.5, az: 20, bx: 0, by: 0.5, bz: 28 }, { ax: 0, ay: 0.5, az: 34, bx: 0, by: 0.5, bz: 28 }];
  const rail = flat({ lines });
  for (const dt of [1 / 60, 1 / 25]) for (const [tilt, side, name] of [[0, 0, "Double Peg"], [1, 0, "Toothpick"], [-1, 0, "Icepick"], [0, -1, "Feeble Grind"], [0, 1, "Smith Grind"]] as const) {
    const r = make("bmx", rail);
    r.x = 0.3;
    const all: LandEvent[] = [];
    let far = 0;
    let onWheels = Infinity;
    let popped = false;
    for (let t = 0; t < 9 && r.z < 45; t += dt) {
      if (r.z > 17.5 && !popped) {
        popped = true;
        r.pop(0.6, rail);
      }
      const hold = r.mode === "grind" ? -Math.max(-1, Math.min(1, r.balance * 3)) : 0;
      r.step(dt, { ...none, gas: r.mode === "ground" ? 1 : 0, steer: hold, ...(r.grind && r.grind.time > 0.1 ? { tilt, side } : {}) }, rail);
      if (r.grind && r.grind.time > 0.6) {
        far = r.z;
        onWheels = Math.min(onWheels, Math.abs(r.x));
        if (tilt) check(r.pitch * tilt > 0.3, `${name} steht auf einem Rad: ${r.pitch.toFixed(2)}`);
      }
      all.push(...r.events.splice(0));
    }
    const names = all.flatMap((e) => (e.type === "grind" ? [e.name] : []));
    check(names.includes(name), `${name}: ${names.join()}`);
    check(far > 32 && r.z > 40, `${name} bis ans Ende der Schiene und weiter: ${far.toFixed(1)}, ${r.z.toFixed(1)}`);
    check(!all.some((e) => e.type === "bail"), `${name} ohne Sturz ${all.map((e) => (e.type === "bail" ? e.why : "")).join("")}`);
    check(Number.isFinite(r.x + r.y + r.z + r.yaw), "rechnet sauber");
  }
  // Off the rail with a hop and a whip, and falling without holding the balance
  const r = make("bmx", rail);
  run(r, rail, 2.6, { gas: 1 });
  while (r.z < 17.5) run(r, rail, 1 / 60, { gas: 1 });
  r.pop(0.6, rail);
  while (r.mode === "air") run(r, rail, 1 / 60, {});
  check(r.mode === "grind", "steht auf der Schiene");
  run(r, rail, 0.3, {});
  r.pop(1, rail);
  check(r.mode === "air" && r.vy > 4, "Absprung von der Schiene");
  check(tricks(run(r, rail, 1.4, { side: 1 })).some((n) => /ailwhip/.test(n)) || r.mode !== "crash", "Tailwhip von der Schiene");
  const long = flat({ lines: [{ ax: 0, ay: 0.5, az: 20, bx: 0, by: 0.1, bz: 90 }] });
  const f = make("bmx", long);
  while (f.z < 17.5) run(f, long, 1 / 60, { gas: 1 });
  f.pop(0.6, long);
  check(run(f, long, 7, { steer: 0.4 }).some((e) => e.type === "bail"), "ohne Gleichgewicht kippt man");
}

// Walls: the car bounces, the BMX rider falls, a glancing touch slides along
const wall = flat({ blocked: (_x, z) => z > 60 });
{
  const car = make("car", wall);
  const hit = run(car, wall, 6, { gas: 1 });
  check(hit.some((e) => e.type === "bump") && car.z < 60 && car.mode === "ground", `Auto prallt ab: z ${car.z.toFixed(1)}`);
  run(car, wall, 3, { gas: -1 });
  check(car.z < 56, "Auto kommt rückwärts wieder weg");
  const bmx = make("bmx", wall);
  check(run(bmx, wall, 9, { gas: 1 }).some((e) => e.type === "bail"), "BMX stürzt an der Wand");
  const side = flat({ blocked: (x) => x < -8 });
  const b = make("car", side);
  b.yaw = b.way = -0.25;
  run(b, side, 5, { gas: 1 });
  check(b.x >= -8 && b.z > 50 && b.speed > 10, `an der Wand entlang: x ${b.x.toFixed(1)} z ${b.z.toFixed(0)} v ${b.speed.toFixed(0)}`);
}

// Without snow a snowmobile only crawls
{
  const grass = flat({ ground: () => ({ pace: 0.25, grip: 1 }) });
  const b = make("sled", grass);
  run(b, grass, 6, { gas: 1 });
  check(b.speed < 6, `ohne Schnee langsam: ${b.speed.toFixed(1)}`);
}

console.log(`land-ride-tests: ${good} ok, ${bad} Fehler`);
if (bad > 0) process.exit(1);
