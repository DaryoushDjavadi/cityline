/** Building in the skate park: pick a piece, drag it over the slab, turn, paint. Everything is a draft until it is saved once. */
import { BASE_URL } from "../base.ts";
import { cleanSkatePieces, fitPiece, followPiece, mergeSkate, mergeSkateExt, NO_EXT, pieceReach, overPiece, SKATE_GROW, SKATE_KINDS, SKATE_PAINTS, SKATE_PLANS, SKATE_SHAPES, skateArea, skateBounds, skateChangeCost, skateDiff, skateMaxPieces, snapPiece, snapPad, cleanStreetPieces, DIRT_KINDS, STREET_KINDS, WAKE_STREET_KINDS, STREET_MAX, type SkateBounds, type SkateDraft, type SkateExt, type SkateKind, type SkatePiece } from "../../../shared/src/index.ts";
import { playSfx } from "../audio/sfx.ts";
import { pullSpots } from "../render/skateparkLayer.ts";

export interface SkateBuilderHost {
  canvas: HTMLCanvasElement;
  funds: () => number;
  /** Slab under a screen position in metres from the middle, null beside it. */
  pick: (clientX: number, clientY: number) => { x: number; z: number } | null;
  /** pulls: the arrows for growing are there. */
  show: (pieces: SkatePiece[] | null, ext: SkateExt, chosen: SkatePiece | null, pulls: boolean, blocked: boolean) => void;
  save: (pieces: SkatePiece[], ext: SkateExt, base: { pieces: SkatePiece[]; ext: SkateExt }) => boolean;
  /** Why the park cannot take this shape, or null. */
  problem: (ext: SkateExt) => string | null;
  /** Whole park in the picture. */
  frame: (ext: SkateExt) => void;
  /** What the other players are changing right now, not saved yet. */
  others: () => readonly { name: string; draft: SkateDraft }[];
  /** Own change for the others, null when done. */
  tell: (draft: SkateDraft | null) => void;
  /** ride = go skating right away. */
  close: (ride: boolean) => void;
  /** Building free in the city: how far it reaches and why a piece cannot stand somewhere. */
  street?: { /** Heaps of earth for the bike instead of ramps. */ dirt: boolean; /** Wakeboard obstacles instead of ramps. */ wake?: boolean; bounds: SkateBounds; problem: (piece: SkatePiece) => string | null; /** Brings a new piece into the picture. */ look?: (piece: SkatePiece) => void; /** No house between the eye and this spot. */ seen?: (x: number, z: number) => boolean };
}

const euro = (n: number): string => `${Math.round(n).toLocaleString("de-DE")} €`;
const hex = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;

const SNAP_KEY = "cityline-skate-einrasten";
function readSnap(): boolean {
  try {
    return localStorage.getItem(SNAP_KEY) !== "0";
  } catch {
    return true;
  }
}
/** Metres outwards along one side of the slab. */
const outward = (side: number, at: { x: number; z: number }): number => [-at.x, -at.z, at.x, at.z][side]!;

export class SkateBuilder {
  active = false;
  private host: SkateBuilderHost | null = null;
  private before: SkatePiece[] = [];
  private pieces: SkatePiece[] = [];
  private beforeExt: SkateExt = NO_EXT;
  private ext: SkateExt = NO_EXT;
  /** One side of the slab is being pulled. */
  private pull: { id: number; side: number; from: number; at: number; saved: boolean } | null = null;
  private notice = "";
  private snap = readSnap();
  private history: string[] = [];
  private chosen = -1;
  private paint = 0;
  private root: HTMLDivElement | null = null;
  private drag: { id: number; dx: number; dz: number; moved: boolean; saved: boolean } | null = null;
  private tap: { id: number; x: number; y: number } | null = null;
  private plans = false;
  /** Fingers on the picture: two of them always move the camera. */
  private readonly fingers = new Set<number>();

