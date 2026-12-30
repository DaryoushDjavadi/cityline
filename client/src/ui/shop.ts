/** Shop for the player's own money: board designs, things to wear, and gifts to the city. */
import "./shop.css";
import "../walk/trickList.css";
import { CITY_RATE, SHOP, SHOP_BOARDS, type ShopItem } from "../../../shared/src/index.ts";
import { wallet } from "../game/wallet.ts";
import { drawAvatarThumb } from "../render/avatarBuilder.ts";
import { playSfx } from "../audio/sfx.ts";
import { RANK_STYLES, styleCanvas } from "../walk/boardStyles.ts";
import { CIVIL_CARS } from "../render/landCraft.ts";
import { pickCar, pickedCar } from "../walk/landRide.ts";
import { wornEverywhere, wearEverywhere } from "../walk/sportGoals.ts";
import type { AvatarAccessory, AvatarConfig } from "./avatarConfig.ts";

export interface ShopHooks {
  avatar: () => AvatarConfig | null;
  wear: (accessory: AvatarAccessory) => void;
  /** Name and code of the city being played with others, or null in the menu. */
  city: () => { code: string; name: string } | null;
  say: (text: string) => void;
}

const carOf = (item: string): number => CIVIL_CARS.findIndex((car) => car.item === item);
type Tab = "board" | "wear" | "car" | "city";
const TABS: readonly [Tab, string][] = [["board", "Designs"], ["wear", "Klamotten"], ["car", "Autos"], ["city", "Spenden"]];
const GIFTS = [50, 200, 1000] as const;
const number = (n: number): string => n.toLocaleString("de-DE");
export const coins = (n: number, sign = ""): string => `<span class="coins">${sign}${number(n)}</span>`;
/** How a figure is seen best with something on. */
export const wearView = (id: string): { y: number; d: number; yaw: number } => (id === "guitar" || id === "wings" || id === "cape" || id === "backpack" ? { y: 1, d: id === "wings" ? 2.2 : 1.8, yaw: 2.6 } : { y: 1.44, d: 1.6, yaw: 0.4 });

export class Shop {
  private readonly root = document.createElement("div");
  private tab: Tab = "board";
  /** Tapped once; the next tap buys. */
  private sure = "";
  private cameFrom: Element | null = null;
  private giving = false;

