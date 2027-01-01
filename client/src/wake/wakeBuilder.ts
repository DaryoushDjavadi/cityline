/** Laying a round for the wakeboard boat: anchor points of the way, and floating obstacles beside it. */
import { cleanRoute, pathNear, pathPoint, ROPE_LANE, ROPE_REACH, ROUTE_MAX_PIECES, ROUTE_MAX_POINTS, ROUTE_MIN_POINTS, wayPath, CABLE_MASTS, cableCost, type CableSetup, routeProblem, WAKE_KINDS, WAKE_SHAPES, type BoatRoute, type RouteProblem, type WakeKind } from "../../../shared/src/index.ts";
import { PointEditor, type PointHost } from "../ui/pointEditor.ts";

export interface WakeBuilderHost extends PointHost {
  /** Water here and this many metres around. */
  wet: (x: number, z: number, room: number) => boolean;
  /** A round that fits nearby. */
  suggest: (cable: boolean) => number[] | null;
  /** Money of the city. */
  funds: () => number;
  /** What the map shows: knobs (x, z, 0, …) with their names, the way and the obstacles. */
  draft: (draft: { points: number[]; pieces: number[]; knobs: number[]; names: string[]; chosen: number; cable: boolean } | null) => void;
  save: (route: BoatRoute) => boolean;
}

/** x, z, yaw, kind; kind -1 = anchor of the way. Anchors come first. */
const STRIDE = 4;
const TURN = Math.PI / 12;
/** So close beside the way the boat itself comes through. */
const BOAT_LANE = 5;

export class WakeBuilder extends PointEditor<WakeBuilderHost> {
  private id = 1;
  /** Masts of a cable park instead of a way for the boat. */
  private cable: CableSetup | null = null;
  private paid = 0;
  private tool: WakeKind | "way" = "way";
  private wrong: RouteProblem | null = null;
  /** Turn of the chosen obstacle against the way, kept while it is dragged. */
  private lean = 0;

  constructor() {
    super(STRIDE);
    this.keys.KeyR = "turn";
  }

  open(route: BoatRoute | null, id: number, kind: WakeKind | null, host: WakeBuilderHost, cable: CableSetup | null = route?.cable ?? null): void {
    this.close(false);
    this.id = id;
    this.cable = cable;
    this.paid = route?.cable ? cableCost(route.points) : 0;
    this.tool = kind ?? "way";
    let way = route?.points ?? [];
    // Straight to an obstacle: the round to go with it lies there already
    if (!route && kind) way = host.suggest(!!cable) ?? [];
    const points: number[] = [];
    for (let i = 0; i < way.length; i += 2) points.push(way[i]!, way[i + 1]!, 0, -1);
    points.push(...(route?.pieces ?? []));
    if (!points.length) this.tool = "way";
    const inner: PointHost["screen"] = (all) => host.screen(Array.from({ length: all.length / STRIDE }, (_, i) => [all[i * STRIDE]!, all[i * STRIDE + 1]!, 0]).flat()).map((spot, i) => (this.shown(i) ? spot : null));
    this.begin({ ...host, screen: inner, show: (all) => (all ? this.draw() : host.draft(null)) }, "race-build wake-build", `
      <div class="sk-build-top">
        <div class="sk-build-title"><b>${cable ? route ? "Wakeboard-Anlage ändern" : "Neue Wakeboard-Anlage" : route ? "Bootsstrecke ändern" : "Neue Bootsstrecke"}</b><span data-r="hint" role="status"></span></div>
        <button type="button" class="sk-btn" data-a="undo">Rückgängig</button>
        <button type="button" class="sk-btn sk-exit" data-a="cancel">Verwerfen</button>
      </div>
      <div class="sk-build-low">
        <div class="sk-build-bar rb-picks">
          <div role="group" aria-label="Was setzt du?"><button type="button" class="sk-tool" data-tool="way">${cable ? "Masten" : "Strecke"}</button>${WAKE_KINDS.map((k) => `<button type="button" class="sk-tool" data-tool="${k}">${WAKE_SHAPES[k].name}</button>`).join("")}</div>
          <div><button type="button" class="sk-tool" data-a="suggest">Runde vorschlagen</button><button type="button" class="sk-tool" data-a="back">Andersherum</button><button type="button" class="sk-tool" data-a="turn">Drehen</button></div>
        </div>
        <div class="sk-build-bar">
          <input type="text" maxlength="28" aria-label="Name der Strecke" autocomplete="off">
          <button type="button" class="sk-tool sk-bad" data-a="remove">Entfernen</button>
          <p data-r="sum"></p>
          <button type="button" class="sk-tool sk-ok" data-a="save">Speichern</button>
        </div>
      </div>`, points, route?.name ?? (cable ? "Wakeboard-Anlage" : `Bootsstrecke ${id}`));
  }