  open(pieces: SkatePiece[], ext: SkateExt, host: SkateBuilderHost): void {
    this.close(false, false);
    this.active = true;
    this.host = host;
    this.before = this.clean(pieces, ext);
    this.beforeExt = this.ext = ext;
    this.notice = "";
    this.pieces = this.before.map((p) => ({ ...p }));
    this.history = [];
    this.chosen = -1;
    this.plans = false;
    document.body.classList.add("skate-build");
    const root = document.createElement("div");
    root.className = "sk-build";
    root.innerHTML = `
      <div class="sk-build-top">
        <div class="sk-build-title"><b>${host.street ? (host.street.wake ? "Wakeboard-Hindernisse" : host.street.dirt ? "Crossstrecke bauen" : "Skaten in der Stadt") : "Skatepark bauen"}</b><span data-r="hint"></span></div>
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
            <button type="button" class="sk-tool" data-a="snap">Einrasten</button>
            <button type="button" class="sk-tool sk-bad" data-a="remove">Entfernen</button>
            <button type="button" class="sk-tool sk-ok" data-a="done">Fertig</button>
          </div>
        </div>
        <div class="sk-plans" data-r="plans" hidden></div>
        <div class="sk-palette" data-r="palette"></div>
        <div class="sk-build-bar">
          ${host.street ? "" : `<button type="button" class="sk-tool" data-a="plans">Fertige Pläne</button>`}
          <p data-r="sum"></p>
          <button type="button" class="sk-tool" data-a="save">Speichern</button>
          <button type="button" class="sk-tool sk-ok" data-a="ride">Speichern und fahren</button>
        </div>
      </div>`;
    document.body.append(root);
    this.root = root;
    this.part("palette").innerHTML = (host.street ? (host.street.dirt ? DIRT_KINDS : [...STREET_KINDS, ...WAKE_STREET_KINDS]) : SKATE_KINDS).map((k) => `<button type="button" class="sk-kind" data-k="${k}"><img src="${BASE_URL}karten/${k.startsWith("wake_") ? k : "skate_" + k}.webp" alt="" width="92" height="66" loading="lazy" /><b>${SKATE_SHAPES[k].name}</b><span>${euro(SKATE_SHAPES[k].cost)}</span></button>`).join("");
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
    this.pull = null;
    this.tap = null;
    this.fingers.clear();
    host.show(null, NO_EXT, null, false, false);
    host.tell(null);
    this.host = null;
    if (tell) host.close(ride);
  }

  private clean(pieces: readonly SkatePiece[], ext: SkateExt): SkatePiece[] {
    return this.host?.street ? cleanStreetPieces(pieces) : cleanSkatePieces(pieces, ext);
  }

  private get bounds(): SkateBounds {
    return this.host?.street?.bounds ?? skateBounds(this.ext);
  }

  private get most(): number {
    return this.host?.street ? STREET_MAX : skateMaxPieces(this.ext);
  }

  /** Straight from the build menu: the piece is there and in the hand. */
  start(kind: SkateKind): void {
    if (this.active) this.add(kind);
  }

  /** Takes the piece under this spot into the hand. */
  choose(x: number, z: number): void {
    this.chosen = this.at(x, z);
    this.refused = this.notice = "";
    if (this.chosen >= 0) this.paint = this.pieces[this.chosen]!.c;
    this.paintAll();
  }

  private part(name: string): HTMLElement {
    return this.root!.querySelector<HTMLElement>(`[data-r="${name}"]`)!;
  }

  private remember(): void {
    this.refused = "";
    this.notice = "";
    this.history.push(JSON.stringify([this.pieces, this.ext]));
    if (this.history.length > 60) this.history.shift();
  }

