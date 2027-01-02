/**
 * The money of a player ("Taler"), separate from the city's euros. It belongs to the profile and is the same in every
 * city. Earned by riding, goals and pictures, spent in the shop or given to a city. Device and server run the same
 * rules here; the server's copy counts.
 */
export type EarnKind = "ride" | "goal" | "rank" | "trick" | "photo" | "race" | "train" | "fish";

/** The most one single thing can bring. */
export const EARN_CAP: Record<EarnKind, number> = { ride: 60, goal: 50, rank: 250, trick: 25, photo: 15, race: 150, train: 20, fish: 45 };
/** A day brings the full amount up to the first step, then half, then a quarter, and nothing after the last. */
export const DAY_STEPS: readonly (readonly [upTo: number, share: number])[] = [[1500, 1], [3000, 0.5], [5000, 0.25]];
export const START_COINS = 100;
/** What one Taler is worth to a city. */
export const CITY_RATE = 20;

export interface ShopItem { id: string; kind: "board" | "wear" | "home" | "house" | "car" | "bait" | "extend"; name: string; price: number }

/** Paintings for all boards and vehicles (index 4 and up in BOARD_STYLES), and things to wear. */
export const SHOP: readonly ShopItem[] = [
  { id: "b_welle", kind: "board", name: "Große Welle", price: 200 },
  { id: "b_schach", kind: "board", name: "Schachbrett", price: 200 },
  { id: "b_palme", kind: "board", name: "Palmenstrand", price: 350 },
  { id: "b_krake", kind: "board", name: "Krake", price: 500 },
  { id: "b_blitz", kind: "board", name: "Blitz", price: 500 },
  { id: "b_koi", kind: "board", name: "Koi", price: 800 },
  { id: "b_skelett", kind: "board", name: "Fischgräte", price: 800 },
  { id: "b_nacht", kind: "board", name: "Nachthimmel", price: 1200 },
  { id: "w_cowboy", kind: "wear", name: "Cowboyhut", price: 250 },
  { id: "w_goggles", kind: "wear", name: "Skibrille", price: 300 },
  { id: "w_helm", kind: "wear", name: "Sturzhelm", price: 300 },
  { id: "w_wreath", kind: "wear", name: "Blumenkranz", price: 350 },
  { id: "w_guitar", kind: "wear", name: "Gitarre", price: 600 },
  { id: "w_cape", kind: "wear", name: "Umhang", price: 750 },
  { id: "w_viking", kind: "wear", name: "Wikingerhelm", price: 900 },
  { id: "w_wings", kind: "wear", name: "Flügel", price: 1500 },
  // Houses (HOME_KINDS in home.ts): the first one is paid with what everybody starts with
  { id: "b_bungalow", kind: "house", name: "Bungalow", price: 100 },
  { id: "b_strand", kind: "house", name: "Strandhaus", price: 600 },
  { id: "b_berg", kind: "house", name: "Berghütte", price: 600 },
  { id: "b_stadt", kind: "house", name: "Stadthaus", price: 900 },
  { id: "b_villa", kind: "house", name: "Villa", price: 1800 },
  // Pickups for the motocross bike (LAND_CARS in the client); the first one is everybody's
  { id: "a_monster", kind: "car", name: "Geländemonster", price: 800 },
  { id: "a_team", kind: "car", name: "Teamwagen", price: 1500 },
  // Baits for the tackle shop (Angelladen, fishing.ts)
  { id: "bait_mais", kind: "bait", name: "Honig-Mais", price: 40 },
  { id: "bait_blinker", kind: "bait", name: "Silber-Blinker", price: 80 },
  { id: "bait_wobbler", kind: "bait", name: "Profi-Wobbler", price: 150 },
  { id: "bait_pilker", kind: "bait", name: "Tiefsee-Pilker", price: 280 },
  { id: "bait_gold", kind: "bait", name: "Goldener Meisterköder", price: 450 },
  // For the own home (home.ts), bought once and put up as often as one likes
  { id: "h_kaktus", kind: "home", name: "Kaktus", price: 60 },
  { id: "h_zwerg", kind: "home", name: "Gartenzwerg", price: 60 },
  { id: "h_schirm", kind: "home", name: "Sonnenschirm", price: 80 },
  { id: "h_ente", kind: "home", name: "Riesenente", price: 100 },
  { id: "h_schreibtisch", kind: "home", name: "Schreibtisch", price: 120 },
  { id: "h_lichterkette", kind: "home", name: "Lichterkette", price: 140 },
  { id: "h_feuerschale", kind: "home", name: "Feuerschale", price: 150 },
  { id: "h_boxsack", kind: "home", name: "Boxsack", price: 180 },
  { id: "h_station", kind: "home", name: "Taler-Station", price: 150 },
  { id: "h_korb", kind: "home", name: "Basketballkorb", price: 200 },
  { id: "h_grill", kind: "home", name: "Grill", price: 200 },
  { id: "h_plattenspieler", kind: "home", name: "Plattenspieler", price: 220 },
  { id: "h_haengematte", kind: "home", name: "Hängematte", price: 220 },
  { id: "h_palme", kind: "home", name: "Palme", price: 250 },
  { id: "h_fernseher", kind: "home", name: "Fernseher", price: 300 },
  { id: "h_disco", kind: "home", name: "Discokugel", price: 350 },
  { id: "h_einhorn", kind: "home", name: "Einhorn für den Pool", price: 350 },
  { id: "h_kamin", kind: "home", name: "Kamin", price: 450 },
  { id: "h_kicker", kind: "home", name: "Kicker", price: 500 },
  { id: "h_katze", kind: "home", name: "Katze", price: 500 },
  { id: "h_hund", kind: "home", name: "Hund", price: 500 },
  { id: "h_aquarium", kind: "home", name: "Aquarium", price: 600 },
  { id: "h_billard", kind: "home", name: "Billardtisch", price: 650 },
  { id: "h_automat", kind: "home", name: "Spielautomat", price: 700 },
  { id: "h_klavier", kind: "home", name: "Klavier", price: 800 },
  { id: "h_whirlpool", kind: "home", name: "Whirlpool", price: 1000 },
  { id: "h_popcorn", kind: "home", name: "Popcornmaschine", price: 180 },
  { id: "h_neon", kind: "home", name: "Neonschild", price: 200 },
  { id: "h_kinoreihe", kind: "home", name: "Kinoreihe", price: 250 },
  { id: "h_zapfsaeule", kind: "home", name: "Alte Zapfsäule", price: 300 },
  { id: "h_crossbock", kind: "home", name: "Motocross-Ständer", price: 450 },
  { id: "h_leinwand", kind: "home", name: "Kinoleinwand", price: 500 },
  // Steps of the house itself, bought one after the other and good for all own houses
  { id: "u_garage1", kind: "extend", name: "Garage: Werkstattboden", price: 300 },
  { id: "u_garage2", kind: "extend", name: "Garage: Ständer und Hebebühne", price: 700 },
  { id: "u_garage3", kind: "extend", name: "Garage: Rennstall", price: 1500 },
  { id: "u_annex1", kind: "extend", name: "Anbau", price: 800 },
  { id: "u_annex2", kind: "extend", name: "Großer Anbau", price: 1400 },
];
export const shopItem = (id: unknown): ShopItem | undefined => SHOP.find((item) => item.id === id);
/** Boards of the shop in the order of BOARD_STYLES. */
export const SHOP_BOARDS = SHOP.filter((item) => item.kind === "board");

