/** Photos of dolphins, whales and manatees: a small camera button while riding near one, and the print afterwards. */
import type { SeaAnimalKind } from "../../../shared/src/index.ts";

export const ANIMAL_NAMES: Record<SeaAnimalKind, readonly [one: string, many: string]> = { dolphin: ["Delfin", "Delfine"], whale: ["Wal", "Wale"], manatee: ["Seekuh", "Seekühe"] };
const SHOW_MS = 8000;

export class AnimalPhoto {
  private readonly button = document.createElement("button");
  private readonly print = document.createElement("a");
  private near: SeaAnimalKind | null = null;
  private timer = 0;

  constructor(private readonly onShoot: () => void) {
    this.button.type = "button";
    this.button.className = "animal-shot";
    this.button.hidden = true;
    this.button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8.5h4L8.500 6h7L17 8.500h4V19H3z"/><circle cx="12" cy="13.500" r="3.400"/></svg><b></b>';
    this.button.addEventListener("pointerdown", (event) => { event.preventDefault(); event.stopPropagation(); this.onShoot(); });
    this.print.className = "ride-photo animal-print";
    this.print.hidden = true;
    this.print.addEventListener("click", () => window.setTimeout(() => this.hide(), 0));
    document.body.append(this.button, this.print);
    window.addEventListener("keydown", (event) => {
      if (event.code !== "KeyP" || !this.near || event.repeat || (event.target as HTMLElement).closest?.("input, textarea")) return;
      event.stopPropagation();
      this.onShoot();
    }, true);
  }

  /** The kind that is close enough while riding, or null. */
  offer(kind: SeaAnimalKind | null): void {
    if (kind === this.near) return;
    this.near = kind;
    this.button.hidden = !kind;
    if (!kind) return;
    this.button.querySelector("b")!.textContent = ANIMAL_NAMES[kind][1];
    this.button.setAttribute("aria-label", `${ANIMAL_NAMES[kind][1]} fotografieren (Taste P)`);
  }

  show(shot: HTMLCanvasElement, kind: SeaAnimalKind, money: number): void {
    window.clearTimeout(this.timer);
    const text = document.createElement("span");
    text.textContent = ANIMAL_NAMES[kind][0];
    const small = document.createElement("small");
    small.textContent = `${money > 0 ? `+${money.toLocaleString("de-DE")} € von der Zeitung` : "Heute schon verkauft"} · Tippen zum Speichern`;
    text.append(small);
    this.print.replaceChildren(shot, text);
    this.print.download = `${ANIMAL_NAMES[kind][0].toLowerCase()}-foto.jpg`;
    this.print.href = shot.toDataURL("image/jpeg", 0.88);
    this.print.setAttribute("aria-label", "Foto speichern");
    this.print.hidden = true;
    // Starts the slide-in again
    void this.print.offsetWidth;
    this.print.hidden = false;
    this.timer = window.setTimeout(() => this.hide(), SHOW_MS);
  }

  private hide(): void {
    window.clearTimeout(this.timer);
    this.print.hidden = true;
  }
}
