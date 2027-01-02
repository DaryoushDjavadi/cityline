/** Trading: what the village across the water swaps today, and offers between the islands of the players. */
import { loot, type CraftState } from "./craft.ts";
import { ORE_STOCK_MAX } from "./mine.ts";
import { WOOD_STOCK_MAX } from "./lumber.ts";
import type { CityState } from "./types.ts";

export type Good = "fish" | "game" | "wood" | "ore" | "money";
export interface Goods { good: Good; n: number }
export const GOODS: readonly { id: Good; name: string; /** Smallest step and the most in one offer. */ step: number; max: number }[] = [
  { id: "fish", name: "Fisch", step: 1, max: 20 },
  { id: "game", name: "Wild", step: 1, max: 20 },
  { id: "wood", name: "Holz", step: 5, max: 100 },
  { id: "ore", name: "Erz", step: 5, max: 100 },
  { id: "money", name: "Stadtgeld", step: 1000, max: 50_000 },
];
export const goodInfo = (id: unknown): (typeof GOODS)[number] | undefined => GOODS.find((good) => good.id === id);
export const goodsText = ({ good, n }: Goods): string => (good === "money" ? `${n.toLocaleString("de-DE")} €` : `${n} ${goodInfo(good)!.name}`);
export function cleanGoods(raw: unknown): Goods | null {
  const { good, n } = (raw ?? {}) as Partial<Goods>;
  const info = goodInfo(good);
  return info && typeof n === "number" && Number.isInteger(n) && n >= info.step && n <= info.max && n % info.step === 0 ? { good: info.id, n } : null;
}

// Asked for when needed: these files load each other, at the start the numbers may not be there yet
const capOf = (good: "wood" | "ore"): number => (good === "wood" ? WOOD_STOCK_MAX : ORE_STOCK_MAX);
export function goodStock(city: CityState, good: Good): number {
  if (good === "fish" || good === "game") return loot(city.progress)[good];
  return Math.max(0, Math.floor((good === "money" ? city.funds : city[good]) ?? 0));
}
/** Room left in the store. */
export const goodRoom = (city: CityState, good: Good): number => (good === "wood" || good === "ore" ? Math.max(0, capOf(good) - Math.ceil(city[good] ?? 0)) : Infinity);
/** More or fewer of it; the caller has checked stock and room. */
export function moveGoods(city: CityState, { good, n }: Goods, sign: 1 | -1): void {
  if (good === "money") city.funds += sign * n;
  else if (good === "wood" || good === "ore") city[good] = Math.max(0, Math.min(capOf(good), (city[good] ?? 0) + sign * n));
  else {
    const progress = city.progress!;
    const craft: CraftState = (progress.craft = { fish: 0, game: 0, ...progress.craft });
    if (sign < 0) craft[good] += n;
    else if (good === "fish") craft.gotFish = (craft.gotFish ?? 0) + n;
    else craft.gotGame = (craft.gotGame ?? 0) + n;
  }
}

// ------------------------------------------------------------ the village

