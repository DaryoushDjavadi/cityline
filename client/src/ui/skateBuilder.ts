/** Building in the skate park: pick a piece, drag it over the slab, turn, paint. Everything is a draft until it is saved once. */
import { BASE_URL } from "../base.ts";
import { cleanSkatePieces, fitPiece, pieceReach, pieceTurn, SKATE_KINDS, SKATE_MAX_PIECES, SKATE_PAINTS, SKATE_PLANS, SKATE_SHAPES, skateChangeCost, type SkateKind, type SkatePiece } from "../../../shared/src/index.ts";

export interface SkateBuilderHost {
  canvas: HTMLCanvasElement;
  funds: () => number;
  /** Slab under a screen position in metres from the middle, null beside it. */
  pick: (clientX: number, clientY: number) => { x: number; z: number } | null;
  show: (pieces: SkatePiece[] | null, chosen: SkatePiece | null) => void;
  save: (pieces: SkatePiece[]) => boolean;
  /** ride = go skating right away. */
  close: (ride: boolean) => void;
}

const euro = (n: number): string => `${Math.round(n).toLocaleString("de-DE")} €`;
const hex = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;

export class SkateBuilder {
  active = false;
  private host: SkateBuilderHost | null = null;
  private before: SkatePiece[] = [];
  private pieces: SkatePiece[] = [];
  private history: string[] = [];
  private chosen = -1;
  private paint = 0;
  private root: HTMLDivElement | null = null;
  private drag: { id: number; dx: number; dz: number; moved: boolean; saved: boolean } | null = null;
  private tap: { id: number; x: number; y: number } | null = null;
  private plans = false;
  /** Fingers on the picture: two of them always move the camera. */
  private readonly fingers = new Set<number>();

  open(pieces: SkatePiece[], host: SkateBuilderHost): void {
    this.close(false, false);
    this.active = true;
    this.host = host;
    this.before = cleanSkatePieces(pieces);
    this.pieces = this.before.map((p) => ({ ...p }));
    this.history = [];
    this.chosen = -1;
    this.plans = false;
    document.body.classList.add("skate-build");
    const root = document.createElement("div");
    root.className = "sk-build";
    root.innerHTML = `
      <div class="sk-build-top">
        <div class="sk-build-title"><b>Skatepark bauen</b><span data-r="hint"></span></div>
        <button type="button" class="sk-btn" data-a="undo">Rückgängig</button>
        <button type="button" class="sk-btn sk-exit" data-a="cancel">Verwerfen</button>
      </div>
      <div class="sk-build-low">
        <div class="sk-piece" data-r="piece" hidden>
          <div class="sk-piece-name"><b data-r="name"></b><span data-r="cost"></span></div>
          <div class="sk-swatches" data-r="swatches" role="group" aria-label="Farbe"></div>
          <div class="sk-piece-acts">
            <button type="button" class="sk-tool" data-a="turn">Drehen</button>
            <button type="button" class="sk-tool" data-a="copy">Kopieren</button>
            <button type="button" class="sk-tool sk-bad" data-a="remove">Entfernen</button>
            <button type="button" class="sk-tool sk-ok" data-a="done">Fertig</button>
          </div>
        </div>
        <div class="sk-plans" data-r="plans" hidden></div>
        <div class="sk-palette" data-r="palette"></div>
        <div class="sk-build-bar">
          <button type="button" class="sk-tool" data-a="plans">Fertige Pläne</button>
          <p data-r="sum"></p>
          <button type="button" class="sk-tool" data-a="save">Speichern</button>
          <button type="button" class="sk-tool sk-ok" data-a="ride">Speichern und fahren</button>
        </div>
      </div>`;
    document.body.append(root);
    this.root = root;
    this.part("palette").innerHTML = SKATE_KINDS.map((k) => `<button type="button" class="sk-kind" data-k="${k}"><img src="${BASE_URL}karten/skate_${k}.webp" alt="" width="92" height="66" loading="lazy" /><b>${SKATE_SHAPES[k].name}</b><span>${euro(SKATE_SHAPES[k].cost)}</span></button>`).join("");
    this.part("swatches").innerHTML = SKATE_PAINTS.map((p, i) => `<button type="button" data-c="${i}" aria-label="${p.name}" style="--c:${hex(p.hex)}"></button>`).join("");
    this.part("plans").innerHTML = SKATE_PLANS.map((p) => `<button type="button" data-p="${p.id}"><b>${p.name}</b><span>${p.blurb}</span></button>`).join("");
    root.addEventListener("click", this.onClick);
    host.canvas.addEventListener("pointerdown", this.onDown, true);
    window.addEventListener("pointermove", this.onMove, true);
    window.addEventListener("pointerup", this.onUp, true);
    window.addEventListener("pointercancel", this.onUp, true);
    window.addEventListener("keydown", this.onKey, true);
    this.paintAll();
  }

