/**
 * 0.139 Forschungsboot panel (Parkschild bottom sheet) and the Sammelbuch.
 * Pure view: Game passes the boat and city each refresh; buttons call back.
 */
import {
  BOAT_COST,
  FINDS,
  HOLD_MAX,
  SEA_SPECIES,
  depthFor,
  itemName,
  itemPrice,
  nearestHarbor,
  seaSpots,
  SELL_RANGE,
  HARPOONS,
  TANK_MAX,
  fishCaught,
  harpoonLevel,
  hasSeaworld,
  speciesById,
  type CityState,
  type ResearchBoat,
} from "../../../shared/src/index.ts";

export interface SeaPanelEvents {
  dive(boat: number): void;
  home(boat: number): void;
  sell(boat: number): void;
  keep(boat: number, species: string[]): void;
  sonar(boat: number): string;
  scrap(boat: number): void;
  /** Trips to the islands nearby. */
  map(boat: number): void;
  close(): void;
}

const euro = (n: number) => `${Math.round(n).toLocaleString("de-DE")} €`;

function compass(dx: number, dz: number): string {
  // world −z is "north" on the map
  const a = (Math.atan2(dx, -dz) * 180) / Math.PI;
  const names = ["Norden", "Nordosten", "Osten", "Südosten", "Süden", "Südwesten", "Westen", "Nordwesten"];
  return names[((Math.round(a / 45) % 8) + 8) % 8]!;
}

export function sonarText(city: CityState, boat: ResearchBoat): string {
  const spots = seaSpots(city);
  const taken = city.progress?.sea?.taken ?? {};
  let fish: { d: number; dx: number; dz: number; name: string } | null = null;
  for (const f of spots.fish) {
    const dx = f.x - boat.x;
    const dz = f.z - boat.z;
    const d = Math.hypot(dx, dz);
    if (d > 260) continue;
    const sp = SEA_SPECIES.find((s) => s.id === f.species);
    if (!sp || (fish && fish.d <= d)) continue;
    fish = { d, dx, dz, name: f.count > 1 ? `Schwarm ${sp.name}` : sp.name };
  }
  let find: { d: number; dx: number; dz: number; wreck: boolean } | null = null;
  for (const t of spots.treasure) {
    if ((taken[t.id] ?? 0) > city.tick) continue;
    const dx = t.x - boat.x;
    const dz = t.z - boat.z;
    const d = Math.hypot(dx, dz);
    if (d > 300 || (find && find.d <= d)) continue;
    find = { d, dx, dz, wreck: !!t.wreck };
  }
  const parts: string[] = [];
  if (fish) parts.push(fish.d < 14 ? `${fish.name} direkt unter dem Boot` : `${fish.name} · ${Math.round(fish.d)} m ${compass(fish.dx, fish.dz)}`);
  if (find) parts.push(find.d < 14 ? "Metall-Echo direkt unter dem Boot" : `${find.wreck ? "Wrack-Echo" : "Fund-Echo"} · ${Math.round(find.d)} m ${compass(find.dx, find.dz)}`);
  return parts.length ? parts.join(" · ") : "Kein Echo in der Nähe. Weiter rausfahren.";
}

export function boatDepth(city: CityState, boat: ResearchBoat): number {
  const shore = seaSpots(city).shore;
  const gx = Math.floor(boat.x / 10 + city.width / 2);
  const gy = Math.floor(boat.z / 10 + city.height / 2);
  if (gx < 0 || gy < 0 || gx >= city.width || gy >= city.height) return 17;
  const s = shore[gy * city.width + gx] ?? 0;
  return s > 0 ? depthFor(s) : 1;
}

export class SeaPanel {
  readonly root: HTMLElement;
  private readonly book: HTMLElement;
  private boatId = -1;
  private sonarLine = "";
  private scrapArmed = 0;
  open = false;

