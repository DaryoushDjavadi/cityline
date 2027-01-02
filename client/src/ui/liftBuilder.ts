/**
 * Editing an existing chairlift: drag pylons/stations, add a station at one of the marked places, extend the lift to
 * another summit or let a second lift branch off, tap the rope to insert pylons, or reset to auto towers.
 * Shares the .sk-build bar grammar with RunBuilder and SkateBuilder.
 */
import { LIFT_MAX_NODES } from "../../../shared/src/index.ts";

export interface LiftNodeDraft {
  x: number;
  z: number;
  /** 0 = pylon, 1 = mid station */
  type: 0 | 1;
}

export interface LiftEditDraft {
  summitCell: number;
  /** Valley station cell. Missing = the lift's current valley. */
  valleyCell?: number;
  /** null = automatic towers; array = explicit interior nodes (valley -> ... -> summit). */
  nodes: LiftNodeDraft[] | null;
}

export interface LiftEditCheck {
  ok: boolean;
  reason: string | null;
  span: number;
  gain: number;
  cost: number;
}

export interface LiftBuilderHost {
  canvas: HTMLCanvasElement;
  liftName: string;
  /** Valley station cell and world coords of the lift as it stands. */
  valleyCell: number;
  valley: { x: number; z: number };
  /** Resolve summit cell <-> world coords. */
  cellWorld: (cell: number) => { x: number; z: number };
  /** Pick ground world coords under screen pointer. */
  pick: (clientX: number, clientY: number) => { x: number; z: number } | null;
  /** Pick a free land cell under screen pointer (for summit or mid station). */
  pickCell: (clientX: number, clientY: number) => number | null;
  /** Project all stops (valley, ...nodes, summit) to screen coordinates. */
  screen: (draft: LiftEditDraft) => Array<{ x: number; y: number } | null>;
  /** Update the live 3D lift preview. */
  preview: (draft: LiftEditDraft | null, valid: boolean) => void;
  /** Validate and compute prorated cost. */
  validate: (draft: LiftEditDraft) => LiftEditCheck;
  /** Commit the liftEdit command. Returns true if accepted. */
  save: (draft: LiftEditDraft) => boolean;
  /** Called when the editor closes. */
  close: () => void;
  /** Automatic towers between two station cells. */
  towers: (from: number, to: number) => LiftNodeDraft[];
  /** A second lift from this intermediate station; `changed` = the draft has to be saved first. */
  branch: (draft: LiftEditDraft, changed: boolean, station: { x: number; z: number }) => void;
  /** Optional hint toast. */
  flash?: (msg: string) => void;
}

const GRAB = 28;
/** Shorter extensions only move the summit station. */
const EXTEND_MIN = 35;

/** What a tap on the slope does: choose a place for a station, a new summit, or the station a second lift starts at. */
type LiftMode = "" | "station" | "summit" | "extend" | "branch";

const HINTS: Record<Exclude<LiftMode, "">, string> = {
  station: "Tippe auf ein Plus. Dort passt eine Zwischenstation hin.",
  summit: "Fährt derselbe Lift weiter oder startet unterwegs ein zweiter?",
  extend: "Tippe auf den neuen Gipfel. Der alte wird zur Zwischenstation.",
  branch: "Wo startet der zweite Lift? Tippe auf eine Station (Z) oder ein Plus.",
};
const START = { mouse: 5, touch: 12 };

function cloneDraft(d: LiftEditDraft): LiftEditDraft {
  return { summitCell: d.summitCell, ...(d.valleyCell !== undefined ? { valleyCell: d.valleyCell } : {}), nodes: d.nodes ? d.nodes.map((n) => ({ ...n })) : null };
}

