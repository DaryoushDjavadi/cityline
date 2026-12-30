/** Painting by hand with finger or mouse: brush, spray, bucket, stickers, words and patterns. */
import "./painter.css";
import { ART_CHARS, ART_SIZE, type ArtKind } from "../../../shared/src/art.ts";
import { playSfx } from "../audio/sfx.ts";
import { drawSticker, drawWord, FONT, PAINTS, PATTERNS, STICKERS } from "./paintTools.ts";
import { escapeText } from "./sheet.ts";

type Tool = "brush" | "spray" | "fill" | "rub" | "sticker" | "word" | "pattern";
const TOOLS: readonly [Tool, string][] = [["brush", "Pinsel"], ["spray", "Sprühen"], ["fill", "Füllen"], ["rub", "Radieren"], ["sticker", "Sticker"], ["word", "Schrift"], ["pattern", "Muster"]];
const SIZES = [0.02, 0.05, 0.1, 0.2] as const;
const TITLE: Record<ArtKind, string> = { board: "Brett bemalen", shirt: "Aufdruck malen", flag: "Flagge malen", tag: "Graffiti malen" };
const PAPER = "#f6ebd9";
const UNDO_MAX = 24;

/** A sticker or word that is not stuck down yet: it can be moved, turned and made bigger. */
interface Loose { x: number; y: number; size: number; turn: number; index: number; word: string; color: string }

export interface PaintJob {
  kind: ArtKind;
  /** Starts with this picture. */
  from?: CanvasImageSource | null;
  /** Colour behind see-through places. */
  behind?: string;
  /** Text on the button. */
  done?: string;
  /** Returns what went wrong, or null. */
  save: (image: string, canvas: HTMLCanvasElement) => Promise<string | null>;
}

export class Painter {
  private readonly root = document.createElement("div");
  private readonly view = document.createElement("canvas");
  private base = document.createElement("canvas");
  private job: PaintJob | null = null;
  /** Boards lie on their side on a wide screen. */
  private lying = false;
  private tool: Tool = "brush";
  private color: string = PAINTS[0];
  /** The colour before: the second one in patterns. */
  private second: string = PAINTS[2];
  private size = 1;
  private mirror = false;
  private loose: Loose | null = null;
  private word = "";
  private pick = 0;
  private undone: HTMLCanvasElement[] = [];
  private done: HTMLCanvasElement[] = [];
  private stroke: { id: number; x: number; y: number; mode: "draw" | "move" | "turn"; dx: number; dy: number } | null = null;
  private sprayAt: [number, number] | null = null;
  private timer = 0;
  private sure = "";
  private busy = false;
  private from: Element | null = null;

