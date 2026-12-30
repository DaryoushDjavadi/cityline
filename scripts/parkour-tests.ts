/** Parkour on foot: jumps, flips, climbing, walls, roofs, falls. */
import assert from "node:assert/strict";
import { Parkour, type ParkourInput, type ParkourWorld } from "../client/src/walk/parkour.ts";

interface Box { x0: number; x1: number; z0: number; z1: number; h: number }
const boxes: Box[] = [];
const on = (x: number, z: number): number => boxes.reduce((best, b) => (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 ? Math.max(best, b.h) : best), -Infinity);
const sea = (x: number): boolean => x > 200;
const world: ParkourWorld = {
  ground: () => 0,
  top: on,
  blocked: (x, z) => sea(x) || on(x, z) > 0.5,
  water: (x) => sea(x),
};
const NO: ParkourInput = { x: 0, z: 0, run: false, hold: false };
const DT = 1 / 60;
const go = (p: Parkour, seconds: number, input: ParkourInput, each?: (t: number) => void | boolean): number => {
  let t = 0;
  for (; t < seconds; t += DT) {
    p.step(DT, input);
    assert.ok(Number.isFinite(p.x + p.y + p.z));
    if (each?.(t)) break;
  }
  return t;
};
const fresh = (x = 0, z = 0): Parkour => {
  const p = new Parkour(world);
  p.place(x, z);
  return p;
};

