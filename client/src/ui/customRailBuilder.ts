/** Laying a custom rail: the same editor as for boat routes, plus the height of each point, the profile and the paint. */
import {
  CUSTOM_RAIL_MAX_H,
  CUSTOM_RAIL_MAX_POINTS,
  CUSTOM_RAIL_MIN_H,
  CUSTOM_RAIL_MIN_POINTS,
  RAIL_PROFILE_INFO,
  RAIL_PROFILES,
  SKATE_PAINTS,
  type CustomRail,
  type CustomRailPoint,
  type RailProfile,
} from "../../../shared/src/index.ts";
import { PointEditor, type PointHost } from "./pointEditor.ts";

export interface CustomRailBuilderHost {
  canvas: HTMLCanvasElement;
  pick: PointHost["pick"];
  /** Pull an anchor onto the end of a Manual Pad nearby. */
  snapAnchor?: (x: number, z: number, h: number) => { x: number; z: number; h: number };
  screen: (points: readonly CustomRailPoint[]) => ({ x: number; y: number } | null)[];
  draft: (rail: CustomRail | null, hideId: number | null, activeIdx: number) => void;
  save: (rail: CustomRail) => boolean;
  remove: (id: number) => void;
  onClose: () => void;
}

const hex = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const round2 = (v: number): number => Math.round(v * 100) / 100;
/** x, z, height. */
const STRIDE = 3;
const HEIGHT = 0.75;
/** So close to the line on the screen a tap puts a point in between. */
const ON_LINE = 22;

const anchors = (points: readonly number[]): CustomRailPoint[] =>
  Array.from({ length: points.length / STRIDE }, (_, i) => ({ x: round2(points[i * STRIDE]!), z: round2(points[i * STRIDE + 1]!), h: points[i * STRIDE + 2]! }));

/** The stretch of the line under this place of the screen, -1 = none. */
export function railLegAt(knobs: readonly ({ x: number; y: number } | null)[], x: number, y: number, reach = ON_LINE): { leg: number; share: number } {
  let found = { leg: -1, share: 0 };
  let near = reach;
  for (let i = 0; i < knobs.length - 1; i += 1) {
    const [a, b] = [knobs[i], knobs[i + 1]];
    if (!a || !b) continue;
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const long = dx * dx + dy * dy;
    if (long < 4) continue;
    const share = clamp(((x - a.x) * dx + (y - a.y) * dy) / long, 0, 1);
    const d = Math.hypot(x - a.x - dx * share, y - a.y - dy * share);
    if (d < near) [near, found] = [d, { leg: i, share }];
  }
  return found;
}

export class CustomRailBuilder extends PointEditor<PointHost> {
  private outer: CustomRailBuilderHost | null = null;
  private id = 1;
  private existing = false;
  private profile: RailProfile = "square";
  private color = 0;
  private smooth = false;
  /** Points as they were when a hand took the slider. */
  private sliding: number[] | null = null;

  constructor() {
    super(STRIDE);
    for (const key of ["KeyE", "Equal", "NumpadAdd", "PageUp"]) this.keys[key] = "hup";
    for (const key of ["KeyQ", "Minus", "NumpadSubtract", "PageDown"]) this.keys[key] = "hdown";
  }