  constructor(private readonly events: SeaPanelEvents) {
    this.root = document.createElement("section");
    this.root.id = "sea-panel";
    this.root.className = "sea-panel";
    this.root.hidden = true;
    this.root.setAttribute("aria-label", "Forschungsboot");
    document.body.append(this.root);
    this.book = document.createElement("div");
    this.book.id = "sea-book";
    this.book.className = "sea-book";
    this.book.hidden = true;
    document.body.append(this.book);
    this.book.addEventListener("click", (event) => {
      if (event.target === this.book || (event.target as HTMLElement).closest(".sea-book-x")) this.book.hidden = true;
    });
    this.root.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest("button");
      if (!button || button.disabled) return;
      const act = button.dataset.act;
      const id = this.boatId;
      if (act === "close") this.events.close();
      else if (act === "dive") this.events.dive(id);
      else if (act === "map") this.events.map(id);
      else if (act === "home") this.events.home(id);
      else if (act === "sell") this.events.sell(id);
      else if (act === "keep") this.events.keep(id, (button.dataset.fish ?? "").split(","));
      else if (act === "sonar") {
        this.sonarLine = this.events.sonar(id);
        this.lastKey = "";
      } else if (act === "book") this.bookOpen = true;
      else if (act === "scrap") {
        if (performance.now() - this.scrapArmed < 3000) {
          this.scrapArmed = 0;
          this.events.scrap(id);
        } else {
          this.scrapArmed = performance.now();
          this.lastKey = "";
        }
      }
    });
  }

  private lastKey = "";
  private pendingBook = false;
  set bookOpen(value: boolean) {
    this.pendingBook = value;
    if (!value) this.book.hidden = true;
  }

  get isBookOpen(): boolean {
    return !this.book.hidden;
  }

  show(boatId: number): void {
    if (this.boatId !== boatId) {
      this.sonarLine = "";
      this.scrapArmed = 0;
    }
    this.boatId = boatId;
    this.open = true;
    this.root.hidden = false;
    this.lastKey = "";
    document.body.dataset.sea = "on";
  }

  hide(): void {
    this.open = false;
    this.root.hidden = true;
    this.book.hidden = true;
    this.scrapArmed = 0;
    this.boatId = -1;
    delete document.body.dataset.sea;
  }

  get selected(): number {
    return this.open ? this.boatId : -1;
  }

  /** Re-render when something visible changed (cheap key check every frame). */
  refresh(city: CityState, me: string, foreign: (owner: string) => boolean = () => false): void {
    if (this.pendingBook) {
      this.pendingBook = false;
      this.renderBook(city);
      this.book.hidden = false;
    }
    if (!this.open) return;
    const boat = city.progress?.sea?.boats.find((b) => b.id === this.boatId);
    if (!boat) {
      this.hide();
      return;
    }
    const ready = city.tick >= boat.readyAt;
    const harbor = nearestHarbor(city, boat.x, boat.z);
    const atHarbor = !!harbor && harbor.dist <= SELL_RANGE;
    const moving = boat.path.length > 0;
    const value = boat.hold.reduce((sum, id) => sum + itemPrice(id), 0);
    const armed = performance.now() - this.scrapArmed < 3000;
    // 0.139.1: a teammate's boat (owner in the room) shows info only; steering stays with them.
    const theirs = foreign(boat.owner);
    const key = [theirs, boat.id, ready, Math.ceil((boat.readyAt - city.tick) / 2), moving, boat.divers.join(), boat.hold.join(","), city.progress?.sea?.tank.length, hasSeaworld(city), atHarbor, this.sonarLine, armed, Math.round(boat.x / 8), Math.round(boat.z / 8)].join("|");
    if (key === this.lastKey) return;
    this.lastKey = key;
    const depth = boatDepth(city, boat);
    const mates = boat.divers.filter((name) => name !== me);
    const names = mates.map(escapeHtml).join(" und ");
    const down = boat.divers.length > 0;
    const status = !ready
      ? `Wird gebaut · noch ${Math.max(1, Math.ceil((boat.readyAt - city.tick) / 2))} s`
      : boat.divers.length > 0
        ? mates.length === 0 ? "Du bist unten." : `${names} ${mates.length > 1 ? "tauchen" : "taucht"} gerade.`
        : moving
          ? "Fährt zum Ziel …"
          : atHarbor
            ? theirs ? "Liegt am Hafen." : "Liegt am Hafen. Tippe aufs Wasser, um hinauszufahren."
            : theirs ? "Liegt still." : "Liegt still. Tauchen oder weiterfahren.";
    const counts = new Map<string, number>();
    for (const id of boat.hold) counts.set(id, (counts.get(id) ?? 0) + 1);
    // Fish can live in the Meereswelt instead of being sold, a friend may bring them there too
    const free = TANK_MAX - (city.progress?.sea?.tank.length ?? 0);
    const home = hasSeaworld(city);
    const canKeep = home && free > 0;
    const chips = [...counts].map(([id, n]) => {
      const text = `<b>${n}×</b> ${itemName(id)} <i>${euro(itemPrice(id) * n)}</i>`;
      return canKeep && speciesById(id) ? `<li class="keep"><button type="button" data-act="keep" data-fish="${id}">${text}</button></li>` : `<li>${text}</li>`;
    }).join("");
    const fish = boat.hold.filter((id) => speciesById(id)).slice(0, Math.max(0, free));
    const keepRow = fish.length === 0 && free > 0 ? "" : !home ? "" : free <= 0
      ? '<p class="sea-hint">Das Becken der Meereswelt ist voll.</p>'
      : `<p class="sea-hint">Tippe auf einen Fisch, dann zieht er in die Meereswelt.</p>${fish.length > 1 ? `<button type="button" class="sea-keepall" data-act="keep" data-fish="${fish.join(",")}">Alle ${fish.length} Fische behalten</button>` : ""}`;
    const caught = fishCaught(city);
    const level = harpoonLevel(caught);
    const next = HARPOONS[level + 1];
    const from = HARPOONS[level]!.at;
    const gun = `<p class="sea-gun"><b>${HARPOONS[level]!.name}</b><i><u style="width:${next ? Math.round(((caught - from) / (next.at - from)) * 100) : 100}%"></u></i><span>${next ? `Noch ${next.at - caught} ${next.at - caught === 1 ? "Fisch" : "Fische"} bis zur ${next.name}` : "Beste Harpune"}</span></p>`;
    const canDive = ready && !moving;
    const diveHint = !ready ? "Erst fertig bauen." : moving ? "Erst anhalten lassen." : mates.length > 0 ? `${names} ist unten` : depth < 2 ? "Flach hier" : `ca. ${Math.round(depth)} m tief`;
    const full = boat.hold.length >= HOLD_MAX;
    this.root.innerHTML = `
      <header class="sea-head">
        <span class="sea-kicker">Forschungsboot</span>
        <h2>${escapeHtml(boat.owner)} <small>#${boat.id}</small></h2>
        <button type="button" class="sea-x" data-act="close" aria-label="Schließen">×</button>
      </header>
      <p class="sea-status ${!ready ? "wait" : moving ? "move" : "idle"}">${status}</p>
      ${theirs ? `<p class="sea-hint">Boot von ${escapeHtml(boat.owner)} – steuern, verkaufen und verschrotten kann nur ${escapeHtml(boat.owner)}. Mittauchen geht.</p>` : ""}
      <div class="sea-stats">
        <span class="${full ? "bad" : ""}"><em>Laderaum</em><b>${boat.hold.length}/${HOLD_MAX}</b></span>
        <span><em>Wert</em><b>${euro(value)}</b></span>
        <span><em>Tiefe</em><b>${depth < 2 ? "flach" : Math.round(depth) + " m"}</b></span>
        <span><em>Hafen</em><b>${harbor ? (atHarbor ? "hier" : Math.round(harbor.dist) + " m") : "—"}</b></span>
      </div>
      ${chips ? `<ul class="sea-hold">${chips}</ul>` : '<p class="sea-hint">Laderaum leer. Fische mit der Harpune fangen, Schätze am Grund einsammeln.</p>'}
      ${keepRow}
      ${gun}
      ${full ? '<p class="sea-hint warn">Laderaum voll: zurück zum Hafen und verkaufen.</p>' : ""}
      <div class="sea-actions">
        <button type="button" class="cl-primary sea-dive" data-act="dive" ${canDive ? "" : "disabled"}><b>${mates.length > 0 ? "Mittauchen" : "Tauchen"}</b><span>${diveHint}</span></button>
        ${atHarbor
          ? `<button type="button" class="sea-sell" data-act="sell" ${boat.hold.length && !down && !theirs ? "" : "disabled"}><b>Verkaufen</b><span>${boat.hold.length ? "+" + euro(value) : "nichts an Bord"}</span></button>`
          : `<button type="button" class="sea-home" data-act="home" ${ready && !down && !theirs ? "" : "disabled"}><b>Zum Hafen</b><span>${harbor ? Math.round(harbor.dist) + " m · dort verkaufen" : "kein Hafen"}</span></button>`}
        <button type="button" class="sea-sonar" data-act="sonar" ${ready ? "" : "disabled"}><b>Sonar</b><span>Fische & Funde orten</span></button>
        <button type="button" class="sea-bookbtn" data-act="book"><b>Sammelbuch</b><span>${bookProgress(city)}</span></button>
        <button type="button" class="sea-map" data-act="map" ${ready && !down && !theirs ? "" : "disabled"}><b>Seekarte</b><span>Experiment: Inseln in der Nähe besuchen</span></button>
      </div>
      ${this.sonarLine ? `<p class="sea-sonar-line" role="status">${escapeHtml(this.sonarLine)}</p>` : ""}
      <p class="sea-foot">${moving || down || theirs ? "" : "Tippe aufs Wasser: Das Boot fährt um Land herum dorthin."}
        <button type="button" class="sea-scrap" data-act="scrap" ${down || theirs ? "disabled" : ""}>${armed ? `Wirklich verschrotten? +${euro(BOAT_COST / 2)}` : "Verschrotten"}</button></p>`;
  }

  private renderBook(city: CityState): void {
    const sea = city.progress?.sea;
    const book = sea?.book ?? {};
    const cards: string[] = [];
    const band = { shallow: "Flachwasser", mid: "Mittelwasser", deep: "Tiefsee" } as const;
    for (const sp of SEA_SPECIES) {
      const n = book[sp.id] ?? 0;
      cards.push(`<article class="sea-card ${n ? "" : "unknown"}">
        ${fishSvg(sp.id === "rochen" ? "ray" : "fish", n ? hex(sp.color) : "#33503f", n ? hex(sp.accent) : "#21392f")}
        <h3>${n ? sp.name : "???"}</h3>
        <p class="sea-card-meta">${band[sp.band]} · ${euro(sp.price)}</p>
        <p>${n ? sp.blurb : "Noch nicht gefangen."}</p>
        ${n ? `<b class="sea-count">×${n}</b>` : ""}
      </article>`);
    }
    for (const [id, info] of Object.entries(FINDS)) {
      const n = book[id] ?? 0;
      cards.push(`<article class="sea-card find ${n ? "" : "unknown"}">
        ${findSvg(id, !!n)}
        <h3>${n ? info.name : "???"}</h3>
        <p class="sea-card-meta">Fund · ${euro(info.price)}</p>
        <p>${n ? info.blurb : "Noch nicht geborgen."}</p>
        ${n ? `<b class="sea-count">×${n}</b>` : ""}
      </article>`);
    }
    this.book.innerHTML = `<div class="sea-book-sheet" role="dialog" aria-label="Sammelbuch">
      <header><span class="sea-kicker">Meer</span><h2>Sammelbuch</h2><p>${bookProgress(city)} · ${euro(sea?.earned ?? 0)} aus dem Meer</p>
      <button type="button" class="sea-book-x" aria-label="Schließen">×</button></header>
      <div class="sea-grid">${cards.join("")}</div></div>`;
  }
}

