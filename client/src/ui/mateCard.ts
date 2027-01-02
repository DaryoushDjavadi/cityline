/** Small card of a friend on the map: who, what they do, follow them from their eyes, from behind or from above. */
import type { MateView } from "../walk/mateCam.ts";

export interface MateCardState {
  name: string;
  doing: string;
  following: boolean;
  view: MateView;
  /** Under water, in the park or the mine there is nobody to see: only the map. */
  seen: boolean;
  /** Can be asked to marry, or is the partner already. */
  heart: "ask" | "wait" | "mine" | null;
  /** A visitor may get the right to build along, or lose it again. */
  build: "give" | "take" | null;
}

export class MateCard {
  private el: HTMLElement | null = null;
  private shown = "";

  constructor(private readonly on: { follow(): void; jump(): void; stop(): void; woo(): void; build(on: boolean): void; view(view: MateView): void }) {}

  get open(): boolean {
    return this.el !== null;
  }

  show(state: MateCardState): void {
    const text = JSON.stringify(state);
    if (this.el && text === this.shown) return;
    this.shown = text;
    if (!this.el) {
      this.el = document.createElement("section");
      this.el.className = "mate-card";
      this.el.setAttribute("aria-label", "Mitspieler");
      this.el.addEventListener("click", this.onClick);
      document.body.append(this.el);
    }
    const name = document.createElement("strong");
    name.textContent = state.heart === "mine" ? `${state.name} ♥` : state.name;
    const doing = document.createElement("span");
    doing.textContent = state.following && !state.seen ? `${state.doing || "Ist gerade woanders"}, nur von oben` : state.doing || "Schaut sich um";
    const who = document.createElement("div");
    who.append(name, doing);
    const rows = document.createElement("div");
    rows.className = "mate-do";
    const button = (act: string, label: string, kind = "", pressed?: boolean): void => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.act = act;
      b.textContent = label;
      b.className = kind;
      if (pressed !== undefined) b.setAttribute("aria-pressed", String(pressed));
      rows.append(b);
    };
    if (state.following) {
      if (state.seen) {
        button("ego", "1. Person", state.view === "ego" ? "on" : "", state.view === "ego");
        button("third", "3. Person", state.view === "third" ? "on" : "", state.view === "third");
        button("top", "Von oben", state.view === "top" ? "on" : "", state.view === "top");
      }
      button("stop", "Beenden", "stop");
    } else {
      button("jump", "Hinspringen", "go");
      button("follow", "Folgen");
      if (state.build === "give") button("give", "Mitbauen erlauben");
      if (state.build === "take") button("take", "Mitbauen beenden");
      if (state.heart === "ask") button("woo", "Heiraten?");
      if (state.heart === "wait") button("wait", "Gefragt …");
      button("stop", "Schließen");
    }
    this.el.replaceChildren(who, rows);
  }

  hide(): void {
    this.el?.remove();
    this.el = null;
    this.shown = "";
  }

  private readonly onClick = (e: Event): void => {
    const act = (e.target as HTMLElement).closest<HTMLButtonElement>("button")?.dataset.act;
    if (!act) return;
    e.stopPropagation();
    if (act === "follow") this.on.follow();
    else if (act === "jump") this.on.jump();
    else if (act === "stop") this.on.stop();
    else if (act === "woo") this.on.woo();
    else if (act === "give" || act === "take") this.on.build(act === "give");
    else if (act === "wait") return;
    else this.on.view(act as MateView);
  };
}
