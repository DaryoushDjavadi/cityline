/** Name and paint of one lift. */
import { FUNPARK_COLORS, LIFT_NAME_MAX, liftLabel, type CityState } from "../../../shared/src/index.ts";

export interface LiftStyleView { name: string; color: number; fallback: string }

export function liftStyleView(city: CityState, cell: number): LiftStyleView {
  const span = city.progress?.skiLifts?.[cell];
  return { name: span?.name ?? "", color: span?.color ?? 0, fallback: liftLabel(city, cell, false) };
}

export function liftStylePanel(view: LiftStyleView, onChange: (style: { name?: string; color?: number }) => void): HTMLElement {
  const wrap = document.createElement("section");
  wrap.className = "insp-harbor insp-ski insp-lift";
  const label = document.createElement("label");
  label.className = "lift-name";
  const title = document.createElement("b");
  title.textContent = "Name";
  const input = document.createElement("input");
  input.type = "text";
  input.maxLength = LIFT_NAME_MAX;
  input.value = view.name;
  input.placeholder = view.fallback;
  input.autocomplete = "off";
  input.enterKeyHint = "done";
  const save = (): void => {
    const name = input.value.trim();
    if (name !== view.name) onChange({ name });
  };
  input.addEventListener("change", save);
  input.addEventListener("keydown", (e) => {
    // Typing must not move the camera or pick tools
    e.stopPropagation();
    if (e.key === "Enter") input.blur();
  });
  label.append(title, input);
  const row = document.createElement("div");
  row.className = "fp-row fp-colors";
  const name = document.createElement("label");
  name.textContent = "Farbe";
  const said = document.createElement("output");
  said.textContent = FUNPARK_COLORS[view.color]!.name;
  const colors = document.createElement("div");
  colors.className = "fp-swatches";
  FUNPARK_COLORS.forEach((color, i) => {
    const swatch = document.createElement("button");
    swatch.type = "button";
    swatch.className = i === 0 ? "fp-swatch original" : "fp-swatch";
    if (i > 0) swatch.style.setProperty("--c", `#${color.hex.toString(16).padStart(6, "0")}`);
    swatch.setAttribute("aria-label", color.name);
    swatch.setAttribute("aria-pressed", String(i === view.color));
    swatch.addEventListener("click", () => { if (i !== view.color) onChange({ color: i }); });
    colors.append(swatch);
  });
  row.append(name, said, colors);
  wrap.append(label, row);
  return wrap;
}