  open(existing: CustomRail | null, id: number, host: CustomRailBuilderHost, initialAnchor?: { x: number; z: number }): void {
    this.close(false);
    this.outer = host;
    this.id = existing?.id ?? id;
    this.existing = existing !== null;
    this.profile = existing?.profile ?? "square";
    this.color = existing?.color ?? 0;
    this.smooth = existing?.smooth ?? false;
    this.sliding = null;
    const start = existing
      ? existing.points.flatMap((p) => [p.x, p.z, p.h])
      : initialAnchor ? [-5, 5].flatMap((d) => [round2(initialAnchor.x + d), round2(initialAnchor.z), HEIGHT]) : [];
    this.begin({
      canvas: host.canvas,
      pick: host.pick,
      screen: (points) => host.screen(anchors(points)),
      show: (points) => (points ? this.draw() : host.draft(null, null, -1)),
      close: host.onClose,
    }, "race-build cr-build", `
      <div class="sk-build-top">
        <div class="sk-build-title"><b>${existing ? "Custom Rail ändern" : "Neue Custom Rail"}</b><span data-r="hint" role="status"></span></div>
        <button type="button" class="sk-btn" data-a="undo">Rückgängig</button>
        <button type="button" class="sk-btn sk-exit" data-a="cancel">Verwerfen</button>
      </div>
      <div class="sk-build-low">
        <div class="sk-build-bar rb-picks cr-picks">
          <div role="group" aria-label="Form der Stange">${RAIL_PROFILES.map((p) => `<button type="button" class="sk-tool" data-prof="${p}">${RAIL_PROFILE_INFO[p].short}</button>`).join("")}<button type="button" class="sk-tool" data-a="smooth" aria-pressed="false">Kurve</button></div>
          <div><span class="sk-swatches cr-swatches" role="group" aria-label="Farbe">${SKATE_PAINTS.map((p, i) => `<button type="button" data-c="${i}" aria-label="${p.name}" style="--c:${hex(p.hex)}"></button>`).join("")}</span></div>
        </div>
        <div class="sk-build-bar cr-height">
          <span>Höhe</span>
          <button type="button" class="sk-tool" data-a="hdown" aria-label="Tiefer">−</button>
          <input type="range" min="${CUSTOM_RAIL_MIN_H}" max="${CUSTOM_RAIL_MAX_H}" step="0.05" aria-label="Höhe des Punkts">
          <button type="button" class="sk-tool" data-a="hup" aria-label="Höher">+</button>
          <b data-r="high"></b>
        </div>
        <div class="sk-build-bar">
          ${existing ? `<button type="button" class="sk-tool sk-bad" data-a="drop">Rail löschen</button>` : ""}
          <button type="button" class="sk-tool sk-bad" data-a="remove">Entfernen</button>
          <p data-r="sum"></p>
          <button type="button" class="sk-tool sk-ok" data-a="save">Speichern</button>
        </div>
      </div>`, start, "");
    const slider = this.root!.querySelector("input")!;
    slider.addEventListener("input", () => {
      this.sliding ??= [...this.points];
      this.raise(Number(slider.value));
    });
    slider.addEventListener("change", () => {
      if (this.sliding) this.lay(this.points, this.sliding);
      this.sliding = null;
      // Keys belong to the editor again
      slider.blur();
    });
  }

  private part(name: string): HTMLElement {
    return this.root!.querySelector<HTMLElement>(`[data-r="${name}"]`)!;
  }

  /** The point the height is about: the chosen one, otherwise the last. */
  private get grip(): number { return this.chosen >= 0 ? this.chosen : this.count - 1; }

  private rail(): CustomRail | null {
    return this.count === 0 ? null : { id: this.id, profile: this.profile, color: this.color, ...(this.smooth ? { smooth: true } : {}), points: anchors(this.points) };
  }

  private draw(): void {
    this.outer!.draft(this.rail(), this.existing ? this.id : null, this.grip);
  }

  protected refuse(): string | null { return null; }

  protected hint(text = ""): void {
    const keys = window.matchMedia("(pointer: coarse)").matches ? " +/− = Höhe." : " Q und E ändern die Höhe.";
    this.part("hint").textContent = text || (this.chosen >= 0
      ? `Ziehen verschiebt den Punkt. Daneben tippen lässt ihn los.${keys}`
      : this.count === 0 ? "Tippe auf die Karte: Hier fängt die Stange an." : this.count < CUSTOM_RAIL_MIN_POINTS ? "Tippe dorthin, wo es weitergeht." : `Weiter tippen, Punkte ziehen, oder auf die Stange tippen für einen Punkt dazwischen.${keys}`);
  }