  /** ride: go skating; tell: let the game know (false when the game itself closes everything). */
  close(ride: boolean, tell = true): void {
    if (!this.active) return;
    this.active = false;
    const host = this.host!;
    document.body.classList.remove("skate-build");
    this.root?.remove();
    this.root = null;
    host.canvas.removeEventListener("pointerdown", this.onDown, true);
    window.removeEventListener("pointermove", this.onMove, true);
    window.removeEventListener("pointerup", this.onUp, true);
    window.removeEventListener("pointercancel", this.onUp, true);
    window.removeEventListener("keydown", this.onKey, true);
    this.drag = null;
    this.tap = null;
    this.fingers.clear();
    host.show(null, null);
    this.host = null;
    if (tell) host.close(ride);
  }

  private part(name: string): HTMLElement {
    return this.root!.querySelector<HTMLElement>(`[data-r="${name}"]`)!;
  }

  private remember(): void {
    this.history.push(JSON.stringify(this.pieces));
    if (this.history.length > 60) this.history.shift();
  }

  // ---------------------------------------------------------------- changes

  private add(kind: SkateKind): void {
    if (this.pieces.length >= SKATE_MAX_PIECES) return;
    this.remember();
    // Where the player looks, not always in the middle of the slab
    const look = this.root!.querySelector(".sk-build-low")!.getBoundingClientRect().top;
    const at = this.host!.pick(window.innerWidth / 2, look * 0.55) ?? { x: 0, z: 0 };
    const piece = this.freeSpot({ k: kind, x: Math.round(at.x), z: Math.round(at.z), r: 0, c: this.paint });
    this.pieces.push(piece);
    this.chosen = this.pieces.length - 1;
    this.paintAll();
  }

  /** The spot nearest to the middle where the piece touches no other; the middle when everything is full. */
  private freeSpot(piece: SkatePiece): SkatePiece {
    let best: SkatePiece | null = null;
    let near = Infinity;
    for (let x = -18; x <= 18; x += 2) {
      for (let z = -18; z <= 18; z += 2) {
        const p = fitPiece({ ...piece, x: piece.x + x, z: piece.z + z });
        const d = Math.hypot(x, z);
        if (d >= near || this.touches(p)) continue;
        near = d;
        best = p;
      }
    }
    return best ?? fitPiece(piece);
  }

  private touches(p: SkatePiece): boolean {
    const a = pieceReach(p);
    return this.pieces.some((q) => {
      const b = pieceReach(q);
      return Math.abs(p.x - q.x) < a.x + b.x && Math.abs(p.z - q.z) < a.z + b.z;
    });
  }

  private change(next: Partial<SkatePiece>): void {
    const old = this.pieces[this.chosen];
    if (!old) return;
    this.remember();
    this.pieces[this.chosen] = fitPiece({ ...old, ...next });
    this.paintAll();
  }

