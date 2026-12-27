/**
 * 0.203: Parkschild Inspector & Track Editor for 85cc Pitbike Motocross Tracks in the Erlebnispark.
 * Same look as RidePanel (its rules in the style sheets name both ids): Status (Offen/Test/Zu), "Selbst fahren",
 * Ticket price, Ratings (Spaß/Intensität/Übelkeit), Piece-by-Piece Editor (Gerade, Kurven, Steilkurven,
 * Step-Up, Double/Kicker, Tabletop, Whoops), Undo, Auto-Close & Demolish.
 */
import {
  PITBIKE_PIECE_INFO,
  PITBIKE_PIECE_KINDS,
  PRICE_MAX,
  closePitbikeRoute,
  occupancy,
  parkRides,
  pitbikeCost,
  pitbikeLayout,
  pitbikePieceProblem,
  ratePitbike,
  type CityState,
  type PitbikePieceKind,
  type PitbikeTrack,
  type RideState,
  type ZooOp,
} from "../../../shared/src/index.ts";
import { drawn, toolIcon } from "./icons.ts";
import type { Cue } from "../audio/sfx.ts";
import { setStableHtml } from "./stableHtml.ts";

export interface PitbikePanelHooks {
  command: (op: ZooOp) => void;
  sound: (cue: Cue) => void;
  drive: (trackId: number) => void;
  layout: (open: boolean) => void;
}

const euro = new Intl.NumberFormat("de-DE");

export class PitbikePanel {
  readonly el: HTMLElement;
  private readonly body: HTMLElement;
  private city: CityState | null = null;
  private trackId = -1;
  private editing = false;
  private confirmDelete = false;

  constructor(private readonly hooks: PitbikePanelHooks) {
    this.el = document.createElement("aside");
    this.el.id = "pitbike-panel";
    this.el.hidden = true;
    this.el.setAttribute("aria-label", "Pitbike-Strecke");
    this.el.innerHTML = '<div class="panel-head"><p class="eyebrow">Pitbike-Strecke</p><button type="button" class="pk-x" data-pbact="close" aria-label="Schließen">×</button></div><div id="pbp-body"></div>';
    this.body = this.el.querySelector("#pbp-body") as HTMLElement;
    this.el.addEventListener("click", (e) => this.onClick(e));
  }

  get open(): boolean {
    return !this.el.hidden && this.trackId > 0;
  }

  get track(): number {
    return this.open ? this.trackId : -1;
  }

  show(city: CityState, trackId: number, editMode = false): void {
    this.city = city;
    this.trackId = trackId;
    this.confirmDelete = false;
    this.editing = editMode;
    this.el.hidden = false;
    this.render();
    this.hooks.layout(true);
  }

  hide(): void {
    if (this.el.hidden) return;
    this.el.hidden = true;
    this.trackId = -1;
    this.editing = false;
    this.hooks.layout(false);
  }

  refresh(city: CityState): void {
    this.city = city;
    if (!this.open) return;
    const t = this.currentTrack();
    if (!t) {
      this.hide();
      return;
    }
    this.render();
  }

  private currentTrack(): PitbikeTrack | undefined {
    return this.city?.progress?.zoo?.pitbikes?.find((e) => e.id === this.trackId);
  }

