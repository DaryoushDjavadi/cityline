/** Skate parks: joining rails, growing the slab, two players building at once, spine and leaving a grind. */
import assert from "node:assert/strict";
import { applyCommand, cleanSkatePieces, createCity, cellIndex, fitPiece, followPiece, mergeSkate, parseCommand, ServiceKind, skateBounds, skateDiff, skateExt, skateExtProblem, skateHeight, skateLines, skatePieces, skateparkAnchorOf, snapPiece, type SkatePiece } from "../shared/src/index.ts";
import { SkateBody } from "../client/src/walk/skatePhysics.ts";
import { SKATE_TRICKS } from "../client/src/walk/skateTricks.ts";

const P = (k: SkatePiece["k"], x: number, z: number, r = 0, c = 0): SkatePiece => ({ k, x, z, r, c });

// Rails join end to end, straight and round a bend
{
  const a = P("rail", 0, 0);
  const b = snapPiece(P("rail", 0.4, 5.5), [a])!;
  assert.deepEqual([b.x, b.z], [0, 6]);
  const bend = snapPiece(P("rail", 2.3, 5.4, 1), [a])!;
  assert.ok(Math.hypot(bend.x - 2.12, bend.z - 5.12) < 0.02, `bend ${bend.x} ${bend.z}`);
  assert.deepEqual(cleanSkatePieces([bend]), [bend], "stays joined after saving");
  assert.equal(snapPiece(P("rail", 0, 6.4), [a, b]), null, "no third one on a taken end");
  assert.equal(snapPiece(P("rail", 5, 5), [a]), null, "far away nothing pulls");
  assert.equal(snapPiece(P("slant", 0, 6.2, 0), [a]), null, "a high end does not fit a low one");
  const row = followPiece(a, [a])!;
  assert.deepEqual([row.x, row.z], [0, 6]);
  const ramp = snapPiece(P("quarter", 4.4, 17.2), [P("quarter", 0, 17.5)])!;
  assert.deepEqual([ramp.x, ramp.z], [4, 17.5]);
  // The grind runs on over the joint and round the bend
  const pieces = [a, bend];
  const body = new SkateBody({ height: (x, z) => skateHeight(pieces, x, z), rough: () => false, blocked: () => false, lines: skateLines(pieces) });
  body.place(0, -12, 0);
  let far = 0;
  let popped = false;
  for (let t = 0; t < 5; t += 1 / 60) {
    if (!popped && body.z > -4.6) popped = body.pop(0.9, null, false);
    body.step(1 / 60, { steer: body.mode === "grind" ? body.balance : 0, push: 1, crouch: false, grab: false, hold: false });
    if (body.mode === "grind") far = Math.max(far, body.x);
  }
  assert.ok(far > 3.5, `grind ends at ${far}`);
}

// Two players: both changes stay, nothing twice
{
  const base = [P("rail", 0, 0), P("bench", 8, 8), P("ledge", -8, 0)];
  const one = [P("rail", 2, 0), P("bench", 8, 8), P("ledge", -8, 0)];
  const two = [P("rail", 0, 0), P("ledge", -8, 0), P("pad", 10, -10)];
  const both = mergeSkate(one, skateDiff(base, two));
  assert.deepEqual(new Set(both.map((p) => `${p.k}${p.x}`)), new Set(["rail2", "ledge-8", "pad10"]));
  const clash = mergeSkate(one, skateDiff(base, [P("rail", -3, 0), base[1]!, base[2]!]));
  assert.equal(clash.filter((p) => p.k === "rail").length, 1, "moved by both: still one rail");
}

