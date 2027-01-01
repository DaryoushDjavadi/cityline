/** Skateboard: shapes, physics, tricks, combo, the park as a plot, building in it. */
import assert from "node:assert/strict";
import {
  SKATE_HALF, SKATE_KINDS, SKATE_PLANS, SKATE_SHAPES, ServiceKind, applyCommand, cityBlocked, cityGroundY, cleanSkatePieces, createCity, fitPiece,
  pieceReach, shapeHeight, skateChangeCost, skateHeight, skateLines, skateSite, skateparkProblem, type SkatePiece,
} from "../shared/src/index.ts";
import { skateLanes } from "../client/src/render/skateCrowd.ts";
import { SkateCombo } from "../client/src/walk/skateCombo.ts";
import { SkateBody, type SkateInput, type SkateWorld } from "../client/src/walk/skatePhysics.ts";
import { SKATE_TRICKS, TrickStick } from "../client/src/walk/skateTricks.ts";

const plan = (id: string): SkatePiece[] => SKATE_PLANS.find((p) => p.id === id)!.pieces;
const world = (pieces: SkatePiece[]): SkateWorld => ({
  height: (x, z) => skateHeight(pieces, x, z),
  rough: () => false,
  blocked: (x, z) => Math.abs(x) > SKATE_HALF || Math.abs(z) > SKATE_HALF,
  lines: skateLines(pieces),
});
interface Log { names: string[]; bails: string[]; top: number; vert: number }
function ride(b: SkateBody, seconds: number, input: (t: number, b: SkateBody) => Partial<SkateInput>): Log {
  const log: Log = { names: [], bails: [], top: 0, vert: 0 };
  let was = false;
  for (let t = 0; t < seconds; t += 1 / 60) {
    b.step(1 / 60, { steer: 0, push: 0, crouch: false, grab: false, hold: false, ...input(t, b) });
    assert.ok(Number.isFinite(b.x + b.y + b.z + b.yaw + b.speed), "finite");
    assert.ok(b.y > -0.01, "never below the slab");
    log.top = Math.max(log.top, b.y);
    if (b.vert && !was) log.vert += 1;
    was = b.vert !== null;
    for (const e of b.events) {
      if (e.type === "bail") log.bails.push(e.why);
      else if (e.type === "trick" || e.type === "grind") log.names.push(e.name);
    }
    b.events = [];
  }
  return log;
}

// Shapes
for (const p of SKATE_PLANS) for (const piece of p.pieces) {
  const r = pieceReach(piece);
  assert.ok(Math.abs(piece.x) + r.x <= SKATE_HALF && Math.abs(piece.z) + r.z <= SKATE_HALF, `${p.id}: ${piece.k} lies on the slab`);
  assert.deepEqual(fitPiece(piece), piece, `${p.id}: ${piece.k} lies on the grid`);
}
for (const kind of SKATE_KINDS) for (const [u, y, v] of SKATE_SHAPES[kind].edges) {
  if (SKATE_SHAPES[kind].bars) continue;
  assert.ok(Math.abs(shapeHeight(kind, u * 0.99, v * 0.985) - y) < 0.25, `${kind}: edge lies on the shape`);
}

