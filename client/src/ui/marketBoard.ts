/** The market: swaps of the day in the village, and offers between the islands of the players. */
import {
  barterDay, dealsOf, goodInfo, GOODS, goodsText, OFFERS_MAX, townDeal, type Deal, type Good, type Goods, type MarketMove, type MarketOffer,
} from "../../../shared/src/index.ts";

export interface MarketHost {
  seed(): number;
  /** Why this swap is not possible, null = go ahead. */
  problem(day: number, deal: number): string | null;
  /** Taler that came with it, or null when it did not work. */
  swap(day: number, deal: number): number | null;
  /** Trading over there: the goods come home with the boat. */
  away?(): boolean;
  stock(good: Good): number;
  /** The own city on the server, null = nobody else can trade with it. */
  code(): string | null;
  offers(): Promise<MarketOffer[]>;
  move(move: MarketMove): Promise<{ ok: boolean; why?: string }>;
  sound(cue: "click" | "cash" | "no"): void;
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
};
const button = (cls: string, text: string, act: () => void): HTMLButtonElement => {
  const el = make("button", cls, text);
  el.type = "button";
  el.addEventListener("click", act);
  return el;
};
const dealText = ({ get }: Deal): string => (get.good === "taler" ? `${get.n} Taler` : goodsText(get as Goods));

export class MarketBoard {
  private readonly root = make("div", "vy-map mk-board");
  private readonly say = make("p", "mk-say");
  private village = false;
  /** The town that trades here, null = the own village. */
  private town: { seed: number; name: string } | null = null;
  private word = "";
  private offers: MarketOffer[] | null = null;
  private failed = false;
  private waiting = false;
  private readonly draft: { give: Goods; want: Goods } = { give: { good: "fish", n: 1 }, want: { good: "wood", n: 20 } };

  constructor(private readonly host: MarketHost) {
    this.root.hidden = true;
    this.root.addEventListener("click", (event) => { if (event.target === this.root) this.close(); });
    this.say.setAttribute("role", "status");
    document.body.append(this.root);
    window.addEventListener("keydown", (event) => {
      if (!this.open) return;
      // Nobody walks off while trading
      event.stopImmediatePropagation();
      if (event.key === "Escape") this.close();
    }, true);
  }

  get open(): boolean { return !this.root.hidden; }

  show(village: boolean, word = "", town: { seed: number; name: string } | null = null): void {
    this.village = village;
    this.town = town;
    this.word = word;
    this.say.textContent = "";
    this.root.hidden = false;
    this.paint();
    void this.load();
  }
  close(): void { this.root.hidden = true; }

  private async load(): Promise<void> {
    try {
      this.offers = await this.host.offers();
      this.failed = false;
    } catch {
      this.failed = true;
    }
    if (this.open) this.paint();
  }

  private tell(text: string, good: boolean): void {
    this.say.textContent = text;
    this.say.dataset.good = String(good);
  }

  private async play(move: MarketMove, done: string): Promise<void> {
    if (this.waiting) return;
    this.waiting = true;
    this.paint();
    const { ok, why } = await this.host.move(move);
    this.waiting = false;
    this.tell(ok ? done : why ?? "Das hat nicht geklappt.", ok);
    this.host.sound(ok ? "cash" : "no");
    await this.load();
  }

  private row(left: string, right: string, note: string, act: HTMLButtonElement | null): HTMLElement {
    const row = make("div", "mk-row");
    const text = make("div");
    const swap = make("b");
    swap.append(left, make("i", "", "gegen"), right);
    text.append(swap);
    if (note) text.append(make("small", "", note));
    row.append(text);
    if (act) row.append(act);
    return row;
  }

  private paint(): void {
    const sheet = make("section", "vy-sheet mk-sheet");
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-label", "Markt");
    const head = make("header");
    const close = button("vy-x", "×", () => this.close());
    close.setAttribute("aria-label", "Schließen");
    head.append(make("h2", "", this.town ? `Handel mit ${this.town.name}` : this.village ? "Dorfmarkt" : "Markt der Inseln"), close);
    const stock = make("p", "mk-stock");
    for (const { id, name } of GOODS) {
      const chip = make("span", "", `${name} `);
      const n = this.host.stock(id);
      chip.append(make("b", "", id === "money" ? `${n.toLocaleString("de-DE")} €` : String(n)));
      stock.append(chip);
    }
    sheet.append(head, stock, this.say);
    if (this.village) sheet.append(this.deals());
    const code = this.host.code();
    if (this.town) { /* only what this town offers */ } else if (code) sheet.append(this.islands(code));
    else if (!this.village) sheet.append(make("p", "", "Handeln geht nur mit einer Stadt, die du mit anderen teilst."));
    const at = this.root.firstElementChild?.scrollTop ?? 0;
    this.root.replaceChildren(sheet);
    sheet.scrollTop = at;
  }