export interface Wallet {
  coins: number;
  owned: string[];
  /** Day the two numbers below belong to. */
  day: string;
  /** Before the daily steps are taken off. */
  today: number;
  /** Day of the last present, and how many there were so far. */
  giftDay: string;
  gifts: number;
  /** The machine at home that makes money by itself. Missing = none. */
  station?: TalerStation;
  /** Last number taken from each device, so nothing counts twice after a lost answer. */
  seen: Record<string, number>;
}

/** `level` 1..5, `since` = when it was last empty (ms). Nothing runs: what lies in it follows from the time alone. */
export interface TalerStation { level: number; since: number }
/** What each level makes in an hour, and what the step to it costs. The first one is the price in the shop. */
export const STATION_LEVELS = [{ hour: 2, price: 150 }, { hour: 3, price: 300 }, { hour: 5, price: 600 }, { hour: 7, price: 1200 }, { hour: 10, price: 2000 }] as const;
/** After so many hours it is full. */
export const STATION_HOURS = 16;
const HOUR = 3_600_000;
export const stationRate = (level: number): number => STATION_LEVELS[Math.max(1, Math.min(STATION_LEVELS.length, level)) - 1]!.hour;
export const stationRoom = (level: number): number => stationRate(level) * STATION_HOURS;
export function stationCoins(station: TalerStation | undefined, now: number): number {
  return station ? Math.max(0, Math.min(stationRoom(station.level), Math.floor(((now - station.since) / HOUR) * stationRate(station.level)))) : 0;
}