  /** Another tile of the build menu while the editor is open. */
  pickTool(kind: WakeKind | null): void {
    this.tool = kind ?? "way";
    this.chosen = -1;
    this.paint();
  }

  private get price(): number { return this.cable ? Math.max(0, cableCost(this.way) - this.paid) : 0; }
  private get poor(): boolean { return this.price > 0 && this.price > this.host!.funds(); }
  private isWay(i: number): boolean { return this.points[i * STRIDE + 3] === -1; }
  /** Only what the chosen tool is about has a knob. */
  private shown(i: number): boolean { return this.isWay(i) === (this.tool === "way"); }
  private get anchors(): number {
    let n = 0;
    while (n < this.count && this.isWay(n)) n += 1;
    return n;
  }
  private get way(): number[] { return Array.from({ length: this.anchors }, (_, i) => [this.points[i * STRIDE]!, this.points[i * STRIDE + 1]!]).flat(); }
  private get pieces(): number[] { return this.points.slice(this.anchors * STRIDE); }

  protected refuse(x: number, z: number): string | null {
    if (this.cable && this.tool === "way") return this.host!.wet(x, z, 7) ? null : "Ein Mast braucht Wasser mit etwas Abstand zum Ufer.";
    return this.host!.wet(x, z, this.tool === "way" ? 8 : 5) ? null : this.tool === "way" ? "Das Boot braucht Wasser mit etwas Abstand zum Ufer." : "Das Hindernis braucht Wasser rundherum.";
  }

  protected hint(text = ""): void {
    const anchors = this.anchors;
    const way = this.tool === "way";
    this.root!.querySelector('[data-r="hint"]')!.textContent = text || (anchors >= ROUTE_MIN_POINTS && this.wrong?.text) || (this.chosen >= 0
      ? way ? "Ziehen verschiebt den Punkt. Daneben tippen lässt ihn los." : "Ziehen verschiebt das Hindernis, „Drehen“ dreht es."
      : this.cable ? !way ? (anchors < ROUTE_MIN_POINTS ? "Zuerst braucht die Anlage drei Masten." : "Tippe unter das Seil oder daneben, dort kommen alle vorbei.")
        : anchors === 0 ? "Tippe aufs Wasser: Hier steht der erste Mast." : anchors < ROUTE_MIN_POINTS ? "Weiter tippen, ab drei Masten schließt sich das Seil." : "Masten ziehen, oder auf das Seil tippen für einen Mast dazwischen."
      : !way ? (anchors < ROUTE_MIN_POINTS ? "Zuerst braucht das Boot eine Runde. Wähle „Strecke“." : "Tippe neben die Strecke. Auf den hellen Linien kommst du am Seil vorbei.")
        : anchors === 0 ? "Tippe aufs Wasser: Hier fährt das Boot los." : anchors < ROUTE_MIN_POINTS ? "Weiter tippen, ab drei Punkten schließt sich die Runde." : "Weiter tippen, Punkte ziehen, oder auf die Linie tippen für einen Punkt dazwischen.");
  }