  /** The park was saved by somebody else: the own change moves on top of theirs. */
  rebase(pieces: SkatePiece[], ext: SkateExt): void {
    if (!this.active) return;
    const now = this.clean(pieces, ext);
    const old = this.before;
    const oldExt = this.beforeExt;
    if (ext.join() === oldExt.join() && JSON.stringify(now) === JSON.stringify(old)) return;
    const onto = (p: SkatePiece[]): SkatePiece[] => mergeSkate(now, skateDiff(old, p));
    const chosen = this.pieces[this.chosen];
    this.history = this.history.map((entry) => {
      const [p, e] = JSON.parse(entry) as [SkatePiece[], SkateExt];
      return JSON.stringify([onto(p), mergeSkateExt(ext, oldExt, e)]);
    });
    this.pieces = onto(this.pieces);
    this.ext = mergeSkateExt(ext, oldExt, this.ext);
    this.before = now;
    this.beforeExt = ext;
    this.chosen = chosen ? this.pieces.findIndex((p) => p.k === chosen.k && p.x === chosen.x && p.z === chosen.z && p.r === chosen.r && p.c === chosen.c) : -1;
    if (this.chosen < 0) this.drag = null;
    this.paintAll();
  }

  /** Somebody else moved something without saving yet. */
  refresh(): void {
    if (this.active) this.paintAll(false);
  }

  /** Own pieces with the unsaved changes of the others on top. */
  private get shown(): { pieces: SkatePiece[]; ext: SkateExt } {
    let pieces = this.pieces;
    let ext = this.ext;
    for (const { draft } of this.host!.others()) {
      pieces = mergeSkate(pieces, draft);
      if (draft.ext) ext = ext.map((v, k) => Math.max(v, draft.ext![k]!)) as unknown as SkateExt;
    }
    return { pieces, ext };
  }

  // ---------------------------------------------------------------- changes

  private add(kind: SkateKind): void {
    if (this.pieces.length >= this.most) return;
    // Where the player looks, not always in the middle of the slab
    const look = this.root!.querySelector(".sk-build-low")!.getBoundingClientRect().top;
    const at = this.host!.pick(window.innerWidth / 2, look * 0.55) ?? { x: 0, z: 0 };
    const piece = this.freeSpot({ k: kind, x: Math.round(at.x), z: Math.round(at.z), r: 0, c: this.paint });
    this.remember();
    this.pieces.push(piece);
    this.chosen = this.pieces.length - 1;
    // No room around here: the piece shows all the same, in red, and can be dragged to a better spot
    this.refused = this.host!.street?.problem(piece) ?? "";
    this.paintAll();
    this.host!.street?.look?.(piece);
  }

  /** The piece in the hand stands where it cannot stay. */
  private get blocked(): boolean {
    const piece = this.pieces[this.chosen];
    return Boolean(piece && this.host?.street?.problem(piece));
  }

  /** A piece that found no place goes away when it is let go. */
  private dropBlocked(): void {
    if (!this.blocked) return;
    this.pieces.splice(this.chosen, 1);
    this.notice = "Dort war kein Platz. Such eine freie Stelle aus.";
  }

  /** The spot nearest to the middle where the piece touches no other; the middle when everything is full. */
  private freeSpot(piece: SkatePiece): SkatePiece {
    let best: SkatePiece | null = null;
    let near = Infinity;
    // Rather a little further away than behind a house
    const hidden = (p: SkatePiece): number => (this.host!.street?.seen?.(p.x, p.z) === false ? 30 : 0);
    for (let x = -38; x <= 38; x += 2) {
      for (let z = -38; z <= 38; z += 2) {
        if (Math.hypot(x, z) >= near) continue;
        const p = this.fit({ ...piece, x: piece.x + x, z: piece.z + z });
        const d = Math.hypot(x, z) + hidden(p);
        if (d >= near || this.touches(p) || this.host!.street?.problem(p)) continue;
        near = d;
        best = p;
      }
    }
    return best ?? this.fit(piece);
  }

  private fit(piece: SkatePiece): SkatePiece {
    return fitPiece(piece, this.bounds, 0.5);
  }

