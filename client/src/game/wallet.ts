/** The player's own money on this device: shown at once, checked by the server a moment later. Rules: shared/src/wallet.ts */
import { giftToday, applyWallet, CITY_RATE, cleanWallet, cleanWalletOps, freshWallet, shopItem, type EarnKind, type Gift, type KeyValueStore, type TalerStation, type Wallet, type WalletOp, type WalletResult } from "../../../shared/src/index.ts";

interface Kept { wallet: Wallet; waiting: WalletOp[]; device: string; n: number }
type Body<T> = T extends unknown ? Omit<T, "n"> : never;

export interface WalletHooks {
  /** Asks the server; null without a connection. */
  send: (profileId: string, body: { device: string; ops: WalletOp[] }) => Promise<unknown>;
}

const newDevice = (): string => Math.random().toString(36).slice(2, 12).padEnd(6, "0");

export class PlayerWallet {
  private profile: string | null = null;
  private kept: Kept = { wallet: freshWallet(), waiting: [], device: newDevice(), n: 0 };
  private hooks: WalletHooks | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private busy = false;
  /** The server has answered once (or cannot be reached): only now is it certain what is still to come. */
  settled = false;
  private readonly listeners = new Set<() => void>();
  /** Earned just now, for the small coin note. */
  onEarn: ((amount: number) => void) | null = null;

  constructor(private readonly storage: () => KeyValueStore = () => localStorage) {}

  get coins(): number { return this.kept.wallet.coins; }
  owns(id: string): boolean { return this.kept.wallet.owned.includes(id); }

  use(profileId: string | null, hooks: WalletHooks): void {
    this.hooks = hooks;
    if (this.profile === profileId) return;
    this.profile = profileId;
    this.settled = false;
    let old: Partial<Kept> | null = null;
    try {
      old = profileId ? JSON.parse(this.storage().getItem(this.key) ?? "null") as Partial<Kept> | null : null;
    } catch {
      // unreadable: the server still knows
    }
    this.kept = {
      wallet: cleanWallet(old?.wallet), waiting: cleanWalletOps(old?.waiting), n: Math.max(0, Number(old?.n) || 0),
      device: typeof old?.device === "string" && /^[a-z0-9]{4,16}$/.test(old.device) ? old.device : newDevice(),
    };
    this.tell();
    if (profileId) this.soon(500);
  }