  private deals(): HTMLElement {
    const part = make("div", "mk-part");
    if (this.word) part.append(make("p", "mk-word", `„${this.word}“`));
    const day = barterDay(Date.now());
    const town = this.town?.seed ?? 0;
    dealsOf(town || this.host.seed(), day).forEach((deal, k) => {
      const i = townDeal(town, k);
      const why = this.host.problem(day, i);
      const act = button("mk-go", why === "Heute schon getauscht" ? "Erledigt" : "Tauschen", () => {
        const got = this.host.swap(day, i);
        this.host.sound(got === null ? "no" : "cash");
        this.tell(got === null ? "Das hat nicht geklappt." : this.host.away?.() ? "Getauscht! Abgeladen wird, sobald du wieder zuhause bist." : `Getauscht! ${got > 0 ? `+${got} Taler` : deal.get.good === "taler" ? "Mehr Taler gibt es heute nicht." : `${dealText(deal)} ist in deiner Stadt.`}`, got !== null);
        this.paint();
      });
      act.disabled = why !== null;
      part.append(this.row(goodsText(deal.give), dealText(deal), why && why !== "Heute schon getauscht" ? `${why}.` : "", act));
    });
    part.append(make("small", "", "Jeden Tag gibt es vier neue Angebote."));
    return part;
  }

  private islands(code: string): HTMLElement {
    const part = make("div", "mk-part");
    if (this.village) part.append(make("h3", "", "Markt der Inseln"));
    const all = this.offers;
    if (!all) {
      part.append(make("p", "", this.failed ? "Der Markt ist gerade nicht erreichbar." : "Der Markt wird geladen …"));
      return part;
    }
    const mine = all.filter((offer) => offer.code === code);
    for (const offer of mine) {
      const act = offer.sold
        ? button("mk-go", "Abholen", () => void this.play({ op: "fetch", id: offer.id }, `${goodsText(offer.want)} ist in deiner Stadt.`))
        : button("mk-back", "Zurücknehmen", () => void this.play({ op: "back", id: offer.id }, "Angebot zurückgenommen."));
      act.disabled = this.waiting;
      part.append(this.row(goodsText(offer.give), goodsText(offer.want), offer.sold ? `${offer.sold} hat angenommen!` : "Dein Angebot wartet.", act));
    }
    const others = all.filter((offer) => offer.code !== code && !offer.sold).sort((a, b) => b.at - a.at);
    for (const offer of others) {
      const miss = this.host.stock(offer.want.good) < offer.want.n;
      const act = button("mk-go", "Annehmen", () => void this.play({ op: "take", id: offer.id }, `${goodsText(offer.give)} ist in deiner Stadt.`));
      act.disabled = miss || this.waiting;
      // Seen from here: what one gives comes first
      part.append(this.row(goodsText(offer.want), goodsText(offer.give), `${offer.town}${miss ? ` · Dir fehlt noch ${goodInfo(offer.want.good)!.name}` : ""}`, act));
    }
    if (!others.length) part.append(make("p", "", "Gerade bietet keine andere Insel etwas an."));
    if (mine.length < OFFERS_MAX) part.append(this.form());
    return part;
  }

  private form(): HTMLElement {
    const box = make("div", "mk-form");
    const side = (name: "give" | "want", title: string): HTMLElement => {
      const goods = this.draft[name];
      const info = goodInfo(goods.good)!;
      const line = make("div", "mk-side");
      const pick = make("select");
      pick.setAttribute("aria-label", title);
      for (const good of GOODS) pick.append(new Option(good.name, good.id, false, good.id === goods.good));
      pick.addEventListener("change", () => {
        const next = goodInfo(pick.value)!;
        const other = this.draft[name === "give" ? "want" : "give"];
        // Never the same on both sides
        if (other.good === next.id) Object.assign(other, goods);
        this.draft[name] = { good: next.id, n: next.step * (next.step === 1 ? 1 : 4) };
        this.paint();
      });
      const step = (way: number): void => {
        goods.n = Math.max(info.step, Math.min(info.max, goods.n + way * info.step));
        this.host.sound("click");
        this.paint();
      };
      const less = button("mk-step", "−", () => step(-1));
      const more = button("mk-step", "+", () => step(1));
      less.setAttribute("aria-label", "Weniger");
      more.setAttribute("aria-label", "Mehr");
      less.disabled = goods.n <= info.step;
      more.disabled = goods.n >= info.max;
      line.append(make("span", "", title), pick, less, make("output", "", goods.n.toLocaleString("de-DE")), more);
      return line;
    };
    const { give, want } = this.draft;
    const miss = this.host.stock(give.good) < give.n;
    const go = button("mk-go", miss ? `Zu wenig ${goodInfo(give.good)!.name}` : "Anbieten", () => void this.play({ op: "offer", give: { ...give }, want: { ...want } }, "Dein Angebot hängt auf allen Inseln aus."));
    go.disabled = miss || this.waiting;
    box.append(make("h3", "", "Selbst etwas anbieten"), side("give", "Ich gebe"), side("want", "Ich möchte"), go);
    return box;
  }
}
