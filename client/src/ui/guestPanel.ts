/**
 * Gäste anklicken: the RCT3-style guest window. Click or tap a visitor in the park and a small window
 * shows who it is (name), how they feel (happiness, hunger, thirst, energy, nausea bars), their purse,
 * what they are doing and which ride they are at, plus their current thoughts. "Folgen" lets the camera
 * follow them. Read-only: guests are the park's local crowd, nothing here changes the sim.
 */
import { guestActivity, guestFace, guestMoodName, guestThoughts, type GuestContext, type Walker } from "../../../shared/src/index.ts";
import { drawn, moodIcon, toolIcon } from "./icons.ts";
import type { Cue } from "../audio/sfx.ts";

const euro = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export interface GuestPanelHooks {
  sound: (cue: Cue) => void;
  /** Camera follows the guest (true) or stops (false). */
  follow: (on: boolean) => void;
  closed: () => void;
}

type Tab = "status" | "thoughts";

export class GuestPanel {
  readonly el: HTMLElement;
  private id = -1;
  private tab: Tab = "status";
  private following = false;
  private last = "";
  private lastAt = 0;

  constructor(private readonly hooks: GuestPanelHooks) {
    this.el = document.createElement("aside");
    this.el.id = "guest-panel";
    this.el.hidden = true;
    this.el.lang = "de";
    this.el.setAttribute("aria-label", "Gast");
    this.el.addEventListener("click", (event) => this.onClick(event));
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  get guest(): number {
    return this.open ? this.id : -1;
  }

  get follows(): boolean {
    return this.open && this.following;
  }

  show(id: number): void {
    this.id = id;
    this.following = false;
    this.el.hidden = false;
    this.last = "";
    this.lastAt = 0;
  }

  hide(): void {
    if (!this.open) return;
    this.el.hidden = true;
    this.id = -1;
    if (this.following) this.hooks.follow(false);
    this.following = false;
    this.hooks.closed();
  }

  /** Called every frame with the live walker (undefined once they left); redraws a few times a second. */
  update(walker: Walker | undefined, ctx: GuestContext, now: number): void {
    if (!this.open) return;
    if (!walker) {
      this.render(null, ctx);
      return;
    }
    if (now - this.lastAt < 250) return;
    this.lastAt = now;
    this.render(walker, ctx);
  }

  private bar(label: string, value: number, good: boolean): string {
    const v = Math.max(0, Math.min(100, Math.round(value)));
    // "good" bars are fine when full (Glück, Energie); the others are fine when empty (Hunger, Durst, Übelkeit).
    const level = good ? v : 100 - v;
    const tone = level >= 62 ? "ok" : level >= 32 ? "mid" : "bad";
    return `<div class="gp-bar ${tone}"><span>${label}</span><i><b style="width:${v}%"></b></i><em>${v}</em></div>`;
  }

  private render(walker: Walker | null, ctx: GuestContext): void {
    let html: string;
    if (!walker) {
      html = `<div class="gp-head"><b>Gast</b><button type="button" class="pk-x" data-act="gp-close" aria-label="Schließen">×</button></div><p class="gp-gone">Dieser Gast hat den Park verlassen.</p>`;
    } else {
      const face = guestFace(walker.happy);
      const portrait = moodIcon(walker.happy >= 80 ? "thrilled" : walker.happy >= 50 ? "happy" : walker.happy >= 25 ? "sad" : "angry", 44);
      const ride = walker.ride !== undefined ? ctx.rideName(walker.ride) : undefined;
      const mins = Math.floor(walker.age / 60);
      const time = mins >= 1 ? `${mins} Min.` : `${Math.round(walker.age)} Sek.`;
      const status = `
        <div class="gp-bars">
          ${this.bar("Glücklich", walker.happy, true)}
          ${this.bar("Hunger", walker.hunger, false)}
          ${this.bar("Durst", walker.thirst, false)}
          ${this.bar("Energie", walker.energy, true)}
          ${this.bar("Übelkeit", walker.nausea, false)}
        </div>
        <dl class="gp-facts">
          <div><dt>Geld</dt><dd>${euro.format(walker.cash)} €</dd></div>
          <div><dt>Ausgegeben</dt><dd>${euro.format(walker.spent)} €</dd></div>
          <div><dt>Fotos</dt><dd>${walker.photos}</dd></div>
          <div><dt>Im Park seit</dt><dd>${time}</dd></div>
          <div class="wide"><dt>Aktuell</dt><dd>${guestActivity(walker, ctx)}</dd></div>
          <div class="wide"><dt>Fahrgeschäft</dt><dd>${ride ?? "–"}</dd></div>
        </dl>`;
      const thoughts = guestThoughts(walker, ctx)
        .map((entry) => `<li class="${entry.tone}"><span>${entry.icon}</span><p>${entry.text}</p></li>`)
        .join("");
      html = `
        <div class="gp-head"><b>${walker.name}</b><button type="button" class="pk-x" data-act="gp-close" aria-label="Schließen">×</button></div>
        <div class="gp-top">
          <span class="gp-face" title="${guestMoodName(walker.happy)}">${portrait}</span>
          <div class="gp-who"><small>${face} ${guestMoodName(walker.happy)}</small><span>${euro.format(walker.cash)} € im Geldbeutel</span></div>
          <button type="button" class="gp-follow${this.following ? " on" : ""}" data-act="gp-follow" aria-pressed="${this.following}" title="Die Kamera folgt diesem Gast">${toolIcon("select", 16)} Folgen</button>
        </div>
        <div class="gp-tabs" role="tablist">
          <button type="button" role="tab" class="${this.tab === "status" ? "on" : ""}" data-act="gp-tab" data-tab="status" aria-selected="${this.tab === "status"}">Status</button>
          <button type="button" role="tab" class="${this.tab === "thoughts" ? "on" : ""}" data-act="gp-tab" data-tab="thoughts" aria-selected="${this.tab === "thoughts"}">Gedanken</button>
        </div>
        <div class="gp-body">${this.tab === "status" ? status : `<ul class="gp-thoughts">${thoughts}</ul>`}</div>`;
    }
    if (html === this.last) return;
    this.last = html;
    this.el.innerHTML = drawn(html);
  }

  private onClick(event: Event): void {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (!target) return;
    const act = target.dataset.act;
    if (act === "gp-close") {
      this.hooks.sound("click");
      this.hide();
    } else if (act === "gp-tab") {
      this.tab = target.dataset.tab === "thoughts" ? "thoughts" : "status";
      this.last = "";
      this.lastAt = 0;
      this.hooks.sound("click");
    } else if (act === "gp-follow") {
      this.following = !this.following;
      this.hooks.follow(this.following);
      this.last = "";
      this.lastAt = 0;
      this.hooks.sound("click");
    }
  }
}