export const DEV_COINS = 1000;
export type WalletOp =
  | { n: number; op: "earn"; kind: EarnKind; amount: number }
  | { n: number; op: "buy"; item: string }
  | { n: number; op: "gift" }
  /** Gone for gear or after an accident while hunting. Never more than there is. */
  | { n: number; op: "spend"; amount: number }
  /** Empty the machine, or make it better (what lies in it comes along). */
  | { n: number; op: "station"; act: "take" | "up" }
  /** From the dev menu, for trying things out. */
  | { n: number; op: "dev" }
  | { n: number; op: "give"; city: string; amount: number };

export const freshWallet = (): Wallet => ({ coins: START_COINS, owned: [], day: "", today: 0, giftDay: "", gifts: 0, seen: {} });

const whole = (value: unknown, most: number): number => (typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(most, Math.floor(value))) : 0);

export function cleanWallet(raw: unknown): Wallet {
  const from = (raw && typeof raw === "object" ? raw : {}) as Partial<Wallet>;
  if (typeof from.coins !== "number") return freshWallet();
  const seen: Record<string, number> = {};
  for (const [device, n] of Object.entries(from.seen ?? {}).slice(-24)) if (/^[a-z0-9]{4,16}$/.test(device)) seen[device] = whole(n, Number.MAX_SAFE_INTEGER);
  return {
    coins: whole(from.coins, 10_000_000),
    owned: [...new Set(Array.isArray(from.owned) ? from.owned.filter((id) => shopItem(id)) : [])],
    day: typeof from.day === "string" ? from.day.slice(0, 10) : "",
    today: whole(from.today, 1_000_000),
    giftDay: typeof from.giftDay === "string" ? from.giftDay.slice(0, 10) : "",
    gifts: whole(from.gifts, 1_000_000),
    ...(from.station && typeof from.station === "object" && typeof from.station.since === "number" ? { station: { level: Math.max(1, whole(from.station.level, STATION_LEVELS.length)), since: whole(from.station.since, 8e15) } } : {}),
    seen,
  };
}

export function cleanWalletOps(raw: unknown): WalletOp[] {
  const out: WalletOp[] = [];
  for (const entry of Array.isArray(raw) ? raw.slice(0, 200) : []) {
    const op = entry as Record<string, unknown> | null;
    const n = whole(op?.n, Number.MAX_SAFE_INTEGER);
    if (!op || n < 1) continue;
    if (op.op === "earn" && typeof op.kind === "string" && Object.hasOwn(EARN_CAP, op.kind)) out.push({ n, op: "earn", kind: op.kind as EarnKind, amount: whole(op.amount, EARN_CAP[op.kind as EarnKind]) });
    else if (op.op === "buy" && shopItem(op.item)) out.push({ n, op: "buy", item: op.item as string });
    else if (op.op === "gift") out.push({ n, op: "gift" });
    else if (op.op === "spend") out.push({ n, op: "spend", amount: whole(op.amount, 100_000) });
    else if (op.op === "station" && (op.act === "take" || op.act === "up")) out.push({ n, op: "station", act: op.act });
    else if (op.op === "dev") out.push({ n, op: "dev" });
    else if (op.op === "give" && typeof op.city === "string") out.push({ n, op: "give", city: op.city.slice(0, 40), amount: whole(op.amount, 100_000) });
  }
  return out.sort((a, b) => a.n - b.n);
}

/** Full amount for the first part of a day, less and less after it. */
export function payOut(today: number, amount: number): number {
  let paid = 0;
  let from = today;
  let left = amount;
  for (const [upTo, share] of DAY_STEPS) {
    const part = Math.min(left, Math.max(0, upTo - from));
    paid += part * share;
    from += part;
    left -= part;
  }
  return Math.round(paid);
}

const dayOf = (now: number): string => new Date(now).toISOString().slice(0, 10);