export class LiftBuilder {
  active = false;
  private host: LiftBuilderHost | null = null;
  private draft: LiftEditDraft = { summitCell: -1, nodes: null };
  private seededNodes: LiftNodeDraft[] = [];
  private history: LiftEditDraft[] = [];
  /** -1 = none, 0..n-1 = interior node index, "summit" = summit station, "valley" = valley station */
  private chosen: number | "summit" | "valley" = -1;
  private mode: LiftMode = "";
  /** Drafts with one more station, each at a place where it fits. */
  private places: Array<{ draft: LiftEditDraft; index: number; x: number; z: number }> = [];
  private root: HTMLDivElement | null = null;
  private svg: SVGSVGElement | null = null;
  private drag: { id: number; target: number | "summit" | "valley"; sx: number; sy: number; dx: number; dy: number; moved: boolean; from: LiftEditDraft } | null = null;
  private tap: { id: number; x: number; y: number } | null = null;
  private readonly fingers = new Set<number>();

  open(initial: LiftEditDraft, seededAutoNodes: LiftNodeDraft[], host: LiftBuilderHost, mode: LiftMode = ""): void {
    this.close(false);
    this.active = true;
    this.host = host;
    this.draft = cloneDraft(initial);
    this.seededNodes = seededAutoNodes.map((n) => ({ ...n }));
    this.history = [];
    this.chosen = -1;
    this.mode = "";
    this.places = [];
    document.body.classList.add("skate-build");

    // Lightweight SVG overlay for crisp draggable pylon/station handles on phone & PC
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:18;";
    document.body.append(svg);
    this.svg = svg;

    const root = document.createElement("div");
    root.className = "sk-build run-build lift-build";
    root.innerHTML = `
      <div class="sk-build-top">
        <div class="sk-build-title"><b>Lift bearbeiten · ${host.liftName}</b><span data-r="hint"></span></div>
        <button type="button" class="sk-btn" data-a="undo">Rückgängig</button>
        <button type="button" class="sk-btn sk-exit" data-a="cancel">Verwerfen</button>
      </div>
      <div class="sk-build-low">
        <div class="sk-piece" data-r="piece" hidden>
          <div class="sk-piece-name"><b data-r="name"></b><span data-r="note"></span></div>
          <div class="sk-piece-acts">
            <button type="button" class="sk-tool sk-ok" data-a="extend" hidden>Lift verlängern</button>
            <button type="button" class="sk-tool sk-ok" data-a="branch" hidden>Zweiter Lift</button>
            <button type="button" class="sk-tool" data-a="back" hidden>Zurück</button>
            <button type="button" class="sk-tool" data-a="from-here" hidden>Lift von hier</button>
            <button type="button" class="sk-tool" data-a="toggle-kind">Als Zwischenstation</button>
            <button type="button" class="sk-tool sk-bad" data-a="remove">Entfernen</button>
            <button type="button" class="sk-tool sk-ok" data-a="done">Fertig</button>
          </div>
        </div>
        <div class="sk-build-bar">
          <button type="button" class="sk-tool" data-a="station">Station dazu</button>
          <button type="button" class="sk-tool" data-a="summit">Weiterer Gipfel</button>
          <button type="button" class="sk-tool" data-a="auto">Automatisch</button>
          <p data-r="sum"></p>
          <button type="button" class="sk-tool sk-ok" data-a="save">Speichern</button>
        </div>
      </div>`;
    document.body.append(root);
    this.root = root;
    root.addEventListener("click", this.onClick);
    host.canvas.addEventListener("pointerdown", this.onDown, true);
    host.canvas.addEventListener("contextmenu", this.onContextMenu, true);
    window.addEventListener("pointermove", this.onMove, true);
    window.addEventListener("pointerup", this.onUp, true);
    window.addEventListener("pointercancel", this.onUp, true);
    window.addEventListener("keydown", this.onKey, true);
    this.setMode(mode);
  }

  close(tell = true): void {
    if (!this.active) return;
    this.active = false;
    const host = this.host!;
    document.body.classList.remove("skate-build");
    this.root?.remove();
    this.root = null;
    this.svg?.remove();
    this.svg = null;
    host.canvas.removeEventListener("pointerdown", this.onDown, true);
    host.canvas.removeEventListener("contextmenu", this.onContextMenu, true);
    window.removeEventListener("pointermove", this.onMove, true);
    window.removeEventListener("pointerup", this.onUp, true);
    window.removeEventListener("pointercancel", this.onUp, true);
    window.removeEventListener("keydown", this.onKey, true);
    this.drag = null;
    this.tap = null;
    this.fingers.clear();
    host.preview(null, true);
    this.host = null;
    if (tell) host.close();
  }