  /** The end of a rail nearby pulls, everywhere else the half metre grid counts. */
  private land(piece: SkatePiece, reach?: number): SkatePiece {
    const others = this.pieces.filter((_, i) => i !== this.chosen);
    return (this.snap ? snapPiece(piece, others, this.bounds, reach) ?? (this.host?.street ? snapPad(piece, others) : null) : null) ?? this.fit(piece);
  }

  private joined(piece: SkatePiece): boolean {
    return snapPiece(piece, this.pieces.filter((p) => p !== piece), this.bounds, 0.06) !== null;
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
    // Turning a joined rail swings it round the joint
    const now = next.r !== undefined ? this.land({ ...old, ...next }, this.joined(old) ? 2.5 : 0.8) : next.x !== undefined || next.z !== undefined ? this.fit({ ...old, ...next }) : { ...old, ...next };
    const problem = next.c === undefined ? this.host!.street?.problem(now) ?? "" : this.refused;
    if (next.c === undefined && problem && !this.blocked) {
      this.refused = problem;
      return this.paintAll();
    }
    this.remember();
    this.pieces[this.chosen] = now;
    this.refused = problem;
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
    else if (what === "copy" && piece && this.pieces.length < this.most) {
      const free = this.host!.street;
      const after = this.snap ? followPiece(piece, this.pieces, this.bounds) : null;
      const next = after && !free?.problem(after) ? after : this.freeSpot(piece);
      if ((this.refused = free?.problem(next) ?? "")) return this.paintAll();
      this.remember();
      this.pieces.push(next);
      this.chosen = this.pieces.length - 1;
      this.paintAll();
    } else if (what === "snap") {
      this.snap = !this.snap;
      try {
        localStorage.setItem(SNAP_KEY, this.snap ? "1" : "0");
      } catch {
        /* private window: counts until closed */
      }
      this.paintAll();
    } else if (what === "remove" && piece) {
      this.remember();
      this.pieces.splice(this.chosen, 1);
      this.chosen = -1;
      this.paintAll();
    } else if (what === "done") {
      this.dropBlocked();
      this.chosen = -1;
      this.paintAll();
    } else if (what === "undo") {
      const last = this.history.pop();
      if (!last) return;
      [this.pieces, this.ext] = JSON.parse(last) as [SkatePiece[], SkateExt];
      this.chosen = -1;
      this.paintAll();
    } else if (what === "plans") {
      this.plans = !this.plans;
      this.chosen = -1;
      this.paintAll();
    } else if (what === "cancel") this.close(false);
    else if (what === "save" || what === "ride") {
      if (this.changed && !host.save(this.pieces, this.ext, { pieces: this.before, ext: this.beforeExt })) return;
      this.close(what === "ride");
    }
  }

  private get changed(): boolean {
    return this.ext.join() !== this.beforeExt.join() || JSON.stringify(this.pieces) !== JSON.stringify(this.before);
  }

  // ---------------------------------------------------------------- on the slab

  private at(x: number, z: number): number {
    for (let i = this.pieces.length - 1; i >= 0; i -= 1) if (this.over(this.pieces[i]!, x, z)) return i;
    return -1;
  }

  private over(p: SkatePiece, x: number, z: number): boolean {
    return overPiece(p, x, z);
  }