  private render(): void {
    const city = this.city;
    const zoo = city?.progress?.zoo;
    const park = zoo?.park;
    const track = this.currentTrack();
    if (!city || !zoo || !park || !track) return;

    const lay = pitbikeLayout(track);
    const rate = ratePitbike(track);
    const others = parkRides({
      coasters: zoo.coasters,
      flats: zoo.flats,
      pitbikes: zoo.pitbikes?.filter((e) => e.id !== track.id),
    });
    const grid = occupancy(park, zoo.habitats, others);
    const canClose = !lay.closed && track.pieces.length >= 2 && closePitbikeRoute(grid, track) !== null;
    const showEditor = !lay.closed || this.editing;

    const button = (act: string, label: string, more = "", cls = ""): string =>
      '<button type="button" data-pbact="' + act + '" class="' + cls + '" ' + more + ">" + label + "</button>";
    const stateBtn = (st: RideState, label: string): string =>
      button("state", label, 'data-st="' + st + '" data-state="' + st + '"' + (st !== "closed" && !lay.closed ? " disabled" : ""), track.state === st ? "on" : "");
    const chip = (label: string, value: string): string => '<div class="zoo-chip"><small>' + label + "</small><b>" + value + "</b></div>";
    const pieceBtns = PITBIKE_PIECE_KINDS.map((kind) => {
      const info = PITBIKE_PIECE_INFO[kind];
      const problem = pitbikePieceProblem(grid, track, kind) ?? (city.funds < info.cost ? "Zu wenig Geld" : null);
      return button("piece", "<b>" + info.short + "</b><small>" + euro.format(info.cost) + " €</small>", 'data-piece="' + kind + '" title="' + (problem ?? info.blurb) + '"' + (problem ? " disabled" : ""), "rp-piece" + (problem ? " bad" : ""));
    }).join("");

    const html =
      '<h2 class="zoo-title">' + toolIcon("pitbike", 28) + " " + track.name + "</h2>" +
      '<p class="zoo-blurb">' + (lay.closed ? Math.round(lay.totalLength) + " m Rundkurs" : "Noch im Bau: Teile anbauen, bis die Runde wieder am Startgatter ankommt.") + "</p>" +
      (lay.closed ? button("drive", toolIcon("pitbike", 18) + " Selbst fahren", "", "pb-drive-cta") : "") +
      '<div class="rp-states">' + stateBtn("closed", "Zu") + stateBtn("test", "Test") + stateBtn("open", "Offen") + "</div>" +
      (showEditor
        ? '<h3 class="zoo-h3">Strecke bauen</h3><div class="rp-pieces">' + pieceBtns + "</div>" +
          '<div class="zoo-actions small">' + button("undo", "Rückgängig", track.pieces.length === 0 ? "disabled" : "") + button("autoclose", "Runde schließen", canClose ? "" : "disabled") + "</div>"
        : "") +
      '<h3 class="zoo-h3">Bewertung</h3>' +
      '<div class="zoo-chips">' +
        chip("Spaß", rate.excitement.toFixed(1).replace(".", ",")) + chip("Intensität", rate.intensity.toFixed(1).replace(".", ",")) +
        chip("Sprünge", String(lay.jumps)) + chip("Anlieger", String(lay.berms)) +
      "</div>" +
      '<h3 class="zoo-h3">Ticketpreis</h3>' +
      '<div class="rp-price">' +
        button("price", "−", 'data-d="-1" aria-label="Billiger"' + (track.price <= 0 ? " disabled" : "")) +
        "<div><b>" + track.price + " €</b><small>fair ≈ " + rate.fairPrice + " €</small></div>" +
        button("price", "+", 'data-d="1" aria-label="Teurer"' + (track.price >= PRICE_MAX ? " disabled" : "")) +
      "</div>" +
      '<div class="zoo-chips">' + chip("Fahrten", euro.format(Math.round(track.riders))) + chip("Einnahmen", euro.format(Math.round(track.revenue)) + " €") + "</div>" +
      '<div class="zoo-actions small">' +
        (lay.closed ? button("toggle-edit", this.editing ? "Umbau beenden" : "Umbauen") : "") +
        button("delete", this.confirmDelete ? "Wirklich abreißen? (+" + euro.format(Math.round(pitbikeCost(track) / 2)) + " €)" : "Abreißen", "", this.confirmDelete ? "rp-danger" : "") +
      "</div>";

    setStableHtml(this.body, html, drawn);
  }

  private onClick(e: Event): void {
    const btn = (e.target as HTMLElement | null)?.closest("[data-pbact]") as HTMLElement | null;
    if (!btn) return;
    const act = btn.dataset.pbact;
    const track = this.currentTrack();
    if (act === "close") {
      this.hide();
      return;
    }
    if (!track) return;
    if (act === "drive") {
      this.hooks.sound("click");
      this.hooks.drive(track.id);
      return;
    }
    if (act === "state") {
      const st = btn.dataset.st as RideState;
      this.hooks.sound("click");
      this.hooks.command({ op: "pbstate", track: track.id, state: st });
      return;
    }
    if (act === "price") {
      const delta = Number(btn.dataset.d ?? 0);
      const next = Math.max(0, Math.min(PRICE_MAX, track.price + delta));
      this.hooks.sound("click");
      this.hooks.command({ op: "pbprice", track: track.id, price: next });
      return;
    }
    if (act === "piece") {
      const piece = btn.dataset.piece as PitbikePieceKind;
      this.hooks.sound("place");
      this.hooks.command({ op: "pbpiece", track: track.id, piece });
      return;
    }
    if (act === "undo") {
      this.hooks.sound("demolish");
      this.hooks.command({ op: "pbundo", track: track.id });
      return;
    }
    if (act === "autoclose") {
      this.hooks.sound("place");
      this.hooks.command({ op: "pbclose", track: track.id });
      return;
    }
    if (act === "toggle-edit") {
      this.editing = !this.editing;
      this.render();
      return;
    }
    if (act === "delete") {
      if (!this.confirmDelete) {
        this.confirmDelete = true;
        this.render();
        return;
      }
      this.hooks.sound("demolish");
      this.hooks.command({ op: "pbdelete", track: track.id });
      this.hide();
    }
  }
}