  private readonly onClick = (e: MouseEvent): void => {
    const button = (e.target as HTMLElement).closest<HTMLElement>("button");
    if (!button || !this.host) return;
    const { k, c, p, a } = button.dataset;
    if (k) return this.add(k as SkateKind);
    if (c) {
      this.paint = Number(c);
      return this.change({ c: this.paint });
    }
    if (p) {
      this.remember();
      this.pieces = SKATE_PLANS.find((plan) => plan.id === p)!.pieces.map((piece) => ({ ...piece }));
      this.chosen = -1;
      this.plans = false;
      return this.paintAll();
    }
    if (a) this.act(a);
  };

  private act(what: string): void {
    const host = this.host!;
    const piece = this.pieces[this.chosen];
    if (what === "turn" && piece) this.change({ r: (piece.r + 1) % 8 });
    else if (what === "copy" && piece && this.pieces.length < SKATE_MAX_PIECES) {
      this.remember();
      this.pieces.push(this.freeSpot(piece));
      this.chosen = this.pieces.length - 1;
      this.paintAll();
    } else if (what === "remove" && piece) {
      this.remember();
      this.pieces.splice(this.chosen, 1);
      this.chosen = -1;
      this.paintAll();
    } else if (what === "done") {
      this.chosen = -1;
      this.paintAll();
    } else if (what === "undo") {
      const last = this.history.pop();
      if (!last) return;
      this.pieces = JSON.parse(last) as SkatePiece[];
      this.chosen = -1;
      this.paintAll();
    } else if (what === "plans") {
      this.plans = !this.plans;
      this.chosen = -1;
      this.paintAll();
    } else if (what === "cancel") this.close(false);
    else if (what === "save" || what === "ride") {
      if (this.changed && !host.save(this.pieces)) return;
      this.close(what === "ride");
    }
  }

  private get changed(): boolean {
    return JSON.stringify(this.pieces) !== JSON.stringify(this.before);
  }

  // ---------------------------------------------------------------- on the slab

  private at(x: number, z: number): number {
    for (let i = this.pieces.length - 1; i >= 0; i -= 1) if (this.over(this.pieces[i]!, x, z)) return i;
    return -1;
  }

  private over(p: SkatePiece, x: number, z: number): boolean {
    const s = SKATE_SHAPES[p.k];
    const { sin, cos } = pieceTurn(p);
    const u = (x - p.x) * cos - (z - p.z) * sin;
    const v = (x - p.x) * sin + (z - p.z) * cos;
    // Thin rails are hard to hit with a finger
    return Math.abs(u) <= Math.max(0.8, s.w / 2 + 0.2) && Math.abs(v) <= s.d / 2 + 0.4;
  }

  private readonly onDown = (e: PointerEvent): void => {
    this.fingers.add(e.pointerId);
    if (this.fingers.size > 1) {
      // Second finger: camera, the piece stays where it is
      this.drag = null;
      this.tap = null;
      return;
    }
    if (e.button !== 0) return;
    this.tap = { id: e.pointerId, x: e.clientX, y: e.clientY };
    const spot = this.host!.pick(e.clientX, e.clientY);
    if (!spot) return;
    // Only the chosen piece can be dragged: everywhere else a swipe moves the view
    const p = this.pieces[this.chosen];
    if (!p || !this.over(p, spot.x, spot.z)) return;
    this.drag = { id: e.pointerId, dx: p.x - spot.x, dz: p.z - spot.z, moved: false, saved: false };
    // The camera must not move along
    e.stopPropagation();
    e.preventDefault();
    this.host!.canvas.setPointerCapture(e.pointerId);
  };