  private readonly onDown = (e: PointerEvent): void => {
    this.fingers.add(e.pointerId);
    if (this.fingers.size > 1) {
      // Second finger: camera, the piece stays where it is
      this.drag = null;
      this.pull = null;
      this.tap = null;
      return;
    }
    // Right click leaves the building, like Escape
    if (e.button === 2) {
      if (this.chosen >= 0) this.act("done");
      else this.act("cancel");
      return;
    }
    if (e.button !== 0) return;
    this.tap = { id: e.pointerId, x: e.clientX, y: e.clientY };
    const spot = this.host!.pick(e.clientX, e.clientY);
    if (!spot) return;
    // Only the chosen piece can be dragged: everywhere else a swipe moves the view
    const p = this.pieces[this.chosen];
    if (!p) {
      if (this.host!.street) return;
      const side = pullSpots(this.ext).findIndex((at) => Math.hypot(at.x - spot.x, at.z - spot.z) < 5);
      if (side < 0) return;
      this.pull = { id: e.pointerId, side, from: this.ext[side]!, at: outward(side, spot), saved: false };
      this.tap = null;
      e.stopPropagation();
      e.preventDefault();
      this.host!.canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (!this.over(p, spot.x, spot.z)) return;
    this.drag = { id: e.pointerId, dx: p.x - spot.x, dz: p.z - spot.z, moved: false, saved: false };
    // The camera must not move along
    e.stopPropagation();
    e.preventDefault();
    this.host!.canvas.setPointerCapture(e.pointerId);
  };

  /** One side follows the finger cell by cell, as far as there is room and nothing falls off. */
  private stretch(side: number, want: number): void {
    const other = this.ext[(side + 2) % 4]!;
    const goal = Math.max(0, Math.min(SKATE_GROW - other, want));
    let next = this.ext;
    let stop = goal === want || want < 0 ? "" : "Größer geht es in diese Richtung nicht.";
    while (next[side] !== goal) {
      const step = next.map((v, k) => (k === side ? v + Math.sign(goal - v) : v)) as unknown as SkateExt;
      const bounds = skateBounds(step);
      stop = this.pieces.some((p) => {
        const f = fitPiece(p, bounds);
        return Math.hypot(f.x - p.x, f.z - p.z) > 0.02;
      }) ? "Am Rand stehen noch Teile." : this.host!.problem(step) ?? "";
      if (stop) break;
      next = step;
    }
    if (next === this.ext && stop === this.notice) return;
    const moved = next !== this.ext;
    if (moved && this.pull && !this.pull.saved) {
      this.remember();
      this.pull.saved = true;
    }
    this.ext = next;
    this.notice = stop;
    if (moved) playSfx("click");
    this.paintAll();
  }

  private readonly onMove = (e: PointerEvent): void => {
    const g = this.pull;
    if (g && g.id === e.pointerId && this.host) {
      e.stopPropagation();
      const spot = this.host.pick(e.clientX, e.clientY);
      if (spot) this.stretch(g.side, g.from + Math.round((outward(g.side, spot) - g.at) / 10));
      return;
    }
    const d = this.drag;
    if (!d || d.id !== e.pointerId || !this.host) return;
    e.stopPropagation();
    if (!d.moved && this.tap && Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) < 6) return;
    d.moved = true;
    const spot = this.host.pick(e.clientX, e.clientY);
    const old = this.pieces[this.chosen];
    if (!spot || !old) return;
    const next = this.land({ ...old, x: spot.x + d.dx, z: spot.z + d.dz });
    if (next.x === old.x && next.z === old.z) return;
    // Over a house the piece waits at the last free spot
    const refused = this.host.street?.problem(next) ?? "";
    if (refused && !this.blocked) {
      this.refused = refused;
      return this.paintJoined(this.wasJoined);
    }
    this.refused = refused;
    if (!d.saved) {
      this.remember();
      d.saved = true;
    }
    this.pieces[this.chosen] = next;
    const joined = this.joined(next);
    if (joined && !this.wasJoined) playSfx("click");
    this.draw();
    this.paintJoined(joined);
    this.paintSum();
  };

