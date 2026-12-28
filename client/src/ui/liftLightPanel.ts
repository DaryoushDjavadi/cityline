/** Floodlight for the run of one lift: what stands there, and what the next stage costs. */
import { LIFT_LIGHTS } from "../../../shared/src/index.ts";

export interface LiftLightView { cell: number; level: number; cost: number; funds: number }

export function liftLightPanel(view: LiftLightView, onBuy: () => void): HTMLElement {
  const wrap = document.createElement("section");
  wrap.className = "insp-harbor insp-ski insp-light";
  const head = document.createElement("div");
  head.className = "insp-harbor-head";
  const title = document.createElement("strong");
  title.textContent = "Flutlicht";
  const status = document.createElement("span");
  status.className = "insp-ski-snow";
  status.textContent = view.level === 0 ? "noch keins" : `Stufe ${view.level} von ${LIFT_LIGHTS.length}`;
  head.append(title, status);
  const list = document.createElement("ol");
  list.className = "light-stages";
  for (const light of LIFT_LIGHTS) {
    const item = document.createElement("li");
    item.dataset.state = light.level <= view.level ? "on" : light.level === view.level + 1 ? "next" : "later";
    const name = document.createElement("b");
    name.textContent = light.name;
    const gain = document.createElement("em");
    gain.textContent = `nachts +${Math.round(light.night * 100)} %`;
    const note = document.createElement("small");
    note.textContent = light.note;
    item.append(name, gain, note);
    list.append(item);
  }
  wrap.append(head, list);
  const next = LIFT_LIGHTS[view.level];
  if (next) {
    const buy = document.createElement("button");
    buy.type = "button";
    buy.className = "fp-snap";
    const price = `${view.cost.toLocaleString("de-DE")} €`;
    const short = view.cost - view.funds;
    buy.disabled = short > 0;
    buy.textContent = short > 0 ? `${price} · es fehlen ${Math.ceil(short).toLocaleString("de-DE")} €` : view.level === 0 ? `Flutlicht kaufen · ${price}` : `Auf „${next.name}“ ausbauen · ${price}`;
    buy.addEventListener("click", onBuy);
    wrap.append(buy);
  }
  const hint = document.createElement("small");
  hint.className = "insp-snow-note";
  hint.textContent = "Nachts verdient der Lift damit mehr. Lange Abfahrten brauchen mehr Masten und kosten mehr.";
  wrap.append(hint);
  return wrap;
}