function bookProgress(city: CityState): string {
  const book = city.progress?.sea?.book ?? {};
  const all = SEA_SPECIES.length + Object.keys(FINDS).length;
  const found = [...SEA_SPECIES.map((s) => s.id), ...Object.keys(FINDS)].filter((id) => (book[id] ?? 0) > 0).length;
  return `${found} von ${all} entdeckt`;
}

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function fishSvg(kind: "fish" | "ray", body: string, belly: string): string {
  if (kind === "ray") {
    return `<svg viewBox="0 0 96 56" aria-hidden="true"><path d="M48 6 C66 14 84 22 92 30 C76 34 60 40 48 46 C36 40 20 34 4 30 C12 22 30 14 48 6Z" fill="${body}"/><path d="M48 46 L50 56 L46 56Z" fill="${body}"/><circle cx="42" cy="20" r="2" fill="#0b1411"/><circle cx="54" cy="20" r="2" fill="#0b1411"/></svg>`;
  }
  return `<svg viewBox="0 0 96 56" aria-hidden="true"><path d="M14 28 L2 12 L4 28 L2 44Z" fill="${body}"/><ellipse cx="50" cy="28" rx="38" ry="17" fill="${body}"/><path d="M14 30 C30 44 70 46 86 30 C70 38 30 38 14 30Z" fill="${belly}"/><path d="M40 12 L58 4 L62 13Z" fill="${body}"/><circle cx="74" cy="24" r="3.2" fill="#0b1411"/></svg>`;
}

