/** The player's own money: rules, lost answers, two devices, a full round against the real server. npx tsx scripts/wallet-tests.mts */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import express from "express";
import { applyWallet, CITY_RATE, cleanWallet, cleanWalletOps, freshWallet, giftToday, MemoryStore, newCloudCode, payOut, SHOP, START_COINS, type WalletOp } from "../shared/src/index.ts";
import { attachProfiles } from "../server/src/profiles.ts";
import { PlayerWallet } from "../client/src/game/wallet.ts";
import { BOARD_STYLES, RANK_STYLES } from "../client/src/walk/boardStyles.ts";
import { ridePay } from "../client/src/walk/sportGoals.ts";
import { AVATAR_ACCESSORIES, defaultAvatarForSeed, sanitizeAvatarConfig, SHOP_WEAR } from "../client/src/ui/avatarConfig.ts";

let checks = 0;
const ok = (condition: unknown, message: string): void => {
  checks += 1;
  if (!condition) throw new Error(`✗ ${message}`);
};
const no = () => false;
const DAY = Date.UTC(2026, 11, 29, 12);

// ---- rules
ok(payOut(0, 60) === 60 && payOut(1500, 60) === 30 && payOut(3000, 60) === 15 && payOut(5000, 60) === 0, "less and less over a day");
ok(payOut(1480, 60) === 40, "a step in the middle of an amount");
const w = freshWallet();
ok(applyWallet(w, { n: 1, op: "earn", kind: "ride", amount: 60 }, "aaaa", DAY, no).change === 60, "earned");
ok(applyWallet(w, { n: 1, op: "earn", kind: "ride", amount: 60 }, "aaaa", DAY, no).result === "old", "nothing twice");
ok(applyWallet(w, { n: 1, op: "earn", kind: "ride", amount: 10 }, "bbbb", DAY, no).change === 10, "another device counts on its own");
ok(w.coins === START_COINS + 70, "sum");
ok(applyWallet(w, { n: 2, op: "buy", item: SHOP[0]!.id }, "aaaa", DAY, no).result === "poor", "too expensive");
for (let n = 3; n < 200; n += 1) applyWallet(w, { n, op: "earn", kind: "ride", amount: 60 }, "aaaa", DAY, no);
ok(w.coins < START_COINS + 2800, `a day has an end (${w.coins})`);
const late = w.coins;
applyWallet(w, { n: 300, op: "earn", kind: "ride", amount: 60 }, "aaaa", DAY + 86_400_000, no);
ok(w.coins === late + 60, "the next day pays in full again");
ok(applyWallet(w, { n: 301, op: "buy", item: "b_koi" }, "aaaa", DAY, no).change === -800 && w.owned.includes("b_koi"), "bought");
ok(applyWallet(w, { n: 302, op: "buy", item: "b_koi" }, "aaaa", DAY, no).result === "owned", "not twice");
const before = w.coins;
ok(applyWallet(w, { n: 303, op: "give", city: "x", amount: 50 }, "aaaa", DAY, no).result === "no_city" && w.coins === before, "city away: money stays");
let got = 0;
applyWallet(w, { n: 304, op: "give", city: "x", amount: 50 }, "aaaa", DAY, (_c, euros) => { got = euros; return true; });
ok(got === 50 * CITY_RATE && w.coins === before - 50, "given");
const dirty = cleanWalletOps([{ n: 1, op: "earn", kind: "ride", amount: 1e9 }, { n: 2, op: "earn", kind: "toString", amount: 5 }, { n: 3, op: "buy", item: "nix" }, { n: -1, op: "earn", kind: "goal", amount: 5 }, null, { n: 5, op: "give", city: "a", amount: -7 }]);
ok(dirty.length === 2 && (dirty[0] as { amount: number }).amount === 60 && (dirty[1] as { amount: number }).amount === 0, "made-up amounts are cut");
ok(cleanWallet({ coins: "x" }).coins === START_COINS && cleanWallet({ coins: 5, owned: ["b_koi", "b_koi", "weg"] }).owned.length === 1, "broken file");
ok(ridePay("skate", 0) === 0 && ridePay("skate", 1000) > 5 && ridePay("skate", 1e9) === 60 && ridePay("surf", 6000) === 40, "nearly every ride brings something");

// ---- shop fits to what can be worn
ok(BOARD_STYLES.length === RANK_STYLES + SHOP.filter((item) => item.kind === "board").length && BOARD_STYLES.length <= 16, "every painting exists and fits the network");
ok(BOARD_STYLES.slice(1).every((style) => style.paint), "painted");
const me = defaultAvatarForSeed("test");
ok(SHOP_WEAR.length === 8 && SHOP_WEAR.every((wear) => sanitizeAvatarConfig({ ...me, accessory: wear.id }).accessory === wear.id), "clothes survive the way to friends");
ok(!SHOP_WEAR.some((wear) => AVATAR_ACCESSORIES.some((free) => (free.id as string) === wear.id)), "never by chance");