export interface Deal { give: Goods; /** Taler go to the player, all else to the city. */ get: Goods | { good: "taler"; n: number } }
/** What was swapped on which day. */
export interface BarterState { day: number; done: number[] }
export const DEALS_A_DAY = 4;
/** Towns on the islands around trade too: their number counts on, `town * 4 + deal`. 0 = the own village. */
export const SWAPS_A_DAY = 12;
export const townDeal = (town: number, deal: number): number => town * DEALS_A_DAY + deal;
export const isDeal = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 1e7 * DEALS_A_DAY;
export const dealAt = (city: CityState, day: number, index: number): Deal | undefined => dealsOf(Math.floor(index / DEALS_A_DAY) || (city.gen?.seed ?? 1), day)[index % DEALS_A_DAY];
export const barterDay = (now: number): number => Math.floor(now / 86_400_000);
const DEALS: readonly Deal[] = ([
  ["fish", 3, "wood", 30], ["fish", 2, "taler", 15], ["fish", 4, "ore", 20], ["fish", 3, "money", 3000],
  ["game", 2, "ore", 25], ["game", 2, "taler", 25], ["game", 3, "wood", 50], ["game", 2, "money", 4000],
  ["wood", 40, "fish", 2], ["wood", 50, "ore", 30], ["wood", 60, "taler", 20], ["wood", 50, "game", 1],
  ["ore", 30, "wood", 50], ["ore", 30, "taler", 20], ["ore", 40, "game", 2], ["money", 4000, "wood", 40], ["money", 5000, "ore", 40], ["money", 4000, "fish", 2],
] as const).map(([good, n, got, m]) => ({ give: { good, n }, get: { good: got, n: m } }));
/** The same four all day long, each asking for something else. */
export function dealsOf(seed: number, day: number): Deal[] {
  let a = (Math.imul(seed | 0, 31) + Math.imul(day, 7919)) | 0;
  const roll = (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const wants = GOODS.map((good) => good.id);
  for (let i = wants.length - 1; i > 0; i -= 1) {
    const k = Math.floor(roll() * (i + 1));
    [wants[i], wants[k]] = [wants[k]!, wants[i]!];
  }
  return wants.slice(0, DEALS_A_DAY).map((good) => {
    const some = DEALS.filter((deal) => deal.give.good === good);
    return some[Math.floor(roll() * some.length)]!;
  });
}
export const barterDone = (state: BarterState | undefined, day: number): readonly number[] => (state?.day === day ? state.done : []);
export function cleanBarter(raw: unknown): BarterState | undefined {
  const { day, done } = (raw && typeof raw === "object" ? raw : {}) as Partial<BarterState>;
  if (!Number.isInteger(day) || day! < 0 || !Array.isArray(done)) return undefined;
  return { day: day!, done: [...new Set(done.filter(isDeal))] };
}
/** Why this swap is not possible, or null. */
export function barterProblem(city: CityState, day: number, index: number): string | null {
  const deal = dealAt(city, day, index);
  const state = city.progress?.barter;
  if (!deal || (state && state.day > day)) return "Das Angebot gibt es nicht mehr";
  if (barterDone(state, day).includes(index)) return "Heute schon getauscht";
  if (barterDone(state, day).length >= SWAPS_A_DAY) return "Genug getauscht für heute";
  if (goodStock(city, deal.give.good) < deal.give.n) return `Es fehlt noch ${goodInfo(deal.give.good)!.name}`;
  if (deal.get.good !== "taler" && goodRoom(city, deal.get.good) < deal.get.n) return "Dein Lager ist voll";
  return null;
}
/** The progress has to be there; false = not possible. */
export function applyBarter(city: CityState, day: number, index: number): boolean {
  if (!city.progress || barterProblem(city, day, index)) return false;
  const deal = dealAt(city, day, index)!;
  moveGoods(city, deal.give, -1);
  if (deal.get.good !== "taler") moveGoods(city, deal.get as Goods, 1);
  city.progress.barter = { day, done: [...barterDone(city.progress.barter, day), index] };
  return true;
}

// ------------------------------------------------------------ between the islands

/** The goods are already out of the store while it hangs out. `sold`: the price waits to be fetched. */
export interface MarketOffer { id: string; code: string; town: string; give: Goods; want: Goods; at: number; sold?: string }
export const OFFERS_MAX = 3;
export const MARKET_MAX = 200;
export type MarketMove = { op: "offer"; give: Goods; want: Goods } | { op: "take" | "fetch" | "back"; id: string };
export function cleanMarketMove(raw: unknown): MarketMove | null {
  const { op, give, want, id } = (raw ?? {}) as Record<string, unknown>;
  if (op === "offer") {
    const [a, b] = [cleanGoods(give), cleanGoods(want)];
    return a && b && a.good !== b.good ? { op, give: a, want: b } : null;
  }
  return (op === "take" || op === "fetch" || op === "back") && typeof id === "string" && /^[\w-]{1,24}$/.test(id) ? { op, id } : null;
}
/** Plays a move on the list and on the city of whoever makes it. Other cities are never touched: their price waits on the list. */
export function playMarket(list: MarketOffer[], city: CityState, me: { code: string; town: string }, move: MarketMove, id: string, now: number): { list: MarketOffer[] } | { why: string } {
  if (!city.progress) return { why: "Das geht hier nicht." };
  if (move.op === "offer") {
    if (list.filter((offer) => offer.code === me.code).length >= OFFERS_MAX) return { why: `Mehr als ${OFFERS_MAX} Angebote gehen nicht gleichzeitig.` };
    if (list.length >= MARKET_MAX) return { why: "Der Markt ist gerade voll." };
    if (goodStock(city, move.give.good) < move.give.n) return { why: `So viel ${goodInfo(move.give.good)!.name} hast du nicht.` };
    moveGoods(city, move.give, -1);
    return { list: [...list, { id, code: me.code, town: me.town, give: move.give, want: move.want, at: now }] };
  }
  const offer = list.find((entry) => entry.id === move.id);
  if (!offer) return { why: "Das Angebot ist schon weg." };
  const mine = offer.code === me.code;
  if (move.op === "take") {
    if (mine || offer.sold) return { why: "Das Angebot ist schon weg." };
    if (goodStock(city, offer.want.good) < offer.want.n) return { why: `Dir fehlt noch ${goodInfo(offer.want.good)!.name}.` };
    if (goodRoom(city, offer.give.good) < offer.give.n) return { why: "Dein Lager ist voll." };
    moveGoods(city, offer.want, -1);
    moveGoods(city, offer.give, 1);
    return { list: list.map((entry) => (entry === offer ? { ...entry, sold: me.town } : entry)) };
  }
  if (!mine || (move.op === "fetch") !== !!offer.sold) return { why: "Das Angebot hat sich gerade geändert." };
  const goods = offer.sold ? offer.want : offer.give;
  if (goodRoom(city, goods.good) < goods.n) return { why: "Dein Lager ist voll." };
  moveGoods(city, goods, 1);
  return { list: list.filter((entry) => entry !== offer) };
}
export function cleanMarket(raw: unknown): MarketOffer[] {
  return (Array.isArray(raw) ? raw : []).flatMap((entry) => {
    const { id, code, town, give, want, at, sold } = (entry ?? {}) as Partial<MarketOffer>;
    const [a, b] = [cleanGoods(give), cleanGoods(want)];
    if (typeof id !== "string" || typeof code !== "string" || typeof town !== "string" || !a || !b || typeof at !== "number") return [];
    return [{ id, code, town, give: a, want: b, at, ...(typeof sold === "string" ? { sold } : {}) }];
  });
}
