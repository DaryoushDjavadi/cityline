/**
 * Tierpark side panel for roller coasters and stands (RCT style): coaster ratings, ride state,
 * ticket price, riders and revenue, "Mitfahren", the piece-by-piece track editor; for food,
 * drink and souvenir stands the price with sales and visitor feedback. Every change is a zoo
 * command, so coop partners see the same.
 */
import {
  CARS_MAX,
  CARS_MIN,
  CAR_COST,
  DAY_TICKS,
  INSPECT_LABEL,
  PHOTO_COST,
  PHOTO_FAIR,
  PHOTO_PRICE_MAX,
  PHOTO_REFUND,
  careStatus,
  inspectIndex,
  inspectionIn,
  wearOf,
  LEVEL_H,
  MAX_LEVEL,
  UNIT_M,
  PARK_INFO,
  PIECE_INFO,
  PRICE_MAX,
  STANDS,
  ZOO_EVERY,
  ENTRY_DEFAULT,
  PAINT_COLORS,
  PAINT_COST,
  FLAT_INFO,
  cleanCoasterName,
  cleanFlatName,
  coasterCars,
  isRafting,
  coasterPaint,
  trainLabel,
  blockGrid,
  flatRideRefs,
  closeHint,
  closeRoute,
  coasterLayout,
  pieceSteel,
  pieceProblem as rulesProblem,
  parkReport,
  RIDE_CAP,
  SEATS,
  rideSeats,
  priceMood,
  rideFair,
  standPrice,
  tileAt,
  occupancy,
  objectRot,
  parkRides,
  type CityState,
  type Coaster,
  type CrowdEvent,
  type PieceKind,
  type PriceMood,
  type StandKind,
  type ZooOp,
  type FlatRide,
  type RideStat,
  type ZooState,
} from "../../../shared/src/index.ts";
import { drawn, toolIcon } from "./icons.ts";
import type { Cue } from "../audio/sfx.ts";
import { setStableHtml } from "./stableHtml.ts";

export interface RideHooks {
  command: (op: ZooOp) => void;
  sound: (cue: Cue) => void;
  /** Start the first-person ride; false when the train is not running. */
  ride: (id: number) => boolean;
  /** Panel opened/closed/resized (camera inset, other panels). */
  layout: (open: boolean) => void;
  /** The chosen piece changed (ghost and hint follow). */
  piece: () => void;
}

const PER_DAY = DAY_TICKS / ZOO_EVERY;
const euro = new Intl.NumberFormat("de-DE");
const euro2 = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
const STAND_ICON: Record<StandKind, string> = { food: "🍟", drink: "🥤", souvenir: "🧸" };

export const MOOD_TEXT: Record<PriceMood, { icon: string; text: string }> = {
  cheap: { icon: "😀", text: "Günstig – mehr Gäste, die Besucher freuen sich." },
  fair: { icon: "🙂", text: "Fairer Preis – so kommt am meisten Geld rein." },
  pricey: { icon: "😕", text: "Teuer – einige gehen lieber weiter." },
  rip: { icon: "😠", text: "Zu teuer! Kaum jemand kauft, die Laune im Park sinkt." },
};

export const PIECE_REASON: Record<string, string> = {
  coaster_path_low: "Über Wege erst ab Höhe 2",
  coaster_habitat: "Über Gehege erst ab Höhe 2",
  coaster_support: "Keine freie Stütze",
  coaster_track: "Achterbahn im Weg",
  coaster_blocked: "Hier steht etwas",
  coaster_edge: "Parkrand",
  coaster_high: "Schon ganz oben",
  coaster_low: "Erst hochfahren",
  coaster_cross: "Strecke kreuzt sich",
  coaster_closed: "Rundkurs fertig",
  coaster_slow: "Zu wenig Schwung",
  coaster_chain: "Kette unnötig",
  coaster_steep: "Zu steil",
  rafting_no_loop: "Kein Looping bei Rafting",
};

/** Short German reason shown with the red ghost (one sentence). */
export const PIECE_WHY: Record<string, string> = {
  coaster_path_low: "Zu niedrig: über einem Weg muss die Strecke mindestens auf Höhe 2 liegen.",
  coaster_habitat: "Zu niedrig: über einem Gehege muss die Strecke mindestens auf Höhe 2 liegen. Die Stützen stehen draußen.",
  coaster_support: "Die Stütze fände hier keinen freien Boden — nicht im Gehege, auf einem Weg oder auf einem Gebäude.",
  coaster_track: "Im Weg: hier liegt schon eine Achterbahn.",
  coaster_blocked: "Im Weg: hier steht ein Stand, Baum oder anderes Gebäude.",
  coaster_edge: "Würde den Park verlassen.",
  coaster_high: "Zu hoch: die Höchsthöhe (Stufe 8) ist erreicht.",
  coaster_low: "Geht nicht tiefer: die Strecke liegt schon am Boden.",
  coaster_cross: "Die Strecke würde sich selbst kreuzen (kein Platz für die Durchfahrt).",
  coaster_closed: "Der Rundkurs ist schon geschlossen.",
  coaster_slow: "Zu wenig Schwung: der Zug schafft den Hügel nicht. Erst eine Abfahrt davor bauen oder einen Kettenlift.",
  coaster_chain: "Hier braucht es keinen Kettenlift: der Zug hat noch genug Schwung. Nimm „Hügel hoch“.",
  coaster_steep: "Zu steil: nach einer steilen Abfahrt erst ein ebenes Stück (Tal), dann wieder hoch.",
  rafting_no_loop: "Wasserrafting erlaubt Steigungen, Abfahrten und steile Kurven — aber keine Loopings.",
  funds: "Zu wenig Geld.",
  steel: "Zu wenig Stahl — Bergwerk bauen und Erz einschmelzen.",
};

function setHtml(el: HTMLElement, html: string): void {
  // 0.137: keeps scroll positions and waits while a strip is being scrolled.
  setStableHtml(el, html, drawn);
}

/** 0.194: RCT3 rating trio (Nervenkitzel / Intensität / Übelkeit) with a short verdict. */
function rideVerdict(excitement: number, intensity: number, nausea: number): { text: string; tone: string } {
  if (excitement <= 0) return { text: "Noch keine Bewertung.", tone: "" };
  if (nausea >= 7) return { text: "Vielen Gästen wird übel – sanftere Kurven oder weniger Drehungen helfen.", tone: "bad" };
  if (intensity >= 8.5) return { text: "Extrem intensiv – nur für Mutige, Familien bleiben eher weg.", tone: "warn" };
  if (excitement < 3) return { text: "Etwas zahm – mehr Tempo, Höhe oder Kurven steigern den Nervenkitzel.", tone: "warn" };
  if (excitement >= 6 && nausea < 5) return { text: "Publikumsliebling: viel Nervenkitzel und gut verträglich.", tone: "good" };
  if (intensity >= 7) return { text: "Intensiv, aber für die meisten Gäste gut machbar.", tone: "" };
  return { text: "Solide Fahrt für die meisten Gäste.", tone: "" };
}

function ratingTrio(excitement: number, intensity: number, nausea: number): string {
  const card = (label: string, value: number, cls: string) =>
    `<div class="rp-rcard ${cls}"><small>${label}</small><b>${value.toFixed(1)}</b><i><span style="width:${Math.min(100, value * 10)}%"></span></i><em>${level(value)}</em></div>`;
  const verdict = rideVerdict(excitement, intensity, nausea);
  return `<div class="rp-rcards">${card("Nervenkitzel", excitement, "exc")}${card("Intensität", intensity, "int")}${card("Übelkeit", nausea, "nau")}</div>
    <p class="rp-verdict ${verdict.tone}">${verdict.text}</p>`;
}

function level(value: number): string {
  return value < 2 ? "sehr niedrig" : value < 4 ? "niedrig" : value < 6 ? "mittel" : value < 8 ? "hoch" : "sehr hoch";
}