  watch(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private meal = { until: 0, more: 0 };
  /** Married to somebody who is here as well. */
  pair = 0;
  /** After a good meal: for some minutes a bit more of everything. */
  treat(minutes: number, more: number): void { this.meal = { until: Date.now() + minutes * 60_000, more }; }

  /** Returns what really came in (less late in the day). */
  earn(kind: EarnKind, amount: number): number {
    const got = Math.round(amount * ((Date.now() < this.meal.until ? 1 + this.meal.more : 1) + this.pair));
    if (!this.profile || got < 1) return 0;
    const { change } = this.run({ op: "earn", kind, amount: got });
    if (change > 0) this.onEarn?.(change);
    this.soon(5000);
    return change;
  }

  /** Local Taler spend (e.g. in-memory hunting shop); returns true if player had enough Taler. */
  spendLocal(amount: number): boolean {
    const want = Math.max(0, Math.round(amount));
    if (want < 1) return true;
    if (this.kept.wallet.coins < want) return false;
    this.kept.wallet.coins -= want;
    this.save();
    this.tell();
    return true;
  }

  /** Local Taler penalty (e.g. caught by bear/wolves while hunting); no server/save change. */
  penalizeLocal(amount: number): number {
    const want = Math.max(0, Math.round(amount));
    if (want < 1) return 0;
    const lost = Math.min(this.kept.wallet.coins, want);
    if (lost > 0) {
      this.kept.wallet.coins -= lost;
      this.save();
      this.tell();
    }
    return lost;
  }

  buy(id: string): WalletResult {
    if (!this.profile || !shopItem(id)) return "poor";
    const { result } = this.run({ op: "buy", item: id });
    if (result === "ok") this.soon(300);
    return result;
  }

  dev(amount: number): boolean {
    if (!this.profile || this.run({ op: "dev" }).result !== "ok") return false;
    this.onEarn?.(amount);
    this.soon(300);
    return true;
  }

  get station(): TalerStation | undefined { return this.kept.wallet.station; }
  /** Empties the machine at home or makes it better; returns what came in (or went out). */
  useStation(act: "take" | "up"): { result: WalletResult; change: number } {
    if (!this.profile) return { result: "poor", change: 0 };
    const done = this.run({ op: "station", act });
    if (done.change > 0) this.onEarn?.(done.change);
    if (done.result === "ok") this.soon(300);
    return done;
  }

  get hasGift(): boolean { return this.profile !== null && giftToday(this.kept.wallet, Date.now()) !== null; }

  /** The present of the day, once. */
  takeGift(): Gift | null {
    const gift = this.profile ? giftToday(this.kept.wallet, Date.now()) : null;
    if (!gift || this.run({ op: "gift" }).result !== "ok") return null;
    this.soon(300);
    return gift;
  }

  /** Needs the server right away: the money goes into a city that others may be playing. */
  async give(city: string, amount: number): Promise<boolean> {
    if (!this.profile || amount < 1 || amount > this.coins) return false;
    while (this.busy) await new Promise((done) => setTimeout(done, 60));
    const op: WalletOp = { n: ++this.kept.n, op: "give", city, amount };
    const before = this.coins;
    const answer = await this.flush(op);
    return answer && this.coins <= before - amount;
  }

  static euros(amount: number): number { return amount * CITY_RATE; }

  /** Sends what is waiting. */
  async flush(extra?: WalletOp): Promise<boolean> {
    clearTimeout(this.timer);
    const profile = this.profile;
    if (!profile || !this.hooks || this.busy) return false;
    this.busy = true;
    const ops = [...this.kept.waiting, ...(extra ? [extra] : [])];
    let reply = null as { ok?: boolean; wallet?: unknown } | null;
    try {
      reply = (await this.hooks.send(profile, { device: this.kept.device, ops })) as typeof reply;
    } catch {
      // no connection: it stays in the queue
    }
    this.busy = false;
    if (profile !== this.profile) return false;
    this.settled = true;
    if (!reply?.ok) {
      if (this.kept.waiting.length > 0) this.soon(30_000);
      return false;
    }
    const last = ops.at(-1)?.n ?? 0;
    this.kept.wallet = cleanWallet(reply.wallet);
    // A second tab of this browser may have counted on
    this.kept.n = Math.max(this.kept.n, this.kept.wallet.seen[this.kept.device] ?? 0);
    this.kept.waiting = this.kept.waiting.filter((op) => op.n > last);
    for (const op of this.kept.waiting) applyWallet(this.kept.wallet, op, this.kept.device, Date.now(), () => false);
    this.save();
    this.tell();
    return true;
  }

  private run(body: Body<Exclude<WalletOp, { op: "give" }>>): { result: WalletResult; change: number } {
    const op = { ...body, n: this.kept.n + 1 } as WalletOp;
    const done = applyWallet(this.kept.wallet, op, this.kept.device, Date.now(), () => false);
    this.kept.n += 1;
    if (done.result === "ok") {
      this.kept.waiting.push(op);
      // Weeks without a connection: the oldest rides are forgotten first, never a purchase
      if (this.kept.waiting.length > 180) this.kept.waiting.splice(this.kept.waiting.findIndex((old) => old.op === "earn"), 1);
      this.save();
      this.tell();
    }
    return done;
  }

  private soon(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  private get key(): string { return `cityline-geld:${this.profile}`; }

  private save(): void {
    if (!this.profile) return;
    try {
      this.storage().setItem(this.key, JSON.stringify(this.kept));
    } catch {
      // storage full: the server has it after the next round
    }
  }

  private tell(): void { for (const listener of this.listeners) listener(); }
}

export const wallet = new PlayerWallet();
