/** "Willkommen zurück": what changed while one was away, what comes next, and the present of the day. */
import "./welcome.css";
import { playSfx } from "../audio/sfx.ts";
import type { Gift } from "../../../shared/src/index.ts";
import type { Change } from "./comeBack.ts";
import { escapeText, Sheet } from "./sheet.ts";

export interface WelcomeView {
  title: string;
  /** "Seit gestern um 19:40 Uhr", or empty on a first visit. */
  since: string;
  changes: readonly Change[];
  /** Friends who were here meanwhile. */
  friends: readonly string[];
  next: { title: string; text: string; open: () => void } | null;
  /** `gone`: asked for, but today's is already open. */
  gift: boolean | "gone";
}

export interface WelcomeHooks {
  /** Takes the present; null when there is none any more. */
  take: () => { gift: Gift; name: string; use: string; picture: ((box: HTMLElement) => void) | null } | null;
  closed: (giftLeft: boolean) => void;
}

const BOX = `<svg viewBox="0 0 160 150" aria-hidden="true"><g class="wb-box"><path d="M26 66h108v68a8 8 0 0 1-8 8H34a8 8 0 0 1-8-8z" fill="#d9482c"/><path d="M26 66h108v14H26z" fill="#b53a22"/><path d="M69 66h22v76H69z" fill="#f5b83a"/><path d="M69 66h22v14H69z" fill="#cf9524"/></g><g class="wb-lid"><path d="M80 34C66 6 36 6 38 22c1 11 22 14 42 12Z" fill="none" stroke="#f5b83a" stroke-width="9" stroke-linejoin="round"/><path d="M80 34c14-28 44-28 42-12-1 11-22 14-42 12Z" fill="none" stroke="#f5b83a" stroke-width="9" stroke-linejoin="round"/><rect x="16" y="36" width="128" height="32" rx="7" fill="#e8652d"/><rect x="67" y="36" width="26" height="32" fill="#f5b83a"/></g></svg>`;
const PAPER = ["#d9482c", "#f5b83a", "#2f9c9c", "#e8652d", "#5b4c58"];

/** The box trembles before the lid flies off. */
const SHAKE_MS = 950;

export class Welcome extends Sheet {
  private view: WelcomeView | null = null;
  private giftLeft = false;

  constructor(private readonly hooks: WelcomeHooks) {
    super("Willkommen zurück");
    this.root.classList.add("welcome");
  }

  show(view: WelcomeView): void {
    this.view = view;
    this.giftLeft = view.gift === true;
    const rows = view.changes.map((one) => `<div data-tone="${one.tone}"><dt>${escapeText(one.label)}</dt><dd>${escapeText(one.value)}</dd></div>`).join("");
    const who = view.friends.length > 0 ? `<p>${escapeText(view.friends.join(" und "))} ${view.friends.length > 1 ? "waren" : "war"} inzwischen auch hier.</p>` : "";
    const news = rows || who ? `<div class="wb-since"><h3>${escapeText(view.since)}</h3>${rows ? `<dl>${rows}</dl>` : ""}${who}</div>` : "";
    const next = view.next ? `<button type="button" class="wb-next" data-act="next"><span><b>${escapeText(view.next.title)}</b><span>${escapeText(view.next.text)}</span></span><i aria-hidden="true">›</i></button>` : "";
    this.fill(view.title, false, `${view.gift ? `<div class="wb-gift"><button type="button" class="wb-open" data-act="gift" aria-label="Tagesgeschenk auspacken">${BOX}<span class="wb-go">Auspacken</span></button></div>` : ""}<div class="wb-side">${news}${next}<button type="button" class="${this.giftLeft ? "rc-second" : "rc-main"} wb-leave" data-act="close">${this.giftLeft ? "Später auspacken" : "Los geht’s"}</button></div>`);
    this.root.classList.toggle("solo", !news && !next);
    if (view.gift === "gone") this.none();
    this.reveal();
  }

  /** Nothing left to open: now the way on is the main button. */
  private done(): void {
    const leave = this.root.querySelector<HTMLButtonElement>(".wb-leave")!;
    leave.className = "rc-main wb-leave";
    leave.textContent = "Los geht’s";
  }

  private none(): void {
    this.done();
    const button = this.root.querySelector<HTMLButtonElement>(".wb-open")!;
    button.disabled = true;
    const note = button.querySelector("span")!;
    note.className = "";
    note.textContent = "Heute schon ausgepackt. Morgen gibt es das nächste.";
  }

  override close(): void {
    if (!this.open) return;
    super.close();
    this.hooks.closed(this.giftLeft);
  }

  protected act(name: string): void {
    if (name === "next") {
      const go = this.view?.next?.open;
      this.close();
      go?.();
    } else if (name === "gift") this.unpack();
  }

  private unpack(): void {
    const stage = this.root.querySelector<HTMLElement>(".wb-gift");
    if (!stage || !this.giftLeft) return;
    this.giftLeft = false;
    const got = this.hooks.take();
    const button = stage.querySelector<HTMLButtonElement>(".wb-open")!;
    if (!got) {
      this.none();
      return;
    }
    button.classList.add("shake");
    button.disabled = true;
    playSfx("click");
    window.setTimeout(() => {
      if (!stage.isConnected) return;
      button.classList.replace("shake", "off");
      if (this.open) playSfx("whoosh");
    }, SHAKE_MS);
    window.setTimeout(() => {
      if (!stage.isConnected) return;
      if (this.open) playSfx("achievement");
      this.done();
      const prize = document.createElement("div");
      prize.className = "wb-prize";
      prize.setAttribute("role", "status");
      prize.innerHTML = `${got.picture ? '<div class="wb-pic"></div>' : '<i class="wb-coin"></i>'}<strong>${escapeText(got.name)}</strong><span>${escapeText(got.use)}</span>`;
      const rays = document.createElement("i");
      rays.className = "wb-rays";
      stage.append(rays, prize, ...confetti());
      if ("coins" in got.gift) countUp(prize.querySelector("strong")!, got.gift.coins);
      got.picture?.(prize.querySelector<HTMLElement>(".wb-pic")!);
    }, SHAKE_MS + 420);
  }
}

function countUp(line: HTMLElement, coins: number): void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const from = performance.now();
  const step = (now: number): void => {
    const t = Math.min(1, Math.max(0, (now - from) / 900));
    line.textContent = `${Math.round(coins * (1 - (1 - t) ** 3))} Taler`;
    if (t < 1 && line.isConnected) requestAnimationFrame(step);
  };
  step(from);
}

function confetti(): HTMLElement[] {
  return Array.from({ length: 22 }, (_, i) => {
    const bit = document.createElement("i");
    bit.className = "wb-bit";
    const turn = (i / 22) * Math.PI * 2;
    const far = 70 + Math.random() * 90;
    bit.style.cssText = `--x:${(Math.cos(turn) * far).toFixed(0)}px;--y:${(Math.sin(turn) * far * 0.8 - 50).toFixed(0)}px;--r:${Math.round(Math.random() * 540 - 270)}deg;background:${PAPER[i % PAPER.length]}`;
    return bit;
  });
}