  constructor(private readonly hooks: ShopHooks) {
    this.root.id = "shop";
    this.root.hidden = true;
    this.root.innerHTML = `<section class="sh" role="dialog" aria-modal="true" aria-labelledby="sh-title" tabindex="-1">
      <header class="sh-head"><h2 id="sh-title">Laden</h2><span class="sh-coins"></span><button type="button" class="sh-close" data-act="close" aria-label="Schließen">×</button></header>
      <div class="sh-tabs" role="tablist">${TABS.map(([id, label]) => `<button type="button" role="tab" data-tab="${id}">${label}</button>`).join("")}</div>
      <div class="sh-body" role="tabpanel"></div></section>`;
    document.body.append(this.root);
    this.root.addEventListener("click", (event) => {
      if (event.target === this.root) this.close();
      else this.click((event.target as HTMLElement).closest("button"));
    });
    this.root.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Escape") this.close();
    });
    wallet.watch(() => {
      if (!this.root.hidden) this.paint();
    });
  }

  get isOpen(): boolean { return !this.root.hidden; }

  open(tab: Tab = this.tab): void {
    this.cameFrom = document.activeElement;
    if (document.pointerLockElement) document.exitPointerLock();
    this.tab = tab;
    this.sure = "";
    this.root.hidden = false;
    this.fill();
    this.root.querySelector<HTMLElement>(".sh")!.focus({ preventScroll: true });
    void wallet.flush();
  }

  close(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.root.querySelector(".sh-body")!.replaceChildren();
    if (this.cameFrom instanceof HTMLElement) this.cameFrom.focus({ preventScroll: true });
  }

  private fill(): void {
    const body = this.root.querySelector<HTMLElement>(".sh-body")!;
    const items = SHOP.filter((item) => item.kind === this.tab);
    const city = this.hooks.city();
    body.innerHTML = this.tab === "city"
      ? city
        ? `<p>Dein Geld für ${escape(city.name)}. Alle dort sehen die Spende.</p><div class="sh-give">${GIFTS.map((n) => `<button type="button" data-gift="${n}">${coins(n)}<small>${number(n * CITY_RATE)} € für die Stadt</small></button>`).join("")}</div>`
        : "<p>Spenden geht, sobald du in einer Stadt bist.</p>"
      : `<p>${this.tab === "board" ? "Passt auf Skateboard, Snowboard, Surfbrett und Wakeboard. Pitbike und Jetski bekommen die Farbe." : this.tab === "car" ? "Pickups mit Motocross auf der Ladefläche. Den Oldtimer hast du schon." : "Zum Anziehen auf Kopf oder Rücken."} Geld gibt es für Tricks, Ziele und Tierfotos.</p><div class="sh-grid">${items.map((item) => `<div class="sh-item"><canvas width="300" height="300" aria-hidden="true"></canvas><b>${item.name}</b><button type="button" data-item="${item.id}"></button></div>`).join("")}</div>`;
    body.scrollTop = 0;
    this.paint();
    if (this.tab !== "city") this.pictures(items, body);
  }

  private pictures(items: readonly ShopItem[], body: HTMLElement): void {
    const list = [...body.querySelectorAll("canvas")];
    let i = 0;
    const next = (): void => {
      const canvas = list[i];
      const item = items[i];
      i += 1;
      if (!canvas?.isConnected || !item) return;
      paintShopItem(canvas, item, this.hooks.avatar());
      window.setTimeout(next, 10);
    };
    next();
  }

  private paint(): void {
    this.root.querySelector(".sh-coins")!.innerHTML = coins(wallet.coins);
    for (const tab of this.root.querySelectorAll<HTMLElement>("[data-tab]")) tab.setAttribute("aria-selected", String(tab.dataset.tab === this.tab));
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-item]")) {
      const item = SHOP.find((entry) => entry.id === button.dataset.item)!;
      const mine = wallet.owns(item.id);
      const on = mine && (item.kind === "car" ? pickedCar() === carOf(item.id) : item.kind === "board" ? wornEverywhere(this.boardIndex(item)) : this.hooks.avatar()?.accessory === item.id.slice(2));
      const missing = item.price - wallet.coins;
      button.dataset.state = on ? "on" : mine ? "mine" : missing > 0 ? "poor" : this.sure === item.id ? "sure" : "buy";
      button.disabled = on;
      button.innerHTML = on ? (item.kind === "board" ? "Ist drauf" : item.kind === "car" ? "Dein Auto" : "Hast du an") : mine ? (item.kind === "board" ? "Drauf damit" : item.kind === "car" ? "Auswählen" : "Anziehen") : this.sure === item.id && missing <= 0 ? "Wirklich kaufen?" : missing > 0 ? `${coins(item.price)}` : coins(item.price);
      if (missing > 0 && !mine) button.setAttribute("aria-label", `${item.name}, ${item.price} Taler, dir fehlen ${missing}`);
      else button.removeAttribute("aria-label");
    }
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-gift]")) button.disabled = this.giving || wallet.coins < Number(button.dataset.gift);
  }

  private boardIndex(item: ShopItem): number { return RANK_STYLES + SHOP_BOARDS.indexOf(item); }

  private click(button: HTMLButtonElement | null): void {
    if (!button) return;
    const { act, tab, item: id, gift } = button.dataset;
    if (act === "close") this.close();
    else if (tab) {
      this.tab = tab as Tab;
      this.sure = "";
      this.fill();
    } else if (gift) void this.give(Number(gift));
    else if (id) {
      const item = SHOP.find((entry) => entry.id === id)!;
      if (!wallet.owns(id)) {
        if (wallet.coins < item.price) {
          playSfx("reject");
          this.hooks.say(`Dafür fehlen dir noch ${number(item.price - wallet.coins)} Taler.`);
          return;
        }
        if (this.sure !== id) {
          this.sure = id;
          this.paint();
          return;
        }
        this.sure = "";
        if (wallet.buy(id) !== "ok") return;
        playSfx("cash");
      }
      if (item.kind === "board") wearEverywhere(this.boardIndex(item));
      else if (item.kind === "car") pickCar(carOf(id));
      else this.hooks.wear(item.id.slice(2) as AvatarAccessory);
      this.paint();
    }
  }

  private async give(amount: number): Promise<void> {
    const city = this.hooks.city();
    if (!city || this.giving) return;
    this.giving = true;
    this.paint();
    const done = await wallet.give(city.code, amount);
    this.giving = false;
    this.paint();
    playSfx(done ? "cash" : "reject");
    this.hooks.say(done ? `${number(amount * CITY_RATE)} € gespendet. Danke!` : "Die Spende kam gerade nicht an. Dein Geld ist noch da.");
  }
}