  private readonly onMove = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || d.id !== e.pointerId || !this.host) return;
    e.stopPropagation();
    if (!d.moved && this.tap && Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) < 6) return;
    d.moved = true;
    const spot = this.host.pick(e.clientX, e.clientY);
    const old = this.pieces[this.chosen];
    if (!spot || !old) return;
    const next = fitPiece({ ...old, x: spot.x + d.dx, z: spot.z + d.dz });
    if (next.x === old.x && next.z === old.z) return;
    if (!d.saved) {
      this.remember();
      d.saved = true;
    }
    this.pieces[this.chosen] = next;
    this.host.show(this.pieces, next);
    this.paintSum();
  };

  private readonly onUp = (e: PointerEvent): void => {
    this.fingers.delete(e.pointerId);
    if (this.drag?.id === e.pointerId) {
      this.drag = null;
      e.stopPropagation();
    } else if (this.tap?.id === e.pointerId && Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) < 10 && this.host) {
      // A tap chooses a piece; on the bare slab it lets go of the one before
      const spot = this.host.pick(e.clientX, e.clientY);
      const hit = spot ? this.at(spot.x, spot.z) : -1;
      if (hit !== this.chosen) {
        this.chosen = hit;
        if (hit >= 0) {
          this.plans = false;
          this.paint = this.pieces[hit]!.c;
        }
        this.paintAll();
      }
    }
    if (this.tap?.id === e.pointerId) this.tap = null;
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement) return;
    const step: Record<string, [number, number]> = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] };
    const piece = this.pieces[this.chosen];
    let used = true;
    if (e.code === "Escape") piece ? this.act("done") : this.act("cancel");
    else if (e.code === "KeyR") this.act("turn");
    else if (e.code === "Delete" || e.code === "Backspace") this.act("remove");
    else if (e.code === "KeyZ" && (e.ctrlKey || e.metaKey)) this.act("undo");
    else if (step[e.code] && piece) this.change({ x: piece.x + step[e.code]![0], z: piece.z + step[e.code]![1] });
    else used = false;
    if (!used) return;
    e.preventDefault();
    e.stopPropagation();
  };

  // ---------------------------------------------------------------- display

  private paintAll(): void {
    if (!this.root || !this.host) return;
    const piece = this.pieces[this.chosen] ?? null;
    this.host.show(this.pieces, piece);
    this.part("piece").hidden = !piece;
    this.part("palette").hidden = Boolean(piece) || this.plans;
    this.part("plans").hidden = !this.plans;
    this.root.querySelector('[data-a="plans"]')!.setAttribute("aria-pressed", String(this.plans));
    this.part("hint").textContent = piece ? "Am Teil ziehen verschiebt es, daneben wischen bewegt die Ansicht." : this.plans ? "Ein Plan ersetzt alles, was jetzt dasteht." : "Teil antippen zum Ändern oder unten ein neues nehmen.";
    if (piece) {
      const s = SKATE_SHAPES[piece.k];
      this.part("name").textContent = s.name;
      this.part("cost").textContent = s.blurb;
      for (const b of this.root.querySelectorAll<HTMLElement>("[data-c]")) b.setAttribute("aria-pressed", String(Number(b.dataset.c) === piece.c));
    }
    this.root.querySelector<HTMLButtonElement>('[data-a="undo"]')!.disabled = this.history.length === 0;
    this.paintSum();
  }

  private paintSum(): void {
    if (!this.root || !this.host) return;
    const cost = skateChangeCost(this.before, this.pieces);
    const missing = cost - this.host.funds();
    const full = this.pieces.length >= SKATE_MAX_PIECES;
    this.part("sum").textContent = missing > 0 ? `Es fehlen ${euro(missing)}` : cost > 0 ? `Kostet ${euro(cost)}` : cost < 0 ? `Gibt ${euro(-cost)} zurück` : full ? "Mehr Teile passen nicht" : `${this.pieces.length} Teile`;
    this.part("sum").classList.toggle("bad", missing > 0);
    for (const a of ["save", "ride"]) this.root.querySelector<HTMLButtonElement>(`[data-a="${a}"]`)!.disabled = missing > 0;
    for (const b of this.root.querySelectorAll<HTMLButtonElement>("[data-k]")) b.disabled = full;
  }
}