/** The present of the day: some money, now and then a lot, and every fifth one is a thing from the shop. */
export type Gift = { coins: number } | { item: string };
/** Things up to this price can be in it. */
const GIFT_ITEM_PRICE = 500;

/** Null when today's is already open. The same on the device and on the server: it hangs on the day and the wallet only. */
export function giftToday(wallet: Wallet, now: number): Gift | null {
  const day = dayOf(now);
  if (wallet.giftDay >= day) return null;
  const n = wallet.gifts + 1;
  let luck = n * 7919;
  for (const c of day) luck = (Math.imul(luck, 31) + c.charCodeAt(0)) >>> 0;
  if (n % 5 === 0) {
    const things = SHOP.filter((item) => item.kind !== "house" && item.kind !== "car" && item.kind !== "bait" && item.price <= GIFT_ITEM_PRICE && !wallet.owned.includes(item.id));
    if (things.length > 0) return { item: things[luck % things.length]!.id };
  }
  return { coins: luck % 8 === 0 ? 300 : 60 + (luck % 5) * 20 };
}

export type WalletResult = "ok" | "poor" | "owned" | "no_city" | "old";

/** One change. `give` hands the euros over and says whether the city took them. */
export function applyWallet(wallet: Wallet, op: WalletOp, device: string, now: number, give: (city: string, euros: number) => boolean): { result: WalletResult; change: number } {
  if (op.n <= (wallet.seen[device] ?? 0)) return { result: "old", change: 0 };
  // The device used last stays in the list
  delete wallet.seen[device];
  wallet.seen[device] = op.n;
  const devices = Object.keys(wallet.seen);
  if (devices.length > 24) delete wallet.seen[devices[0]!];
  if (op.op === "earn") {
    const day = dayOf(now);
    if (wallet.day !== day) {
      wallet.day = day;
      wallet.today = 0;
    }
    const paid = payOut(wallet.today, op.amount);
    wallet.today += op.amount;
    wallet.coins += paid;
    return { result: "ok", change: paid };
  }
  if (op.op === "spend") {
    const gone = Math.max(0, Math.min(wallet.coins, op.amount));
    wallet.coins -= gone;
    return { result: "ok", change: -gone };
  }
  if (op.op === "dev") {
    wallet.coins += DEV_COINS;
    return { result: "ok", change: DEV_COINS };
  }
  if (op.op === "gift") {
    const gift = giftToday(wallet, now);
    if (!gift) return { result: "owned", change: 0 };
    wallet.giftDay = dayOf(now);
    wallet.gifts += 1;
    if ("item" in gift) {
      wallet.owned.push(gift.item);
      return { result: "ok", change: 0 };
    }
    wallet.coins += gift.coins;
    return { result: "ok", change: gift.coins };
  }
  if (op.op === "station") {
    if (!wallet.owned.includes("h_station")) return { result: "poor", change: 0 };
    // Came as a present: it starts now
    const station = wallet.station ??= { level: 1, since: now };
    // A clock that ran ahead must not stop it for good
    station.since = Math.min(station.since, now);
    const got = stationCoins(station, now);
    const next = STATION_LEVELS[station.level];
    if (op.act === "up") {
      if (!next) return { result: "owned", change: 0 };
      if (wallet.coins + got < next.price) return { result: "poor", change: 0 };
      wallet.coins += got - next.price;
      wallet.station = { level: station.level + 1, since: now };
      return { result: "ok", change: got - next.price };
    }
    if (got < 1) return { result: "owned", change: 0 };
    // What is not a whole coin yet stays in it
    station.since = got >= stationRoom(station.level) ? now : station.since + (got / stationRate(station.level)) * HOUR;
    wallet.coins += got;
    return { result: "ok", change: got };
  }
  if (op.op === "buy") {
    const item = shopItem(op.item)!;
    if (wallet.owned.includes(item.id)) return { result: "owned", change: 0 };
    if (wallet.coins < item.price) return { result: "poor", change: 0 };
    wallet.coins -= item.price;
    wallet.owned.push(item.id);
    if (item.id === "h_station") wallet.station = { level: 1, since: now };
    return { result: "ok", change: -item.price };
  }
  if (op.amount < 1 || wallet.coins < op.amount) return { result: "poor", change: 0 };
  if (!give(op.city, op.amount * CITY_RATE)) return { result: "no_city", change: 0 };
  wallet.coins -= op.amount;
  return { result: "ok", change: -op.amount };
}