// Walking as fast as before
{
  const p = fresh();
  go(p, 2, { ...NO, z: 1 });
  assert.ok(p.z > 11 && p.z < 12.1, `walks ${p.z}`);
  assert.equal(p.mode, "ground");
}
// A tap jumps low, holding jumps higher, and a flip fits in
{
  const height = (power: number, hold: boolean): number => {
    const p = fresh();
    p.jump(power);
    let top = 0;
    go(p, 2, { ...NO, hold }, () => { top = Math.max(top, p.y); });
    assert.equal(p.mode, "ground");
    return top;
  };
  assert.ok(height(0, false) > 1 && height(0, false) < 1.5);
  assert.ok(height(1, false) > 2.2);
  assert.ok(height(0, true) > height(0, false) + 0.5);
  for (const which of ["front", "back", "left", "right"] as const) {
    const p = fresh();
    p.jump(0.6);
    p.step(DT, NO);
    assert.ok(p.trick(which));
    assert.equal(p.trick(which), false, "not twice at once");
    let turned = 0;
    go(p, 2, NO, () => { turned = Math.max(turned, Math.abs(p.flip), Math.abs(p.spin)); return p.mode === "ground"; });
    assert.ok(turned > 5.8, `${which} all the way round: ${turned}`);
    assert.equal(p.mode, "ground");
    assert.equal(p.combo.length, 1);
    go(p, 2, NO);
    assert.equal(p.combo.length, 0);
  }
  // Much too late
  const p = fresh();
  p.jump(0);
  go(p, 0.55, NO);
  p.trick("front");
  go(p, 0.6, NO, () => p.mode === "crash");
  assert.equal(p.mode, "crash");
  go(p, 1.5, NO);
  assert.equal(p.mode, "ground");
}
// A low wall: runs over it without stopping, climbs it when walking
boxes.push({ x0: -50, x1: 50, z0: 10, z1: 10.6, h: 1 });
{
  const p = fresh();
  const t = go(p, 4, { ...NO, z: 1, run: true }, () => p.z > 14);
  assert.ok(t < 1.7, `over the wall in ${t}`);
  go(p, 1, NO);
  assert.ok(!p.high);
  const slow = fresh();
  go(slow, 6, { ...NO, z: 1 }, () => slow.z > 14);
  assert.ok(slow.z > 14, `walks over ${slow.z} ${slow.mode}`);
}
// A house: a short push against the door does nothing, holding on climbs up, in time it is quicker
boxes.push({ x0: -50, x1: 50, z0: 30, z1: 40, h: 9 });
{
  const p = fresh(0, 27);
  go(p, 0.75, { ...NO, z: 1 });
  assert.equal(p.mode, "ground");
  const time = (beat: boolean): number => {
    const q = fresh(0, 28);
    return go(q, 12, { ...NO, z: 1 }, (t) => {
      if (beat && q.mode === "climb" && Math.floor(t / 0.5) !== Math.floor((t - DT) / 0.5)) q.jump();
      return q.y > 8.9 && q.mode === "ground";
    });
  };
  const slow = time(false);
  const quick = time(true);
  assert.ok(slow > 3 && slow < 6, `slow ${slow}`);
  assert.ok(quick < slow * 0.65, `quick ${quick} slow ${slow}`);
  const back = fresh(0, 28);
  go(back, 5, { ...NO, z: 1 }, () => back.y > 4);
  go(back, 4, { ...NO, z: -1 }, () => back.mode === "ground");
  assert.ok(back.y < 0.1 && back.mode === "ground");
}
// Jumps at an edge out of reach of the feet: hangs from it, up pulls over, back lets go
boxes.push({ x0: -50, x1: 50, z0: -40, z1: -30, h: 4.6 });
{
  const hang = (): Parkour => {
    const p = fresh(0, -28);
    p.jump(0.6);
    go(p, 2, { ...NO, z: -1, hold: true }, () => p.mode === "hang");
    assert.equal(p.mode, "hang");
    go(p, 1.5, NO);
    assert.equal(p.mode, "hang", "holds on without a key");
    assert.ok(Math.abs(p.y - 2.75) < 0.1, `hands on the edge, feet at ${p.y}`);
    return p;
  };
  const up = hang();
  const seen = new Set<string>();
  go(up, 3, { ...NO, z: -1 }, () => { seen.add(up.mode); return up.mode === "ground"; });
  assert.ok(seen.has("mantle") && Math.abs(up.y - 4.6) < 0.01, `on top ${up.y}`);
  const byButton = hang();
  assert.ok(byButton.jump());
  go(byButton, 1.2, NO);
  assert.ok(byButton.mode === "ground" && byButton.high);
  const down = hang();
  go(down, 1.5, { ...NO, z: 1 });
  assert.ok(down.mode === "ground" && down.y === 0);
  const along = hang();
  const x = along.x;
  go(along, 1, { ...NO, x: 1 });
  assert.ok(along.mode === "hang" && Math.abs(along.x - x) > 0.8, "hand over hand along the edge");
}
// From roof to roof over a street, and down with a roll
boxes.push({ x0: -50, x1: 50, z0: 49, z1: 60, h: 8 });
{
  const p = fresh(0, 28);
  go(p, 8, { ...NO, z: 1 }, () => p.y > 8.9 && p.mode === "ground");
  assert.ok(p.high);
  go(p, 3, { ...NO, z: 1, run: true, hold: true }, () => {
    if (p.mode === "ground" && p.z > 38.8 && p.z < 41) p.jump(1);
    return p.z > 48.8 && p.mode !== "air";
  });
  assert.ok(Math.abs(p.y - 8) < 0.01, `lands on the other roof, y ${p.y}`);
  assert.ok(p.combo.includes("Von Dach zu Dach"));
  let rolled = false;
  go(p, 5, { ...NO, z: 1, run: true }, () => { rolled ||= p.mode === "roll"; return p.z > 75; });
  assert.ok(rolled);
  assert.equal(p.y, 0);
}
// Along a wall, and off it
boxes.push({ x0: 60, x1: 70, z0: -50, z1: 50, h: 12 });
{
  const p = fresh(55, 20);
  p.y = 0;
  let wall = 0;
  const way = { ...NO, x: 0.6, z: 0.8, run: true, hold: true };
  go(p, 0.25, way);
  p.jump(0.6);
  go(p, 2.5, way, () => { if (p.mode === "wall") wall += DT; if (wall > 0.5) return true; });
  assert.ok(wall > 0.4, `wall run ${wall}`);
  assert.ok(p.jump());
  go(p, 0.3, NO);
  assert.ok(p.x < 58.6, `pushes off ${p.x}`);
}
// A tower: falls hurt, with a well timed roll they do not
boxes.push({ x0: -100, x1: -80, z0: 0, z1: 20, h: 20 });
{
  const fall = (ready: boolean): string => {
    const p = fresh(-79, 10);
    p.x = -81;
    p.y = 20;
    let out = "";
    go(p, 6, { ...NO, x: 1 }, () => {
      if (ready && p.mode === "air" && p.vy < 0 && p.y < 3) p.jump();
      if (p.mode === "crash" || p.mode === "roll") out = p.mode;
      return out !== "";
    });
    return out;
  };
  assert.equal(fall(false), "crash");
  assert.equal(fall(true), "roll");
}
// Into the sea: back on land, no invisible wall in the air
{
  const p = fresh(195, 0);
  go(p, 0.3, { ...NO, x: 1, run: true });
  p.jump(1);
  let far = 0;
  let wet = false;
  go(p, 3, { ...NO, x: 1, run: true, hold: true }, () => { far = Math.max(far, p.x); wet ||= p.events.some((e) => e.kind === "splash"); return wet; });
  assert.ok(far > 203 && wet && p.x < 200, `${far} ${wet} ${p.x}`);
}
// Nobody ends up inside a wall, whatever is pressed
{
  let seed = 7;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const p = fresh(0, 20);
  let input = NO;
  let stuck = 0;
  for (let i = 0; i < 40000; i += 1) {
    if (i % 25 === 0) {
      const a = rnd() * 7;
      input = { x: Math.sin(a), z: Math.cos(a), run: rnd() < 0.6, hold: rnd() < 0.5 };
    }
    if (rnd() < 0.05) p.jump(rnd());
    if (rnd() < 0.05) p.trick((["front", "back", "left", "right"] as const)[Math.floor(rnd() * 4)]!);
    if (rnd() < 0.003) p.letGo();
    p.step(DT, input);
    p.events.length = 0;
    const roof = on(p.x, p.z);
    stuck = roof > p.y + 0.6 ? stuck + 1 : 0;
    assert.ok(stuck < 3, `in the wall ${p.x} ${p.y} ${p.z} ${p.mode}`);
    if (Math.abs(p.x) > 120 || Math.abs(p.z) > 120) p.place(0, 20);
  }
}
console.log("parkour-tests: ok");
