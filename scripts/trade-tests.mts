/** Trading: swaps in the village, offers between islands over the server, old saves, things on the wall, the cat and the gardens in the town. npx tsx scripts/trade-tests.mts */
import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  applyCommand, barterDay, barterProblem, cleanHome, cleanMarketMove, createCity, dealsOf, ensureProgress, freshHome, goodRoom, goodStock, GOODS, GRID_SIZE, hangAt, homeBlocked, homeProblem, parseCommand, saveToCity, cityToSave, type HomePiece, type MarketOffer, type PublicPlayer,
} from "../shared/src/index.ts";

const dir = mkdtempSync(path.join(tmpdir(), "cityline-trade-"));
process.env.DATA_DIR = dir;
process.env.CITYLINE_TICK_MS = "600000";

// ------------------------------------------------------------ the village
const fresh = (seed: number) => {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 } as never);
  city.terrain.fill(0);
  city.funds = 100_000;
  city.wood = 100;
  city.ore = 100;
  Object.assign(ensureProgress(city), { craft: { fish: 0, game: 0, gotFish: 10, gotGame: 10 } });
  return city;
};
const today = barterDay(Date.now());
for (let seed = 1; seed < 40; seed += 1) for (let day = today; day < today + 20; day += 1) {
  const deals = dealsOf(seed, day);
  assert.equal(new Set(deals.map((deal) => deal.give.good)).size, 4, "four deals, each asks for something else");
  assert.ok(deals.every((deal) => deal.give.good !== deal.get.good));
}
const city = fresh(5);
const all = () => Object.fromEntries(GOODS.map((good) => [good.id, goodStock(city, good.id)]));
dealsOf(5, today).forEach((deal, i) => {
  const before = all();
  const command = parseCommand({ type: "barter", day: today, deal: i })!;
  assert.equal(applyCommand(city, command).ok, true);
  assert.equal(all()[deal.give.good], before[deal.give.good]! - deal.give.n);
  if (deal.get.good !== "taler") assert.equal(all()[deal.get.good], before[deal.get.good]! + deal.get.n);
  assert.equal(applyCommand(city, command).ok, false, "only once a day");
});
assert.equal(barterProblem(city, today - 1, 0), "Das Angebot gibt es nicht mehr", "no going back to yesterday");
assert.equal(parseCommand({ type: "barter", day: today + 5, deal: 0 }), null);
const again = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "x", "x"))))!;
assert.deepEqual([again.progress!.barter, again.progress!.craft], [city.progress!.barter, city.progress!.craft], "stays in the save");
const old = JSON.parse(JSON.stringify(cityToSave(fresh(6), "x", "x")));
delete old.meta?.progress?.craft;
assert.ok(saveToCity(old), "old saves load");
city.wood = 235;
assert.equal(goodRoom(city, "wood"), 5);
assert.equal(cleanMarketMove({ op: "offer", give: { good: "fish", n: 2 }, want: { good: "fish", n: 1 } }), null);
assert.equal(cleanMarketMove({ op: "offer", give: { good: "wood", n: 7 }, want: { good: "fish", n: 1 } }), null);
assert.equal(cleanMarketMove({ op: "offer", give: { good: "wood", n: -5 }, want: { good: "fish", n: 1 } }), null);

// ------------------------------------------------------------ between the islands
const { Server } = await import("socket.io");
const { io } = await import("socket.io-client");
const { attachCityServer } = await import("../server/src/rooms.ts");
const { saveCity } = await import("../server/src/persist.ts");
for (const code of ["nord", "sued"]) saveCity(code, fresh(code === "nord" ? 11 : 12), code === "nord" ? "Nordinsel" : "Südinsel");
const http = createServer();
const server = attachCityServer(new Server(http));
await new Promise<void>((done) => http.listen(0, done));
const url = `http://127.0.0.1:${(http.address() as { port: number }).port}`;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const join = async (room: string, name: string, guest = false) => {
  const socket = io(url, { transports: ["websocket"] });
  const sold: string[] = [];
  let here: PublicPlayer[] = [];
  let meta: { wood?: number; funds: number } = { funds: 0 };
  socket.on("state", (state: { meta: typeof meta }) => { meta = state.meta; });
  socket.on("players", (payload: { players: PublicPlayer[] }) => { here = payload.players; });
  socket.on("market", (answer: { sold?: string }) => { if (answer.sold) sold.push(answer.sold); });
  socket.on("connect", () => socket.emit("join", { room, name, clientId: `client-${name}`, guest }));
  for (let i = 0; i < 100 && here.length === 0; i += 1) await wait(50);
  const move = (body: object) => new Promise<{ ok: boolean; why?: string }>((done) => {
    const answer = (result: { ok?: boolean; why?: string; sold?: string }) => {
      if (result.sold) return;
      socket.off("market", answer);
      done(result as { ok: boolean });
    };
    socket.on("market", answer);
    socket.emit("market", body);
  });
  return { socket, sold, move, meta: () => meta };
};
const offers = (): MarketOffer[] => server.market.list();
const nord = await join("nord", "Anna");
const sued = await join("sued", "Ben");
const offer = { op: "offer", give: { good: "wood", n: 40 }, want: { good: "money", n: 5000 } };
assert.equal((await nord.move(offer)).ok, true);
await wait(60);
assert.equal(nord.meta().wood, 60, "what is offered leaves the store at once");
assert.equal((await nord.move({ op: "offer", give: { good: "wood", n: 80 }, want: { good: "fish", n: 1 } })).ok, false, "no more than there is");
const id = offers()[0]!.id;
assert.equal((await nord.move({ op: "take", id })).ok, false, "not the own one");
assert.equal((await nord.move({ op: "fetch", id })).ok, false, "nothing to fetch yet");
assert.equal((await sued.move({ op: "back", id })).ok, false, "only whoever offered it takes it back");
const visitor = await join("nord", "Cora", true);
assert.equal((await visitor.move(offer)).ok, false, "guests do not sell the things of others");
assert.equal((await sued.move({ op: "take", id })).ok, true);
await wait(60);
assert.deepEqual([sued.meta().wood, sued.meta().funds], [140, 95_000]);
assert.equal(nord.meta().funds, 100_000, "the other city is left alone until the price is fetched");
assert.deepEqual(nord.sold, ["Südinsel"], "and hears about it");
assert.equal((await sued.move({ op: "take", id })).ok, false, "gone is gone");
assert.equal((await nord.move({ op: "back", id })).ok, false, "sold cannot be taken back");
assert.equal((await nord.move({ op: "fetch", id })).ok, true);
await wait(60);
assert.equal(nord.meta().funds, 105_000);
assert.equal((await nord.move({ op: "fetch", id })).ok, false, "only once");
assert.equal((await sued.move(offer)).ok, true);
assert.equal((await sued.move({ op: "back", id: offers()[0]!.id })).ok, true);
await wait(60);
assert.equal(sued.meta().wood, 140);
for (let i = 0; i < 3; i += 1) assert.equal((await sued.move({ op: "offer", give: { good: "wood", n: 5 }, want: { good: "fish", n: 1 } })).ok, true);
assert.equal((await sued.move({ op: "offer", give: { good: "wood", n: 5 }, want: { good: "fish", n: 1 } })).ok, false, "three at a time");
const { createMarket } = await import("../server/src/market.ts");
assert.equal(createMarket().list().length, 3, "still there after a restart");
for (const one of [nord, sued, visitor]) one.socket.disconnect();

