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
  openRun,
  trackPath,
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
  coaster_high: `Zu hoch: Mehr als ${MAX_LEVEL} Stufen gehen nicht.`,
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
/** Rail with sleepers seen from the side, `rise` = drop over the width (negative = climbs). */
function grade(rise: number, chain = false): string {
  const y = (x: number) => 12 - rise + ((x - 3) / 18) * rise * 2;
  const ties = [6, 12, 18].map((x) => `<path d="M${x} ${y(x).toFixed(1)}v${chain ? 3 : 4}" stroke-width="2"/>`).join("");
  const links = chain ? [5.5, 9.8, 14.2, 18.5].map((x) => `<circle cx="${x}" cy="${(y(x) - 4).toFixed(1)}" r="1.5" fill="currentColor" stroke="none"/>`).join("") : "";
  return svg(`<path d="M3 ${y(3)}L21 ${y(21)}" stroke-width="3"/>${ties}${links}`);
}

const TI = {
  bank: svg('<path d="M4 17 20 9" stroke-width="3"/><path d="m8 15 2 5M16 11l2 5"/>'),
  ring: svg('<ellipse cx="12" cy="13" rx="9" ry="6"/><path d="M9 7h6" stroke-width="4"/>'),
  left: svg('<path d="M16 20v-6a5 5 0 0 0-5-5H5"/><path d="m8 5-4 4 4 4"/>'),
  right: svg('<path d="M8 20v-6a5 5 0 0 1 5-5h6"/><path d="m16 5 4 4-4 4"/>'),
  straight: svg('<path d="M12 20V4"/><path d="m7 9 5-5 5 5"/>'),
  loop: svg('<path d="M4 20c4 0 6-2 7-5"/><circle cx="12" cy="10" r="5"/><path d="M13 15c1 3 3 5 7 5"/>'),
  undo: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
};

type TrackSide = "left" | "straight" | "right";
type TrackSlope = "plunge" | "steepDown" | "down" | "flat" | "up" | "steepUp" | "lift";

