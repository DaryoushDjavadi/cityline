/** Everything about one kicker, rail, box or pipe: how it lies, and how to turn, tilt, move, stretch, paint and join it. */
import { cleanFunparkTune, FUNPARK_COLORS, FUNPARK_LENGTH, FUNPARK_MAX_LEN, FUNPARK_MIN_LEN, isGrindKind, ServiceKind, type FunparkTune } from "../../../shared/src/index.ts";

export interface FunparkView {
  cell: number;
  kind: number;
  /** Direction in degrees, also when it was never turned. */
  yaw: number;
  tune: FunparkTune;
  /** Another rail or box is close enough to join. */
  canSnap: boolean;
}

const COMPASS = ["Süd", "Südost", "Ost", "Nordost", "Nord", "Nordwest", "West", "Südwest"];
const KICKER_HEIGHT = 1.9;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};
const metres = (m: number): string => `${m.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`;

export function funparkPanel(view: FunparkView, on: { preview: (tune: FunparkTune) => void; save: (tune: FunparkTune | null) => void; snap: () => void }): HTMLElement {
  const wrap = el("section", "insp-fp");
  const { kind } = view;
  const grind = isGrindKind(kind);
  let now: FunparkTune = { ...view.tune, yaw: view.yaw };
  const length = (): number => now.len ?? FUNPARK_LENGTH[kind] ?? 9;
  const lift = (): number => Math.min(now.back ?? 0, now.front ?? 0);
  const tilt = (): number => Math.round((Math.atan(((now.front ?? 0) - (now.back ?? 0)) / length()) * 180) / Math.PI);
  /** Height of the lower end and tilt make the height of both ends. */
  const stand = (height: number, degrees: number, len = length()): Partial<FunparkTune> => {
    const more = Math.tan((degrees * Math.PI) / 180) * len;
    return { back: height + Math.max(0, -more), front: height + Math.max(0, more) };
  };
  const paint: (() => void)[] = [];
  const change = (next: Partial<FunparkTune>, save: boolean): void => {
    now = { ...now, ...next };
    for (const redraw of paint) redraw();
    if (save) on.save(cleanFunparkTune(now));
    else on.preview(cleanFunparkTune(now) ?? {});
  };

  const slider = (label: string, min: number, max: number, step: number, read: () => number, say: (v: number) => string, make: (v: number) => Partial<FunparkTune>, turn = false): HTMLElement => {
    const row = el("div", "fp-row");
    const id = `fp-${label.toLowerCase().replace(/[^a-z]/g, "")}`;
    const name = el("label", "", label);
    name.htmlFor = id;
    const value = el("output");
    const input = el("input");
    input.type = "range";
    input.id = id;
    Object.assign(input, { min: String(min), max: String(max), step: String(step) });
    const nudge = (sign: 1 | -1): HTMLButtonElement => {
      const button = el("button", "fp-step", sign > 0 ? "+" : "−");
      button.type = "button";
      button.setAttribute("aria-label", `${label} ${sign > 0 ? "mehr" : "weniger"}`);
      button.addEventListener("click", () => {
        const stepBy = turn ? 15 : step;
        const next = read() + stepBy * sign;
        change(make(turn ? (next + 360) % 360 : Math.max(min, Math.min(max, next))), true);
      });
      return button;
    };
    input.addEventListener("input", () => change(make(Number(input.value)), false));
    input.addEventListener("change", () => change(make(Number(input.value)), true));
    const show = (): void => {
      if (document.activeElement !== input || Number(input.value) !== read()) input.value = String(read());
      input.style.setProperty("--fill", `${((Number(input.value) - min) / (max - min)) * 100}%`);
      value.textContent = say(read());
      input.setAttribute("aria-valuetext", value.textContent);
    };
    paint.push(show);
    const track = el("div", "fp-track");
    track.append(nudge(-1), input, nudge(1));
    row.append(name, value, track);
    return row;
  };

  wrap.append(slider("Drehen", 0, 355, 5, () => Math.round(now.yaw ?? 0) % 360, (v) => `${v}° · ${COMPASS[Math.round(v / 45) % 8]}`, (v) => ({ yaw: v }), true));
  if (grind) {
    wrap.append(
      slider("Neigen", -20, 20, 1, tilt, (v) => (v === 0 ? "wie der Hang" : v > 0 ? `${v}° bergauf` : `${-v}° bergab`), (v) => stand(lift(), v)),
      slider("Höhe", 0, 2, 0.1, () => Math.round(Math.max(0, lift()) * 10) / 10, (v) => (v === 0 ? "normal" : `+ ${metres(v)}`), (v) => stand(v, tilt())),
      slider("Länge", FUNPARK_MIN_LEN, FUNPARK_MAX_LEN, 0.5, () => Math.round(length() * 2) / 2, () => metres(length()), (v) => ({ len: v, ...stand(lift(), tilt(), v) })),
    );
  } else if (kind === ServiceKind.FunparkKicker) {
    wrap.append(slider("Absprung", -1, 1.4, 0.1, () => Math.round((now.front ?? 0) * 10) / 10, (v) => `${metres(KICKER_HEIGHT + v)} hoch`, (v) => ({ front: v })));
  }

  const move = el("div", "fp-row fp-move");
  move.append(el("span", "fp-name", "Verschieben"));
  const pad = el("div", "fp-pad");
  for (const [text, label, along, side] of [["←", "nach links", 0, 1], ["↑", "nach vorn", 1, 0], ["↓", "zurück", -1, 0], ["→", "nach rechts", 0, -1]] as const) {
    const button = el("button", "fp-step", text);
    button.type = "button";
    button.setAttribute("aria-label", `Verschieben ${label}`);
    button.addEventListener("click", () => {
      const yaw = ((now.yaw ?? 0) * Math.PI) / 180;
      const x = (now.dx ?? 0) + (Math.sin(yaw) * along + Math.cos(yaw) * side) * 0.5;
      const z = (now.dz ?? 0) + (Math.cos(yaw) * along - Math.sin(yaw) * side) * 0.5;
      const room = 5;
      change({ dx: Math.max(-room, Math.min(room, x)), dz: Math.max(-room, Math.min(room, z)) }, true);
    });
    pad.append(button);
  }
  move.append(pad);
  wrap.append(move);

  const colors = el("div", "fp-row fp-colors");
  colors.append(el("span", "fp-name", "Farbe"));
  const said = el("output");
  colors.append(said);
  const swatches = el("div", "fp-swatches");
  FUNPARK_COLORS.forEach((color, i) => {
    const button = el("button", i === 0 ? "fp-swatch original" : "fp-swatch");
    button.type = "button";
    button.style.setProperty("--c", `#${color.hex.toString(16).padStart(6, "0")}`);
    button.setAttribute("aria-label", color.name);
    button.addEventListener("click", () => change({ color: i }, true));
    paint.push(() => button.setAttribute("aria-pressed", String((now.color ?? 0) === i)));
    swatches.append(button);
  });
  paint.push(() => { said.textContent = FUNPARK_COLORS[now.color ?? 0]!.name; });
  colors.append(swatches);
  wrap.append(colors);

  const actions = el("div", "fp-actions");
  if (view.canSnap) {
    const snap = el("button", "fp-snap", kind === ServiceKind.FunparkKicker ? "Vor das nächste Rail setzen" : "Ans nächste Stück anschließen");
    snap.type = "button";
    snap.addEventListener("click", on.snap);
    actions.append(snap);
  }
  if (Object.keys(view.tune).length > 0) {
    const reset = el("button", "fp-reset", "Alles zurücksetzen");
    reset.type = "button";
    reset.addEventListener("click", () => on.save(null));
    actions.append(reset);
  }
  wrap.append(actions);
  for (const redraw of paint) redraw();
  return wrap;
}