  protected tapped(x: number, z: number, clientX: number, clientY: number): number[] | string {
    const anchors = this.anchors;
    if (this.tool === "way") {
      if (this.cable && anchors >= CABLE_MASTS.max) return `Mehr als ${CABLE_MASTS.max} Masten gehen nicht.`;
      if (anchors >= ROUTE_MAX_POINTS) return `Mehr als ${ROUTE_MAX_POINTS} Punkte gehen nicht.`;
      const next = [...this.points];
      next.splice(this.legAt(clientX, clientY) * STRIDE, 0, x, z, 0, -1);
      return next;
    }
    if (this.cable && anchors < ROUTE_MIN_POINTS) return "Zuerst braucht die Anlage drei Masten.";
    if (anchors < ROUTE_MIN_POINTS) return "Zuerst braucht das Boot eine Runde. Wähle „Strecke“.";
    if (this.count - anchors >= ROUTE_MAX_PIECES) return `Mehr als ${ROUTE_MAX_PIECES} Hindernisse passen nicht an eine Strecke.`;
    const path = wayPath(this.way, !!this.cable);
    const near = pathNear(path, x, z);
    if (near.dist > ROPE_REACH) return this.cable ? "Zu weit weg, so lang ist das Seil nicht." : "Zu weit weg vom Boot, so lang ist das Seil nicht.";
    if (!this.cable && near.dist < BOAT_LANE) return "Hier fährt das Boot durch. Setz es daneben.";
    const at = pathPoint(path, near.s);
    // Onto the lane when it is close to it anyway
    const k = this.cable ? near.dist < 2.5 ? 0 : 1 : Math.abs(near.dist - ROPE_LANE) < 3 ? ROPE_LANE / near.dist : 1;
    const [px, pz] = [at.x + (x - at.x) * k, at.z + (z - at.z) * k];
    const fits = this.host!.wet(px, pz, 5);
    return [...this.points, fits ? px : x, fits ? pz : z, at.yaw, WAKE_KINDS.indexOf(this.tool)];
  }

  /** Tapped on the way itself: the place among the anchors for a new one, else the end. */
  private legAt(clientX: number, clientY: number): number {
    const anchors = this.anchors;
    if (anchors < ROUTE_MIN_POINTS) return anchors;
    const path = wayPath(this.way, !!this.cable);
    let best = 22;
    let at = -1;
    const rect = this.host!.canvas.getBoundingClientRect();
    const spot = this.host!.pick(clientX, clientY);
    const side = this.host!.pick(clientX + 22, clientY);
    if (!spot || !side || !rect.width) return anchors;
    // 22 pixels on the map in metres
    best = Math.max(4, Math.hypot(side.x - spot.x, side.z - spot.z));
    const near = pathNear(path, spot.x, spot.z);
    if (near.dist < best) at = near.s;
    return at < 0 ? anchors : path.marks.filter((mark) => mark <= at).length;
  }

  protected act(name: string): void {
    const host = this.host;
    if (!host) return;
    if (name === "undo") this.undo();
    else if (name === "cancel") this.close();
    else if (name === "suggest") {
      const way = host.suggest(!!this.cable);
      if (!way) return this.hint("Hier ist nicht genug Wasser für eine Runde.");
      this.tool = "way";
      this.chosen = -1;
      this.lay([...Array.from({ length: way.length / 2 }, (_, i) => [way[i * 2]!, way[i * 2 + 1]!, 0, -1]).flat(), ...this.pieces]);
    } else if (name === "back") {
      const next: number[] = [];
      const n = this.anchors;
      // Same start, the other way round
      for (let i = 0; i < n; i += 1) next.push(...this.points.slice(((n - i) % n) * STRIDE, ((n - i) % n) * STRIDE + STRIDE));
      const pieces = this.pieces;
      for (let i = 2; i < pieces.length; i += STRIDE) pieces[i] = pieces[i]! + Math.PI;
      this.chosen = -1;
      this.lay([...next, ...pieces]);
    } else if (name === "turn") {
      if (this.chosen < 0 || this.isWay(this.chosen)) return;
      const next = [...this.points];
      next[this.chosen * STRIDE + 2] = (next[this.chosen * STRIDE + 2]! + TURN) % (Math.PI * 2);
      this.lay(next);
    } else if (name === "remove") {
      // Without a chosen one the last of this kind goes
      if (this.chosen < 0) this.chosen = this.tool === "way" ? this.anchors - 1 : this.count > this.anchors ? this.count - 1 : -1;
      if (this.chosen >= 0) this.removePoint();
    } else if (name === "save") {
      const input = this.root!.querySelector("input")!;
      const route = cleanRoute({ id: this.id, name: input.value, points: this.way, pieces: this.pieces, ...(this.cable ? { cable: this.cable } : {}) });
      if (!route) {
        if (!input.value.trim()) input.focus();
        return this.hint(input.value.trim() ? "Die Runde braucht mindestens drei Punkte." : "Die Strecke braucht einen Namen.");
      }
      if (!this.wrong && host.save(route)) this.close(false);
    }
  }