/** Slope choices from steep dive to chain lift, with the matching curves where they exist. */
const SLOPES: Record<TrackSlope, { label: string; icon: string; straight: PieceKind; left?: PieceKind; right?: PieceKind }> = {
  plunge: { label: "Sturz", icon: grade(9), straight: "plunge" },
  steepDown: { label: "Steil ab", icon: grade(6), straight: "down" },
  down: { label: "Runter", icon: grade(3), straight: "fall", left: "fleft", right: "fright" },
  flat: { label: "Eben", icon: grade(0), straight: "straight" },
  up: { label: "Hoch", icon: grade(-3), straight: "rise", left: "rleft", right: "rright" },
  steepUp: { label: "Steil auf", icon: grade(-6.5), straight: "rise2" },
  lift: { label: "Kette", icon: grade(-5, true), straight: "up", left: "uleft", right: "uright" },
};
const SLOPE_OF: Partial<Record<PieceKind, TrackSlope>> = {};
for (const [tilt, set] of Object.entries(SLOPES) as [TrackSlope, (typeof SLOPES)[TrackSlope]][])
  for (const kind of [set.straight, set.left, set.right]) if (kind) SLOPE_OF[kind] = tilt;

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
    document.body.dataset.ridePanel = "off";
    document.body.dataset.rideEdit = "off";
    this.hooks.layout(false);
  }

  setEditing(on: boolean): void {
    this.editing = on;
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
    // Hardly anyone wants two in a row, and the next piece should be the easy one
    if (this.piece === "loop") this.piece = "straight";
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
    if (this.editing) {
      this.renderTrackEditor(coaster, layout, rafting);
      return;
    }
    const running = state !== "closed";
    const rideIcon = toolIcon(rafting ? "rafting" : "coaster");
    setHtml(this.body, `
      <div class="rp-hero">
        <span class="rp-hero-ic" aria-hidden="true">${rideIcon}</span>
        <div class="rp-hero-meta">
          <h2 class="zoo-title">${coaster.name}</h2>
          <span class="rp-badge ${rafting ? "raft" : "steel"}">${rafting ? "Wasserrafting" : "Stahlachterbahn"} · ${cars} ${rafting ? (cars === 1 ? "Boot" : "Boote") : (cars === 1 ? "Wagen" : "Wagen")}</span>
        </div>
      </div>
      <div class="rp-states rp-traffic" role="group" aria-label="Betriebsstatus">
        ${stateBtn("closed", "Geschlossen", "red", false)}
        ${stateBtn("test", "Testfahrt", "amber", !layout.closed, layout.closed ? "Leerer Zug fährt eine Proberunde" : "Erst den Rundkurs schließen")}
        ${stateBtn("open", "Offen", "green", !stats, stats ? "Besucher dürfen mitfahren" : "Erst eine Testfahrt")}
      </div>
      <div class="zoo-actions rp-primary-bar">
        <button type="button" class="zoo-primary" data-act="ride" ${running ? "" : "disabled"} title="${running ? "On-Ride-Kamera starten" : "Erst Testfahrt oder öffnen"}">On-Ride · Mitfahren</button>
        <button type="button" data-act="edit">Strecke bearbeiten</button>
      </div>
      ${ratings}
      ${feedback}
      ${this.priceBlock(coaster.price, rideFair(stats?.excitement ?? 4), "Ticketpreis")}
      ${state !== "open" ? "" : this.queueBlock(coaster, live?.queue ?? 0, live?.wait ?? 0)}
      ${this.careBlock(coaster)}
      ${this.trainBlock(coaster)}
      ${this.paintBlock(coaster)}
      <div class="zoo-actions small"><button type="button" data-act="delete" class="${this.confirmDelete ? "rp-danger" : ""}">${this.confirmDelete ? `Wirklich abreißen? (+${euro.format(Math.round((1500 + coaster.pieces.reduce((s, p) => s + PIECE_INFO[p].cost, 0)) / 2))} €)` : "Bahn abreißen"}</button></div>`);
  }

  /**
   * Gleisbau: one tray at the bottom. Direction and slope are two independent choices, together they
   * name the piece (Links + Hoch = Hügelkurve links); the big button sets it at the open end.
   */
  private renderTrackEditor(coaster: Coaster, layout: ReturnType<typeof coasterLayout>, rafting: boolean): void {
    if (rafting && this.piece === "loop") this.piece = "straight";
    const cur = layout.cursor;
    const metres = euro.format(Math.round(cur.h * LEVEL_H * UNIT_M * 10) / 10);
    const head = (speed: string) => `
      <div class="gb-head">
        <b class="gb-name"><span aria-hidden="true">${toolIcon(rafting ? "rafting" : "coaster")}</span>${coaster.name}</b>
        <span class="gb-stats"><i><small>Höhe</small>${metres} m</i>${speed}<i><small>Teile</small>${coaster.pieces.length}</i><i><small>Stahl</small>${euro.format(this.city?.steel ?? 0)}</i></span>
        <button type="button" class="gb-done" data-act="edit-done">Fertig</button>
      </div>`;
    const undo = `<button type="button" class="gb-undo" data-act="undo" title="Letztes Teil zurücknehmen" ${coaster.pieces.length ? "" : "disabled"}>${TI.undo}<b>Zurück</b></button>`;
    if (layout.closed) {
      setHtml(this.body, `${head("")}
        <div class="gb-tray gb-closed">
          <p class="gb-hint"><b>Der Rundkurs ist fertig.</b> Bei der Testfahrt fährt ein leerer Zug eine Runde. Danach kannst du die Bahn öffnen.</p>
          <div class="gb-build">${undo}<button type="button" class="gb-go" data-act="test-now"><b>Testfahrt starten</b></button></div>
        </div>`);
      return;
    }
    const side = this.isLeftPiece(this.piece) ? "left" : this.isRightPiece(this.piece) ? "right" : "straight";
    const slope = SLOPE_OF[this.piece] ?? "flat";
    const kindOf = (to: TrackSide, tilt: TrackSlope): PieceKind =>
      to === "straight" ? SLOPES[tilt].straight : SLOPES[tilt][to] ?? this.turnKind(to);
    const button = (cls: string, on: boolean, kind: PieceKind, label: string, icon: string) => {
      const problem = this.pieceProblem(coaster, kind);
      const bad = problem && problem !== "funds" && problem !== "steel";
      return `<button type="button" class="${cls}${on ? " on" : ""}${bad ? " bad" : ""}" data-act="piece" data-piece="${kind}" aria-pressed="${on}" title="${problem ? PIECE_WHY[problem] ?? "Passt hier nicht." : PIECE_INFO[kind].blurb}">${icon}<b>${label}</b></button>`;
    };
    const loop = this.piece === "loop";
    const sides = [
      button("gb-dir", !loop && side === "left", kindOf("left", slope), "Links", TI.left),
      button("gb-dir", !loop && side === "straight", kindOf("straight", slope), "Gerade", TI.straight),
      button("gb-dir", !loop && side === "right", kindOf("right", slope), "Rechts", TI.right),
    ].join("");
    const extras = `<button type="button" class="gb-dir gb-extra${this.bank ? " on" : ""}" data-act="bank" aria-pressed="${this.bank}" title="Ebene Kurven mit Schräglage: weniger Seitenkraft, etwas teurer">${TI.bank}<b>Schräg</b></button>${rafting ? "" : button("gb-dir gb-extra", loop, "loop", "Looping", TI.loop)}`;
    const slopes = (Object.keys(SLOPES) as TrackSlope[]).map((tilt) => {
      const own = side !== "straight" && (tilt === "flat" || SLOPES[tilt][side]);
      const label = tilt === "lift" && rafting ? "Band" : SLOPES[tilt].label;
      return button("gb-slope", !loop && slope === tilt, kindOf(own ? side : "straight", tilt), label, SLOPES[tilt].icon);
    }).join("");
    const chosen = PIECE_INFO[this.piece];
    const problem = this.pieceProblem(coaster, this.piece);
    const route = this.route(coaster);
    const routeCost = route ? route.reduce((sum, piece) => sum + PIECE_INFO[piece].cost, 0) : 0;
    const speed = Math.round(openRun(trackPath(coaster)).end * UNIT_M * 3.6);
    const hint = problem
      ? `<p class="gb-hint bad">${PIECE_WHY[problem] ?? "Passt hier nicht."}</p>`
      : `<p class="gb-hint">${coaster.pieces.length ? closeHint(coaster) : chosen.blurb}</p>`;
    setHtml(this.body, `${head(coaster.pieces.length ? `<i><small>Tempo</small>${speed} km/h</i>` : "")}
      <div class="gb-tray">
        <div class="gb-pick">
          <div class="gb-row" role="group" aria-label="Richtung">${sides}<span class="gb-gap"></span>${extras}</div>
          <div class="gb-row" role="group" aria-label="Neigung">${slopes}</div>
        </div>
        <div class="gb-side">
          ${hint}
          <div class="gb-build">
            ${undo}
            <button type="button" class="gb-go${coaster.pieces.length || problem ? "" : " pulse"}" data-act="place" ${problem ? "disabled" : ""}><b>Bauen</b><small>${chosen.name} · ${euro.format(chosen.cost)} € · ${pieceSteel(this.piece)} Stahl</small></button>
            <button type="button" class="gb-close" data-act="close-track" ${route?.length ? "" : "disabled"} title="${route?.length ? "Baut den kürzesten Weg zurück zur Station" : "Von hier gibt es keinen freien Weg zur Station"}">${TI.ring}<b>Schließen</b>${route?.length ? `<small>${euro.format(routeCost)} €</small>` : ""}</button>
          </div>
        </div>
      </div>`);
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
        ${stateBtn("open", "Offen", "Besucher dürfen mitfahren")}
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
    } else if (act === "test-now") {
      this.hooks.command({ op: "cstate", coaster: coaster.id, state: "test" });
      this.setEditing(false);
      this.hooks.sound("toggle");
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