  private readonly onUp = (e: PointerEvent): void => {
    this.fingers.delete(e.pointerId);
    if (this.pull?.id === e.pointerId) {
      const grown = this.pull.saved;
      this.pull = null;
      e.stopPropagation();
      if (grown) this.host?.frame(this.ext);
    } else if (this.drag?.id === e.pointerId) {
      this.drag = null;
      e.stopPropagation();
    } else if (this.tap?.id === e.pointerId && Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) < 10 && this.host) {
      // A tap chooses a piece; on the bare slab it lets go of the one before
      const spot = this.host.pick(e.clientX, e.clientY);
      const hit = spot ? this.at(spot.x, spot.z) : -1;
      if (hit !== this.chosen) {
        this.refused = this.notice = "";
        const bad = this.blocked;
        const lost = this.chosen;
        this.dropBlocked();
        this.chosen = bad && hit > lost ? hit - 1 : hit;
        if (this.chosen >= 0) {
          this.plans = false;
          this.paint = this.pieces[this.chosen]!.c;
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

  private wasJoined = false;
  /** Why the piece did not go where it should. */
  private refused = "";

  private paintJoined(joined: boolean): void {
    this.wasJoined = joined;
    const piece = this.pieces[this.chosen];
    if (piece) this.part("cost").textContent = this.refused || joined ? this.refused || "Eingerastet: der Grind läuft hier weiter." : SKATE_SHAPES[piece.k].blurb;
  }

  /** The park as it would be, for this player and (`tell`) for the others. */
  private draw(tell = true): void {
    const { pieces, ext } = this.shown;
    const piece = this.pieces[this.chosen] ?? null;
    this.host!.show(pieces, ext, piece, !piece && !this.plans, this.blocked);
    if (tell) this.host!.tell({ ...skateDiff(this.before, this.pieces), ext: this.ext.join() === this.beforeExt.join() ? null : this.ext });
  }

  private paintAll(tell = true): void {
    if (!this.root || !this.host) return;
    const piece = this.pieces[this.chosen] ?? null;
    this.draw(tell);
    this.part("piece").hidden = !piece;
    this.part("palette").hidden = Boolean(piece) || this.plans;
    this.part("plans").hidden = !this.plans;
    this.root.querySelector('[data-a="plans"]')?.setAttribute("aria-pressed", String(this.plans));
    this.part("hint").textContent = piece ? "Am Teil ziehen verschiebt es, daneben wischen bewegt die Ansicht." : this.plans ? "Ein Plan ersetzt alles, was jetzt dasteht." : this.notice || (this.host.others().length > 0 ? `${this.host.others().map((o) => o.name).join(" und ")} baut hier gerade mit.` : this.host.street ? "Teil aussuchen oder eins in der Stadt antippen." : "Teil antippen zum Ändern, am gelben Pfeil ziehen macht den Park größer.");
    this.root.querySelector('[data-a="snap"]')!.setAttribute("aria-pressed", String(this.snap));
    if (piece) {
      const s = SKATE_SHAPES[piece.k];
      this.part("name").textContent = s.name;
      this.paintJoined(this.joined(piece));
      for (const b of this.root.querySelectorAll<HTMLElement>("[data-c]")) b.setAttribute("aria-pressed", String(Number(b.dataset.c) === piece.c));
    }
    this.root.querySelector<HTMLButtonElement>('[data-a="undo"]')!.disabled = this.history.length === 0;
    this.paintSum();
  }

  private paintSum(): void {
    if (!this.root || !this.host) return;
    const cost = skateChangeCost(this.before, this.pieces, this.beforeExt, this.ext);
    const missing = cost - this.host.funds();
    const full = this.pieces.length >= this.most;
    this.part("sum").textContent = missing > 0 ? `Es fehlen ${euro(missing)}` : cost > 0 ? `Kostet ${euro(cost)}` : cost < 0 ? `Gibt ${euro(-cost)} zurück` : full ? "Mehr Teile passen nicht" : this.host.street ? `${this.pieces.length} von ${STREET_MAX} Teilen stehen in der Stadt` : `${this.pieces.length} Teile auf ${skateArea(this.ext)} Feldern`;
    this.part("sum").classList.toggle("bad", missing > 0);
    for (const a of ["save", "ride"]) this.root.querySelector<HTMLButtonElement>(`[data-a="${a}"]`)!.disabled = missing > 0 || this.blocked;
    for (const b of this.root.querySelectorAll<HTMLButtonElement>("[data-k]")) b.disabled = full;
  }
}
