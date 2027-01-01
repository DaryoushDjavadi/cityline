/** The boat routes of the city: pick one to ride, change it or lay a new one. */
import { CABLE_PRICE, CABLE_SPEEDS, cableTrade, ROUTES_MAX, routeWay, type CableSetup, type CityState, type BoatRoute, type WakeRole } from "../../../shared/src/index.ts";
import { escapeText, Sheet } from "../ui/sheet.ts";
import "../train/train.css";

export interface RouteHooks {
  routes: () => readonly BoatRoute[];
  /** null = a free round near the harbour. */
  ride: (route: BoatRoute | null, role: WakeRole) => void;
  edit: (route: BoatRoute | null) => void;
  drop: (id: number) => void;
  fly: (route: BoatRoute) => void;
  city: () => CityState;
  cable: (route: BoatRoute, start: { jump: boolean; ski: boolean; mate: string | null }) => void;
  newCable: () => void;
  setup: (route: BoatRoute, cable: CableSetup) => void;
  /** Friends on this cable right now. */
  mates: (route: BoatRoute) => readonly { id: string; name: string }[];
}

const facts = (route: BoatRoute): string => {
  const n = route.pieces.length / 4;
  return `${Math.round(routeWay(route).length)} m, ${n ? `${n} ${n === 1 ? "Hindernis" : "Hindernisse"}` : "noch ohne Hindernisse"}`;
};

export class RouteCard extends Sheet {
  private id: number | null = null;
  private sure = false;
  private ski = false;

  constructor(private readonly hooks: RouteHooks) { super("Strecken auf dem Wasser"); }

  show(id: number | null = null): void {
    this.id = id;
    this.sure = false;
    this.reveal();
    this.paint();
  }

  private paint(): void {
    const routes = this.hooks.routes();
    const route = routes.find((entry) => entry.id === this.id);
    if (!route) {
      this.fill("Strecken auf dem Wasser", false, `${routes.length
        ? `<div class="rc-rows">${routes.map((entry) => `<button type="button" class="rc-row" data-act="route" data-id="${entry.id}"><b>${escapeText(entry.name)}</b><small>${entry.cable ? "Anlage" : "Boot"}</small><span>${facts(entry)}</span></button>`).join("")}</div>`
        : "<p>Leg fest, wo das Wakeboard-Boot langfährt, und stell Kicker, Rails und Slider ins Wasser. Alle in der Stadt fahren dieselben Strecken.</p>"}
        ${routes.length < ROUTES_MAX ? '<button type="button" class="rc-main" data-act="new">Neue Bootsstrecke</button><button type="button" class="rc-second" data-act="newcable">Neue Wakeboard-Anlage</button>' : ""}
        <button type="button" class="rc-second" data-act="free">Einfach losfahren</button>`);
      return;
    }
    if (route.cable) return this.paintCable(route, route.cable);
    this.fill(route.name, true, `
      <p>${facts(route)}</p>
      <button type="button" class="rc-main" data-act="ride">Wakeboard fahren</button>
      <button type="button" class="rc-second" data-act="drive">Boot steuern</button>
      <div class="rc-foot"><button type="button" class="tc-small" data-act="fly">Zeigen</button><button type="button" class="tc-small" data-act="edit">Ändern</button><button type="button" class="tc-small tc-bad" data-act="drop">${this.sure ? "Wirklich löschen?" : "Löschen"}</button></div>`);
  }

  private paintCable(route: BoatRoute, cable: CableSetup): void {
    const trade = cableTrade(this.hooks.city(), route);
    const sum = trade.income - trade.upkeep;
    const dear = cable.price > trade.fair * 1.4 ? "Das ist vielen zu teuer." : trade.visitors === 0 ? "Gerade kommt niemand." : cable.price < trade.fair * 0.6 ? "Sehr günstig, da geht noch mehr." : "Der Preis passt.";
    const toggle = (act: string, id: number, on: boolean, text: string): string => `<button type="button" class="tc-small" data-act="${act}" data-id="${id}" aria-pressed="${on}">${text}</button>`;
    this.fill(route.name, true, `
      <p>${facts(route)}</p>
      <div class="rc-foot" role="group" aria-label="Womit fährst du?">${toggle("gear", 0, !this.ski, "Wakeboard")}${toggle("gear", 1, this.ski, "Wasserski")}</div>
      <button type="button" class="rc-main" data-act="sit">Sitzstart</button>
      <button type="button" class="rc-second" data-act="jump">Sprungstart (+150 Punkte)</button>
      ${this.hooks.mates(route).map((mate) => `<button type="button" class="rc-second" data-act="mate" data-id="${escapeText(mate.id)}">Zusammen mit ${escapeText(mate.name)}</button>`).join("")}
      <p><b>Eintritt: ${cable.price} €</b> für mehrere Runden. ${dear}</p>
      <div class="rc-foot"><button type="button" class="tc-small" data-act="price" data-id="-1" aria-label="Eintritt senken">−</button><button type="button" class="tc-small" data-act="price" data-id="1" aria-label="Eintritt erhöhen">+</button></div>
      <p>${trade.visitors} Gäste, ${sum >= 0 ? "bringt" : "kostet"} ${Math.abs(sum)} € im Monat. Mehr Hindernisse locken mehr Gäste an.</p>
      <div class="rc-foot" role="group" aria-label="Tempo">${CABLE_SPEEDS.map((entry, i) => toggle("speed", i, cable.speed === i, entry.name)).join("")}</div>
      <div class="rc-foot"><button type="button" class="tc-small" data-act="fly">Zeigen</button><button type="button" class="tc-small" data-act="edit">Ändern</button><button type="button" class="tc-small tc-bad" data-act="drop">${this.sure ? "Wirklich löschen?" : "Löschen"}</button></div>`);
  }

  protected act(name: string, button: HTMLButtonElement): void {
    const { hooks } = this;
    if (name === "back") return this.show();
    if (name === "route") return this.show(Number(button.dataset.id));
    const route = hooks.routes().find((entry) => entry.id === this.id) ?? null;
    if (route?.cable) {
      const id = Number(button.dataset.id);
      if (name === "gear") {
        this.ski = id === 1;
        return this.paint();
      }
      if (name === "price" || name === "speed") {
        hooks.setup(route, name === "speed" ? { ...route.cable, speed: id } : { ...route.cable, price: Math.max(CABLE_PRICE.min, Math.min(CABLE_PRICE.max, route.cable.price + id)) });
        return this.paint();
      }
      if (name === "sit" || name === "jump" || name === "mate") {
        this.close();
        return hooks.cable(route, { jump: name === "jump", ski: this.ski, mate: name === "mate" ? button.dataset.id ?? null : null });
      }
    }
    if (name === "drop" && route) {
      if (this.sure) {
        hooks.drop(route.id);
        return this.show();
      }
      this.sure = true;
      return this.paint();
    }
    this.close();
    if (name === "new") hooks.edit(null);
    else if (name === "newcable") hooks.newCable();
    else if (name === "free") hooks.ride(null, "rider");
    else if (!route) return;
    else if (name === "ride" || name === "drive") hooks.ride(route, name === "ride" ? "rider" : "driver");
    else if (name === "edit") hooks.edit(route);
    else if (name === "fly") hooks.fly(route);
  }
}