function findSvg(id: string, known: boolean): string {
  const c = known ? { amphore: "#b5653a", truhe: "#8a5a2b", glocke: "#a08a4a" }[id] ?? "#999" : "#33503f";
  const g = known ? "#f2b33d" : "#21392f";
  if (id === "amphore") return `<svg viewBox="0 0 96 56" aria-hidden="true"><path d="M44 4 h8 v6 c10 4 14 14 12 26 c-2 10 -8 16 -16 18 c-8 -2 -14 -8 -16 -18 c-2 -12 2 -22 12 -26Z" fill="${c}"/><path d="M40 12 c-8 0 -8 10 0 12 M56 12 c8 0 8 10 0 12" stroke="${c}" stroke-width="3" fill="none"/></svg>`;
  if (id === "truhe") return `<svg viewBox="0 0 96 56" aria-hidden="true"><rect x="20" y="24" width="56" height="28" rx="2" fill="${c}"/><path d="M20 24 C20 6 76 6 76 24Z" fill="${c}"/><rect x="30" y="8" width="5" height="44" fill="${g}"/><rect x="61" y="8" width="5" height="44" fill="${g}"/><rect x="44" y="22" width="8" height="10" fill="${g}"/></svg>`;
  return `<svg viewBox="0 0 96 56" aria-hidden="true"><path d="M48 4 c-12 0 -16 10 -16 22 c0 12 -6 18 -12 24 h56 c-6 -6 -12 -12 -12 -24 c0 -12 -4 -22 -16 -22Z" fill="${c}"/><circle cx="48" cy="52" r="4" fill="${g}"/></svg>`;
}