  constructor() {
    this.root.id = "painter";
    this.root.hidden = true;
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-modal", "true");
    this.root.innerHTML = `<header><button type="button" class="pt-x" data-act="close" aria-label="Schließen">×</button><h2></h2><span class="pt-steps"><button type="button" data-act="undo">Zurück</button><button type="button" data-act="redo">Vor</button><button type="button" data-act="clear">Leeren</button></span><button type="button" class="pt-done" data-act="done">Fertig</button></header>
      <div class="pt-stage"></div>
      <div class="pt-side"><div class="pt-tools" role="group" aria-label="Werkzeug">${TOOLS.map(([id, label]) => `<button type="button" data-tool="${id}">${label}</button>`).join("")}</div><div class="pt-more"></div><div class="pt-colors" role="group" aria-label="Farbe">${PAINTS.map((color) => `<button type="button" data-color="${color}" style="background:${color}" aria-label="Farbe ${color}"></button>`).join("")}</div><p class="pt-note" role="status" hidden></p></div>`;
    this.root.querySelector(".pt-stage")!.append(this.view);
    document.body.append(this.root);
    this.root.addEventListener("click", (event) => this.click((event.target as HTMLElement).closest("button")));
    this.root.addEventListener("input", (event) => this.typed(event.target as HTMLInputElement));
    this.root.addEventListener("keydown", (event) => {
      event.stopPropagation();
      const typing = event.target instanceof HTMLInputElement;
      if (event.key === "Escape") this.leave();
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !typing) {
        event.preventDefault();
        this.step(event.shiftKey ? "redo" : "undo");
      } else if ((event.key === "Delete" || event.key === "Backspace") && this.loose && !typing) {
        this.loose = null;
        this.show();
      }
    });
    this.root.addEventListener("keyup", (event) => event.stopPropagation());
    this.view.addEventListener("pointerdown", (event) => this.down(event));
    this.view.addEventListener("pointermove", (event) => this.move(event));
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) this.view.addEventListener(type, (event) => this.up(event));
    // More or fewer tools below change the room for the picture as well
    new ResizeObserver(() => this.fit()).observe(this.root.querySelector(".pt-stage")!);
  }

  get isOpen(): boolean { return !this.root.hidden; }

  open(job: PaintJob): void {
    if (document.pointerLockElement) document.exitPointerLock();
    this.from = document.activeElement;
    this.job = job;
    this.lying = job.kind === "board" && window.innerWidth > window.innerHeight;
    const [w, h] = ART_SIZE[job.kind];
    for (const canvas of [this.view, this.base]) [canvas.width, canvas.height] = this.lying ? [h, w] : [w, h];
    this.done = [];
    this.undone = [];
    this.loose = null;
    this.sure = "";
    this.busy = false;
    this.root.dataset.kind = job.kind;
    this.view.style.background = job.behind ?? "";
    const g = this.ink();
    if (this.solid) {
      g.fillStyle = PAPER;
      g.fillRect(0, 0, this.base.width, this.base.height);
    }
    if (job.from) {
      g.save();
      if (this.lying) {
        g.translate(0, w);
        g.rotate(-Math.PI / 2);
      }
      g.drawImage(job.from, 0, 0, w, h);
      g.restore();
    }
    this.root.querySelector("h2")!.textContent = TITLE[job.kind];
    this.root.querySelector(".pt-done")!.textContent = job.done ?? "Fertig";
    this.say("");
    this.root.hidden = false;
    this.fit();
    this.fillMore();
    this.show();
    this.root.tabIndex = -1;
    this.root.focus({ preventScroll: true });
  }

  close(): void {
    if (this.root.hidden) return;
    window.clearInterval(this.timer);
    this.root.hidden = true;
    this.job = null;
    this.done = [];
    this.undone = [];
    (this.from as HTMLElement | null)?.focus?.({ preventScroll: true });
  }

  /** Boards and flags have no holes. */
  private get solid(): boolean { return this.job?.kind === "board" || this.job?.kind === "flag"; }
  /** Length that suits this picture: brushes, stickers and patterns hang on it. */
  private get unit(): number { return Math.min(this.base.width, this.base.height); }
  private ink(): CanvasRenderingContext2D { return this.base.getContext("2d", { willReadFrequently: true })!; }

  private say(text: string): void {
    const note = this.root.querySelector<HTMLElement>(".pt-note")!;
    note.textContent = text;
    note.hidden = !text;
  }

  private fit(): void {
    if (this.root.hidden) return;
    const stage = this.root.querySelector<HTMLElement>(".pt-stage")!;
    const [w, h] = [stage.clientWidth - 24, stage.clientHeight - 24];
    const k = Math.min(w / this.view.width, h / this.view.height);
    this.view.style.width = `${Math.floor(this.view.width * k)}px`;
    this.view.style.height = `${Math.floor(this.view.height * k)}px`;
    this.view.style.borderRadius = this.job?.kind === "board" ? `${Math.floor(this.unit * k * 0.46)}px` : "10px";
  }

  private leave(): void {
    if (this.done.length > 0 && this.sure !== "close") {
      this.sure = "close";
      this.say("Dein Bild ist noch nicht gespeichert. Noch einmal auf × wirft es weg.");
      return;
    }
    this.close();
  }

  private click(button: HTMLButtonElement | null): void {
    if (!button || this.busy) return;
    const { act, tool, color, size, sticker, pattern } = button.dataset;
    if (act !== this.sure) {
      this.sure = "";
      this.say("");
    }
    if (tool) {
      this.stick();
      this.tool = tool as Tool;
      this.fillMore();
      this.show();
    } else if (color) {
      if (color !== this.color) [this.second, this.color] = [this.color, color];
      if (this.loose) this.loose.color = color;
      this.fillMore();
      this.show();
    } else if (size) {
      this.size = Number(size);
      this.fillMore();
    } else if (sticker) {
      this.stick();
      this.pick = Number(sticker);
      this.put({ index: this.pick, word: "" });
    } else if (pattern) {
      this.stick();
      this.remember();
      const g = this.ink();
      const [w, h] = [this.base.width, this.base.height];
      g.fillStyle = this.color;
      g.fillRect(0, 0, w, h);
      PATTERNS[Number(pattern)]!.paint(g, w, h, this.unit * 0.28, this.color, this.second);
      this.show();
    } else if (act === "swap") {
      [this.color, this.second] = [this.second, this.color];
      this.fillMore();
      this.show();
    } else if (act === "mirror") {
      this.mirror = !this.mirror;
      this.fillMore();
    } else if (act === "stick") {
      this.stick();
      this.show();
    } else if (act === "drop") {
      this.loose = null;
      this.word = "";
      this.fillMore();
      this.show();
    } else if (act === "undo" || act === "redo") this.step(act);
    else if (act === "clear") {
      this.loose = null;
      this.remember();
      const g = this.ink();
      g.clearRect(0, 0, this.base.width, this.base.height);
      if (this.solid) {
        g.fillStyle = PAPER;
        g.fillRect(0, 0, this.base.width, this.base.height);
      }
      this.show();
    } else if (act === "close") this.leave();
    else if (act === "done") void this.finish();
    playSfx("click");
  }

  /** Largest default font size that keeps the word (plus stroke) inside the canvas with margin. */
  private fitWordSize(word: string): number {
    const base = this.unit * 0.34;
    const g = this.view.getContext("2d");
    if (!g || !word.trim()) return base;
    g.save();
    g.font = `400 ${base}px ${FONT}`;
    const width = g.measureText(word).width + base * 0.24;
    g.restore();
    const maxW = this.base.width * 0.86;
    return width <= maxW ? base : Math.max(this.unit * 0.08, base * (maxW / width));
  }

  private typed(input: HTMLInputElement): void {
    this.word = input.value.slice(0, 16);
    if (!this.word.trim()) this.loose = null;
    else if (this.loose?.word) {
      this.loose.word = this.word;
      this.loose.size = this.fitWordSize(this.word);
    } else this.put({ index: -1, word: this.word });
    this.show();
  }

  /** A new sticker or word, in the middle, ready to be moved. */
  private put(what: { index: number; word: string }): void {
    const size = what.word ? this.fitWordSize(what.word) : this.unit * 0.55;
    this.loose = { x: this.base.width / 2, y: this.base.height / 2, size, turn: 0, color: this.color, ...what };
    this.fillMore();
    this.show();
  }

  private fillMore(): void {
    const more = this.root.querySelector<HTMLElement>(".pt-more")!;
    const sizes = `<div class="pt-row" role="group" aria-label="Dicke">${SIZES.map((share, i) => `<button type="button" class="pt-size" data-size="${i}" aria-pressed="${i === this.size}" aria-label="Dicke ${i + 1}"><i style="width:${8 + share * 130}px;height:${8 + share * 130}px"></i></button>`).join("")}<button type="button" data-act="mirror" aria-pressed="${this.mirror}">Spiegeln</button></div>`;
    const both = `<div class="pt-row"><button type="button" data-act="swap"><i class="pt-dot" style="background:${this.color}"></i><i class="pt-dot" style="background:${this.second}"></i>Farben tauschen</button></div>`;
    const held = this.loose ? '<div class="pt-row"><button type="button" class="pt-stick" data-act="stick">Aufkleben</button><button type="button" data-act="drop">Weg damit</button></div>' : "";
    const old = more.querySelector("input");
    if (this.tool === "word" && old) {
      // Keep the field while typing, or the phone keyboard closes
      if (document.activeElement !== old) old.value = this.word;
      const row = more.querySelector(".pt-held")!;
      row.innerHTML = held;
    } else {
      more.innerHTML = this.tool === "sticker" ? `<div class="pt-grid">${STICKERS.map(({ name }, i) => `<button type="button" data-sticker="${i}" aria-label="${name}"><canvas width="96" height="96"></canvas></button>`).join("")}</div>${held}`
        : this.tool === "word" ? `<label class="pt-word"><span>Dein Text</span><input type="text" maxlength="16" autocomplete="off" value="${escapeText(this.word)}"></label><div class="pt-held">${held}</div>`
          : this.tool === "pattern" ? `<div class="pt-grid">${PATTERNS.map(({ name }, i) => `<button type="button" data-pattern="${i}" aria-label="${name}"><canvas width="96" height="96"></canvas></button>`).join("")}</div>${both}`
            : this.tool === "fill" ? "<p>Tippe auf eine Fläche.</p>" : sizes;
      more.querySelectorAll("canvas").forEach((canvas, i) => {
        const g = canvas.getContext("2d")!;
        if (this.tool === "pattern") {
          g.fillStyle = this.color;
          g.fillRect(0, 0, 96, 96);
          PATTERNS[i]!.paint(g, 96, 96, 30, this.color, this.second);
        } else {
          g.translate(48, 48);
          drawSticker(g, i, 82, this.color);
        }
      });
    }
    for (const button of this.root.querySelectorAll<HTMLElement>("[data-tool]")) button.setAttribute("aria-pressed", String(button.dataset.tool === this.tool));
    for (const button of this.root.querySelectorAll<HTMLElement>("[data-color]")) button.setAttribute("aria-pressed", String(button.dataset.color === this.color));
  }

  private remember(): void {
    const copy = document.createElement("canvas");
    [copy.width, copy.height] = [this.base.width, this.base.height];
    copy.getContext("2d")!.drawImage(this.base, 0, 0);
    this.done.push(copy);
    if (this.done.length > UNDO_MAX) this.done.shift();
    this.undone.length = 0;
  }

  private step(way: "undo" | "redo"): void {
    if (this.loose && way === "undo") {
      this.loose = null;
      this.fillMore();
      return this.show();
    }
    const [take, keep] = way === "undo" ? [this.done, this.undone] : [this.undone, this.done];
    const next = take.pop();
    if (!next) return;
    keep.push(this.base);
    this.base = next;
    this.show();
  }

  private paintLoose(g: CanvasRenderingContext2D): void {
    const item = this.loose;
    if (!item) return;
    g.save();
    g.translate(item.x, item.y);
    g.rotate(item.turn);
    if (item.word) drawWord(g, item.word, item.size, item.color, FONT);
    else drawSticker(g, item.index, item.size, item.color);
    g.restore();
  }

  /** The loose sticker becomes part of the picture. */
  private stick(): void {
    if (!this.loose) return;
    this.remember();
    this.paintLoose(this.ink());
    this.loose = null;
    this.word = "";
    const input = this.root.querySelector<HTMLInputElement>(".pt-word input");
    if (input) input.value = "";
    this.fillMore();
  }

  /** Where the handle for size and turn sits, kept inside the picture. */
  private handle(item: Loose): [number, number] {
    const r = item.size * (item.word ? 0.35 + item.word.length * 0.2 : 0.62);
    const edge = this.unit * 0.09;
    const [x, y] = [item.x + Math.cos(item.turn + 0.6) * r, item.y + Math.sin(item.turn + 0.6) * r];
    return [Math.min(this.base.width - edge, Math.max(edge, x)), Math.min(this.base.height - edge, Math.max(edge, y))];
  }

  private show(): void {
    const g = this.view.getContext("2d")!;
    g.clearRect(0, 0, this.view.width, this.view.height);
    g.drawImage(this.base, 0, 0);
    if (this.loose) {
      this.paintLoose(g);
      const [x, y] = this.handle(this.loose);
      const r = this.unit * 0.075;
      g.fillStyle = "#d9482c";
      g.strokeStyle = "#fffaf0";
      g.lineWidth = r * 0.28;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.lineWidth = r * 0.2;
      g.beginPath();
      g.arc(x, y, r * 0.45, -2.4, 1.6);
      g.stroke();
    }
    this.root.querySelector<HTMLButtonElement>('[data-act="undo"]')!.disabled = this.done.length === 0 && !this.loose;
    this.root.querySelector<HTMLButtonElement>('[data-act="redo"]')!.disabled = this.undone.length === 0;
  }

  private spot(event: PointerEvent): [number, number] {
    const box = this.view.getBoundingClientRect();
    return [((event.clientX - box.left) / box.width) * this.view.width, ((event.clientY - box.top) / box.height) * this.view.height];
  }

  private down(event: PointerEvent): void {
    if (this.stroke || this.busy || event.button > 0) return;
    event.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.root.focus({ preventScroll: true });
    const [x, y] = this.spot(event);
    this.view.setPointerCapture(event.pointerId);
    this.stroke = { id: event.pointerId, x, y, mode: "draw", dx: 0, dy: 0 };
    if (this.loose) {
      const [hx, hy] = this.handle(this.loose);
      if (Math.hypot(hx - x, hy - y) < this.unit * 0.16) this.stroke.mode = "turn";
      else {
        // Anywhere else: take it along, far away it jumps there
        if (Math.hypot(this.loose.x - x, this.loose.y - y) > this.loose.size * (this.loose.word ? 1.6 : 0.75)) [this.loose.x, this.loose.y] = [x, y];
        this.stroke.mode = "move";
        [this.stroke.dx, this.stroke.dy] = [this.loose.x - x, this.loose.y - y];
        this.show();
      }
      return;
    }
    if (this.tool === "sticker") {
      this.put({ index: this.pick, word: "" });
      [this.loose!.x, this.loose!.y] = [x, y];
      this.stroke.mode = "move";
      return this.show();
    }
    if (this.tool === "word" || this.tool === "pattern") {
      this.stroke = null;
      return;
    }
    this.remember();
    if (this.tool === "fill") {
      this.flood(Math.floor(x), Math.floor(y));
      this.stroke = null;
    } else if (this.tool === "spray") {
      this.sprayAt = [x, y];
      this.spray();
      window.clearInterval(this.timer);
      this.timer = window.setInterval(() => this.spray(), 30);
    } else this.draw(x, y, x, y);
    this.show();
  }

  private move(event: PointerEvent): void {
    const stroke = this.stroke;
    if (!stroke || stroke.id !== event.pointerId) return;
    const [x, y] = this.spot(event);
    if (stroke.mode === "move" && this.loose) {
      this.loose.x = Math.min(this.base.width, Math.max(0, x + stroke.dx));
      this.loose.y = Math.min(this.base.height, Math.max(0, y + stroke.dy));
    } else if (stroke.mode === "turn" && this.loose) {
      const item = this.loose;
      const r = Math.max(8, Math.hypot(x - item.x, y - item.y));
      item.turn = Math.atan2(y - item.y, x - item.x) - 0.6;
      item.size = Math.min(this.unit * 2.4, Math.max(this.unit * 0.12, r / (item.word ? 0.35 + item.word.length * 0.2 : 0.62)));
    } else if (this.sprayAt) this.sprayAt = [x, y];
    else {
      for (const part of event.getCoalescedEvents?.() ?? [event]) {
        const [px, py] = this.spot(part);
        this.draw(stroke.x, stroke.y, px, py);
        [stroke.x, stroke.y] = [px, py];
      }
      if (stroke.x !== x || stroke.y !== y) this.draw(stroke.x, stroke.y, x, y);
    }
    [stroke.x, stroke.y] = [x, y];
    this.show();
  }

  private up(event: PointerEvent): void {
    if (this.stroke?.id !== event.pointerId) return;
    this.stroke = null;
    this.sprayAt = null;
    window.clearInterval(this.timer);
  }

  /** The point across the middle line, along the board or from side to side. */
  private across(x: number, y: number): [number, number] {
    return this.lying ? [x, this.base.height - y] : [this.base.width - x, y];
  }

  private draw(x0: number, y0: number, x1: number, y1: number): void {
    const g = this.ink();
    g.save();
    if (this.tool === "rub" && !this.solid) g.globalCompositeOperation = "destination-out";
    g.strokeStyle = this.tool === "rub" ? PAPER : this.color;
    g.lineWidth = Math.max(2, this.unit * SIZES[this.size]!);
    g.lineCap = "round";
    const line = (a: [number, number], b: [number, number]): void => {
      g.beginPath();
      g.moveTo(...a);
      g.lineTo(b[0] + 0.01, b[1]);
      g.stroke();
    };
    line([x0, y0], [x1, y1]);
    if (this.mirror) line(this.across(x0, y0), this.across(x1, y1));
    g.restore();
  }

  private spray(): void {
    if (!this.sprayAt) return;
    const g = this.ink();
    const r = this.unit * (0.05 + SIZES[this.size]! * 0.8);
    g.fillStyle = this.color;
    for (const [x, y] of this.mirror ? [this.sprayAt, this.across(...this.sprayAt)] : [this.sprayAt]) {
      for (let k = 0; k < 26 + r * 0.6; k += 1) {
        const a = Math.random() * Math.PI * 2;
        const d = r * Math.random() ** 0.7;
        const dot = Math.max(1, this.unit * 0.006 * (0.7 + Math.random()));
        g.beginPath();
        g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, dot, 0, Math.PI * 2);
        g.fill();
      }
    }
    this.show();
  }

  /** Fills everything of the same colour that hangs together. */
  private flood(x: number, y: number): void {
    const [w, h] = [this.base.width, this.base.height];
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const g = this.ink();
    const picture = g.getImageData(0, 0, w, h);
    const data = new Uint32Array(picture.data.buffer);
    const bytes = picture.data;
    const start = y * w + x;
    const [sr, sg, sb, sa] = [bytes[start * 4]!, bytes[start * 4 + 1]!, bytes[start * 4 + 2]!, bytes[start * 4 + 3]!];
    const like = (i: number): boolean => {
      const k = i * 4;
      return Math.abs(bytes[k + 3]! - sa) < 60 && (sa < 30 || Math.abs(bytes[k]! - sr) + Math.abs(bytes[k + 1]! - sg) + Math.abs(bytes[k + 2]! - sb) < 70);
    };
    const value = Number.parseInt(this.color.slice(1), 16);
    const next = (0xff000000 | ((value & 0xff) << 16) | (value & 0xff00) | (value >> 16)) >>> 0;
    const seen = new Uint8Array(w * h);
    const stack = [start];
    seen[start] = 1;
    const found: number[] = [];
    while (stack.length > 0) {
      const i = stack.pop()!;
      found.push(i);
      const px = i % w;
      if (px > 0 && !seen[i - 1] && like(i - 1)) { seen[i - 1] = 1; stack.push(i - 1); }
      if (px < w - 1 && !seen[i + 1] && like(i + 1)) { seen[i + 1] = 1; stack.push(i + 1); }
      if (i >= w && !seen[i - w] && like(i - w)) { seen[i - w] = 1; stack.push(i - w); }
      if (i < w * (h - 1) && !seen[i + w] && like(i + w)) { seen[i + w] = 1; stack.push(i + w); }
    }
    // One pixel over the edge, or a thin light line stays along every stroke
    for (const i of found) {
      data[i] = next;
      const px = i % w;
      if (px > 0 && !seen[i - 1]) data[i - 1] = next;
      if (px < w - 1 && !seen[i + 1]) data[i + 1] = next;
      if (i >= w && !seen[i - w]) data[i - w] = next;
      if (i < w * (h - 1) && !seen[i + w]) data[i + w] = next;
    }
    g.putImageData(picture, 0, 0);
  }

  /** The finished picture, upright and small enough to send. */
  private result(): { image: string; canvas: HTMLCanvasElement } {
    const [w, h] = ART_SIZE[this.job!.kind];
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [w, h];
    const g = canvas.getContext("2d", { willReadFrequently: true })!;
    if (this.lying) {
      g.translate(w, 0);
      g.rotate(Math.PI / 2);
    }
    g.drawImage(this.base, 0, 0);
    g.resetTransform();
    let image = canvas.toDataURL("image/png");
    for (const scale of [0.6, 0.35]) {
      if (image.length <= ART_CHARS) break;
      const small = document.createElement("canvas");
      [small.width, small.height] = [Math.round(w * scale), Math.round(h * scale)];
      small.getContext("2d")!.drawImage(canvas, 0, 0, small.width, small.height);
      g.clearRect(0, 0, w, h);
      g.imageSmoothingEnabled = false;
      g.drawImage(small, 0, 0, w, h);
      image = canvas.toDataURL("image/png");
    }
    return { image, canvas };
  }

  private async finish(): Promise<void> {
    if (!this.job) return;
    this.stick();
    this.show();
    const { image, canvas } = this.result();
    const job = this.job;
    this.busy = true;
    this.say("Wird gespeichert …");
    const why = await job.save(image, canvas);
    this.busy = false;
    if (this.job !== job) return;
    if (why) this.say(why);
    else this.close();
  }
}