const escape = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** A design on a board, or the figure with the thing on. */
export function paintShopItem(canvas: HTMLCanvasElement, item: ShopItem, me: AvatarConfig | null): void {
  if (item.kind === "board") paintBoard(canvas, RANK_STYLES + SHOP_BOARDS.indexOf(item));
  else if (item.kind === "car") {
    const image = new Image();
    image.onload = () => canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.src = `/cars/${item.id.slice(2)}.webp`;
  } else if (me) {
    const id = item.id.slice(2) as AvatarAccessory;
    drawAvatarThumb(canvas, { ...me, accessory: id, build: "normal", height: "medium", backdrop: 0 }, wearView(id));
  }
}

/** The board lies across the tile. */
function paintBoard(canvas: HTMLCanvasElement, index: number): void {
  const g = canvas.getContext("2d");
  const art = styleCanvas(index);
  if (!g || !art) return;
  const { width: w, height: h } = canvas;
  g.translate(w / 2, h / 2);
  g.rotate(0.62);
  const [bw, bh] = [w * 0.27, h * 0.98];
  const shape = (dx: number, dy: number): void => {
    g.beginPath();
    g.roundRect(-bw / 2 + dx, -bh / 2 + dy, bw, bh, bw / 2);
  };
  g.fillStyle = "rgba(91, 76, 88, 0.28)";
  shape(9, 5);
  g.fill();
  g.save();
  shape(0, 0);
  g.clip();
  g.drawImage(art, -bw / 2, -bh / 2, bw, bh);
  g.restore();
}

/** Small note after a ride: what came in and what is there now. Several amounts become one. */
export function mountCoinNote(open: () => void): void {
  const chip = document.querySelector<HTMLElement>("#mark-coins")!;
  const show = (): void => {
    chip.innerHTML = coins(wallet.coins);
    chip.setAttribute("aria-label", `Deine Taler: ${number(wallet.coins)}. Laden öffnen`);
  };
  chip.addEventListener("click", open);
  wallet.watch(show);
  show();
  const note = document.createElement("button");
  note.id = "coin-note";
  note.type = "button";
  note.hidden = true;
  note.dataset.quiet = "";
  note.setAttribute("aria-label", "Laden öffnen");
  document.body.append(note);
  let sum = 0;
  let timer = 0;
  note.addEventListener("click", () => {
    note.hidden = true;
    open();
  });
  wallet.onEarn = (amount) => {
    sum += amount;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      note.innerHTML = `${coins(sum, "+")}<span>${number(wallet.coins)} zusammen</span>`;
      note.hidden = false;
      // Not over the line that says what the money is for
      note.style.bottom = "";
      const mine = note.getBoundingClientRect();
      for (const box of document.querySelectorAll<HTMLElement>("#status, #home-hud[data-edit=true] .hm-shop")) {
        const line = box.getBoundingClientRect();
        if (line.height > 0 && mine.top < line.bottom && mine.bottom > line.top) note.style.bottom = `${Math.round(window.innerHeight - line.top + 10)}px`;
      }
      sum = 0;
      timer = window.setTimeout(() => { note.hidden = true; }, 3200);
    }, 900);
  };
}