// Growing
{
  // Random island: until one has a free field in the middle
  let city = createCity(40, 40);
  for (let n = 0; n < 60 && skateExtProblem(city, cellIndex(city, 20, 20), [2, 1, 1, 2]); n += 1) city = createCity(40, 40);
  city.funds = 500_000;
  const at = cellIndex(city, 20, 20);
  assert.ok(applyCommand(city, { type: "service", index: at, kind: ServiceKind.Skatepark }).ok, "built");
  const before = skatePieces(city, at);
  const money = city.funds;
  const base = { pieces: before, ext: skateExt(city, at) };
  const grow = parseCommand(JSON.parse(JSON.stringify({ type: "skatepark", index: at, pieces: [...before, P("rail", 27, 0)], ext: [0, 0, 1, 2], base })))!;
  assert.ok(applyCommand(city, grow).ok, "grown");
  assert.equal(money - city.funds, 14 * 560 + 180);
  assert.equal(city.services.filter((s) => s === ServiceKind.Skatepark || s === ServiceKind.SkateparkPart).length, 30);
  assert.equal(skateparkAnchorOf(city, cellIndex(city, 23, 24)), at);
  assert.equal(skateparkAnchorOf(city, cellIndex(city, 24, 24)), -1);
  assert.equal(fitPiece(P("rail", 99, 0), skateBounds(skateExt(city, at))).x, 29.5);
  // The other one started from the small park and only added a bench
  assert.ok(applyCommand(city, { type: "skatepark", index: at, pieces: [...before, P("bench", 17, 17)], ext: [0, 0, 0, 0], base }).ok);
  assert.deepEqual(skateExt(city, at), [0, 0, 1, 2]);
  assert.ok(skatePieces(city, at).some((p) => p.k === "rail" && p.x === 27) && skatePieces(city, at).some((p) => p.k === "bench" && p.x === 17), "both changes are there");
  // Something in the way
  assert.ok(applyCommand(city, { type: "road", cells: [cellIndex(city, 17, 20)] }).ok);
  assert.equal(applyCommand(city, { type: "skatepark", index: at, pieces: skatePieces(city, at), ext: [2, 0, 1, 2], base: { pieces: skatePieces(city, at), ext: [0, 0, 1, 2] } }).ok, false, "not over a road");
  assert.ok(applyCommand(city, { type: "bulldoze", cells: [cellIndex(city, 23, 24)] }).ok);
  assert.equal(city.services.filter((s) => s === ServiceKind.Skatepark || s === ServiceKind.SkateparkPart).length, 0, "all cells go together");
}

// Spine: from ramp to ramp, never into the flat, at any speed
for (const push of [0.5, 1]) for (const start of [-9, -13, -17]) for (const jump of [false, true]) {
  const pieces = [P("spine", 0, 0), P("quarter", 0, 17.5), P("quarter", 0, -17.5, 4)];
  const body = new SkateBody({ height: (x, z) => skateHeight(pieces, x, z), rough: () => false, blocked: (x, z) => Math.abs(x) > 20 || Math.abs(z) > 20, lines: skateLines(pieces) });
  body.place(0, start, 0);
  let landed = 0;
  let count = 0;
  for (let t = 0; t < 8 && !count; t += 1 / 60) {
    if (jump && body.mode === "ground" && body.z > -1.1 && body.z < 0) body.pop(1, null, false);
    body.step(1 / 60, { steer: 0, push, crouch: true, grab: false, hold: false });
    for (const e of body.events) {
      if (e.type === "trick" && e.name === "Spine Transfer") { count += 1; landed = body.z; }
      assert.notEqual(e.type, "bail", `spine ${push} ${start} ${jump}: fell at ${body.z}`);
    }
    body.events.length = 0;
  }
  assert.ok(count === 1 && landed > 0.15 && landed < 1.5, `spine ${push} ${start} ${jump}: ${count} landed at ${landed}`);
}

// Out of a grind with an ollie or a flip: down beside the rail
for (const [trick, steer] of [[null, 0], [null, 1], [SKATE_TRICKS.kickflip, 0], [SKATE_TRICKS.kickflip, -1], [SKATE_TRICKS.heelflip, 0]] as const) {
  const pieces = [P("rail", 0, 0), P("rail", 0, 6)];
  const body = new SkateBody({ height: (x, z) => skateHeight(pieces, x, z), rough: () => false, blocked: () => false, lines: skateLines(pieces) });
  body.place(0, -12, 0);
  let grind = 0;
  let again = 0;
  let out = false;
  const names: string[] = [];
  let on = false;
  for (let t = 0; t < 5; t += 1 / 60) {
    if (!on && body.z > -4.6) on = body.pop(0.9, null, false);
    if (body.mode === "grind") {
      grind += 1 / 60;
      if (out) again += 1;
      if (grind > 0.35 && !out) {
        body.step(1 / 60, { steer, push: 0, crouch: false, grab: false, hold: false });
        out = body.pop(1, trick, false);
      }
    }
    body.step(1 / 60, { steer: body.mode === "grind" ? body.balance : 0, push: 0.5, crouch: false, grab: false, hold: false });
    for (const e of body.events) {
      assert.notEqual(e.type, "bail", `out of the grind: ${e.type === "bail" ? e.why : ""}`);
      if (e.type === "trick") names.push(e.name);
    }
    body.events.length = 0;
  }
  if (steer) {
    assert.ok(out && again === 0 && body.mode === "ground" && Math.abs(body.x) > 0.4, `out ${out} again ${again} ${body.mode} x ${body.x}`);
    assert.equal(Math.sign(body.x), -steer, "to the side of the stick");
  } else {
    // Straight mid-grind ollie stays aligned with the rail so players can do Ollie -> 180/Flip -> keep grinding
    assert.ok(out && again > 0, `straight mid-grind ollie re-catches rail: out ${out} again ${again} ${body.mode} x ${body.x}`);
  }
  if (trick) assert.ok(names.includes(trick.name), `${trick.name}: ${names}`);
}
console.log("skate-build-tests ok");
