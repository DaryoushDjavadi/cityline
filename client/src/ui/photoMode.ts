/** Photo mode: everything but the picture goes away. Looks and the postcard frame are the same on screen and in the print. */
import "./photo.css";
import { captureCanvas } from "./capture.ts";

export interface PhotoHooks {
  /** Written on the postcard. */
  title: () => string;
  shutter: () => void;
  /** Before and after: signs on the map hide as well. */
  toggle: (on: boolean) => void;
  /** Null = there is no album here (levels). */
  keep: ((image: string, text: string) => Promise<string | null>) | null;
  album: () => void;
}

const LOOKS: readonly (readonly [name: string, css: string])[] = [
  ["Natur", ""],
  ["Warm", "sepia(0.3) saturate(1.4)"],
  ["Kräftig", "saturate(1.5) contrast(1.1)"],
  ["Nostalgie", "sepia(0.65) contrast(0.9) brightness(1.06)"],
  ["Schwarz-Weiß", "grayscale(1) contrast(1.15)"],
];

type Matrix = [number, number, number, number, number, number, number, number, number, number];
const mix = (a: number, full: number[], none = [1, 0, 0, 0, 1, 0, 0, 0, 1]): Matrix => [...none.map((v, i) => v + (full[i]! - v) * a), 0] as Matrix;

/** The same sums the browser does for these filter functions: 3×3 and one offset. */
function matrixOf(name: string, v: number): Matrix {
  if (name === "sepia") return mix(v, [0.393, 0.769, 0.189, 0.349, 0.686, 0.168, 0.272, 0.534, 0.131]);
  if (name === "grayscale") return mix(v, [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722]);
  if (name === "saturate") return mix(1 - v, [0.213, 0.715, 0.072, 0.213, 0.715, 0.072, 0.213, 0.715, 0.072]);
  const flat = [v, 0, 0, 0, v, 0, 0, 0, v];
  return [...flat, name === "contrast" ? 127.5 * (1 - v) : 0] as Matrix;
}