/** 0.143: track editor icons as clean line SVGs (no emoji), one consistent stroke style. */
const svg = (d: string) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const TI = {
  left: svg('<path d="M16 20v-6a5 5 0 0 0-5-5H5"/><path d="m8 5-4 4 4 4"/>'),
  right: svg('<path d="M8 20v-6a5 5 0 0 1 5-5h6"/><path d="m16 5 4 4-4 4"/>'),
  straight: svg('<path d="M12 20V4"/><path d="m7 9 5-5 5 5"/>'),
  loop: svg('<path d="M4 20c4 0 6-2 7-5"/><circle cx="12" cy="10" r="5"/><path d="M13 15c1 3 3 5 7 5"/>'),
  chain: svg('<path d="M4 20 20 6"/><path d="m7 14 3 3M11 10.5l3 3M15 7l3 3"/>'),
  up: svg('<path d="M3 19h4l10-8h4"/><path d="m17 7 4 4-4 4"/>'),
  steepUp: svg('<path d="M3 20h3L17 5"/><path d="M12 4h5v5"/>'),
  down: svg('<path d="M3 7h4l10 8h4"/><path d="m17 11 4 4-4 4"/>'),
  steepDown: svg('<path d="M3 4h3l11 15"/><path d="M17 14v5h-5"/>'),
  plunge: svg('<path d="M4 4h5v16"/><path d="m5 15 4 5 4-5"/><path d="M15 4h5"/>'),
  chainLeft: svg('<path d="M18 20V12a4 4 0 0 0-4-4H5"/><path d="m8 4-4 4 4 4"/><path d="M16 15h3M16 18h3"/>'),
  chainRight: svg('<path d="M6 20V12a4 4 0 0 1 4-4h9"/><path d="m16 4 4 4-4 4"/><path d="M5 15h3M5 18h3"/>'),
  upLeft: svg('<path d="M18 20V12a4 4 0 0 0-4-4H5"/><path d="m8 4-4 4 4 4"/><path d="M14 18l4-4 4 4"/>'),
  upRight: svg('<path d="M6 20V12a4 4 0 0 1 4-4h9"/><path d="m16 4 4 4-4 4"/><path d="M2 18l4-4 4 4"/>'),
  downLeft: svg('<path d="M18 20V12a4 4 0 0 0-4-4H5"/><path d="m8 4-4 4 4 4"/><path d="M14 14l4 4 4-4"/>'),
  downRight: svg('<path d="M6 20V12a4 4 0 0 1 4-4h9"/><path d="m16 4 4 4-4 4"/><path d="M2 14l4 4 4-4"/>'),
  build: svg('<path d="M12 5v14M5 12h14"/>'),
  undo: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
};

export class RidePanel {
  readonly el: HTMLElement;
  private body: HTMLElement;
  private city: CityState | null = null;
  private coasterId = -1;
  private standTile = -1;
  /** 0.139: "Verschieben" — the park view takes over with its preview + confirm bar. */
  onMove: ((tile: number) => void) | null = null;
  private gateOn = false;
  editing = false;
  /** Piece shown in the preview (last hovered/used). */
  piece: PieceKind = "straight";
  /** Banked curves on (left/right become bleft/bright). */
  bank = false;
  /** Phone track editor: expand the full piece panel above the slim bar. */
  more = false;
  private confirmDelete = false;
  /** Recent visitor reactions per stand tile / coaster id (timestamps in ms). */
  private readonly reactions = new Map<string, { at: number; refused: boolean; mood?: string }[]>();
  private routeCache: { key: string; route: PieceKind[] | null } = { key: "", route: null };