  protected tapped(x: number, z: number, clientX: number, clientY: number): number[] | string {
    if (this.count >= CUSTOM_RAIL_MAX_POINTS) return `Mehr als ${CUSTOM_RAIL_MAX_POINTS} Punkte gehen nicht.`;
    const { leg, share } = railLegAt(this.host!.screen(this.points), clientX, clientY);
    const high = (i: number): number => this.points[i * STRIDE + 2] ?? HEIGHT;
    const next = [...this.points];
    if (leg >= 0) next.splice((leg + 1) * STRIDE, 0, round2(x), round2(z), round2(high(leg) + (high(leg + 1) - high(leg)) * share));
    else {
      const h = high(this.count - 1);
      const spot = this.outer!.snapAnchor?.(x, z, h) ?? { x, z, h };
      next.push(round2(spot.x), round2(spot.z), spot.h);
    }
    return next;
  }

  protected moving(): void {
    const k = this.chosen * STRIDE;
    const spot = this.outer!.snapAnchor?.(this.points[k]!, this.points[k + 1]!, this.points[k + 2]!);
    if (spot) this.points.splice(k, STRIDE, spot.x, spot.z, spot.h);
    this.draw();
    this.paintHeight();
  }

  /** Changes the height of the point at hand without a step to undo. */
  private raise(h: number): void {
    if (this.count === 0) return;
    this.points = [...this.points];
    this.points[this.grip * STRIDE + 2] = round2(clamp(h, CUSTOM_RAIL_MIN_H, CUSTOM_RAIL_MAX_H));
    this.draw();
    this.paintHeight();
  }

  protected act(name: string): void {
    const host = this.outer;
    if (!host || !this.active) return;
    if (name === "undo") this.undo();
    else if (name === "cancel") this.close();
    else if (name === "remove") this.removePoint();
    else if (name === "hup" || name === "hdown") {
      if (this.count === 0) return;
      const from = this.points;
      this.raise(from[this.grip * STRIDE + 2]! + (name === "hup" ? 0.2 : -0.2));
      this.lay(this.points, from);
    } else if (name === "smooth") {
      this.smooth = !this.smooth;
      this.paint();
    } else if (name === "drop") {
      // Asks once more on the button itself
      const button = this.root!.querySelector<HTMLButtonElement>('[data-a="drop"]')!;
      if (button.dataset.sure) {
        this.close(false);
        host.remove(this.id);
        host.onClose();
      } else {
        button.dataset.sure = "1";
        button.textContent = "Wirklich löschen?";
      }
    } else if (name === "save") {
      const rail = this.rail();
      if (rail && this.count >= CUSTOM_RAIL_MIN_POINTS && host.save(rail)) this.close();
    }
  }

  protected clicked(button: HTMLButtonElement): void {
    if (button.dataset.prof) this.profile = button.dataset.prof as RailProfile;
    else if (button.dataset.c !== undefined) this.color = Number(button.dataset.c);
    else return;
    this.paint();
  }

  private paintHeight(): void {
    const h = this.points[this.grip * STRIDE + 2];
    const slider = this.root!.querySelector<HTMLInputElement>('input[type="range"]')!;
    slider.disabled = h === undefined;
    if (h !== undefined) slider.value = String(h);
    this.part("high").textContent = h === undefined ? "" : `${h.toFixed(2).replace(".", ",")} m`;
    this.able("hup", h !== undefined && h < CUSTOM_RAIL_MAX_H);
    this.able("hdown", h !== undefined && h > CUSTOM_RAIL_MIN_H);
  }

  protected paint(): void {
    if (!this.root || !this.host) return;
    this.draw();
    this.hint();
    this.paintHeight();
    for (const button of this.root.querySelectorAll<HTMLElement>("[data-prof]")) button.setAttribute("aria-pressed", String(button.dataset.prof === this.profile));
    for (const button of this.root.querySelectorAll<HTMLElement>("[data-c]")) button.setAttribute("aria-pressed", String(Number(button.dataset.c) === this.color));
    this.root.querySelector('[data-a="smooth"]')!.setAttribute("aria-pressed", String(this.smooth));
    this.part("sum").textContent = this.count < CUSTOM_RAIL_MIN_POINTS ? "" : `${this.count} von ${CUSTOM_RAIL_MAX_POINTS} Punkten`;
    this.able("undo", this.history.length > 0);
    this.able("remove", this.count > 0);
    this.able("save", this.count >= CUSTOM_RAIL_MIN_POINTS);
  }
}