  protected clicked(button: HTMLButtonElement): void {
    if (button.dataset.tool) this.pickTool(button.dataset.tool === "way" ? null : button.dataset.tool as WakeKind);
  }

  protected moving(): void {
    const k = this.chosen * STRIDE;
    if (this.chosen >= 0 && !this.isWay(this.chosen) && this.anchors >= ROUTE_MIN_POINTS) {
      const path = wayPath(this.way, !!this.cable);
      this.points[k + 2] = pathPoint(path, pathNear(path, this.points[k]!, this.points[k + 1]!).s).yaw + this.lean;
    }
    this.draw();
    this.check();
  }

  private draw(): void {
    const knobs: number[] = [];
    const names: string[] = [];
    let chosen = -1;
    for (let i = 0; i < this.count; i += 1) {
      if (!this.shown(i)) continue;
      if (i === this.chosen) chosen = names.length;
      knobs.push(this.points[i * STRIDE]!, this.points[i * STRIDE + 1]!, 0);
      names.push(this.isWay(i) ? String(i + 1) : WAKE_SHAPES[WAKE_KINDS[this.points[i * STRIDE + 3]!]!].name[0]!);
    }
    this.host!.draft({ points: this.way, pieces: this.pieces, knobs, names, chosen, cable: !!this.cable });
  }

  private check(): void {
    const { way, pieces } = this;
    this.wrong = way.length ? routeProblem(way, pieces, this.host!.wet, !!this.cable) : null;
    this.hint();
    const n = pieces.length / STRIDE;
    this.root!.querySelector('[data-r="sum"]')!.textContent = this.anchors < ROUTE_MIN_POINTS ? "" : `${Math.round(wayPath(way, !!this.cable).length)} m, ${n} ${n === 1 ? "Hindernis" : "Hindernisse"}${this.cable ? `, ${this.price > 0 ? `${this.price.toLocaleString("de-DE")} €` : "ohne Kosten"}${this.poor ? " (zu wenig Geld)" : ""}` : ""}`;
    this.able("save", this.anchors >= ROUTE_MIN_POINTS && !this.wrong && !this.poor);
  }

  protected paint(): void {
    if (!this.root || !this.host) return;
    const piece = this.chosen >= 0 && !this.isWay(this.chosen);
    if (piece && this.anchors >= ROUTE_MIN_POINTS) {
      const [x, z, yaw] = this.points.slice(this.chosen * STRIDE) as [number, number, number];
      const path = wayPath(this.way, !!this.cable);
      this.lean = yaw - pathPoint(path, pathNear(path, x, z).s).yaw;
    }
    this.draw();
    this.check();
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-tool]")) button.setAttribute("aria-pressed", String(button.dataset.tool === this.tool));
    this.able("undo", this.history.length > 0);
    this.able("remove", this.tool === "way" ? this.anchors > 0 : this.count > this.anchors);
    this.able("turn", piece);
    this.able("back", this.anchors >= ROUTE_MIN_POINTS);
    this.root.querySelector<HTMLElement>('[data-a="suggest"]')!.hidden = this.anchors > 0;
  }
}
