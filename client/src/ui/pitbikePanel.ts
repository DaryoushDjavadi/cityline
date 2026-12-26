/**
 * 0.203: Parkschild Inspector & Track Editor for 85cc Pitbike Motocross Tracks in the Erlebnispark.
 * Matches RidePanel (.rp) styling and RCT3 ergonomics: Status (Offen/Test/Zu), "Selbst fahren",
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
  private city: CityState | null = null;
  private trackId = -1;
  private editing = false;

  constructor(private readonly hooks: PitbikePanelHooks) {
    this.el = document.createElement("aside");
    this.el.className = "rp pb-panel";
    this.el.hidden = true;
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

    const stateBtn = (st: RideState, label: string) => {
      const disabled = st !== "closed" && !lay.closed;
      return (
        '<button type="button" class="rp-st' + (track.state === st ? " on" : "") + '" data-pbact="state" data-st="' + st + '"' +
        (disabled ? " disabled" : "") + '>' + label + '</button>'
      );
    };

    const pieceBtns = PITBIKE_PIECE_KINDS.map((kind) => {
      const info = PITBIKE_PIECE_INFO[kind];
      const prob = pitbikePieceProblem(grid, track, kind);
      const poor = city.funds < info.cost;
      const dis = Boolean(prob) || poor;
      return (
        '<button type="button" class="rp-piece' + (dis ? " off" : "") + '" data-pbact="piece" data-piece="' + kind + '"' +
        (dis ? " disabled" : "") + ' title="' + (prob ?? (poor ? "Zu wenig Geld" : info.blurb)) + '">' +
        '<b>' + info.short + '</b><small>' + euro.format(info.cost) + ' €</small></button>'
      );
    }).join("");

    const html =
      '<div class="rp-head">' +
        '<span class="rp-ic">' + toolIcon("pitbike", 20) + '</span>' +
        '<div><b>' + track.name + '</b><small>85 ccm Pitbike-Strecke · ' + (lay.closed ? Math.round(lay.totalLength) + ' m Rundkurs' : 'Im Bau (' + track.pieces.length + ' Teile)') + '</small></div>' +
        '<button type="button" class="pk-x" data-pbact="close" aria-label="Schließen">×</button>' +
      '</div>' +
      '<div class="rp-states">' + stateBtn("open", "Offen") + stateBtn("test", "Test") + stateBtn("closed", "Zu") + '</div>' +
      (lay.closed
        ? '<div class="rp-drive-wrap"><button type="button" class="rp-ride-btn pb-drive-cta" data-pbact="drive">' + toolIcon("pitbike", 16) + ' Selbst fahren (3P / 1P)</button></div>'
        : '<p class="rp-hint">Baue Streckenteile an und schließe die Runde zurück zum Startgatter.</p>') +
      '<div class="rp-rates">' +
        '<span><small>Spaß</small><b>' + rate.excitement.toFixed(1).replace(".", ",") + '</b></span>' +
        '<span><small>Intensität</small><b>' + rate.intensity.toFixed(1).replace(".", ",") + '</b></span>' +
        '<span><small>Sprünge</small><b>' + lay.jumps + '</b></span>' +
        '<span><small>Anlieger</small><b>' + lay.berms + '</b></span>' +
      '</div>' +
      '<div class="rp-price">' +
        '<span>Ticketpreis <small>(Fair: ' + rate.fairPrice + ' €)</small></span>' +
        '<div class="rp-step">' +
          '<button type="button" data-pbact="price" data-d="-1" aria-label="Günstiger">−</button>' +
          '<b>' + track.price + ' €</b>' +
          '<button type="button" data-pbact="price" data-d="1" aria-label="Teurer">+</button>' +
        '</div>' +
      '</div>' +
      '<div class="rp-stats">' +
        '<span>Fahrten: <b>' + Math.round(track.riders) + '</b></span>' +
        '<span>Einnahmen: <b>' + euro.format(Math.round(track.revenue)) + ' €</b></span>' +
      '</div>' +
      (showEditor
        ? '<div class="rp-ed">' +
            '<div class="rp-ed-head"><b>Strecken-Editor</b><small>Dirt · Rampen · Anlieger</small></div>' +
            '<div class="rp-pieces">' + pieceBtns + '</div>' +
            '<div class="rp-ed-acts">' +
              '<button type="button" data-pbact="undo"' + (track.pieces.length === 0 ? " disabled" : "") + '>Rückgängig</button>' +
              '<button type="button" class="primary" data-pbact="autoclose"' + (!canClose ? " disabled" : "") + '>Strecke schließen</button>' +
            '</div>' +
          '</div>'
        : '<div class="rp-ed-acts"><button type="button" data-pbact="toggle-edit">Strecke umbauen</button></div>') +
      '<div class="rp-foot">' +
        '<button type="button" class="rp-del" data-pbact="delete">Abreißen (+' + euro.format(Math.round(pitbikeCost(track) / 2)) + ' €)</button>' +
      '</div>';

    setStableHtml(this.el, html, drawn);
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
      this.hooks.sound("demolish");
      this.hooks.command({ op: "pbdelete", track: track.id });
      this.hide();
    }
  }
}