// ------------------------------------------------------------ on the wall
const piece = (k: string, x: number, z: number, more: Partial<HomePiece> = {}): HomePiece => ({ k, x, z, r: 0, c: 0, ...more });
const hung = hangAt(piece("t_fisch", -5, -1, { n: 12 }), [])!;
assert.equal(homeProblem(hung, []), null);
assert.notEqual(homeProblem({ ...hung, r: (hung.r + 2) % 4 }, []), null, "never with its face to the wall");
assert.notEqual(homeProblem(piece("t_fisch", -5.75, -3.75), []), null, "not in front of a window");
assert.notEqual(homeProblem(piece("t_fisch", -5, -1), []), null, "not in the middle of the room");
assert.equal(homeBlocked(hung.x, hung.z, [], 0.1), homeBlocked(hung.x, hung.z, [hung], 0.1), "one walks along below it");
assert.notEqual(homeProblem(piece("regal", hung.x, hung.z, { r: hung.r }), [hung]), null, "no high shelf in front of it");
const wallHome = { ...freshHome("ich", "Ich", 5), pieces: [hung, piece("sofa", 0, 0)], curtain: 1 as const };
const kept = cleanHome(JSON.parse(JSON.stringify(wallHome)))!;
assert.deepEqual([kept.pieces[0], kept.curtain], [hung, 1], "stays in the save with its record");
assert.equal("curtain" in cleanHome(freshHome("ich", "Ich", 5))!, false);

// ------------------------------------------------------------ the cat, and the garden in the town
const THREE = await import("three");
const { HomeCat } = await import("../client/src/render/homePet.ts");
const { HomeWays } = await import("../client/src/walk/folkMind.ts");
const { lotPlan } = await import("../client/src/render/gardenLayer.ts");
const home = freshHome("ich", "Ich", 5);
home.pieces.push(piece("katze", -1, 2));
const ways = new HomeWays();
ways.learn(home.pieces);
let a = 7;
const roll = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
const cat = new HomeCat(home.pieces.at(-1)!, 0xe08a45, new THREE.MeshStandardMaterial(), ways, () => home.pieces, roll);
let [walked, soft, slept] = [0, 0, 0];
let last = cat.root.position.clone();
for (let i = 0; i < 60 * 240; i += 1) {
  cat.update(1 / 60, { x: 0, z: 0 }, false);
  const p = cat.root.position;
  assert.ok(Number.isFinite(p.x + p.y + p.z) && p.distanceTo(last) < 0.2, "no jumps through the room");
  walked += p.distanceTo(last);
  if (p.y > 0.4 && cat.asleep) soft += 1 / 60;
  if (cat.asleep) slept += 1 / 60;
  last = p.clone();
}
assert.ok(walked > 10, `the cat gets about: ${walked}`);
assert.ok(soft > 5, `and sleeps on the sofa: ${soft}`);
assert.ok(slept < 230, "but not all the time");
for (const kind of [0, 1, 2, 3, 4]) {
  const plan = lotPlan({ ...home, kind });
  assert.ok(plan.length >= 3, `house ${kind} shows its garden: ${plan.length}`);
  for (const spot of plan) assert.ok(Math.abs(spot.x) < 4.7 && spot.z < -1.9 && spot.z > -4.8, "on its own lot, behind the house");
}

http.close();
rmSync(dir, { recursive: true, force: true });
console.log("trade-tests: alles gut");
process.exit(0);
