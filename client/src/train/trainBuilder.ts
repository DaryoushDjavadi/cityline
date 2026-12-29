/** Laying a line of the monorail: points on the map, stops among them, train and colour, with the finished track in view. */
import { cleanTrainLine, trackPoint, TRAIN_COLORS, TRAIN_MAX_POINTS, TRAIN_MODELS, trainTrack, type TrainLine, type TrainProblem } from "../../../shared/src/index.ts";
import { PointEditor, type PointHost } from "../ui/pointEditor.ts";

export interface TrainBuilderHost extends PointHost {
  /** Null = nothing against it. */
  problem: (line: TrainLine) => TrainProblem | null;
  /** To pay, below zero = money back. */
  cost: (line: TrainLine) => number;
  funds: () => number;
  /** Can people get on here? */
  stopFits: (x: number, z: number) => boolean;
  /** The line as it stands now, null while it has only one point; `at` marks what is wrong. */
  preview: (line: TrainLine | null, at: TrainProblem | null) => void;
  save: (line: TrainLine) => boolean;
}

const euro = (n: number): string => `${Math.abs(n).toLocaleString("de-DE")} €`;
const hex = (color: number): string => `#${color.toString(16).padStart(6, "0")}`;

export class TrainBuilder extends PointEditor<TrainBuilderHost> {
  private id = 1;
  private loop = false;
  private model = 0;
  private color = 0;
  private fresh = true;
  /** The last point became a stop by itself: the next one takes that over. */
  private byItself = false;
  private wrong: TrainProblem | null = null;

  constructor() { super(3); }

  open(line: TrainLine | null, id: number, host: TrainBuilderHost): void {
    this.close(false);
    this.id = id;
    this.fresh = !line;
    this.loop = line?.loop ?? false;
    this.model = line?.model ?? 0;
    this.color = line?.color ?? (id - 1) % TRAIN_COLORS.length;
    this.byItself = false;
    this.begin(host, "race-build train-build", `
      <div class="sk-build-top">
        <div class="sk-build-title"><b>${line ? "Linie ändern" : "Neue Linie"}</b><span data-r="hint" role="status"></span></div>
        <button type="button" class="sk-btn" data-a="undo">Rückgängig</button>
        <button type="button" class="sk-btn sk-exit" data-a="cancel">Verwerfen</button>
      </div>
      <div class="sk-build-low">
        <div class="sk-build-bar rb-picks">
          <div role="group" aria-label="Zug">${TRAIN_MODELS.map((model, i) => `<button type="button" class="sk-tool" data-model="${i}">${model.name}</button>`).join("")}</div>
          <div role="group" aria-label="Farbe" class="tb-colors">${TRAIN_COLORS.map((color, i) => `<button type="button" data-color="${i}" aria-label="Farbe ${i + 1}"><i style="background:${hex(color)}"></i></button>`).join("")}</div>
          <div><button type="button" class="sk-tool" data-loop>Rundkurs</button><button type="button" class="sk-tool" data-stop>Haltestelle</button></div>
        </div>
        <div class="sk-build-bar">
          <input type="text" maxlength="28" aria-label="Name der Linie" autocomplete="off">
          <button type="button" class="sk-tool sk-bad" data-a="remove">Punkt entfernen</button>
          <p data-r="sum"></p>
          <button type="button" class="sk-tool sk-ok" data-a="save">Bauen</button>
        </div>
      </div>`, line?.points ?? [], line?.name ?? `Linie ${id}`);
  }

  private line(): TrainLine | null {
    return cleanTrainLine({ id: this.id, name: this.root?.querySelector("input")?.value ?? "", points: this.points, loop: this.loop, model: this.model, color: this.color });
  }

  private get stops(): number {
    let sum = 0;
    for (let i = 2; i < this.points.length; i += 3) sum += this.points[i]!;
    return sum;
  }

  protected refuse(): string | null { return null; }

  protected hint(text = ""): void {
    this.root!.querySelector('[data-r="hint"]')!.textContent = text || this.wrong?.text || (this.chosen >= 0
      ? "Ziehen verschiebt den Punkt. „Haltestelle“ schaltet ihn um."
      : this.count === 0 ? "Tippe auf die Karte: Hier fängt die Linie an."
        : this.count === 1 ? "Weiter tippen: Die Bahn darf über Häuser, Straßen und Wasser."
          : this.stops < 2 ? "Es fehlt noch eine Haltestelle: Punkt antippen, dann „Haltestelle“."
            : "Weiter tippen verlängert, auf die Linie tippen setzt einen Punkt dazwischen.");
  }

