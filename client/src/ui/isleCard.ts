/** On an island of computer people: what they ask for today, and trading with them. */
import type { Errand } from "../../../shared/src/index.ts";

export interface IsleCardView {
  name: string;
  title: string;
  grown: string;
  trade: (() => void) | null;
  errands: { errand: Errand; done: boolean; now: number }[];
  start(errand: Errand): void;
}
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), { className, textContent: text });
const button = (className: string, text: string, act: () => void): HTMLButtonElement => {
  const one = make("button", className, text);
  one.type = "button";
  one.addEventListener("click", act);
  return one;
};
const VERB = { surf: "Surfen", wake: "Losfahren", snow: "Losfahren", skate: "Skaten", bike: "Losfahren", bmx: "Losfahren", foot: "Loslaufen" } as const;

let root: HTMLElement | null = null;
export function closeIsleCard(): void {
  root?.remove();
  root = null;
}
export function showIsleCard(view: IsleCardView): void {
  closeIsleCard();
  root = make("div", "vy-map il-card");
  root.addEventListener("click", (event) => { if (event.target === root) closeIsleCard(); });
  root.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Escape") closeIsleCard();
  });
  const sheet = make("section", "vy-sheet");
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-label", view.name);
  const close = button("vy-x", "×", closeIsleCard);
  close.setAttribute("aria-label", "Schließen");
  const head = make("header");
  head.append(make("h2", "", view.name), close);
  const list = make("div", "il-list");
  for (const { errand, done, now } of view.errands) {
    const row = make("div", `il-row${done ? " done" : ""}`);
    const text = make("div");
    const bar = make("i");
    bar.style.setProperty("--part", String(done ? 1 : Math.min(1, now / errand.need)));
    text.append(make("b", "", errand.text), make("span", "", done ? "Erledigt. Morgen gibt es neue Aufträge." : `${errand.pay} Taler${now > 0 ? ` · ${Math.floor(now).toLocaleString("de-DE")} von ${errand.need.toLocaleString("de-DE")}` : ""}`), bar);
    row.append(text);
    if (!done) row.append(button("", VERB[errand.sport], () => {
      closeIsleCard();
      view.start(errand);
    }));
    list.append(row);
  }
  sheet.append(head, make("p", "il-about", `${view.title}. ${view.grown}`), make("h3", "", "Aufträge von heute"), list);
  if (view.trade) sheet.append(button("vy-market", "Handeln", () => {
    closeIsleCard();
    view.trade!();
  }));
  root.append(sheet);
  document.body.append(root);
  close.focus();
}
