/**
 * Editing an existing chairlift: drag pylons/mid stations, tap the rope to insert new pylons,
 * toggle pylon <-> mid station, extend the lift to a higher summit, or reset to auto towers.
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
  /** Optional hint toast. */
  flash?: (msg: string) => void;
}

const GRAB = 28;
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
  private extendMode = false;
  private root: HTMLDivElement | null = null;
  private svg: SVGSVGElement | null = null;
  private drag: { id: number; target: number | "summit" | "valley"; sx: number; sy: number; moved: boolean; from: LiftEditDraft } | null = null;
  private tap: { id: number; x: number; y: number } | null = null;
  private readonly fingers = new Set<number>();

  open(initial: LiftEditDraft, seededAutoNodes: LiftNodeDraft[], host: LiftBuilderHost): void {
    this.close(false);
    this.active = true;
    this.host = host;
    this.draft = cloneDraft(initial);
    this.seededNodes = seededAutoNodes.map((n) => ({ ...n }));
    this.history = [];
    this.chosen = -1;
    this.extendMode = false;
    document.body.classList.add("skate-build");

    // Lightweight SVG overlay for crisp draggable pylon/station handles on phone & PC
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:18;";
    document.body.append(svg);
    this.svg = svg;

    const root = document.createElement("div");
    root.className = "sk-build run-build";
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
            <button type="button" class="sk-tool" data-a="toggle-kind">Als Zwischenstation</button>
            <button type="button" class="sk-tool sk-bad" data-a="remove">Entfernen</button>
            <button type="button" class="sk-tool sk-ok" data-a="done">Fertig</button>
          </div>
        </div>
        <div class="sk-build-bar">
          <button type="button" class="sk-tool" data-a="add">Pfosten dazu</button>
          <button type="button" class="sk-tool" data-a="extend">Gipfel verlängern</button>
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
    this.paint();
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
    const pts = this.host.screen(this.draft);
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
      const r = isValley || isSummit ? 10 : isMid ? 9.5 : 8;
      const fill = isValley ? "#4d6f9a" : isSummit ? "#e05a47" : isMid ? "#e3a73b" : "#3a8f85";
      const stroke = selected ? "#fff8d6" : "#22242a";
      const sw = selected ? 3.5 : 2;
      parts.push(`<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`);
      if (isSummit || isMid || isValley) {
        const label = isSummit ? "G" : isValley ? "T" : "Z";
        parts.push(`<text x="${p.x.toFixed(1)}" y="${(p.y + 3.5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#fffaf0" font-family="system-ui,sans-serif">${label}</text>`);
      }
    }
    this.svg.innerHTML = parts.join("");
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

    this.part("hint").textContent = this.extendMode
      ? "Tippe einen höheren Berggipfel an, um den Lift zu verlängern (alter Gipfel wird Zwischenstation)."
      : window.matchMedia("(pointer: coarse)").matches
        ? "Stationen und Pfosten ziehen · Auf Seil tippen für neuen Pfosten · Speichern oder Verwerfen beendet"
        : "Stationen und Pfosten ziehen · Auf Seil tippen für neuen Pfosten · Rechtsklick beendet";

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
    const extBtn = this.root.querySelector<HTMLButtonElement>('[data-a="extend"]')!;
    extBtn.classList.toggle("sk-ok", this.extendMode);

    const piece = this.part("piece");
    const nodes = this.activeNodes();
    if (this.chosen === "valley") {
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
      this.part("name").textContent = n.type === 1 ? `Zwischenstation ${this.chosen + 1}` : `Pfosten ${this.chosen + 1}`;
      this.part("note").textContent = n.type === 1 ? "Ein-/Ausstieg & Knickpunkt" : "Ziehen zum Verschieben";
      const tk = this.root.querySelector<HTMLButtonElement>('[data-a="toggle-kind"]')!;
      tk.hidden = false;
      tk.textContent = n.type === 1 ? "Als Pfosten" : "Als Zwischenstation";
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
      if (this.extendMode) {
        this.extendMode = false;
        this.paint();
      } else {
        this.close();
      }
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      this.undo();
    }
  };

  private undo(): void {
    const prev = this.history.pop();
    if (!prev) return;
    this.draft = prev;
    this.chosen = -1;
    this.extendMode = false;
    this.paint();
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
      this.chosen = -1;
      this.extendMode = false;
      this.paint();
      return;
    }
    if (act === "extend") {
      this.extendMode = !this.extendMode;
      this.chosen = -1;
      this.paint();
      return;
    }
    if (act === "add") {
      const nodes = this.ensureEditableNodes();
      if (nodes.length >= LIFT_MAX_NODES) {
        this.host.flash?.(`Maximal ${LIFT_MAX_NODES} Punkte pro Lift.`);
        return;
      }
      this.pushHistory();
      const sw = this.host.cellWorld(this.draft.summitCell);
      const pts = [this.host.valley, ...nodes, sw];
      let bestI = 0;
      let bestD = -1;
      for (let i = 0; i < pts.length - 1; i += 1) {
        const d = Math.hypot(pts[i + 1]!.x - pts[i]!.x, pts[i + 1]!.z - pts[i]!.z);
        if (d > bestD) { bestD = d; bestI = i; }
      }
      const a = pts[bestI]!;
      const b = pts[bestI + 1]!;
      nodes.splice(bestI, 0, { x: Math.round(((a.x + b.x) * 0.5) * 10) / 10, z: Math.round(((a.z + b.z) * 0.5) * 10) / 10, type: 0 });
      this.chosen = bestI;
      this.paint();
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
    if (act === "remove" && typeof this.chosen === "number") {
      const nodes = this.ensureEditableNodes();
      if (this.chosen < 0 || this.chosen >= nodes.length) return;
      this.pushHistory();
      nodes.splice(this.chosen, 1);
      this.chosen = -1;
      this.paint();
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
    if (e.pointerType === "touch") {
      this.fingers.add(e.pointerId);
      if (this.fingers.size > 1) {
        this.drag = null;
        this.tap = null;
        return;
      }
    }
    const pts = this.host.screen(this.draft);
    // Check if pointer grabbed a station or an interior node
    let hit: number | "summit" | "valley" | null = null;
    let best = GRAB;
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i];
      if (!p) continue;
      const d = Math.hypot(p.x - e.clientX, p.y - e.clientY);
      if (d < best) {
        best = d;
        hit = i === 0 ? "valley" : i === pts.length - 1 ? "summit" : i - 1;
      }
    }
    if (hit !== null && !this.extendMode) {
      e.stopPropagation();
      e.preventDefault();
      this.drag = { id: e.pointerId, target: hit, sx: e.clientX, sy: e.clientY, moved: false, from: cloneDraft(this.draft) };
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
      const cell = this.host.pickCell(e.clientX, e.clientY);
      if (cell === null) return;
      if (this.drag.target === "summit") {
        if (cell !== this.draft.summitCell) {
          this.draft.summitCell = cell;
          this.paint();
        }
      } else {
        const current = this.draft.valleyCell ?? this.host.valleyCell;
        if (cell !== current) {
          this.draft.valleyCell = cell;
          this.paint();
        }
      }
      return;
    }
    const world = this.host.pick(e.clientX, e.clientY);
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

    if (this.extendMode) {
      const newSummit = this.host.pickCell(x, y);
      if (newSummit === null || newSummit === this.draft.summitCell) return;
      const oldSummitCell = this.draft.summitCell;
      const oldW = this.host.cellWorld(oldSummitCell);
      const newW = this.host.cellWorld(newSummit);
      const dist = Math.hypot(newW.x - oldW.x, newW.z - oldW.z);
      this.pushHistory();
      if (dist >= 35) {
        const nodes = this.ensureEditableNodes();
        if (nodes.length < LIFT_MAX_NODES) {
          // Turn old summit into a mid station so riders can board/exit there!
          nodes.push({ x: Math.round(oldW.x * 10) / 10, z: Math.round(oldW.z * 10) / 10, type: 1 });
        }
      }
      this.draft.summitCell = newSummit;
      this.extendMode = false;
      this.chosen = "summit";
      this.paint();
      return;
    }

    // Tap near a rope segment -> insert a new pylon right there!
    const pts = this.host.screen(this.draft);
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
    }
  };
}
