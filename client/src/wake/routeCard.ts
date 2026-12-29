/** The boat routes of the city: pick one to ride, change it or lay a new one. */
import { ROUTES_MAX, routePath, type BoatRoute, type WakeRole } from "../../../shared/src/index.ts";
import { escapeText, Sheet } from "../ui/sheet.ts";
import "../train/train.css";

export interface RouteHooks {
  routes: () => readonly BoatRoute[];
  /** null = a free round near the harbour. */
  ride: (route: BoatRoute | null, role: WakeRole) => void;
  edit: (route: BoatRoute | null) => void;
  drop: (id: number) => void;
  fly: (route: BoatRoute) => void;
}

const facts = (route: BoatRoute): string => {
  const n = route.pieces.length / 4;
  return `${Math.round(routePath(route.points).length)} m, ${n ? `${n} ${n === 1 ? "Hindernis" : "Hindernisse"}` : "noch ohne Hindernisse"}`;
};

export class RouteCard extends Sheet {
  private id: number | null = null;
  private sure = false;

  constructor(private readonly hooks: RouteHooks) { super("Bootsstrecken"); }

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
      this.fill("Bootsstrecken", false, `${routes.length
        ? `<div class="rc-rows">${routes.map((entry) => `<button type="button" class="rc-row" data-act="route" data-id="${entry.id}"><b>${escapeText(entry.name)}</b><small>${entry.pieces.length / 4 || "Keine"} Teile</small><span>${facts(entry)}</span></button>`).join("")}</div>`
        : "<p>Leg fest, wo das Wakeboard-Boot langfährt, und stell Kicker, Rails und Slider ins Wasser. Alle in der Stadt fahren dieselben Strecken.</p>"}
        ${routes.length < ROUTES_MAX ? '<button type="button" class="rc-main" data-act="new">Neue Strecke anlegen</button>' : ""}
        <button type="button" class="rc-second" data-act="free">Einfach losfahren</button>`);
      return;
    }
    this.fill(route.name, true, `
      <p>${facts(route)}</p>
      <button type="button" class="rc-main" data-act="ride">Wakeboard fahren</button>
      <button type="button" class="rc-second" data-act="drive">Boot steuern</button>
      <div class="rc-foot"><button type="button" class="tc-small" data-act="fly">Zeigen</button><button type="button" class="tc-small" data-act="edit">Ändern</button><button type="button" class="tc-small tc-bad" data-act="drop">${this.sure ? "Wirklich löschen?" : "Löschen"}</button></div>`);
  }

  protected act(name: string, button: HTMLButtonElement): void {
    const { hooks } = this;
    if (name === "back") return this.show();
    if (name === "route") return this.show(Number(button.dataset.id));
    const route = hooks.routes().find((entry) => entry.id === this.id) ?? null;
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
    else if (name === "free") hooks.ride(null, "rider");
    else if (!route) return;
    else if (name === "ride" || name === "drive") hooks.ride(route, name === "ride" ? "rider" : "driver");
    else if (name === "edit") hooks.edit(route);
    else if (name === "fly") hooks.fly(route);
  }
}