// Holding forward swings from ramp to ramp instead of rolling off the back
for (const x of [-14, -10, -6]) {
  const b = new SkateBody(world(plan("plaza")));
  b.place(x, -6, 0);
  const log = ride(b, 30, () => ({ push: 1, crouch: true }));
  assert.ok(log.vert >= 4, `plaza lane ${x}: ${log.vert} airs`);
  assert.deepEqual(log.bails, []);
}
{
  const b = new SkateBody(world(plan("vert")));
  b.place(-9, -6, 0);
  assert.ok(ride(b, 30, () => ({ push: 0.5, crouch: true })).top > 5, "pumping goes high");
  b.place(8, -10, 0);
  let over = false;
  ride(b, 5, (_, s) => { over ||= s.z > 3 && s.mode === "ground"; return { push: 1, crouch: true }; });
  assert.ok(over, "across the spine");
  b.place(-9, 0, 0);
  const spin = ride(b, 14, (_, s) => ({ push: 0.5, crouch: true, steer: s.mode === "air" && Math.abs(s.spin.angle) < 2.7 ? 1 : 0 }));
  assert.ok(spin.names.includes("180°"), "180 in the ramp");
}
// Coping: forwards after leaving the ramp stops on the pipe, letting go rolls back in; with the stick to a side it slides
for (const [name, wanted, steer, from] of [["Rock to Fakie", (s: SkateBody) => s.mode === "air" || s.mode === "grind", 0, 0], ["50-50 Grind", (s: SkateBody) => s.mode === "air", 1, 0.12]] as const) {
  const b = new SkateBody(world(plan("plaza")));
  b.place(-10, -6, from);
  let seen = 0;
  const log = ride(b, 12, (_, s) => {
    if (s.mode === "grind") seen += 1 / 60;
    return { push: seen < 0.8 && wanted(s) ? 1 : 0.4, crouch: true, steer: s.mode === "air" && s.vy < 1.5 && !seen ? steer : s.mode === "grind" ? Math.max(-0.25, Math.min(0.25, s.balance * -3)) : 0 };
  });
  assert.ok(log.names.some((n) => n === name || (steer && /rind|slide/.test(n))), `${name}: ${log.names}`);
  assert.deepEqual(log.bails, [], name);
  assert.ok(seen > 0.25 && seen < 6, `${name}: ${seen} s on the coping`);
}
// Rail, flip, manual, falling
{
  const b = new SkateBody(world(plan("plaza")));
  b.place(-5.5, -13, 0);
  let popped = false;
  const log = ride(b, 4, (_, s) => { if (!popped && s.z > -5) popped = s.pop(1, null, false); return { steer: s.mode === "grind" ? s.balance : 0 }; });
  assert.ok(log.names.includes("50-50 Grind"), "grind");
  b.place(15, -18, 0);
  popped = false;
  const flat = new SkateBody(world([]));
  flat.place(0, -15, 0);
  const flip = ride(flat, 3, (t) => { if (!popped && t > 1) popped = flat.pop(1, SKATE_TRICKS.tre, false); return {}; });
  assert.ok(flip.names.includes("360 Flip") && flip.bails.length === 0, "360 flip lands");
  flat.place(0, -15, 0);
  let late = false;
  const bail = ride(flat, 3, (t, s) => { if (!late && t > 1) { s.pop(0.2, null, false); late = true; } if (late && s.mode === "air" && s.vy < -1.5) s.pop(1, SKATE_TRICKS.tre, false); return {}; });
  assert.equal(bail.bails.length, 1, "a flip started just above the ground does not land");
}
// Turn the board on the rail, then jump off to the side the stick points to and stay off it
for (const side of [-1, 1]) {
  const b = new SkateBody(world(plan("plaza")));
  b.place(-5.5, -13, 0);
  let popped = false;
  let on = 0;
  let railX = 0;
  let out = false;
  const log = ride(b, 4, (_, s) => {
    if (!popped && s.z > -5) popped = s.pop(1, null, false);
    if (s.mode === "grind") { on += 1 / 60; railX = s.x; }
    if (s.mode === "grind" && on > 0.35 && !out) out = s.pop(1, null, false);
    return { steer: out ? 0 : on > 0.33 ? side : s.mode === "grind" ? s.balance : 0, turn: s.mode === "grind" ? 1 : 0 };
  });
  assert.ok(out && log.names.some((n) => /slide/.test(n)), `turned on the rail: ${log.names}`);
  assert.deepEqual(log.bails, [], "side exit lands");
  assert.ok((b.x - railX) * -side > 1, `off to the side ${side}: ${b.x - railX}`);
}
// Nobody gets lost with random inputs
for (const p of SKATE_PLANS) {
  const b = new SkateBody(world(p.pieces));
  b.place(0, -13, 0);
  let seed = 7;
  const rnd = (): number => { seed = (Math.imul(seed, 48271) >>> 0) % 2147483647; return seed / 2147483647; };
  let steer = 0;
  ride(b, 60, () => {
    if (rnd() < 0.03) steer = rnd() * 2 - 1;
    if (rnd() < 0.02) b.pop(1, rnd() < 0.5 ? SKATE_TRICKS.kickflip : null, false);
    return { steer, push: 0.8, crouch: true, hold: rnd() < 0.5 };
  });
  assert.ok(Math.abs(b.x) <= SKATE_HALF + 0.5 && Math.abs(b.z) <= SKATE_HALF + 0.5, `${p.id}: still on the slab`);
}

// Stick
{
  const stick = new TrickStick();
  stick.move(0, 0, 0);
  stick.move(0, -1, 0.2);
  assert.ok(stick.loaded);
  stick.move(0, -1, 0.6);
  const hit = stick.move(0, 1, 0.66);
  assert.ok(hit && hit.trick === null && hit.power > 0.8, "ollie out of the knees");
}
// Combo
{
  const combo = new SkateCombo();
  combo.add("Kickflip", 100);
  combo.add("Air", 100);
  assert.equal(combo.worth, 400);
  let won = 0;
  for (let i = 0; i < 90; i += 1) won += combo.step(1 / 60, false);
  assert.equal(won, 400);
}

// The park in the city
{
  const city = createCity(48, 48);
  city.funds = 1e6;
  let cell = -1;
  for (let i = 0; i < 48 * 48 && cell < 0; i += 1) if (!skateparkProblem(city, i)) cell = i;
  assert.ok(cell >= 0, "a place for a park");
  assert.ok(applyCommand(city, { type: "service", index: cell, kind: ServiceKind.Skatepark }).ok);
  const site = skateSite(city, cell);
  assert.equal(site.pieces.length, plan("plaza").length);
  assert.equal(skateSite(city, cell), site, "kept until something changes");
  assert.ok(Math.abs(cityGroundY(city, site.x + 17, site.z) - site.y) < 0.01, "people stand on the slab");
  assert.ok(!cityBlocked(city, site.x + 17, site.z), "and walk on it");
  assert.ok(cityBlocked(city, site.x - 14, site.z + 19.7), "but not through a ramp");
  assert.equal(skateLanes(site).length >= 3, true);
  const before = city.funds;
  const bowl = plan("bowl");
  assert.ok(applyCommand(city, { type: "skatepark", index: cell, pieces: bowl }).ok);
  assert.equal(before - city.funds, skateChangeCost(plan("plaza"), bowl));
  assert.deepEqual(skateSite(city, cell).pieces, bowl);
  assert.equal(applyCommand(city, { type: "skatepark", index: 0, pieces: bowl }).ok, false);
  assert.ok(applyCommand(city, { type: "bulldoze", cells: [cell] }).ok);
  assert.equal([...city.services].filter((s) => s === ServiceKind.Skatepark || s === ServiceKind.SkateparkPart).length, 0, "gone as one piece");
}
assert.deepEqual(cleanSkatePieces([{ k: "toString", x: 0, z: 0 }, null, { k: "rail", x: 900, z: NaN }, { k: "rail", x: 900, z: 0, r: 9, c: 99 }]), [fitPiece({ k: "rail", x: 900, z: 0, r: 1, c: 0 })]);
console.log("skate-tests: ok");