  protected tapped(x: number, z: number, clientX: number, clientY: number): number[] | string {
    if (this.count >= TRAIN_MAX_POINTS) return `Mehr als ${TRAIN_MAX_POINTS} Punkte gehen nicht.`;
    const between = this.onLine(clientX, clientY);
    if (between > 0) {
      const next = [...this.points];
      next.splice(between * 3, 0, x, z, 0);
      return next;
    }
    const next = [...this.points];
    if (this.byItself && this.count > 1) next[next.length - 1] = 0;
    const stop = this.host!.stopFits(x, z);
    this.byItself = stop;
    return [...next, x, z, stop ? 1 : 0];
  }

  /** Tapped on the line itself: the point after which the new one belongs. */
  private onLine(clientX: number, clientY: number): number {
    const line = this.line();
    if (!line) return -1;
    const track = trainTrack(line);
    const { path } = track;
    const flat: number[] = [];
    for (let i = 0; i < path.x.length; i += 2) flat.push(path.x[i]!, path.z[i]!, 0);
    let near = 18;
    let at = -1;
    this.host!.screen(flat).forEach((spot, i) => {
      const d = spot ? Math.hypot(spot.x - clientX, spot.y - clientY) : Infinity;
      if (d < near) [near, at] = [d, i * 2 * path.step];
    });
    if (at < 0) return -1;
    // Marks of the own points; an open line carries one more at each end
    const marks = line.loop ? path.marks : path.marks.slice(1, -1);
    return marks.filter((mark) => mark < at).length;
  }

  protected act(name: string): void {
    const host = this.host;
    if (!host) return;
    if (name === "undo") {
      this.byItself = false;
      this.undo();
    } else if (name === "cancel") this.close();
    else if (name === "remove") {
      this.byItself = false;
      this.removePoint();
    } else if (name === "save") {
      const line = this.line();
      if (!line || this.wrong) return;
      if (host.save(line)) this.close(false);
    }
  }

  protected clicked(button: HTMLButtonElement): void {
    const { model, color } = button.dataset;
    if (model) this.model = Number(model);
    if (color) this.color = Number(color);
    if ("loop" in button.dataset) this.loop = !this.loop;
    if ("stop" in button.dataset && this.chosen >= 0) {
      const next = [...this.points];
      const k = this.chosen * 3;
      if (!next[k + 2] && !this.host!.stopFits(next[k]!, next[k + 1]!)) return this.hint("Haltestellen brauchen freien, trockenen Boden neben der Straße.");
      next[k + 2] = next[k + 2] ? 0 : 1;
      this.byItself = false;
      return this.lay(next);
    }
    this.paint();
  }

  protected moving(): void { this.check(); }

  private check(): void {
    const host = this.host!;
    const line = this.line();
    this.wrong = line ? host.problem(line) : null;
    host.preview(line, this.wrong);
    this.hint();
    const cost = line ? host.cost(line) : 0;
    const poor = cost > host.funds();
    const sum = this.root!.querySelector<HTMLElement>('[data-r="sum"]')!;
    sum.textContent = !line ? "" : `${Math.round(trainTrack(line).path.length)} m, ${poor ? "zu teuer: " : cost < 0 ? "gibt zurück: " : ""}${euro(cost)}`;
    sum.classList.toggle("tb-poor", poor);
    this.able("save", !!line && !this.wrong && !poor && this.stops > 1);
  }

  protected paint(): void {
    if (!this.root || !this.host) return;
    this.host.show(this.points, this.chosen);
    this.check();
    const press = (selector: string, on: (button: HTMLButtonElement) => boolean): void => {
      for (const button of this.root!.querySelectorAll<HTMLButtonElement>(selector)) button.setAttribute("aria-pressed", String(on(button)));
    };
    press("[data-model]", (b) => Number(b.dataset.model) === this.model);
    press("[data-color]", (b) => Number(b.dataset.color) === this.color);
    press("[data-loop]", () => this.loop);
    press("[data-stop]", () => this.chosen >= 0 && this.points[this.chosen * 3 + 2] === 1);
    this.root.querySelector<HTMLButtonElement>("[data-stop]")!.disabled = this.chosen < 0;
    this.root.querySelector<HTMLButtonElement>("[data-loop]")!.disabled = this.count < 3;
    this.root.querySelector('[data-a="save"]')!.textContent = this.fresh ? "Bauen" : "Speichern";
    this.able("undo", this.history.length > 0);
    this.able("remove", this.count > 0);
  }
}

/** Middle of the line, for the camera. */
export function lineMiddle(line: TrainLine): { x: number; z: number } {
  const track = trainTrack(line);
  return trackPoint(track, track.path.length / 2);
}
