/** Touch sticks as one likes them: size, height, how visible, and which side. Kept on this device. */
import "./stickSettings.css";
import { Sheet } from "./sheet.ts";
import { cleanSticks, look, setSticks, type StickLook } from "./stickLook.ts";

const ROWS: readonly [key: "size" | "lift" | "ink", label: string, words: readonly [string, string, string]][] = [
  ["size", "Größe", ["Klein", "Normal", "Groß"]],
  ["lift", "Höhe", ["Unten", "Höher", "Weit oben"]],
  ["ink", "Sichtbarkeit", ["Zart", "Normal", "Kräftig"]],
];

export class StickSheet extends Sheet {
  constructor() {
    super("Steuerung am Handy");
    this.root.classList.add("sticks");
  }

  show(): void {
    this.fill("Steuerung am Handy", false, `<div class="st-phone" aria-hidden="true"><div class="sk-pads"><div class="sk-stick"><i></i></div><div class="sk-right"><div class="sk-stick sk-tricks"><i></i></div></div></div></div>
      <div class="st-rows">${ROWS.map(([key, label, words]) => `<div role="group" aria-label="${label}"><span>${label}</span><div class="st-pick">${words.map((word, i) => `<button type="button" data-act="${key}" data-to="${i}">${word}</button>`).join("")}</div></div>`).join("")}
      <div role="group" aria-label="Seiten"><span>Seiten</span><div class="st-pick two"><button type="button" data-act="swap" data-to="0">Lenken links</button><button type="button" data-act="swap" data-to="1">Lenken rechts</button></div></div></div>
      <button type="button" class="rc-second" data-act="plain">Wie am Anfang</button>`);
    this.paint();
    this.reveal();
  }

  protected act(name: string, button: HTMLButtonElement): void {
    const to = Number(button.dataset.to);
    setSticks(cleanSticks(name === "plain" ? null : { ...look, [name]: name === "swap" ? to === 1 : to }));
    this.paint();
  }

  private paint(): void {
    for (const button of this.root.querySelectorAll<HTMLElement>("[data-to]")) {
      const now = look[button.dataset.act as keyof StickLook];
      button.setAttribute("aria-pressed", String(Number(now) === Number(button.dataset.to)));
    }
  }
}