  constructor(private readonly hooks: RideHooks) {
    this.el = document.createElement("aside");
    this.el.id = "ride-panel";
    this.el.hidden = true;
    this.el.setAttribute("aria-label", "Achterbahn oder Stand");
    this.el.innerHTML = `<div class="panel-head"><p class="eyebrow" id="rp-eyebrow">Achterbahn</p><button type="button" class="pk-x" data-act="rp-close" aria-label="Schließen">×</button></div><div id="rp-body"></div>`;
    this.body = this.el.querySelector("#rp-body") as HTMLElement;
    this.el.addEventListener("click", (event) => this.onClick(event));
    this.el.addEventListener("input", (event) => {
      const input = event.target as HTMLInputElement;
      const coaster = this.current();
      if (input.dataset?.act === "name-input" && coaster) this.paintDraft(coaster).name = input.value;
    });
    this.el.addEventListener("change", (event) => {
      const input = event.target as HTMLInputElement;
      if (input.dataset?.act !== "flat-name") return;
      const name = cleanFlatName(input.value, "");
      if (!name || !this.currentFlat()) return;
      this.hooks.command({ op: "cstyle", coaster: this.coasterId, name });
      this.hooks.sound("click");
    });
    this.el.addEventListener("pointerover", (event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>("[data-piece]");
      if (target && this.editing && this.piece !== target.dataset.piece) {
        this.piece = target.dataset.piece as PieceKind;
        this.hooks.piece();
      }
    });
    this.el.addEventListener("input", (event) => {
      const input = event.target as HTMLInputElement;
      if (input.dataset.act !== "price-range") return;
      const label = this.el.querySelector(".rp-price b");
      if (label) label.textContent = `${input.value} €`;
    });
    this.el.addEventListener("change", (event) => {
      const input = event.target as HTMLInputElement;
      if (input.dataset.act === "price-range") this.setPrice(Number(input.value));
    });
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  get coaster(): number {
    return this.open ? this.coasterId : -1;
  }

  get gate(): boolean {
    return this.open && this.gateOn;
  }

  get stand(): number {
    return this.open ? this.standTile : -1;
  }

  /** Coop activity: what menu is open (Autoscooter, coaster, stand, gate). */
  activity(): { doing: string; focus: string } | null {
    if (!this.open) return null;
    if (this.gateOn) return { doing: "Eingang · Preise", focus: "gate" };
    if (this.standTile >= 0) {
      const zoo = this.zoo();
      const kind = zoo?.park ? STANDS.find((entry) => PARK_INFO[entry].code === tileAt(zoo.park!, this.standTile)) : undefined;
      return { doing: kind ? PARK_INFO[kind].name : "Stand", focus: `stand:${this.standTile}` };
    }
    const flat = this.currentFlat();
    if (flat) return { doing: flat.name, focus: `flat:${flat.id}` };
    const coaster = this.current();
    if (coaster) {
      return {
        doing: this.editing ? `Strecke · ${coaster.name}` : coaster.name,
        focus: `coaster:${coaster.id}`,
      };
    }
    return null;
  }

  /** Open paint-shop choices for one coaster (nothing is sent until "Lackieren"). */
  private draft: { id: number; rail: number; support: number; train: number; cars: number; name: string } | null = null;

  private paintDraft(coaster: Coaster): NonNullable<RidePanel["draft"]> {
    if (!this.draft || this.draft.id !== coaster.id) {
      const paint = coasterPaint(coaster);
      this.draft = { id: coaster.id, ...paint, cars: coasterCars(coaster), name: coaster.name };
    }
    return this.draft;
  }

  /** Wartung (Defekt / Mechaniker / Prüfintervall) and the Fotopunkt of a coaster or flat ride. */
  private careBlock(ride: Coaster | FlatRide): string {
    const zoo = this.zoo();
    const tick = this.city?.tick ?? 0;
    const funds = this.city?.funds ?? 0;
    const coaster = "pieces" in ride ? ride : null;
    const status = careStatus(ride, zoo?.jobs, tick);
    const mechanics = zoo?.mechanics?.length ?? 0;
    const wear = Math.round(wearOf(ride));
    const banner =
      status === "broken"
        ? `<p class="rp-care bad"><b>Defekt</b> – ${mechanics > 0 ? "ein Mechaniker macht sich gleich auf den Weg." : `ohne Mechaniker kommt nach etwa einer Minute der Notdienst (${euro.format(250)} €).`}</p>`
        : status === "repair"
          ? `<p class="rp-care warn"><b>Defekt</b> – ein Mechaniker ist unterwegs und repariert die Bahn.</p>`
          : status === "inspect"
            ? `<p class="rp-care"><b>Wartung</b> – ein Mechaniker prüft die Bahn gerade.</p>`
            : "";
    const level = inspectIndex(ride);
    const next = inspectionIn(ride, tick);
    const nextText = next < 0 ? "keine Wartung geplant" : next === 0 ? "Wartung fällig" : `nächste Wartung in ${Math.max(1, Math.round(next / 2 / 60))} Min.`;
    const insp = INSPECT_LABEL.map((label, i) => `<button type="button" data-act="insp" data-level="${i}" class="${level === i ? "on" : ""}" aria-pressed="${level === i}">${i === 0 ? "nie" : label.replace("alle ", "").replace(" Min.", "")}</button>`).join("");
    const photo = ride.photo;
    const photoHtml = photo
      ? `<div class="rp-photo">
          <div class="zoo-chips">
            <div class="zoo-chip"><small>Fotos verkauft</small><b>${euro.format(photo.sold ?? 0)}</b></div>
            <div class="zoo-chip"><small>Foto-Einnahmen</small><b>${euro.format(Math.round(photo.revenue ?? 0))} €</b></div>
          </div>
          <div class="rp-price"><button type="button" data-act="photo-price" data-d="-1" aria-label="Foto billiger" ${photo.price <= 0 ? "disabled" : ""}>−</button><div><b>${photo.price} €</b><small>Fotopreis</small></div><button type="button" data-act="photo-price" data-d="1" aria-label="Foto teurer" ${photo.price >= PHOTO_PRICE_MAX ? "disabled" : ""}>+</button></div>
          ${coaster ? `<div class="rp-price"><button type="button" data-act="photo-move" data-d="-1" aria-label="Fotopunkt zurück" ${photo.at <= 0 ? "disabled" : ""}>‹</button><div><b>Teil ${photo.at + 1}/${coaster.pieces.length}</b><small>Stelle an der Strecke</small></div><button type="button" data-act="photo-move" data-d="1" aria-label="Fotopunkt vor" ${photo.at >= coaster.pieces.length - 1 ? "disabled" : ""}>›</button></div>` : ""}
          <p class="rp-feedback">Die Kamera blitzt, wenn ein Zug vorbeifährt. Fahrgäste kaufen das Foto beim Aussteigen – zum fairen Preis (${PHOTO_FAIR} €) die meisten.</p>
          <div class="zoo-actions small"><button type="button" data-act="photo-remove">Fotopunkt entfernen · +${euro.format(Math.round(PHOTO_COST * PHOTO_REFUND))} €</button></div>
        </div>`
      : `<p class="rp-feedback">Eine Kamera an der Bahn knipst die Fahrgäste. Beim Aussteigen kaufen viele ein Foto – das bringt zusätzliches Geld.</p>
         <div class="zoo-actions small"><button type="button" class="zoo-primary" data-act="photo-build" ${funds >= PHOTO_COST && (!coaster || coaster.pieces.length > 0) ? "" : "disabled"} title="${funds < PHOTO_COST ? "Zu wenig Geld" : "Kamera aufstellen"}">Fotopunkt bauen · ${euro.format(PHOTO_COST)} €</button></div>`;
    return `
      ${banner}
      <h3 class="zoo-h3">Wartung</h3>
      <div class="rp-care-row"><span>Abnutzung <b>${wear} %</b></span><span>${nextText}</span></div>
      <div class="rp-insp" role="group" aria-label="Prüfintervall in Minuten"><small>Prüfung alle … Min.</small><div>${insp}</div></div>
      <h3 class="zoo-h3">Fotopunkt</h3>
      ${photoHtml}`;
  }

  private trainBlock(coaster: Coaster): string {
    const cars = coasterCars(coaster);
    const seats = cars * 4;
    const funds = this.city?.funds ?? 0;
    const canBuy = cars < CARS_MAX && funds >= CAR_COST;
    const full = cars >= CARS_MAX;
    const nextLabel = cars <= 1 ? "Anhänger kaufen" : "Weiteren Wagen kaufen";
    return `
      <h3 class="zoo-h3">Zug</h3>
      <div class="rp-train">
        <div class="zoo-chips">
          <div class="zoo-chip"><small>Zug</small><b>${trainLabel(cars)}</b></div>
          <div class="zoo-chip"><small>Plätze</small><b>${seats}</b></div>
          <div class="zoo-chip"><small>Nächster Wagen</small><b>${full ? "Maximum" : `${euro.format(CAR_COST)} €`}</b></div>
        </div>
        <p class="rp-feedback">Jede Bahn startet mit einem kleinen Wagen. Mehr Wagen oder Anhänger bringen mehr Fahrgäste und Einnahmen — und etwas mehr Unterhalt.</p>
        <div class="zoo-actions small rp-trainbar">
          <button type="button" class="zoo-primary" data-act="car-buy" ${canBuy ? "" : "disabled"} title="${full ? "Zug ist voll" : funds < CAR_COST ? "Zu wenig Geld" : `${nextLabel} für ${euro.format(CAR_COST)} €`}">${full ? "Zug voll" : `${nextLabel} · ${euro.format(CAR_COST)} €`}</button>
          <button type="button" data-act="car-sell" ${cars > CARS_MIN ? "" : "disabled"} title="Einen Wagen abkoppeln (kostenlos)">Wagen abkoppeln</button>
        </div>
      </div>`;
  }

  private paintBlock(coaster: Coaster): string {
    const d = this.paintDraft(coaster);
    const now = coasterPaint(coaster);
    const cars = coasterCars(coaster);
    const painted = d.rail !== now.rail || d.support !== now.support || d.train !== now.train;
    const name = cleanCoasterName(d.name);
    const cost = (painted ? PAINT_COST : 0) + Math.max(0, d.cars - cars) * CAR_COST;
    const changed = painted || d.cars !== cars || (name !== null && name !== coaster.name);
    const funds = this.city?.funds ?? 0;
    const poor = cost > funds;
    const row = (label: string, key: "rail" | "support" | "train") => `
      <div class="rp-swrow" role="group" aria-label="${label}"><span>${label}</span><div>${PAINT_COLORS.map((color, i) =>
        `<button type="button" class="rp-sw${d[key] === i ? " on" : ""}" data-act="paint" data-which="${key}" data-i="${i}" title="${color.name}" aria-label="${label}: ${color.name}" aria-pressed="${d[key] === i}" style="--sw:#${color.rail.toString(16).padStart(6, "0")}"></button>`).join("")}</div></div>`;
    return `
      <h3 class="zoo-h3">Lackiererei</h3>
      <div class="rp-paint">
        <label class="rp-field"><span>Name am Schild</span><input class="rp-name" type="text" maxlength="24" value="${d.name.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" data-act="name-input" autocomplete="off" aria-label="Name der Bahn"></label>
        ${row("Schienen", "rail")}${row("Stützen", "support")}${row("Zug", "train")}
        <div class="rp-price rp-cars">
          <button type="button" data-act="cars" data-d="-1" aria-label="Weniger Wagen" ${d.cars <= CARS_MIN ? "disabled" : ""}>−</button>
          <div><b>${trainLabel(d.cars)}</b><small>${d.cars * 4} Plätze · ${d.cars > cars ? `+${euro.format((d.cars - cars) * CAR_COST)} €` : d.cars < cars ? "Abbau kostenlos" : `weitere ${euro.format(CAR_COST)} € je Wagen`}</small></div>
          <button type="button" data-act="cars" data-d="1" aria-label="Mehr Wagen" ${d.cars >= CARS_MAX ? "disabled" : ""}>+</button>
        </div>
        <p class="rp-feedback">Neue Farbe ${euro.format(PAINT_COST)} €, Umbenennen kostenlos. Wagen kaufst du auch oben unter Zug.</p>
        ${poor ? `<p class="rp-warn">Zu wenig Geld für diese Änderung.</p>` : ""}
        <div class="zoo-actions small rp-paintbar">
          <button type="button" class="zoo-primary rp-apply" data-act="paint-apply" ${changed && !poor ? "" : "disabled"}>Lackieren${cost > 0 ? ` · ${euro.format(cost)} €` : ""}</button>
          <button type="button" data-act="paint-reset" ${changed ? "" : "disabled"}>Zurücksetzen</button>
        </div>
      </div>`;
  }

  private zoo(): ZooState | null {
    return this.city?.progress?.zoo ?? null;
  }

  private current(): Coaster | null {
    return this.zoo()?.coasters?.find((entry) => entry.id === this.coasterId) ?? null;
  }

  private currentFlat(): FlatRide | null {
    return this.zoo()?.flats?.find((entry) => entry.id === this.coasterId) ?? null;
  }

  showCoaster(city: CityState, id: number, edit = false): void {
    this.city = city;
    this.coasterId = id;
    this.standTile = -1;
    this.gateOn = false;
    this.editing = edit;
    if (!edit) this.more = false;
    this.confirmDelete = false;
    this.show();
  }

  showFlat(city: CityState, id: number): void {
    this.city = city;
    this.coasterId = id;
    this.standTile = -1;
    this.gateOn = false;
    this.editing = false;
    this.confirmDelete = false;
    this.show();
  }

  /** The Tierpark gate: entrance price. */
  showGate(city: CityState): void {
    this.city = city;
    this.gateOn = true;
    this.standTile = -1;
    this.coasterId = -1;
    this.editing = false;
    this.confirmDelete = false;
    this.show();
  }

  showStand(city: CityState, tile: number): void {
    this.city = city;
    this.gateOn = false;
    this.standTile = tile;
    this.coasterId = -1;
    this.editing = false;
    this.confirmDelete = false;
    this.show();
  }

  private show(): void {
    this.el.hidden = false;
    document.body.dataset.ridePanel = "on";
    this.render();
    this.body.scrollTop = 0;
    this.hooks.layout(true);
  }

  hide(): void {
    if (this.el.hidden) return;
    this.el.hidden = true;
    this.editing = false;
    this.more = false;
    document.body.dataset.ridePanel = "off";
    document.body.dataset.rideEdit = "off";
    this.hooks.layout(false);
  }

  setEditing(on: boolean): void {
    this.editing = on;
    if (!on) this.more = false;
    this.render();
    this.body.scrollTop = 0;
    this.hooks.layout(true);
  }

  update(city: CityState): void {
    this.city = city;
    if (!this.open) return;
    // Do not rebuild the panel while someone types a name.
    if (document.activeElement instanceof HTMLInputElement && document.activeElement.classList.contains("rp-name") && this.el.contains(document.activeElement)) return;
    this.render();
  }

  /** Visitor reactions for the feedback lines (bought / too expensive / ride moods). */
  onCrowd(event: CrowdEvent): void {
    let key = "";
    let refused = false;
    let mood: string | undefined;
    if (event.type === "buy") {
      key = `s${event.tile}`;
      refused = !!event.refused;
    } else if (event.type === "ride") {
      key = `c${event.ride}`;
      refused = event.mood === "pricey";
      mood = event.mood;
    } else if (event.type === "gate") {
      key = "g";
      refused = true;
    } else return;
    const now = performance.now();
    const list = this.reactions.get(key) ?? [];
    list.push({ at: now, refused, mood });
    while (list.length > 0 && now - list[0].at > 60_000) list.shift();
    if (list.length > 200) list.splice(0, list.length - 200);
    this.reactions.set(key, list);
  }

  private recent(key: string): { buys: number; refused: number; moods: Record<string, number> } {
    const now = performance.now();
    const list = (this.reactions.get(key) ?? []).filter((entry) => now - entry.at <= 60_000);
    const moods: Record<string, number> = {};
    for (const entry of list) if (entry.mood) moods[entry.mood] = (moods[entry.mood] ?? 0) + 1;
    return { buys: list.filter((entry) => !entry.refused).length, refused: list.filter((entry) => entry.refused).length, moods };
  }

  /** Close route for the editor (cached per track). */
  route(coaster: Coaster): PieceKind[] | null {
    const zoo = this.zoo();
    if (!zoo?.park) return null;
    const key = `${coaster.id}:${coaster.station}:${coaster.dir}:${coaster.pieces.join("")}:${zoo.park.tiles}:${zoo.habitats.map((h) => h.cell).join(".")}:${(zoo.coasters ?? []).map((c) => c.pieces.length).join(".")}`;
    if (this.routeCache.key !== key) {
      this.routeCache = { key, route: closeRoute(coaster, blockGrid(zoo.park, zoo.habitats, zoo.coasters ?? [], coaster.id)) };
    }
    return this.routeCache.route;
  }

  /** Build the chosen piece at the open end (button, Enter, click on the ghost). */
  placePiece(): void {
    const coaster = this.current();
    if (!coaster || !this.editing) return;
    if (this.pieceProblem(coaster, this.piece)) {
      this.hooks.sound("reject");
      return;
    }
    this.hooks.command({ op: "cpiece", coaster: coaster.id, piece: this.piece });
    this.hooks.sound("place");
  }

  private turnKind(side: "left" | "right"): PieceKind {
    return (this.bank ? (side === "left" ? "bleft" : "bright") : side) as PieceKind;
  }

  /** If Hoch/Runter or a chain lift is active, Links/Rechts become the matching sloped (or lift) curve. */
  private slopeTurn(side: "left" | "right"): PieceKind | null {
    const p = this.piece;
    if (p === "up" || p === "uleft" || p === "uright") return side === "left" ? "uleft" : "uright";
    if (p === "rise" || p === "rise2" || p === "rleft" || p === "rright") return side === "left" ? "rleft" : "rright";
    if (p === "fall" || p === "down" || p === "plunge" || p === "fleft" || p === "fright") return side === "left" ? "fleft" : "fright";
    return null;
  }

  private isLeftPiece(kind: PieceKind): boolean {
    return kind === "left" || kind === "bleft" || kind === "rleft" || kind === "uleft" || kind === "fleft";
  }

  private isRightPiece(kind: PieceKind): boolean {
    return kind === "right" || kind === "bright" || kind === "rright" || kind === "uright" || kind === "fright";
  }

  /** First fitting kind, or the preferred one so the disabled reason stays visible. Repeat cycles the family. */
  private pickKind(coaster: Coaster, kinds: PieceKind[], cycle: boolean): PieceKind {
    const ok = kinds.filter((kind) => !this.pieceProblem(coaster, kind));
    const pool = ok.length ? ok : kinds;
    if (cycle) {
      const i = pool.indexOf(this.piece);
      if (i >= 0) return pool[(i + 1) % pool.length];
    }
    return pool[0];
  }

  chooseTurn(side: "left" | "right" | "straight"): void {
    const coaster = this.current();
    if (!coaster || !this.editing) return;
    this.piece = side === "straight" ? "straight" : (this.slopeTurn(side) ?? this.turnKind(side));
    this.hooks.sound("click");
    this.render();
    this.hooks.piece();
  }

  chooseSlope(dir: "up" | "down"): void {
    const coaster = this.current();
    if (!coaster || !this.editing) return;
    const kinds: PieceKind[] = dir === "up" ? ["rise", "up", "rise2"] : ["fall", "down", "plunge"];
    this.piece = this.pickKind(coaster, kinds, kinds.includes(this.piece));
    this.hooks.sound("click");
    this.render();
    this.hooks.piece();
  }

  /** Desktop shortcuts while the track editor is open (caller already skipped focused inputs). */
  handleEditorKey(event: KeyboardEvent): boolean {
    const code = event.code;
    const shift = event.shiftKey;
    if (code === "Enter") {
      event.preventDefault();
      this.placePiece();
      return true;
    }
    if (code === "Backspace") {
      event.preventDefault();
      const coaster = this.current();
      if (coaster?.pieces.length) {
        this.hooks.command({ op: "cundo", coaster: coaster.id });
        this.hooks.sound("demolish");
      }
      return true;
    }
    if (code === "ArrowLeft") {
      event.preventDefault();
      this.chooseTurn("left");
      return true;
    }
    if (code === "ArrowRight") {
      event.preventDefault();
      this.chooseTurn("right");
      return true;
    }
    if (code === "ArrowUp" && !shift) {
      event.preventDefault();
      this.chooseTurn("straight");
      return true;
    }
    if (code === "PageUp" || (code === "ArrowUp" && shift)) {
      event.preventDefault();
      this.chooseSlope("up");
      return true;
    }
    if (code === "PageDown" || (code === "ArrowDown" && shift)) {
      event.preventDefault();
      this.chooseSlope("down");
      return true;
    }
    return false;
  }

  /** Whether a piece fits at the open end ("" = fits) – for buttons and the preview colour. */
  pieceProblem(coaster: Coaster, piece: PieceKind): string {
    const zoo = this.zoo();
    if (!zoo?.park) return "coaster_blocked";
    const grid = blockGrid(zoo.park, zoo.habitats, zoo.coasters ?? [], coaster.id, flatRideRefs(zoo.flats));
    const why = rulesProblem(coaster, piece, grid);
    if (why) return why;
    if ((this.city?.funds ?? 0) < PIECE_INFO[piece].cost) return "funds";
    if ((this.city?.steel ?? 0) < pieceSteel(piece)) return "steel";
    return "";
  }

  render(): void {
    const zoo = this.zoo();
    if (!zoo) return this.hide();
    if (this.coasterId >= 0) {
      const coaster = this.current();
      const flat = this.currentFlat();
      if (coaster) this.renderCoaster(zoo, coaster);
      else if (flat) this.renderFlat(zoo, flat);
      else return this.hide();
    } else if (this.gateOn) {
      this.renderGate(zoo);
    } else if (this.standTile >= 0) {
      const kind = zoo.park ? STANDS.find((entry) => PARK_INFO[entry].code === tileAt(zoo.park!, this.standTile)) : undefined;
      if (!kind) return this.hide();
      this.renderStand(zoo, kind);
    }
  }

  /** 0.194: riders per step against what the ride can carry (same capacity the economy uses). */
  private loadText(ride: object, live: RideStat | undefined, open: boolean): string {
    if (!open) return "geschlossen";
    if (!live) return "–";
    const cap = (RIDE_CAP * rideSeats(ride as { cars?: number })) / SEATS;
    if (!(cap > 0)) return "–";
    return `${Math.max(0, Math.min(100, Math.round((live.riders / cap) * 100)))} %`;
  }

  private priceBlock(price: number, fair: number, label: string): string {
    const mood = priceMood(price, fair);
    return `
      <h3 class="zoo-h3">${label}</h3>
      <div class="rp-price">
        <button type="button" data-act="price" data-d="-1" aria-label="Billiger" ${price <= 0 ? "disabled" : ""}>−</button>
        <div><b>${price} €</b><small>fair ≈ ${fair} €</small></div>
        <button type="button" data-act="price" data-d="1" aria-label="Teurer" ${price >= PRICE_MAX ? "disabled" : ""}>+</button>
      </div>
      <input class="rp-range" type="range" min="0" max="${PRICE_MAX}" step="1" value="${price}" data-act="price-range" aria-label="${label}">
      <p class="rp-mood ${mood}"><span>${MOOD_TEXT[mood].icon}</span>${MOOD_TEXT[mood].text}</p>`;
  }

  private queueBlock(ride: { queue?: number[] }, queue: number, wait: number): string {
    const line = ride.queue ?? [];
    const long = wait > 90;
    return `
      <h3 class="zoo-h3">Warteschlange</h3>
      <div class="zoo-chips">
        <div class="zoo-chip"><small>Wartende</small><b>${line.length ? `${queue} (${line.length} Felder)` : "keine Schlange"}</b></div>
        <div class="zoo-chip"><small>Wartezeit</small><b>${line.length ? `${wait >= 60 ? `${Math.floor(wait / 60)} min ${wait % 60} s` : `${wait} s`}` : "–"}</b></div>
      </div>
      ${long ? `<p class="rp-warn">Lange Wartezeit – die Laune im Park sinkt. Mehr Bahnen oder ein höherer Preis helfen.</p>` : ""}
      <div class="zoo-actions small">
        <button type="button" data-act="queue-auto">${line.length ? "🔄 Neu anlegen" : "🚶 Schlange anlegen"}</button>
        ${line.length ? `<button type="button" data-act="queue-clear">Entfernen</button>` : ""}
      </div>`;
  }

  private renderCoaster(zoo: ZooState, coaster: Coaster): void {
    const rafting = isRafting(coaster);
    (this.el.querySelector("#rp-eyebrow") as HTMLElement).textContent = rafting ? "Wasserrafting" : "Achterbahn";
    this.el.classList.toggle("editing", this.editing);
    this.el.classList.toggle("more", this.editing && this.more);
    document.body.dataset.rideEdit = this.open && this.editing ? "on" : "off";
    const layout = coasterLayout(coaster);
    const stats = coaster.stats;
    const report = parkReport(zoo);
    const live = report?.economy.rides.find((entry) => entry.id === coaster.id);
    const state = coaster.state;
    const cars = coasterCars(coaster);
    const upkeepDay = Math.round((0.55 + cars * 0.14) * PER_DAY);
    const waitSec = live?.wait ?? 0;
    const waitTxt = (coaster.queue?.length ?? 0) > 0
      ? (waitSec >= 60 ? `${Math.floor(waitSec / 60)}m ${waitSec % 60}s` : `${waitSec} s`)
      : "–";
    const ratings = stats
      ? `${ratingTrio(stats.excitement, stats.intensity, stats.nausea)}
         <div class="rp-kpis">
           <div class="rp-kpi"><small>Max. Tempo</small><b>${stats.maxKmh} km/h</b></div>
           <div class="rp-kpi"><small>Streckenlänge</small><b>${stats.length} m</b></div>
           <div class="rp-kpi"><small>Max. Höhe</small><b>${euro2.format(stats.maxHeight)} m</b></div>
           <div class="rp-kpi"><small>Wartezeit · Gäste</small><b>${waitTxt} · ${live?.queue ?? 0}</b></div>
           <div class="rp-kpi"><small>Fahrgäste</small><b>${euro.format(Math.round(coaster.riders))}${live ? ` · ${euro.format(Math.round(live.riders * PER_DAY))}/Tag` : ""}</b></div>
           <div class="rp-kpi"><small>Auslastung</small><b>${this.loadText(coaster, live, state === "open")}</b></div>
           <div class="rp-kpi"><small>Einnahmen</small><b>${euro.format(Math.round(coaster.revenue))} €${live ? ` · ${euro.format(Math.round(live.revenue * PER_DAY))} €/Tag` : ""}</b></div>
           <div class="rp-kpi"><small>Unterhalt / Tag</small><b>${euro.format(upkeepDay)} €</b></div>
         </div>`
      : `<p class="zoo-empty rp-norate">${layout.closed ? "Noch keine Bewertung — starte eine Testfahrt für die RCT-Kennzahlen." : "Erst den Rundkurs zur Station schließen, dann Testfahrt starten."}</p>`;
    const moods = this.recent(`c${coaster.id}`);
    const feedbackParts: string[] = [];
    if (moods.moods.thrilled) feedbackParts.push(`${moods.moods.thrilled} begeistert`);
    if (moods.moods.happy) feedbackParts.push(`${moods.moods.happy} zufrieden`);
    if (moods.moods.queasy) feedbackParts.push(`${moods.moods.queasy} übel`);
    if (moods.refused) feedbackParts.push(`${moods.refused}× zu teuer`);
    const feedback = state === "open"
      ? `<p class="rp-feedback">Gäste-Stimmung: ${feedbackParts.length ? feedbackParts.join(" · ") : "noch keine Bewertungen"}</p>`
      : "";
    const stateBtn = (id: string, label: string, dot: string, disabled: boolean, title = "") =>
      `<button type="button" data-act="state" data-state="${id}" class="rp-lamp ${dot}${state === id ? " on" : ""}" ${disabled ? "disabled" : ""} ${title ? `title="${title}"` : ""}><i class="rp-dot" aria-hidden="true"></i><span>${label}</span></button>`;
    let editor = "";
    if (this.editing) {
      if (rafting && this.piece === "loop") this.piece = "straight";
      const route = layout.closed ? [] : this.route(coaster);
      const routeCost = route ? route.reduce((sum, piece) => sum + PIECE_INFO[piece].cost, 0) : 0;
      const btn = (kind: PieceKind, label: string, icon: string) => {
        const problem = layout.closed ? "coaster_closed" : this.pieceProblem(coaster, kind);
        const why = problem ? PIECE_REASON[problem] ?? "Passt nicht" : "";
        const small = problem && problem !== "funds" && problem !== "steel" ? why : problem === "funds" ? "Zu wenig Geld" : problem === "steel" ? "Zu wenig Stahl" : `${euro.format(PIECE_INFO[kind].cost)} € · ${pieceSteel(kind)} Stahl`;
        return `<button type="button" class="rp-piece${kind === this.piece ? " on" : ""}${problem ? " bad" : ""}" data-act="piece" data-piece="${kind}" title="${PIECE_WHY[problem] ?? PIECE_INFO[kind].blurb}"><span>${icon}</span><b>${label}</b><small>${small}</small></button>`;
      };
      const turn = (side: "left" | "right") => this.turnKind(side);
      const group = (title: string, items: string[], cls = "") => `<div class="rp-group ${cls}"><h4>${title}</h4><div class="rp-pieces">${items.join("")}</div></div>`;
      const dirItems = [btn(turn("left"), "Links", TI.left), btn("straight", "Gerade", TI.straight), btn(turn("right"), "Rechts", TI.right)];
      if (!rafting) dirItems.push(btn("loop", "Looping", TI.loop));
      const pieces = [
        group("Richtung", dirItems, "rp-dir"),
        `<button type="button" class="rp-bank${this.bank ? " on" : ""}" data-act="bank" title="Kurven mit Schräglage: weniger Seitenkraft, etwas teurer">Schräglage ${this.bank ? "an" : "aus"}</button>`,
        group("Neigung", [btn("up", rafting ? "Förderband" : "Kettenlift", TI.chain), btn("rise2", "Steil hoch", TI.steepUp), btn("rise", "Hügel hoch", TI.up), btn("fall", "Sanft runter", TI.down), btn("down", "Steil runter", TI.steepDown), btn("plunge", "Sturzflug", TI.plunge)]),
        group("Kurve mit Neigung", [btn("uleft", "Lift links", TI.chainLeft), btn("uright", "Lift rechts", TI.chainRight), btn("rleft", "Hoch links", TI.upLeft), btn("rright", "Hoch rechts", TI.upRight), btn("fleft", "Runter links", TI.downLeft), btn("fright", "Runter rechts", TI.downRight)], "rp-slope-turn"),
      ].join("");
      const cur = layout.cursor;
      const chosenProblem = layout.closed ? null : this.pieceProblem(coaster, this.piece);
      const chosen = layout.closed ? "" : `<p class="rp-chosen${chosenProblem && chosenProblem !== "funds" && chosenProblem !== "steel" ? " bad" : ""}"><b>${PIECE_INFO[this.piece].name}</b>: ${chosenProblem ? PIECE_WHY[chosenProblem] ?? "Passt hier nicht." : PIECE_INFO[this.piece].blurb}</p>`;
      const heightBar = `<div class="rp-height" title="Höhe des Streckenendes"><span>Höhe</span><i>${Array.from({ length: MAX_LEVEL + 1 }, (_, k) => `<b class="${k <= cur.h ? "on" : ""}"></b>`).join("")}</i><em>Stufe ${cur.h} von ${MAX_LEVEL} · ${euro.format(Math.round(cur.h * LEVEL_H * UNIT_M * 10) / 10)} m</em></div>`;
      const status = layout.closed
        ? `<p class="rp-status ok">Rundkurs geschlossen (${coaster.pieces.length} Teile). Jetzt eine Testfahrt starten.</p>`
        : `<p class="rp-status">${closeHint(coaster)}${route ? "" : " <em>Automatisch schließen geht von hier nicht.</em>"}</p>`;
      const climbOn = ["rise", "up", "rise2", "rleft", "rright", "uleft", "uright"].includes(this.piece);
      const dropOn = ["fall", "down", "plunge", "fleft", "fright"].includes(this.piece);
      const quick = (act: string, label: string, icon: string, on: boolean, kind: PieceKind | null, title: string) => {
        const problem = kind && !layout.closed ? this.pieceProblem(coaster, kind) : layout.closed ? "coaster_closed" : "";
        return `<button type="button" class="rp-quick${on ? " on" : ""}${problem && problem !== "funds" && problem !== "steel" ? " bad" : ""}" data-act="quick" data-quick="${act}" title="${title}${problem ? ` — ${PIECE_WHY[problem] ?? "Passt hier nicht."}` : ""}"><span>${icon}</span><b>${label}</b></button>`;
      };
      const climbKind = layout.closed ? "rise" : this.pickKind(coaster, ["rise", "up", "rise2"], false);
      const dropKind = layout.closed ? "fall" : this.pickKind(coaster, ["fall", "down", "plunge"], false);
      const leftKind = this.slopeTurn("left") ?? this.turnKind("left");
      const rightKind = this.slopeTurn("right") ?? this.turnKind("right");
      const canBuild = !layout.closed && !chosenProblem;
      const buildBtn = `<button type="button" data-act="place" class="zoo-primary rp-place rp-build${!coaster.pieces.length && canBuild ? " pulse" : ""}" ${canBuild ? "" : "disabled"} title="${chosenProblem ? PIECE_WHY[chosenProblem] ?? "Passt hier nicht." : "Gewähltes Teil an das Streckenende setzen"}"><span aria-hidden="true">${TI.build}</span><b>${rafting ? "Rinne bauen" : "Schiene bauen"}</b><small>${euro.format(PIECE_INFO[this.piece].cost)} € · ${pieceSteel(this.piece)} Stahl</small></button>`;
      const compact = `
        <div class="rp-compact">
          ${buildBtn}
          <div class="rp-arrows">
            ${quick("left", "Links", TI.left, this.isLeftPiece(this.piece), leftKind, climbOn || dropOn ? PIECE_INFO[leftKind].name : "Kurve nach links")}
            ${quick("straight", "Gerade", TI.straight, this.piece === "straight", "straight", "Ein Feld geradeaus")}
            ${quick("right", "Rechts", TI.right, this.isRightPiece(this.piece), rightKind, climbOn || dropOn ? PIECE_INFO[rightKind].name : "Kurve nach rechts")}
            ${quick("up", "Hoch", TI.up, climbOn, climbKind, "Hoch: Hügel, Lift oder steil — je nachdem, was hier passt.")}
            ${quick("down", "Runter", TI.down, dropOn, dropKind, "Runter: sanft, steil oder Sturzflug — je nachdem, was hier passt.")}
          </div>
          <div class="rp-compact-actions">
            <button type="button" data-act="undo" ${coaster.pieces.length ? "" : "disabled"}>${TI.undo} Rückgängig</button>
            <button type="button" data-act="edit-done" class="zoo-primary">Fertig</button>
            <button type="button" data-act="more" class="rp-more${this.more ? " on" : ""}" aria-expanded="${this.more}">${this.more ? "Weniger" : "Mehr"}</button>
          </div>
        </div>`;
      const info = `<div class="rp-edhead"><b class="rp-edname">${coaster.name}</b><span><small>Stahl</small>${euro.format(this.city?.steel ?? 0)}</span><span><small>Höhe</small>${euro.format(Math.round(cur.h * LEVEL_H * UNIT_M * 10) / 10)} m</span><span><small>Teile</small>${coaster.pieces.length}</span></div>`;
      editor = `
        ${info}
        <h3 class="zoo-h3 rp-full">${rafting ? "Wasserrinne bauen" : "Strecke bauen"}</h3>
        ${layout.closed ? "" : heightBar}
        ${compact}
        ${chosen}
        <div class="rp-full">
        ${pieces}
        <div class="rp-dock">
        ${buildBtn}
        <div class="zoo-actions small rp-edit">
          <button type="button" data-act="undo" ${coaster.pieces.length ? "" : "disabled"}>${TI.undo} Rückgängig</button>
          <button type="button" data-act="close-track" ${!layout.closed && route && route.length ? "" : "disabled"}>Rundkurs schließen${route && route.length ? `<small>${route.length} Teile · ${euro.format(routeCost)} €</small>` : ""}</button>
          <button type="button" data-act="edit-done" class="zoo-primary">Fertig</button>
        </div>
        </div>
        ${status}
        </div>`;
    }
    const running = state !== "closed";
    const rideIcon = toolIcon(rafting ? "rafting" : "coaster");
    setHtml(this.body, `
      <div class="rp-hero${this.editing ? " rp-full" : ""}">
        <span class="rp-hero-ic" aria-hidden="true">${rideIcon}</span>
        <div class="rp-hero-meta">
          <h2 class="zoo-title">${coaster.name}</h2>
          <span class="rp-badge ${rafting ? "raft" : "steel"}">${rafting ? "Wasserrafting" : "Stahlachterbahn"} · ${cars} ${rafting ? (cars === 1 ? "Boot" : "Boote") : (cars === 1 ? "Wagen" : "Wagen")}</span>
        </div>
      </div>
      ${editor}
      <div class="rp-states rp-traffic${this.editing ? " rp-full" : ""}" role="group" aria-label="Betriebsstatus">
        ${stateBtn("closed", "Geschlossen", "red", false)}
        ${stateBtn("test", "Testfahrt", "amber", !layout.closed, layout.closed ? "Leerer Zug fährt eine Proberunde" : "Erst den Rundkurs schließen")}
        ${stateBtn("open", "Offen", "green", !stats, stats ? "Besucher dürfen mitfahren" : "Erst eine Testfahrt")}
      </div>
      ${this.editing ? "" : `<div class="zoo-actions rp-primary-bar">
        <button type="button" class="zoo-primary" data-act="ride" ${running ? "" : "disabled"} title="${running ? "On-Ride-Kamera starten" : "Erst Testfahrt oder öffnen"}">On-Ride · Mitfahren</button>
        <button type="button" data-act="edit">Strecke bearbeiten</button>
      </div>`}
      ${this.editing ? "" : ratings}
      ${this.editing ? "" : feedback}
      ${this.editing ? "" : this.priceBlock(coaster.price, rideFair(stats?.excitement ?? 4), "Ticketpreis")}
      ${this.editing || state !== "open" ? "" : this.queueBlock(coaster, live?.queue ?? 0, live?.wait ?? 0)}
      ${this.editing ? "" : this.careBlock(coaster)}
      ${this.editing ? "" : this.trainBlock(coaster)}
      ${this.editing ? "" : this.paintBlock(coaster)}
      ${this.editing ? "" : `<div class="zoo-actions small"><button type="button" data-act="delete" class="${this.confirmDelete ? "rp-danger" : ""}">${this.confirmDelete ? `Wirklich abreißen? (+${euro.format(Math.round((1500 + coaster.pieces.reduce((s, p) => s + PIECE_INFO[p].cost, 0)) / 2))} €)` : "Bahn abreißen"}</button></div>`}`);
  }

  private renderFlat(zoo: ZooState, flat: FlatRide): void {
    const info = FLAT_INFO[flat.kind];
    (this.el.querySelector("#rp-eyebrow") as HTMLElement).textContent = info.name;
    this.el.classList.remove("editing");
    const report = parkReport(zoo);
    const live = report?.economy.rides.find((entry) => entry.id === flat.id);
    const state = flat.state === "open" || flat.state === "test" ? "open" : "closed";
    const ratings = ratingTrio(flat.excitement, flat.intensity, flat.nausea);
    const moods = this.recent(`c${flat.id}`);
    const feedback = state === "open"
      ? `<p class="rp-feedback">Letzte Minute: ${moods.moods.thrilled ? `🤩 ${moods.moods.thrilled} ` : ""}${moods.moods.happy ? `😀 ${moods.moods.happy} ` : ""}${moods.moods.queasy ? `🤢 ${moods.moods.queasy} ` : ""}${moods.refused ? `💸 ${moods.refused}× „Zu teuer“` : ""}${moods.buys + moods.refused === 0 ? "noch keine Fahrgäste" : ""}</p>`
      : "";
    const stateBtn = (id: string, label: string, title = "") =>
      `<button type="button" data-act="state" data-state="${id}" class="${state === id ? "on" : ""}" ${title ? `title="${title}"` : ""}>${label}</button>`;
    const refund = Math.round(info.cost / 2);
    setHtml(this.body, `
      <h2 class="zoo-title">${toolIcon(flat.kind, 28)} ${flat.name}</h2>
      <p class="zoo-blurb">${info.blurb}</p>
      <label class="rp-field"><span>Name am Schild</span><input class="rp-name" type="text" maxlength="24" value="${flat.name.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" data-act="flat-name" autocomplete="off" aria-label="Name des Geschäfts"></label>
      <div class="rp-states">
        ${stateBtn("closed", "Geschlossen")}
        ${stateBtn("open", "Geöffnet", "Besucher dürfen mitfahren")}
      </div>
      <h3 class="zoo-h3">Bewertung</h3>${ratings}
      ${this.priceBlock(flat.price, rideFair(flat.excitement), "Ticketpreis")}
      ${state !== "open" ? "" : this.queueBlock(flat, live?.queue ?? 0, live?.wait ?? 0)}
      <div class="zoo-chips">
        <div class="zoo-chip"><small>Fahrgäste</small><b>${euro.format(Math.round(flat.riders))}${live ? ` · ${euro.format(Math.round(live.riders * PER_DAY))}/Tag` : ""}</b></div>
        <div class="zoo-chip"><small>Einnahmen</small><b>${euro.format(Math.round(flat.revenue))} €${live ? ` · ${euro.format(Math.round(live.revenue * PER_DAY))} €/Tag` : ""}</b></div>
        <div class="zoo-chip"><small>Auslastung</small><b>${this.loadText(flat, live, state === "open")}</b></div>
      </div>${feedback}
      ${this.careBlock(flat)}
      <div class="zoo-actions small"><button type="button" data-act="turn" title="Fahrgeschäft um 90° drehen"><svg class="rp-btn-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg><span>Drehen</span></button><button type="button" data-act="move" title="Fahrgeschäft an einen anderen Platz stellen (kostenlos)"><svg class="rp-btn-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M15 8l4 4-4 4M9 8l-4 4 4 4"/></svg><span>Verschieben</span></button><button type="button" data-act="delete" class="${this.confirmDelete ? "rp-danger" : ""}">${this.confirmDelete ? `Wirklich abreißen? (+${euro.format(refund)} €)` : "🧹 Abreißen"}</button></div>`);
  }

  private renderGate(zoo: ZooState): void {
    (this.el.querySelector("#rp-eyebrow") as HTMLElement).textContent = "Eingang";
    this.el.classList.remove("editing");
    const report = parkReport(zoo);
    const entry = report?.economy.entry;
    const price = zoo.entry ?? ENTRY_DEFAULT;
    const fair = entry?.fair ?? ENTRY_DEFAULT;
    const seen = this.recent("g");
    const income = zoo.visitors * price * (0.4 / ENTRY_DEFAULT);
    setHtml(this.body, `
      <h2 class="zoo-title">🎟️ Eintritt</h2>
      <p class="zoo-blurb">Was der Park wert ist, hängt von Gehegen, Tieren und Achterbahnen ab. Zu teuer vertreibt Besucher, günstig lockt mehr an.</p>
      <div class="zoo-chips">
        <div class="zoo-chip"><small>Besucher</small><b>${euro.format(zoo.visitors)}</b></div>
        <div class="zoo-chip"><small>Zufriedenheit</small><b>${zoo.satisfaction} %</b></div>
        <div class="zoo-chip"><small>Eintritt</small><b>${euro.format(Math.round(income * PER_DAY))} € / Tag</b></div>
        <div class="zoo-chip"><small>Nachfrage</small><b>${entry ? `${Math.round(entry.factor * 100)} %` : "–"}</b></div>
      </div>
      ${this.priceBlock(price, fair, "Eintrittspreis")}
      <p class="rp-feedback">Letzte Minute am Tor: ${seen.refused ? `💸 ${seen.refused}× „Zu teuer“, umgekehrt` : "alle kommen herein"}</p>`);
  }

  private renderStand(zoo: ZooState, kind: StandKind): void {
    (this.el.querySelector("#rp-eyebrow") as HTMLElement).textContent = "Stand";
    this.el.classList.remove("editing");
    const info = PARK_INFO[kind];
    const price = standPrice(zoo.prices, this.standTile, kind);
    const report = parkReport(zoo);
    const stat = report?.economy.stands.find((entry) => entry.tile === this.standTile);
    const reachable = !!report?.summary.spots[kind].some((spot) => spot.tile === this.standTile);
    const seen = this.recent(`s${this.standTile}`);
    setHtml(this.body, `
      <h2 class="zoo-title">${STAND_ICON[kind]} ${info.name}</h2>
      <p class="zoo-blurb">${info.blurb}</p>
      ${reachable ? "" : `<p class="rp-warn">Kein Weg daneben – Besucher kommen nicht hin.</p>`}
      <div class="zoo-chips">
        <div class="zoo-chip"><small>Kosten</small><b>${euro.format(info.cost)} € · ${euro.format(Math.round(info.upkeep * PER_DAY))} €/Tag</b></div>
        <div class="zoo-chip"><small>Preis</small><b>${price} € pro Kauf</b></div>
        <div class="zoo-chip"><small>Verkäufe</small><b>${euro.format(Math.round((stat?.customers ?? 0) * PER_DAY))} / Tag</b></div>
        <div class="zoo-chip"><small>Umsatz</small><b>${euro.format(Math.round((stat?.sales ?? 0) * PER_DAY))} € / Tag</b></div>
        <div class="zoo-chip"><small>Schlange</small><b>${stat?.queue ? `${stat.queue} Wartende` : "keine"}</b></div>
      </div>
      ${this.priceBlock(price, info.price, "Preis einstellen")}
      <div class="zoo-actions small"><button type="button" data-act="turn" title="Stand um 90° drehen, z. B. damit die Theke zum Weg zeigt"><svg class="rp-btn-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg><span>Drehen</span></button><button type="button" data-act="move" title="Stand an einen anderen Platz stellen (kostenlos, Preis bleibt)"><svg class="rp-btn-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M15 8l4 4-4 4M9 8l-4 4 4 4"/></svg><span>Verschieben</span></button></div>
      <p class="rp-feedback">Letzte Minute: 🛒 ${seen.buys} ${seen.buys === 1 ? "Kauf" : "Käufe"}${seen.refused ? ` · 💸 ${seen.refused}× „Zu teuer“` : ""}</p>`);
  }

  private setPrice(price: number): void {
    const value = Math.max(0, Math.min(PRICE_MAX, Math.round(price)));
    if (this.coasterId >= 0) this.hooks.command({ op: "cprice", coaster: this.coasterId, price: value });
    else if (this.gateOn) this.hooks.command({ op: "eprice", price: value });
    else if (this.standTile >= 0) this.hooks.command({ op: "sprice", tile: this.standTile, price: value });
    this.hooks.sound("click");
  }

  private onClick(event: Event): void {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (!target || (target as HTMLButtonElement).disabled) return;
    const act = target.dataset.act;
    const zoo = this.zoo();
    const coaster = this.current();
    if (act !== "delete") this.confirmDelete = false;
    if (act === "rp-close") {
      this.hide();
      this.hooks.sound("click");
      return;
    }
    if (act === "move") {
      const flat = this.currentFlat();
      const tile = flat ? flat.tile : this.standTile;
      if (tile >= 0) this.onMove?.(tile);
      this.hooks.sound("click");
      return;
    }
    if (act === "turn") {
      // 0.138 / 0.200: turn the stand or flat ride by 90° and close the inspector so the rotated object is clearly visible.
      const flat = this.currentFlat();
      if (flat) this.hooks.command({ op: "prot", tile: flat.tile, rot: ((flat.rot ?? 0) + 1) % 4 });
      else if (zoo?.park && this.standTile >= 0) {
        const grid = occupancy(zoo.park, zoo.habitats, parkRides(zoo));
        this.hooks.command({ op: "prot", tile: this.standTile, rot: (objectRot(zoo.park, grid, this.standTile) + 1) % 4 });
      }
      this.hooks.sound("click");
      this.hide();
      return;
    }
    if (act === "price") {
      const d = Number(target.dataset.d ?? 0);
      const flat = this.currentFlat();
      const now = this.gateOn ? zoo?.entry ?? ENTRY_DEFAULT : coaster ? coaster.price : flat ? flat.price : zoo ? standPrice(zoo.prices, this.standTile, STANDS.find((k) => PARK_INFO[k].code === tileAt(zoo.park!, this.standTile)) ?? "food") : 0;
      this.setPrice(now + d);
      return;
    }
    const ride = coaster ?? this.currentFlat();
    if (ride && (act === "insp" || act === "photo-build" || act === "photo-remove" || act === "photo-price" || act === "photo-move")) {
      if (act === "insp") this.hooks.command({ op: "cinspect", coaster: ride.id, level: Number(target.dataset.level ?? 3) });
      else if (act === "photo-build") this.hooks.command({ op: "cphoto", coaster: ride.id });
      else if (act === "photo-remove") this.hooks.command({ op: "cphoto", coaster: ride.id, remove: true });
      else if (act === "photo-price" && ride.photo) this.hooks.command({ op: "cphoto", coaster: ride.id, price: Math.max(0, Math.min(PHOTO_PRICE_MAX, ride.photo.price + Number(target.dataset.d ?? 0))) });
      else if (act === "photo-move" && ride.photo) this.hooks.command({ op: "cphoto", coaster: ride.id, at: ride.photo.at + Number(target.dataset.d ?? 0) });
      this.hooks.sound(act === "photo-remove" ? "demolish" : act === "photo-build" ? "place" : "click");
      return;
    }
    if (!coaster) {
      const flat = this.currentFlat();
      if (!flat) return;
      if (act === "state") {
        this.hooks.command({ op: "cstate", coaster: flat.id, state: target.dataset.state as FlatRide["state"] });
        this.hooks.sound(target.dataset.state === "closed" ? "click" : "toggle");
      } else if (act === "queue-auto") {
        this.hooks.command({ op: "cqueue", coaster: flat.id });
        this.hooks.sound("place");
      } else if (act === "queue-clear") {
        this.hooks.command({ op: "cqueue", coaster: flat.id, tiles: [] });
        this.hooks.sound("demolish");
      } else if (act === "delete") {
        if (!this.confirmDelete) {
          this.confirmDelete = true;
          this.render();
          return;
        }
        this.hooks.command({ op: "cdelete", coaster: flat.id });
        this.hooks.sound("demolish");
        this.hide();
        return;
      }
      this.render();
      return;
    }
    if (act === "paint") {
      const d = this.paintDraft(coaster);
      d[target.dataset.which as "rail" | "support" | "train"] = Number(target.dataset.i);
      this.hooks.sound("click");
    } else if (act === "car-buy") {
      const cars = coasterCars(coaster);
      if (cars < CARS_MAX) {
        this.hooks.command({ op: "cstyle", coaster: coaster.id, cars: cars + 1 });
        this.hooks.sound("place");
        this.draft = null;
      }
    } else if (act === "car-sell") {
      const cars = coasterCars(coaster);
      if (cars > CARS_MIN) {
        this.hooks.command({ op: "cstyle", coaster: coaster.id, cars: cars - 1 });
        this.hooks.sound("click");
        this.draft = null;
      }
    } else if (act === "cars") {
      const d = this.paintDraft(coaster);
      d.cars = Math.max(CARS_MIN, Math.min(CARS_MAX, d.cars + Number(target.dataset.d ?? 0)));
      this.hooks.sound("click");
    } else if (act === "paint-reset") {
      this.draft = null;
      this.hooks.sound("click");
    } else if (act === "paint-apply") {
      const d = this.paintDraft(coaster);
      const now = coasterPaint(coaster);
      const op: ZooOp = { op: "cstyle", coaster: coaster.id };
      if (d.rail !== now.rail) op.rail = d.rail;
      if (d.support !== now.support) op.support = d.support;
      if (d.train !== now.train) op.train = d.train;
      if (d.cars !== coasterCars(coaster)) op.cars = d.cars;
      const name = cleanCoasterName(d.name);
      if (name !== null && name !== coaster.name) op.name = name;
      if (Object.keys(op).length > 2) {
        this.hooks.command(op);
        this.hooks.sound("place");
      }
      this.draft = null;
    } else if (act === "name-input") {
      return;
    } else if (act === "state") {
      this.hooks.command({ op: "cstate", coaster: coaster.id, state: target.dataset.state as Coaster["state"] });
      this.hooks.sound(target.dataset.state === "closed" ? "click" : "toggle");
    } else if (act === "piece") {
      this.piece = target.dataset.piece as PieceKind;
      this.hooks.sound("click");
      this.render();
      this.hooks.piece();
    } else if (act === "quick") {
      const q = target.dataset.quick;
      if (q === "up" || q === "down") this.chooseSlope(q);
      else if (q === "left" || q === "right" || q === "straight") this.chooseTurn(q);
      return;
    } else if (act === "more") {
      this.more = !this.more;
      this.hooks.sound("click");
      this.render();
      this.hooks.layout(true);
      return;
    } else if (act === "bank") {
      this.bank = !this.bank;
      const flip: Partial<Record<PieceKind, PieceKind>> = this.bank ? { left: "bleft", right: "bright" } : { bleft: "left", bright: "right" };
      this.piece = flip[this.piece] ?? this.piece;
      this.hooks.sound("click");
      this.render();
      this.hooks.piece();
    } else if (act === "place") {
      this.placePiece();
    } else if (act === "queue-auto") {
      this.hooks.command({ op: "cqueue", coaster: coaster.id });
      this.hooks.sound("place");
    } else if (act === "queue-clear") {
      this.hooks.command({ op: "cqueue", coaster: coaster.id, tiles: [] });
      this.hooks.sound("demolish");
    } else if (act === "undo") {
      this.hooks.command({ op: "cundo", coaster: coaster.id });
      this.hooks.sound("demolish");
    } else if (act === "close-track") {
      this.hooks.command({ op: "cclose", coaster: coaster.id });
      this.hooks.sound("place");
    } else if (act === "edit") {
      if (coaster.state !== "closed") this.hooks.command({ op: "cstate", coaster: coaster.id, state: "closed" });
      this.setEditing(true);
      this.hooks.sound("click");
      return;
    } else if (act === "edit-done") {
      this.setEditing(false);
      this.hooks.sound("click");
      return;
    } else if (act === "ride") {
      if (this.hooks.ride(coaster.id)) this.hooks.sound("toggle");
      return;
    } else if (act === "delete") {
      if (!this.confirmDelete) {
        this.confirmDelete = true;
        this.render();
        return;
      }
      this.hooks.command({ op: "cdelete", coaster: coaster.id });
      this.hooks.sound("demolish");
      this.hide();
      return;
    }
    this.render();
  }
}
