/** Jumping and climbing in the own home, ramps and concrete in the garden, free colours. */
import assert from "node:assert/strict";
import { applyCraft, applyWallet, baitById, cleanWallet, cleanWalletOps, freshFishing, freshHuntingSave, freshWallet, isHuntingGearId, loot, RECIPES, type WalletOp, cleanHome, freePaint, freshHome, homeKind, homePaved, homeProblem, PAINT_FREE, paintOf, PIECE_PAINTS, PIECES, shapeHeight, SKATE_SHAPES, type HomePiece } from "../shared/src/index.ts";
import { fromHsv, toHsv } from "../client/src/ui/colourMixer.ts";
import { HomeGround } from "../client/src/walk/homeGround.ts";
import { Parkour } from "../client/src/walk/parkour.ts";
import { Group } from "three";
import { siteHeight } from "../client/src/render/buildSite.ts";
import { defaultAvatarForSeed } from "../client/src/ui/avatarConfig.ts";
import { WalkBody } from "../client/src/walk/walkBody.ts";
import { SkateBody } from "../client/src/walk/skatePhysics.ts";

const at = (k: string, x: number, z: number, r = 0, c = 0): HomePiece => ({ k, x, z, r, c });
const still = { x: 0, z: 0, run: false, hold: false };
const go = (body: Parkour, seconds: number, input: Partial<typeof still> = {}): number => {
  let high = body.y;
  for (let t = 0; t < seconds; t += 1 / 60) { body.step(1 / 60, { ...still, ...input }); high = Math.max(high, body.y); }
  return high;
};
{
  const place = new HomeGround();
  place.learn([at("tisch", 0, 0)]);
  const body = new Parkour(place);
  body.place(-3, 0);
  body.jump(1);
  const high = go(body, 2, { hold: true });
  assert.ok(high > 0.8 && high <= 1.26, "indoors nobody jumps through the ceiling");
  assert.equal(body.y, 0);
  body.jump(0.5);
  go(body, 0.02);
  assert.ok(body.trick("front"), "a flip fits below the ceiling");
  go(body, 1.5);
  assert.ok(body.mode === "ground", "and lands");
  // Against the table: first stopped, then up onto it
  body.place(-2, 0);
  go(body, 4, { x: 1 });
  assert.ok(Math.abs(body.y - 0.76) < 0.02 || body.x > 1, "pushing on climbs the table");
  // Through a wall never, not even with a run-up and a jump
  body.place(-6, 1);
  for (let k = 0; k < 8; k += 1) { body.jump(1); go(body, 0.5, { z: 1, run: true, hold: true }); }
  assert.ok(body.z < 4, `the wall of the room holds (${body.z.toFixed(2)})`);
  body.place(0, -8);
  body.jump(1);
  assert.ok(go(body, 2, { hold: true }) > 2, "under the open sky it goes up high");
}
for (const kind of PIECES.filter((piece) => piece.ramp)) {
  const box = at(kind.id, 6, -15);
  assert.equal(homeProblem(box, []), null, `${kind.name} fits into the garden`);
  assert.ok(homeProblem(at(kind.id, -4, 0), []), "but not into the living room");
}
for (const size of ["mini_s", "mini_m", "mini_l"] as const) {
  const shape = SKATE_SHAPES[size];
  const h = shape.edges[0]![1];
  assert.equal(shapeHeight(size, 0, 0), 0, "flat in the middle");
  for (const end of [-1, 1]) assert.ok(Math.abs(shapeHeight(size, 0, end * (shape.d / 2 - 0.4)) - h) < 0.01, "a deck at both ends");
  const place = new HomeGround();
  place.learn([at(`sk_${size}`, 6, -15)]);
  const body = new SkateBody(place.forBoard);
  body.place(6, -15, 0);
  let [near, far, high] = [0, 0, 0];
  for (let t = 0; t < 14; t += 1 / 60) {
    body.step(1 / 60, { steer: 0, push: Math.abs(body.z + 15) < 1 ? 1 : 0, crouch: false, grab: false, hold: false });
    near = Math.min(near, body.z + 15);
    far = Math.max(far, body.z + 15);
    high = Math.max(high, body.y);
  }
  assert.ok(near < -1 && far > 1 && high > h * 0.35, `${size}: rides up on both sides (${near.toFixed(1)} ${far.toFixed(1)} ${high.toFixed(1)})`);
}
{
  const slabs = [at("platz", 5, -15), at("platz", 11, -15)];
  assert.equal(homeProblem(slabs[1]!, [slabs[0]!]), null, "slabs lie edge to edge");
  for (let x = 2.1; x < 13.9; x += 0.1) assert.ok(homePaved(x, -15, slabs), "without a gap");
  assert.equal(homeProblem(at("sk_kicker", 8, -15), slabs), null, "ramps stand on concrete");
  const place = new HomeGround();
  place.learn(slabs);
  assert.ok(!place.forBoard.rough(8, -15) && place.forBoard.rough(8, -21), "concrete rolls, grass does not");
}
{
  const home = freshHome("ich", "Ich", 5);
  const old = JSON.stringify(home);
  assert.equal(JSON.stringify(cleanHome(JSON.parse(old))), old, "an old home loads unchanged");
  home.pieces[1]!.c = freePaint(0x12ab9f);
  home.wall = freePaint(0xffffff);
  const back = cleanHome(JSON.parse(JSON.stringify(home)))!;
  assert.equal(paintOf(back.pieces[1]!.c), 0x12ab9f);
  assert.equal(paintOf(back.wall), 0xffffff);
  assert.equal(paintOf(3), PIECE_PAINTS[3]);
  for (const bad of [-1, 99, PAINT_FREE * 2, 1.5, Number.NaN, "rot"]) {
    home.pieces[1]!.c = bad as number;
    assert.equal(cleanHome(JSON.parse(JSON.stringify(home)))!.pieces[1]!.c, 0);
  }
  assert.ok(homeKind("platz")?.flat);
}
{
  // Money by itself: from the time alone, never more than fits, never twice
  const H = 3_600_000;
  const now = 1_800_000_000_000;
  const mine = { ...freshWallet(), coins: 5000 };
  let n = 0;
  const run = (op: object, at: number) => applyWallet(mine, { ...op, n: ++n } as WalletOp, "geraet", at, () => false);
  assert.equal(run({ op: "station", act: "take" }, now).result, "poor", "without the machine nothing comes out");
  run({ op: "buy", item: "h_station" }, now);
  const before = mine.coins;
  assert.equal(run({ op: "station", act: "take" }, now + H).change, 2);
  assert.equal(run({ op: "station", act: "take" }, now + H).change, 0, "empty is empty");
  assert.equal(run({ op: "station", act: "take" }, now + 1000 * H).change, 32, "full after 16 hours");
  for (let level = 2; level <= 5; level += 1) assert.equal(run({ op: "station", act: "up" }, now + 1000 * H).result, "ok");
  assert.equal(run({ op: "station", act: "up" }, now + 1000 * H).result, "owned");
  assert.equal(mine.coins, before + 34 - 300 - 600 - 1200 - 2000);
  assert.deepEqual(cleanWallet(JSON.parse(JSON.stringify(mine))).station, { level: 5, since: now + 1000 * H });
  assert.equal(cleanWallet({ coins: 5, owned: [] }).station, undefined, "an old account loads as before");
  assert.equal(cleanWalletOps([{ n: 1, op: "station", act: "gib" }]).length, 0);
}
{
  const progress = { fishing: { ...freshFishing(), total: 4 }, hunting: { ...freshHuntingSave(), total: 3 } } as Parameters<typeof applyCraft>[0];
  assert.ok(!applyCraft(progress, "meisterlock"), "not enough");
  assert.ok(applyCraft(progress, "honigmais") && progress.fishing!.baits.includes("bait_mais"));
  assert.ok(!applyCraft(progress, "honigmais"), "once is enough");
  assert.ok(applyCraft(progress, "lockruf") && progress.hunting!.gear.includes("lure_deer"));
  assert.ok(applyCraft(progress, "suppe"));
  assert.deepEqual(loot(progress), { fish: 0, game: 0 });
  for (const recipe of RECIPES) assert.ok((!recipe.gear || isHuntingGearId(recipe.gear)) && (!recipe.bait || baitById(recipe.bait)), recipe.id);
  for (const hex of [0, 0xffffff, 0x12ab9f, 0xd9482c]) { const { h, s, v } = toHsv(hex); assert.equal(fromHsv(h, s, v), hex, "the wheel gives back the colour"); }
  const home = { ...freshHome("ich", "Ich", 5), tint: 0x336699, palettes: [{ name: "Meer", colors: [1, 2, 2, -4, 0xffffff] }] };
  assert.deepEqual([cleanHome(home)!.tint, cleanHome(home)!.palettes], [0x336699, [{ name: "Meer", colors: [1, 2, 0xffffff] }]]);
}
console.log("home-move-tests: ok");
{
  // The camera behind the figure stays in the room, also while jumping and with every tilt (#478)
  const body = new WalkBody(new Group(), defaultAvatarForSeed("a"), 0, 0, 0);
  body.roof = (x) => (x < 5 ? 2.88 : Infinity);
  for (const y of [0, 1.2]) for (let pitch = -1.4; pitch < 1.4; pitch += 0.2) for (let k = 0; k < 30; k += 1) {
    body.update(1 / 30, 0, y, 0, 0, pitch, 6, (_x, z) => z > 4, () => 0);
    assert.ok(body.eye.y <= 2.881 && body.eye.z <= 4, `camera under the ceiling (${body.eye.y.toFixed(2)}, ${pitch.toFixed(1)})`);
  }
  for (let k = 0; k < 90; k += 1) body.update(1 / 30, 8, 0, 0, 0, -1, 6, () => false, () => 0);
  assert.ok(body.eye.y > 4, "outside it goes up as before");
}
{
  // A building grows floor by floor and is complete at the end (#477)
  let last = 0;
  for (let t = 0; t <= 1; t += 0.01) { const h = siteHeight(t); assert.ok(h >= last - 1e-9 && h <= 1 && h > 0); last = h; }
  assert.equal(siteHeight(1), 1);
}