  /** Call once per animation frame while active so handles track the moving camera. */
  renderOverlay(): void {
    if (!this.active || !this.host || !this.svg) return;
    const pts = this.onScreen();
    const nodes = this.activeNodes();
    const parts: string[] = [];
    // Dashed guide line connecting stations & nodes
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      if (!a || !b) continue;
      parts.push(`<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="#f8efe2" stroke-width="2.5" stroke-dasharray="6 5" stroke-opacity="0.85"/>`);
    }
    // Knobs: 0 = valley (fixed), 1..nodes.length = interior, last = summit
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i];
      if (!p) continue;
      const isValley = i === 0;
      const isSummit = i === pts.length - 1;
      const nodeIdx = i - 1;
      const isMid = !isValley && !isSummit && nodes[nodeIdx]?.type === 1;
      const selected = (isSummit && this.chosen === "summit") || (isValley && this.chosen === "valley") || (!isValley && !isSummit && this.chosen === nodeIdx);
      const r = isValley || isSummit || isMid ? 14 : 8;
      const fill = isValley ? "#4d6f9a" : isSummit ? "#e05a47" : isMid ? "#e3a73b" : "#3a8f85";
      const stroke = selected ? "#fff8d6" : "#22242a";
      const sw = selected ? 3.5 : 2;
      parts.push(`<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`);
      if (isSummit || isMid || isValley) {
        const label = isSummit ? "G" : isValley ? "T" : "Z";
        parts.push(`<text x="${p.x.toFixed(1)}" y="${(p.y + 5).toFixed(1)}" text-anchor="middle" font-size="14" font-weight="700" fill="#fffaf0" font-family="system-ui,sans-serif">${label}</text>`);
      }
    }
    // Places for a new station: big plus signs, only where one fits
    for (const { x, y } of this.placesOnScreen()) {
      parts.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="17" fill="#f5b93a" stroke="#fffaf0" stroke-width="3"/><path d="M${(x - 8).toFixed(1)} ${y.toFixed(1)}h16M${x.toFixed(1)} ${(y - 8).toFixed(1)}v16" stroke="#30232d" stroke-width="3.5" stroke-linecap="round"/>`);
    }
    this.svg.innerHTML = parts.join("");
  }

  /** All stops as drawn, also while the towers are still the automatic ones. */
  private onScreen(): Array<{ x: number; y: number } | null> {
    return this.host!.screen({ ...this.draft, nodes: this.activeNodes() });
  }

  /** Marked places the player can tell apart: none on top of a station or of the one before. */
  private placesOnScreen(): Array<{ x: number; y: number; place: number }> {
    if (this.places.length === 0) return [];
    const nodes = this.activeNodes();
    const stops = this.onScreen();
    const taken = stops.filter((p, i) => p && (i === 0 || i === stops.length - 1 || nodes[i - 1]?.type === 1)) as Array<{ x: number; y: number }>;
    const spots = this.host!.screen({ ...this.draft, nodes: this.places.map((at) => ({ x: at.x, z: at.z, type: 1 as const }))});
    const out: Array<{ x: number; y: number; place: number }> = [];
    for (let i = 0; i < this.places.length; i += 1) {
      const p = spots[i + 1];
      if (!p || [...taken, ...out].some((at) => Math.hypot(at.x - p.x, at.y - p.y) < 42)) continue;
      out.push({ ...p, place: i });
    }
    return out;
  }

  /** Every tower and every longer gap, kept where a station is allowed. */
  private findPlaces(): typeof this.places {
    const host = this.host!;
    const nodes = this.activeNodes();
    const found: typeof this.places = [];
    const attempt = (list: LiftNodeDraft[], index: number): void => {
      const draft = { ...cloneDraft(this.draft), nodes: list };
      if (list.length <= LIFT_MAX_NODES && host.validate(draft).ok) found.push({ draft, index, x: list[index]!.x, z: list[index]!.z });
    };
    const stops = [host.cellWorld(this.draft.valleyCell ?? host.valleyCell), ...nodes, host.cellWorld(this.draft.summitCell)];
    for (let i = 0; i < stops.length - 1; i += 1) {
      const a = stops[i]!;
      const b = stops[i + 1]!;
      if (i > 0 && nodes[i - 1]!.type === 0) attempt(nodes.map((n, k) => ({ ...n, type: k === i - 1 ? 1 : n.type })), i - 1);
      if (Math.hypot(b.x - a.x, b.z - a.z) < 30) continue;
      const between: LiftNodeDraft = { x: Math.round((a.x + b.x) * 5) / 10, z: Math.round((a.z + b.z) * 5) / 10, type: 1 };
      attempt([...nodes.slice(0, i), between, ...nodes.slice(i)].map((n) => ({ ...n })), i);
    }
    return found;
  }

  private setMode(mode: LiftMode): void {
    if (mode !== "") this.chosen = -1;
    this.places = mode === "station" || mode === "branch" ? this.findPlaces() : [];
    this.mode = mode;
    const mids = this.activeNodes().flatMap((n, i) => (n.type === 1 ? [i] : []));
    if (this.places.length === 0 && (mode === "station" || (mode === "branch" && mids.length === 0))) {
      this.mode = "";
      this.host!.flash?.(this.host!.validate(this.draft).reason ?? "Auf dieser Strecke passt keine weitere Station. Verlängere den Lift oder zieh ihn woanders hin.");
    }
    this.paint();
  }

  private pickStation(x: number, y: number): void {
    let best: { place?: number; node?: number } | null = null;
    let near = 32;
    const look = (p: { x: number; y: number } | null | undefined, what: { place?: number; node?: number }): void => {
      const d = p ? Math.hypot(p.x - x, p.y - y) : Infinity;
      if (d < near) [near, best] = [d, what];
    };
    for (const at of this.placesOnScreen()) look(at, { place: at.place });
    const stops = this.onScreen();
    this.activeNodes().forEach((n, i) => { if (n.type === 1) look(stops[i + 1], { node: i }); });
    const hit = best as { place?: number; node?: number } | null;
    if (!hit) {
      this.host!.flash?.("Tippe genau auf ein Plus.");
      return;
    }
    if (hit.place !== undefined) {
      const { draft, index } = this.places[hit.place]!;
      this.pushHistory();
      this.draft = draft;
      this.chosen = index;
    } else this.chosen = hit.node!;
    this.setMode("");
  }

  /** The lift goes on to another summit: the old one becomes a station, the new part gets its own towers. */
  private extendTo(cell: number | null): void {
    const host = this.host!;
    const old = this.draft.summitCell;
    if (cell === null || cell === old) return;
    const from = host.cellWorld(old);
    const to = host.cellWorld(cell);
    const round = (v: number): number => Math.round(v * 10) / 10;
    const kept = this.activeNodes().map((n) => ({ ...n }));
    const tries: Array<LiftNodeDraft[] | null> = [];
    if (Math.hypot(to.x - from.x, to.z - from.z) >= EXTEND_MIN) {
      const station: LiftNodeDraft = { x: round(from.x), z: round(from.z), type: 1 };
      tries.push([...kept, station, ...host.towers(old, cell)], [...kept, station]);
    } else tries.push(this.draft.nodes ? kept : null);
    let reason: string | null = null;
    for (const nodes of tries) {
      if (nodes && nodes.length > LIFT_MAX_NODES) {
        reason ??= `Maximal ${LIFT_MAX_NODES} Punkte pro Lift.`;
        continue;
      }
      const draft: LiftEditDraft = { ...cloneDraft(this.draft), summitCell: cell, nodes };
      const check = host.validate(draft);
      if (check.ok) {
        this.pushHistory();
        this.draft = draft;
        this.reseed();
        this.chosen = "summit";
        this.setMode("");
        return;
      }
      reason ??= check.reason;
    }
    host.flash?.(reason ?? "Dorthin geht es nicht.");
  }

  /** Automatic towers follow the stations. */
  private reseed(): void {
    if (!this.draft.nodes) this.seededNodes = this.host!.towers(this.draft.valleyCell ?? this.host!.valleyCell, this.draft.summitCell);
  }

  private part(name: string): HTMLElement {
    return this.root!.querySelector<HTMLElement>(`[data-r="${name}"]`)!;
  }

  private activeNodes(): LiftNodeDraft[] {
    return this.draft.nodes ?? this.seededNodes;
  }

  private ensureEditableNodes(): LiftNodeDraft[] {
    if (!this.draft.nodes) {
      this.draft.nodes = this.seededNodes.map((n) => ({ ...n }));
    }
    return this.draft.nodes;
  }

  private pushHistory(from = this.draft): void {
    this.history.push(cloneDraft(from));
    if (this.history.length > 30) this.history.shift();
  }

  private paint(): void {
    if (!this.root || !this.host) return;
    const check = this.host.validate(this.draft);
    this.host.preview(this.draft, check.ok);
    this.renderOverlay();

    this.part("hint").textContent = this.mode
      ? HINTS[this.mode]
      : window.matchMedia("(pointer: coarse)").matches
        ? "Stationen und Pfosten ziehen · Auf das Seil tippen für einen Pfosten dazwischen · Speichern oder Verwerfen beendet"
        : "Stationen und Pfosten ziehen · Auf das Seil tippen für einen Pfosten dazwischen · Esc verwirft";

    const sum = this.part("sum");
    if (check.ok) {
      const costTxt = check.cost > 0 ? ` · +${check.cost} €` : " · 0 €";
      sum.textContent = `${Math.round(check.span)} m · +${Math.round(check.gain)} m${costTxt}`;
      sum.style.color = "";
    } else {
      sum.textContent = check.reason ?? "Ungültige Liftstrecke";
      sum.style.color = "#f28b7d";
    }

    const saveBtn = this.root.querySelector<HTMLButtonElement>('[data-a="save"]')!;
    saveBtn.disabled = !check.ok;
    const undoBtn = this.root.querySelector<HTMLButtonElement>('[data-a="undo"]')!;
    undoBtn.disabled = this.history.length === 0;
    const button = (act: string): HTMLButtonElement => this.root!.querySelector<HTMLButtonElement>(`[data-a="${act}"]`)!;
    button("station").setAttribute("aria-pressed", String(this.mode === "station"));
    button("summit").setAttribute("aria-pressed", String(this.mode === "summit" || this.mode === "extend" || this.mode === "branch"));
    for (const act of ["extend", "branch", "back"]) button(act).hidden = this.mode !== "summit";
    button("done").hidden = this.mode === "summit";
    const mid = typeof this.chosen === "number" ? this.activeNodes()[this.chosen] : undefined;
    button("from-here").hidden = mid?.type !== 1;
    button("from-here").disabled = !check.ok;

    const piece = this.part("piece");
    const nodes = this.activeNodes();
    if (this.mode === "summit") {
      piece.hidden = false;
      this.part("name").textContent = "Weiterer Gipfel";
      this.part("note").textContent = "Verlängern: ein Lift, alter Gipfel wird Station. Zweiter Lift: startet an einer Zwischenstation.";
      button("toggle-kind").hidden = true;
      button("remove").hidden = true;
    } else if (this.chosen === "valley") {
      piece.hidden = false;
      this.part("name").textContent = "Talstation";
      this.part("note").textContent = "Ziehen, auch auf einen anderen Berg";
      this.root.querySelector<HTMLButtonElement>('[data-a="toggle-kind"]')!.hidden = true;
      this.root.querySelector<HTMLButtonElement>('[data-a="remove"]')!.hidden = true;
    } else if (this.chosen === "summit") {
      piece.hidden = false;
      this.part("name").textContent = "Gipfelstation";
      this.part("note").textContent = "Ziehen, auch auf einen anderen Berg";
      this.root.querySelector<HTMLButtonElement>('[data-a="toggle-kind"]')!.hidden = true;
      this.root.querySelector<HTMLButtonElement>('[data-a="remove"]')!.hidden = true;
    } else if (typeof this.chosen === "number" && this.chosen >= 0 && this.chosen < nodes.length) {
      const n = nodes[this.chosen]!;
      piece.hidden = false;
      this.part("name").textContent = `${n.type === 1 ? "Zwischenstation" : "Pfosten"} ${nodes.slice(0, this.chosen + 1).filter((other) => other.type === n.type).length}`;
      this.part("note").textContent = n.type === 1 ? "Ziehen zum Verschieben. Von hier kann ein zweiter Lift starten." : "Ziehen zum Verschieben";
      const tk = this.root.querySelector<HTMLButtonElement>('[data-a="toggle-kind"]')!;
      tk.hidden = false;
      tk.textContent = n.type === 1 ? "Nur Pfosten" : "Als Zwischenstation";
      this.root.querySelector<HTMLButtonElement>('[data-a="remove"]')!.hidden = false;
    } else {
      piece.hidden = true;
    }
  }

  private onContextMenu = (e: MouseEvent): void => {
    if (!this.active) return;
    e.preventDefault();
    e.stopPropagation();
    this.close();
  };

  private onKey = (e: KeyboardEvent): void => {
    if (!this.active) return;
    if (e.key === "Escape") {
      e.preventDefault();
      if (this.mode) this.setMode("");
      else {
        this.close();
      }
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      this.undo();
    } else if (e.key === "Delete" || e.key === "Backspace") {
      if (e.target instanceof HTMLInputElement) return;
      e.preventDefault();
      this.removeNode();
    }
  };

  private removeNode(): void {
    if (typeof this.chosen !== "number") return;
    const before = cloneDraft(this.draft);
    const nodes = this.ensureEditableNodes();
    if (this.chosen < 0 || this.chosen >= nodes.length) return;
    this.pushHistory(before);
    nodes.splice(this.chosen, 1);
    this.chosen = -1;
    this.paint();
  }

  private undo(): void {
    const prev = this.history.pop();
    if (!prev) return;
    this.draft = prev;
    this.reseed();
    this.chosen = -1;
    this.setMode("");
  }

  private onClick = (e: MouseEvent): void => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-a]");
    if (!btn || !this.host) return;
    const act = btn.dataset.a;
    if (act === "cancel") {
      this.close();
      return;
    }
    if (act === "undo") {
      this.undo();
      return;
    }
    if (act === "save") {
      const check = this.host.validate(this.draft);
      if (!check.ok) return;
      if (this.host.save(this.draft)) this.close();
      return;
    }
    if (act === "auto") {
      this.pushHistory();
      this.draft.nodes = null;
      this.reseed();
      this.chosen = -1;
      this.setMode("");
      return;
    }
    if (act === "extend" || act === "back") {
      this.setMode(act === "extend" ? "extend" : "");
      return;
    }
    if (act === "summit") {
      this.setMode(this.mode === "" || this.mode === "station" ? "summit" : "");
      return;
    }
    if (act === "station" || act === "branch") {
      this.setMode(this.mode === act ? "" : act);
      return;
    }
    if (act === "from-here" && typeof this.chosen === "number") {
      const n = this.activeNodes()[this.chosen];
      if (n?.type !== 1 || !this.host.validate(this.draft).ok) return;
      this.host.branch(cloneDraft(this.draft), this.history.length > 0, n);
      return;
    }
    if (act === "toggle-kind" && typeof this.chosen === "number") {
      const nodes = this.ensureEditableNodes();
      const n = nodes[this.chosen];
      if (!n) return;
      this.pushHistory();
      n.type = n.type === 1 ? 0 : 1;
      this.paint();
      return;
    }
    if (act === "remove") {
      this.removeNode();
      return;
    }
    if (act === "done") {
      this.chosen = -1;
      this.paint();
    }
  };

  private onDown = (e: PointerEvent): void => {
    if (!this.active || !this.host) return;
    if (e.button === 2) return; // handled by contextmenu
    this.fingers.add(e.pointerId);
    if (this.fingers.size > 1) {
      // Second finger: camera, the lift stays as it was
      if (this.drag?.moved) this.undo();
      this.drag = null;
      this.tap = null;
      return;
    }
    const pts = this.onScreen();
    // Check if pointer grabbed a station or an interior node
    let hit: number | "summit" | "valley" | null = null;
    let best = GRAB;
    let grip = { x: e.clientX, y: e.clientY };
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i];
      if (!p) continue;
      const d = Math.hypot(p.x - e.clientX, p.y - e.clientY);
      if (d < best) {
        best = d;
        grip = p;
        hit = i === 0 ? "valley" : i === pts.length - 1 ? "summit" : i - 1;
      }
    }
    if (hit !== null && (this.mode === "" || this.mode === "summit")) {
      this.mode = "";
      e.stopPropagation();
      e.preventDefault();
      this.drag = { id: e.pointerId, target: hit, sx: e.clientX, sy: e.clientY, dx: e.clientX - grip.x, dy: e.clientY - grip.y, moved: false, from: cloneDraft(this.draft) };
      this.chosen = hit;
      this.paint();
      return;
    }
    this.tap = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };

  private onMove = (e: PointerEvent): void => {
    if (!this.active || !this.host) return;
    if (this.tap && this.tap.id === e.pointerId) {
      const limit = e.pointerType === "touch" ? START.touch : START.mouse;
      if (Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) > limit) this.tap = null;
    }
    if (!this.drag || this.drag.id !== e.pointerId) return;
    e.stopPropagation();
    const limit = e.pointerType === "touch" ? START.touch : START.mouse;
    if (!this.drag.moved) {
      if (Math.hypot(e.clientX - this.drag.sx, e.clientY - this.drag.sy) < limit) return;
      this.drag.moved = true;
      this.pushHistory(this.drag.from);
    }
    if (this.drag.target === "summit" || this.drag.target === "valley") {
      const cell = this.host.pickCell(e.clientX - this.drag.dx, e.clientY - this.drag.dy);
      if (cell === null) return;
      if (this.drag.target === "summit") {
        if (cell !== this.draft.summitCell) {
          this.draft.summitCell = cell;
          this.reseed();
          this.paint();
        }
      } else {
        const current = this.draft.valleyCell ?? this.host.valleyCell;
        if (cell !== current) {
          this.draft.valleyCell = cell;
          this.reseed();
          this.paint();
        }
      }
      return;
    }
    const world = this.host.pick(e.clientX - this.drag.dx, e.clientY - this.drag.dy);
    if (!world) return;
    const nodes = this.ensureEditableNodes();
    const n = nodes[this.drag.target];
    if (!n) return;
    n.x = Math.round(world.x * 10) / 10;
    n.z = Math.round(world.z * 10) / 10;
    this.paint();
  };

  private onUp = (e: PointerEvent): void => {
    this.fingers.delete(e.pointerId);
    if (this.drag && this.drag.id === e.pointerId) {
      this.drag = null;
      return;
    }
    if (!this.tap || this.tap.id !== e.pointerId || !this.host) return;
    const { x, y } = this.tap;
    this.tap = null;

    if (this.mode === "extend") {
      this.extendTo(this.host.pickCell(x, y));
      return;
    }
    if (this.mode === "station" || this.mode === "branch") {
      this.pickStation(x, y);
      return;
    }

    // Tap near a rope segment -> insert a new pylon right there!
    const pts = this.onScreen();
    let bestSeg = -1;
    let bestDist = 20;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy;
      if (len2 < 4) continue;
      const t = Math.max(0.1, Math.min(0.9, ((x - a.x) * dx + (y - a.y) * dy) / len2));
      const d = Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
      if (d < bestDist) {
        bestDist = d;
        bestSeg = i;
      }
    }
    if (bestSeg >= 0) {
      const world = this.host.pick(x, y);
      if (!world) return;
      const nodes = this.ensureEditableNodes();
      if (nodes.length >= LIFT_MAX_NODES) {
        this.host.flash?.(`Maximal ${LIFT_MAX_NODES} Punkte pro Lift.`);
        return;
      }
      this.pushHistory();
      nodes.splice(bestSeg, 0, { x: Math.round(world.x * 10) / 10, z: Math.round(world.z * 10) / 10, type: 0 });
      this.chosen = bestSeg;
      this.paint();
    } else if (this.chosen !== -1) {
      // Beside the lift: lets go of the point, as in every editor
      this.chosen = -1;
      this.paint();
    }
  };
}
