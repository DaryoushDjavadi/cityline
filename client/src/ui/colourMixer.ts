/** Any colour: a wheel, a field of ready ones and the player's own palettes. */
import { PALETTE_COLOURS, PALETTES_MAX, type Palette } from "../../../shared/src/index.ts";

export interface MixerHost {
  /** While the finger still moves. */
  show(hex: number): void;
  /** It stays. */
  pick(hex: number): void;
  palettes(): readonly Palette[];
  keep(palettes: Palette[]): void;
  closed(): void;
}

export const cssHex = (hex: number): string => `#${hex.toString(16).padStart(6, "0")}`;

/** h 0..1, s 0..1, v 0..1 */
export function fromHsv(h: number, s: number, v: number): number {
  const f = (n: number): number => {
    const k = (n + h * 6) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
  };
  return (f(5) << 16) | (f(3) << 8) | f(1);
}
export function toHsv(hex: number): { h: number; s: number; v: number } {
  const [r, g, b] = [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  const v = Math.max(r, g, b);
  const c = v - Math.min(r, g, b);
  const h = c === 0 ? 0 : v === r ? ((g - b) / c + 6) % 6 : v === g ? (b - r) / c + 2 : (r - g) / c + 4;
  return { h: h / 6, s: v === 0 ? 0 : c / v, v };
}

/** Greys, then four shades of twelve hues. */
export const FIELDS: readonly number[] = [
  ...[1, 0.9, 0.78, 0.64, 0.5, 0.36, 0.24, 0.12].map((v) => fromHsv(0.08, 0.06, v)),
  ...[[0.28, 0.97], [0.55, 0.92], [0.78, 0.8], [0.7, 0.45]].flatMap(([s, v]) => Array.from({ length: 12 }, (_, i) => fromHsv(i / 12, s!, v!))),
];
const SIZE = 168;

export class ColourMixer {
  readonly root = document.createElement("div");
  private hsv = { h: 0, s: 0, v: 1 };
  private tab: "rad" | "felder" | "paletten" = "rad";
  private open = -1;

  constructor(private readonly host: MixerHost) {
    this.root.className = "cm";
    this.root.hidden = true;
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-label", "Farbe mischen");
    this.root.innerHTML = `<div class="cm-head"><i class="cm-now"></i><div class="cm-tabs" role="tablist">${[["rad", "Farbrad"], ["felder", "Felder"], ["paletten", "Paletten"]].map(([id, name]) => `<button type="button" role="tab" data-mix="${id}">${name}</button>`).join("")}</div><button type="button" class="cm-shut" data-mix="shut" aria-label="Schließen">×</button></div>
      <div class="cm-rad"><canvas width="${SIZE * 2}" height="${SIZE * 2}" aria-label="Farbrad"></canvas><u class="cm-dot"></u><label>Helligkeit<input type="range" min="0" max="100" aria-label="Helligkeit"></label></div>
      <div class="cm-felder">${FIELDS.map((hex) => `<button type="button" data-hex="${hex}" aria-label="Farbe ${cssHex(hex)}" style="--c:${cssHex(hex)}"></button>`).join("")}</div>
      <div class="cm-paletten"></div>`;
    for (const type of ["pointerdown", "pointermove", "pointerup", "wheel", "touchmove"]) this.root.addEventListener(type, (event) => event.stopPropagation());
    this.root.addEventListener("keydown", (event) => {
      if (event.key === "Escape") this.hide();
      event.stopPropagation();
    });
    this.root.addEventListener("click", (event) => this.click((event.target as HTMLElement).closest("button")));
    const wheel = this.wheel;
    const at = (event: PointerEvent): void => {
      const box = wheel.getBoundingClientRect();
      const [x, y] = [((event.clientX - box.left) / box.width) * 2 - 1, ((event.clientY - box.top) / box.height) * 2 - 1];
      this.hsv = { h: (Math.atan2(y, x) / (Math.PI * 2) + 1) % 1, s: Math.min(1, Math.hypot(x, y)), v: Math.max(0.12, this.hsv.v) };
      this.mark();
      this.host.show(this.hex);
    };
    wheel.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      try { wheel.setPointerCapture(event.pointerId); } catch { /* synthetic pointer */ }
      at(event);
    });
    wheel.addEventListener("pointermove", (event) => { if (event.buttons) at(event); });
    wheel.addEventListener("pointerup", () => this.host.pick(this.hex));
    wheel.addEventListener("pointercancel", () => this.host.pick(this.hex));
    const light = this.light;
    light.addEventListener("input", () => {
      this.hsv.v = Number(light.value) / 100;
      this.mark();
      this.host.show(this.hex);
    });
    light.addEventListener("change", () => this.host.pick(this.hex));
  }

  get hex(): number { return fromHsv(this.hsv.h, this.hsv.s, this.hsv.v); }
  private get wheel(): HTMLCanvasElement { return this.root.querySelector("canvas")!; }
  private get light(): HTMLInputElement { return this.root.querySelector("input[type=range]")!; }

  show(hex: number): void {
    const fresh = this.root.hidden;
    this.root.hidden = false;
    this.hsv = toHsv(hex);
    if (fresh) this.draw();
    this.paint();
  }

  hide(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.host.closed();
  }

  private draw(): void {
    const c = this.wheel.getContext("2d")!;
    if (this.wheel.dataset.done) return;
    this.wheel.dataset.done = "1";
    const r = SIZE;
    const round = c.createConicGradient(0, r, r);
    for (let i = 0; i <= 24; i += 1) round.addColorStop(i / 24, cssHex(fromHsv((i / 24) % 1, 1, 1)));
    const white = c.createRadialGradient(r, r, 0, r, r, r);
    white.addColorStop(0, "#fff");
    white.addColorStop(1, "rgba(255,255,255,0)");
    c.beginPath();
    c.arc(r, r, r - 1, 0, Math.PI * 2);
    c.fillStyle = round;
    c.fill();
    c.fillStyle = white;
    c.fill();
  }

  private mark(): void {
    const { h, s, v } = this.hsv;
    this.root.style.setProperty("--now", cssHex(this.hex));
    this.root.style.setProperty("--full", cssHex(fromHsv(h, s, 1)));
    const dot = this.root.querySelector<HTMLElement>(".cm-dot")!;
    dot.style.setProperty("--x", String(Math.cos(h * Math.PI * 2) * s));
    dot.style.setProperty("--y", String(Math.sin(h * Math.PI * 2) * s));
    this.light.value = String(Math.round(v * 100));
  }

  private paint(): void {
    this.mark();
    this.root.dataset.tab = this.tab;
    for (const button of this.root.querySelectorAll<HTMLElement>(".cm-tabs button")) button.setAttribute("aria-selected", String(button.dataset.mix === this.tab));
    if (this.tab !== "paletten") return;
    const list = this.root.querySelector<HTMLElement>(".cm-paletten")!;
    const all = this.host.palettes();
    list.replaceChildren();
    all.forEach((palette, i) => {
      const row = document.createElement("div");
      row.className = "cm-row";
      const name = document.createElement("input");
      Object.assign(name, { type: "text", value: palette.name, maxLength: 20 });
      name.setAttribute("aria-label", "Name der Palette");
      name.addEventListener("change", () => this.edit(i, { name: name.value.trim() || "Palette" }));
      const colours = document.createElement("div");
      colours.innerHTML = palette.colors.map((hex, k) => `<button type="button" ${this.open === i ? `data-drop="${i}:${k}"` : `data-hex="${hex}"`} aria-label="${this.open === i ? "Entfernen" : "Farbe"} ${cssHex(hex)}" style="--c:${cssHex(hex)}">${this.open === i ? "×" : ""}</button>`).join("")
        + (palette.colors.length < PALETTE_COLOURS ? `<button type="button" class="cm-add" data-add="${i}" aria-label="Diese Farbe dazu">+</button>` : "");
      const change = document.createElement("button");
      Object.assign(change, { type: "button", textContent: this.open === i ? "Fertig" : "Ändern" });
      change.dataset.edit = String(i);
      row.append(name, change, colours);
      if (this.open === i) {
        const gone = document.createElement("button");
        Object.assign(gone, { type: "button", className: "cm-gone", textContent: "Palette löschen" });
        gone.dataset.gone = String(i);
        row.append(gone);
      }
      list.append(row);
    });
    if (all.length < PALETTES_MAX) list.insertAdjacentHTML("beforeend", `<button type="button" class="cm-new" data-mix="new">Neue Palette mit dieser Farbe</button>`);
  }

  private edit(i: number, change: Partial<Palette>): void {
    this.host.keep(this.host.palettes().map((palette, k) => (k === i ? { ...palette, ...change } : palette)));
    this.paint();
  }

  private click(button: HTMLButtonElement | null): void {
    if (!button) return;
    const { mix, hex, add, drop, edit, gone } = button.dataset;
    const all = this.host.palettes();
    if (mix === "shut") return this.hide();
    if (mix === "new") {
      this.host.keep([...all, { name: `Palette ${all.length + 1}`, colors: [this.hex] }]);
      this.open = -1;
    } else if (mix) this.tab = mix as typeof this.tab;
    else if (hex) {
      this.hsv = toHsv(Number(hex));
      this.host.pick(Number(hex));
    } else if (add) return this.edit(Number(add), { colors: [...new Set([...all[Number(add)]!.colors, this.hex])] });
    else if (drop) {
      const [i, k] = drop.split(":").map(Number) as [number, number];
      return this.edit(i, { colors: all[i]!.colors.filter((_, n) => n !== k) });
    } else if (edit) this.open = this.open === Number(edit) ? -1 : Number(edit);
    else if (gone) {
      this.open = -1;
      this.host.keep(all.filter((_, k) => k !== Number(gone)));
    }
    this.paint();
  }
}