// ---- device and server
const dir = mkdtempSync(path.join(tmpdir(), "cityline-geld-"));
const app = express();
app.use(express.json());
const city = { funds: 0, open: false };
attachProfiles(app, dir, (code, euros) => {
  if (!city.open || code.toLowerCase() !== "teststadt") return false;
  city.funds += euros;
  return true;
});
const server = app.listen(0, "127.0.0.1");
await new Promise((done) => server.once("listening", done));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/profile/`;
const code = newCloudCode();
const post = async (route: string, body: object): Promise<unknown> => (await fetch(base + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, ...body }) })).json();
let mode: "on" | "off" | "lost" = "on";
const hooks = {
  send: async (_id: string, body: { device: string; ops: WalletOp[] }) => {
    if (mode === "off") throw new Error("offline");
    const reply = await post("wallet", body);
    if (mode === "lost") throw new Error("answer lost");
    return reply;
  },
};
const [one, two] = [new MemoryStore(), new MemoryStore()].map((store) => ({ store, wallet: new PlayerWallet(() => store) }));
one!.wallet.use("p", hooks);
ok(!(await one!.wallet.flush()), "profile unknown yet: wait");
one!.wallet.earn("goal", 50);
await post("sync", { create: true, profile: { name: "T" }, profileAt: 1 });
ok(await one!.wallet.flush() && one!.wallet.coins === START_COINS + 50, "arrived");
mode = "lost";
one!.wallet.earn("rank", 250);
await one!.wallet.flush();
mode = "off";
ok(one!.wallet.buy("b_welle") === "ok" && one!.wallet.coins === START_COINS + 100, "bought without a connection");
await one!.wallet.flush();
mode = "on";
ok(await one!.wallet.flush() && one!.wallet.coins === START_COINS + 100 && one!.wallet.owns("b_welle"), `counted once after a lost answer (${one!.wallet.coins})`);
two!.wallet.use("p", hooks);
await two!.wallet.flush();
ok(two!.wallet.coins === START_COINS + 100 && two!.wallet.owns("b_welle"), "same on the second device");
two!.wallet.earn("photo", 15);
await two!.wallet.flush();
await one!.wallet.flush();
ok(one!.wallet.coins === START_COINS + 115, "both devices add up");
ok(!(await one!.wallet.give("teststadt", 50)) && one!.wallet.coins === START_COINS + 115, "nobody in the city: nothing lost");
city.open = true;
ok(await one!.wallet.give("teststadt", 50) && city.funds === 50 * CITY_RATE && one!.wallet.coins === START_COINS + 65, "gift");
// The present of the day
{
  const w = freshWallet();
  const day = Date.UTC(2026, 11, 29, 9);
  const kinds: string[] = [];
  for (let i = 0; i < 15; i += 1) {
    const now = day + i * 86_400_000;
    const said = giftToday(w, now)!;
    const coins = w.coins;
    const had = w.owned.length;
    const done = applyWallet(w, { n: i + 1, op: "gift" }, "geraet1", now, () => false);
    ok(done.result === "ok" && ("coins" in said ? w.coins === coins + said.coins && w.owned.length === had : w.owned.includes(said.item) && w.coins === coins), "present is what it said");
    ok(applyWallet(w, { n: 100 + i, op: "gift" }, `anders${i}`, now + 3600_000, () => false).result === "owned" && giftToday(w, now) === null, "only one a day");
    kinds.push("item" in said ? "thing" : "coins");
  }
  ok(kinds.filter((kind) => kind === "thing").length === 3 && kinds[4] === "thing", `every fifth is a thing: ${kinds}`);
  ok(new Set(w.owned).size === w.owned.length && w.today === 0, "never the same thing twice, not part of the daily steps");
  ok(cleanWallet(JSON.parse(JSON.stringify(w))).gifts === 15 && cleanWalletOps([{ n: 3, op: "gift", coins: 999 }])[0]!.op === "gift", "kept and read");
  ok(cleanWallet({ coins: 7 }).gifts === 0 && giftToday(cleanWallet({ coins: 7 }), day) !== null, "old wallets get one too");
}
const had = one!.wallet.coins;
ok(one!.wallet.hasGift, "there is one today");
const present = one!.wallet.takeGift();
ok(present !== null && !one!.wallet.hasGift && one!.wallet.takeGift() === null, "taken once");
ok(await one!.wallet.flush() && one!.wallet.coins === had + ("coins" in present! ? present!.coins : 0), "the server agrees");
await two!.wallet.flush();
ok(!two!.wallet.hasGift && two!.wallet.coins === one!.wallet.coins, "the other device knows");
// Gear from the hunting shop: the server takes the money as well, so it does not come back
const rich = one!.wallet.coins;
ok(!one!.wallet.spend(rich + 1) && one!.wallet.coins === rich, "not more than there is");
ok(one!.wallet.spend(30) && one!.wallet.coins === rich - 30, "gear paid");
await one!.wallet.flush(); await two!.wallet.flush();
ok(one!.wallet.coins === rich - 30 && two!.wallet.coins === rich - 30, "still gone after the server answered, on both devices");
ok(one!.wallet.lose(5) === 5, "dropped");
await one!.wallet.flush();
ok(one!.wallet.coins === rich - 35, "dropped for good");
ok(JSON.stringify(cleanWalletOps([{ n: 4, op: "spend", amount: -50 }])).includes("-50") === false, "no money out of a negative amount");
const kept = one!.wallet.coins;
const again = new PlayerWallet(() => one!.store);
again.use("p", { send: async () => null });
ok(again.coins === kept, "kept on the device");
again.use(null, hooks);
one!.wallet.use(null, hooks);
two!.wallet.use(null, hooks);
ok(!((await (await fetch(base.replace("/profile/", "/profiles"))).text()).includes("coins")), "money is not in the open list");
server.close();
rmSync(dir, { recursive: true, force: true });
console.log(`wallet-tests: ${checks} ok`);
process.exit(0);