export function applyLook(data: Uint8ClampedArray, css: string): void {
  const steps = [...css.matchAll(/([a-z]+)\(([\d.]+)\)/g)].map((m) => matrixOf(m[1]!, Number(m[2])));
  if (steps.length === 0) return;
  const clamp = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v);
  for (let i = 0; i < data.length; i += 4) {
    let [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
    for (const m of steps) [r, g, b] = [clamp(r * m[0] + g * m[1] + b * m[2] + m[9]), clamp(r * m[3] + g * m[4] + b * m[5] + m[9]), clamp(r * m[6] + g * m[7] + b * m[8] + m[9])];
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
}

export class PhotoMode {
  active = false;
  private look = 0;
  private card = false;
  private bar: HTMLElement | null = null;
  private print: HTMLElement | null = null;
  private busy = false;

  constructor(private readonly hooks: PhotoHooks) {}

  open(): void {
    if (this.active) return;
    this.active = true;
    document.body.dataset.photo = "on";
    const bar = document.createElement("div");
    bar.className = "photo-ui";
    bar.innerHTML = `
      <div class="ph-frame" hidden><b></b></div>
      <div class="ph-bar" role="toolbar" aria-label="Foto-Modus">
        <div class="ph-looks" role="group" aria-label="Farben">${LOOKS.map(([name], i) => `<button type="button" data-look="${i}">${name}</button>`).join("")}<button type="button" data-act="card">Postkarte</button></div>
        <div class="ph-main"><button type="button" data-act="album">Album</button><button type="button" class="ph-shoot" data-act="shoot" aria-label="Foto machen"><i></i></button><button type="button" data-act="close">Fertig</button></div>
      </div>`;
    bar.querySelector(".ph-frame b")!.textContent = this.hooks.title();
    for (const type of ["pointerdown", "touchstart"]) bar.querySelector(".ph-bar")!.addEventListener(type, (event) => event.stopPropagation(), { passive: true });
    bar.addEventListener("click", (event) => this.click((event.target as HTMLElement).closest("button")));
    document.body.append(bar);
    this.bar = bar;
    window.addEventListener("keydown", this.onKey, true);
    this.hooks.toggle(true);
    this.paint();
  }

  close(): void {
    if (!this.active) return;
    this.active = false;
    delete document.body.dataset.photo;
    document.body.style.removeProperty("--photo-look");
    window.removeEventListener("keydown", this.onKey, true);
    this.bar?.remove();
    this.print?.remove();
    this.bar = this.print = null;
    this.hooks.toggle(false);
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    if ((event.target as HTMLElement).closest?.("input")) return;
    if (event.code === "Escape") {
      if (this.print) this.discard();
      else this.close();
    } else if ((event.code === "KeyP" || event.code === "Enter") && !this.print) {
      if (!event.repeat) void this.shoot();
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };

  private click(button: HTMLButtonElement | null): void {
    if (!button) return;
    button.blur();
    const { look, act } = button.dataset;
    if (look) this.look = Number(look);
    if (act === "card") this.card = !this.card;
    else if (act === "close") return this.close();
    else if (act === "shoot") return void this.shoot();
    else if (act === "album") {
      this.close();
      return this.hooks.album();
    }
    this.paint();
  }

  private paint(): void {
    document.body.style.setProperty("--photo-look", LOOKS[this.look]![1] || "none");
    for (const button of this.bar!.querySelectorAll<HTMLButtonElement>("[data-look]")) button.setAttribute("aria-pressed", String(Number(button.dataset.look) === this.look));
    this.bar!.querySelector('[data-act="card"]')!.setAttribute("aria-pressed", String(this.card));
    this.bar!.querySelector<HTMLElement>(".ph-frame")!.hidden = !this.card;
    this.bar!.querySelector<HTMLElement>('[data-act="album"]')!.hidden = !this.hooks.keep;
  }

  private async shoot(): Promise<void> {
    if (this.busy || !this.bar) return;
    this.busy = true;
    const shot = await captureCanvas(1280);
    this.busy = false;
    if (!shot || !this.active) return;
    this.hooks.shutter();
    this.bar.classList.remove("flash");
    void this.bar.offsetWidth;
    this.bar.classList.add("flash");
    const pen = shot.getContext("2d")!;
    const css = LOOKS[this.look]![1];
    if (css) {
      const image = pen.getImageData(0, 0, shot.width, shot.height);
      applyLook(image.data, css);
      pen.putImageData(image, 0, 0);
    }
    if (this.card) this.drawFrame(pen, shot.width, shot.height);
    let quality = 0.86;
    let image = shot.toDataURL("image/jpeg", quality);
    while (image.length > 450_000 && quality > 0.4) image = shot.toDataURL("image/jpeg", quality -= 0.12);
    this.develop(image);
  }

  /** Same measures as .ph-frame: 3 % of the short side around, 11 % below. */
  private drawFrame(pen: CanvasRenderingContext2D, w: number, h: number): void {
    const side = Math.min(w, h) * 0.03;
    const low = Math.min(w, h) * 0.11;
    pen.fillStyle = "#f6ebd9";
    pen.fillRect(0, 0, w, side);
    pen.fillRect(0, 0, side, h);
    pen.fillRect(w - side, 0, side, h);
    pen.fillRect(0, h - low, w, low);
    const font = getComputedStyle(document.body).getPropertyValue("--cl-sign").trim() || "sans-serif";
    pen.font = `400 ${Math.min(w, h) * 0.055}px ${font}`;
    pen.fillStyle = "#5b4c58";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(this.hooks.title(), w / 2, h - low / 2, w - side * 4);
  }

  private develop(image: string): void {
    this.print?.remove();
    const print = document.createElement("div");
    print.className = "ph-print";
    print.innerHTML = `<section role="dialog" aria-label="Dein Foto"><img alt="Dein Foto"><input type="text" maxlength="60" placeholder="Was ist zu sehen?" aria-label="Beschriftung"><p role="status"></p><div><button type="button" data-act="drop">Verwerfen</button><a download="cityline-foto.jpg">Speichern</a><button type="button" class="ph-keep" data-act="keep">Ins Album</button></div></section>`;
    print.querySelector("img")!.src = image;
    print.querySelector("a")!.href = image;
    const input = print.querySelector("input")!;
    const keep = print.querySelector<HTMLButtonElement>('[data-act="keep"]')!;
    keep.hidden = !this.hooks.keep;
    input.hidden = !this.hooks.keep;
    for (const type of ["pointerdown", "touchstart", "keydown"]) print.addEventListener(type, (event) => { if (!(event instanceof KeyboardEvent && event.code === "Escape")) event.stopPropagation(); });
    print.addEventListener("click", (event) => {
      const act = (event.target as HTMLElement).closest("button")?.dataset.act;
      if (act === "drop") this.discard();
      else if (act === "keep") {
        keep.disabled = true;
        print.querySelector("p")!.textContent = "Wird eingeklebt …";
        void this.hooks.keep!(image, input.value).then((why) => {
          if (this.print !== print) return;
          print.querySelector("p")!.textContent = why ?? "Klebt im Album der Stadt.";
          if (why) keep.disabled = false;
          else window.setTimeout(() => { if (this.print === print) this.discard(); }, 1100);
        });
      }
    });
    document.body.append(print);
    this.print = print;
  }

  private discard(): void {
    this.print?.remove();
    this.print = null;
  }
}
