/** All tricks of a sport with the way to do them, for the list in the star card. The rides report names, see `SportGoals.did`. */
import type { Sport } from "./sportGoals.ts";

export interface TrickEntry {
  id: string;
  name: string;
  /**
   * Stick: `R:d>ul` flicks the right stick from the bottom to the upper left, `R:l` holds it left, `A` jumps first.
   * Buttons by their label on screen.
   */
  how: readonly string[];
  /** Keys on a computer, "" where only a stick can do it. */
  keys: string;
  /** Names the ride uses for it. */
  is: RegExp;
}

const t = (name: string, how: string, keys: string, is?: RegExp): TrickEntry => ({
  id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  name,
  how: how.split(" + "),
  keys,
  is: is ?? new RegExp(`^${name.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}$`, "i"),
});

/** The board across while grinding is the same on every board. */
const grinds = (trucks: boolean): TrickEntry[] => [
  trucks ? t("50-50 Grind", "Kante", "") : t("50-50", "Kante", ""),
  t("Boardslide", "Kante + R:l", "J", /^(board|lip)slide$/i),
  t("Noseslide", "Kante + R:l + L:u", "J + W"),
  t("Tailslide", "Kante + R:l + L:d", "J + S"),
  ...(trucks
    ? [t("Nosegrind", "Kante + L:u", "W"), t("5-0 Grind", "Kante + L:d", "S")]
    : [t("Nosepress", "Kante + L:u", "W"), t("Tailpress", "Kante + L:d", "S")]),
];
const air = (spin: string, degrees: readonly number[]): TrickEntry[] =>
  degrees.map((d) => t(`${d}°`, `Luft + ${spin}`, "A / D", new RegExp(`^${d}°?$`)));

export const TRICKS: Record<Sport, readonly TrickEntry[]> = {
  skate: [
    t("Ollie", "R:d>u", "Leertaste"),
    t("Nollie", "R:u>d", "N"),
    t("Kickflip", "R:d>ul", "J"),
    t("Heelflip", "R:d>ur", "L"),
    t("Pop Shove-it", "R:d>l", "K"),
    t("Frontside Shove-it", "R:d>r", ""),
    t("Varial Kickflip", "R:dl>ul", "U"),
    t("Varial Heelflip", "R:dr>ur", ""),
    t("360 Shove-it", "R:dr>l", ""),
    t("Frontside 360 Shove-it", "R:dl>r", ""),
    t("360 Flip", "R:dr>ul", "I"),
    t("Laserflip", "R:dl>ur", "O"),
    t("Manual", "Manual", "Umschalt"),
    t("Indy Grab", "Luft + Grab", "E"),
    t("Shifty", "Luft + R:l", ""),
    ...air("L:l", [180, 360, 540, 720]),
    ...grinds(true),
    t("Crooked Grind", "Kante + R:l½ + L:u", ""),
    t("Smith Grind", "Kante + R:l½ + L:d", ""),
    t("Feeble Grind", "Kante + R:l½", ""),
    t("Spine Transfer", "Über die Spine", ""),
  ],
  snow: [
    t("Ollie", "R:d>u", "Leertaste"),
    t("Nollie", "R:u>d", "N"),
    t("Indy Grab", "Luft + Grab", "E"),
    ...air("L:l", [180, 360, 540, 720, 1080]),
    t("Backflip", "Luft + L:d", "S", /backflip$/i),
    t("Frontflip", "Luft + L:u", "W", /frontflip$/i),
    t("Doppelter Backflip", "Luft + L:d", "S", /^(doppelter|2×) backflip$/i),
    ...grinds(false),
  ],
  wake: [
    t("Ollie", "R:d>u", "Leertaste"),
    t("Nollie", "R:u>d", "N"),
    t("Indy Grab", "Luft + Grab", "E"),
    ...air("L:l", [180, 360, 540, 720]),
    t("Backflip", "Luft + L:d", "S", /backflip$/i),
    t("Frontflip", "Luft + L:u", "W", /frontflip$/i),
    t("Doppelter Backflip", "Luft + L:d", "S", /^(doppelter|2×) backflip$/i),
    ...grinds(false).slice(1),
  ],
  surf: [
    t("Perfekter Take-off", "Take-off", "Leertaste"),
    t("Duckdive", "R:d", "Umschalt"),
    t("Top Turn", "L:u", "W"),
    t("Snap", "An der Lippe + L:l", "A / D"),
    t("Cutback", "Vorn auf der Schulter + L:l", "A / D"),
    t("Tube", "In der Tube bleiben", ""),
    t("Ollie", "R:d>u", "Leertaste"),
    t("Air", "Über die Lippe", ""),
    ...air("L:l", [180, 360, 540]),
    t("Flip", "Luft + L:d", "S"),
    t("Indy", "Luft + Grab", "E"),
    t("Melon", "Luft + Grab + R:l", ""),
    t("Nose-Grab", "Luft + Grab + R:u", "I"),
    t("Tail-Grab", "Luft + Grab + R:d", "K"),
    t("Lippen-Grind", "Auf der Lippe landen", "", /^50-50$/),
    ...grinds(false).slice(1),
  ],
  bike: [
    t("Wheelie", "R:d", "K"),
    t("Langer Wheelie", "R:d", "K"),
    t("Whip", "Luft + R:l", "J / L"),
    t("Whip 90°", "Luft + R:l", "J / L"),
    t("Backflip", "Luft + R:d", "K"),
    t("Frontflip", "Luft + R:u", "I"),
    t("Doppelter Backflip", "Luft + R:d", "K"),
  ],
  water: [
    t("Sprung", "Sprung", "Leertaste", /^(sprung|riesensprung)/i),
    t("Riesensprung", "Sprung", "Leertaste", /^riesensprung/i),
    ...air("L:l", [180, 360, 540]),
    t("Backflip", "Luft + L:d", "S", /backflip$/i),
    t("Frontflip", "Luft + L:u", "W", /frontflip$/i),
    t("Superman", "Jetski + Luft + Grab", "E"),
    t("Arme hoch", "Delfin + Luft + Grab", "E"),
    t("Indy", "Kite + Luft + Grab", "E"),
    t("Wellenritt", "Eine Welle hinunter", ""),
    t("Wende", "Segel + L:l", "A / D"),
    t("Halse", "Segel + L:l", "A / D"),
    t("Volle Fahrt", "Segel, quer zum Wind", ""),
  ],
  bmx: [
    t("Bunny Hop", "R:d>u", "Leertaste"),
    t("Manual", "R:d", "K"),
    t("Nose Manual", "R:u", "I"),
    t("Sprung", "Über eine Rampe", "", /^(sprung|riesensprung)/i),
    ...air("L:l", [180, 360, 540, 720]),
    t("Backflip", "Luft + L:d", "S", /backflip$/i),
    t("Frontflip", "Luft + L:u", "W", /frontflip$/i),
    t("Tailwhip", "Luft + R:l", "J / L", /tailwhip$/i),
    t("Barspin", "Luft + R:u", "I", /barspin$/i),
    t("No Hander", "Luft + R:d", "K"),
    t("Doppelter Tailwhip", "Luft + R:l", "J / L"),
    t("Doppelter Barspin", "Luft + R:u", "I"),
    t("Double Peg", "Kante", ""),
    t("Toothpick", "Kante + R:u", "I"),
    t("Icepick", "Kante + R:d", "K"),
    t("Feeble Grind", "Kante + R:l", "J"),
    t("Smith Grind", "Kante + R:r", "L"),
    t("Doppelter Backflip", "Luft + L:d", "S"),
  ],
  hunt: [
    t("Schuss", "Schuss-Knopf", "Linksklick"),
    t("Zielfernrohr", "Zielfernrohr", "Q / Rechtsklick"),
    t("Schleichen", "Schleichen", "C"),
    t("Gewehr", "Jagen-Knopf", "J"),
  ],
  drive: [
    t("Drift", "Auto + Handbremse + L:l", "Leertaste + A / D"),
    t("Langer Drift", "Auto, im Drift auf dem Gas bleiben", "W + A / D"),
    t("Donut", "Auto, im Drift im Kreis", "W + A / D", /donuts?$/i),
    t("Luftsprung", "Mit dem Auto über eine Rampe", ""),
    t("Sprung", "Schneemobil + Sprung", "Leertaste", /^(sprung|riesensprung)/i),
    ...air("L:l", [180, 360]),
    t("Backflip", "Schneemobil + Luft + L:d", "S", /backflip$/i),
    t("Frontflip", "Schneemobil + Luft + L:u", "W", /frontflip$/i),
    t("Superman", "Schneemobil + Luft + Grab", "E"),
  ],
};

/** Entries this name stands for. */
export const tricksCalled = (sport: Sport, name: string): TrickEntry[] => TRICKS[sport].filter((trick) => trick.is.test(name));

const AT: Record<string, readonly [number, number]> = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0], ul: [-0.75, -0.75], ur: [0.75, -0.75], dl: [-0.75, 0.75], dr: [0.75, 0.75] };

/** Small drawing of a stick move. */
export function stickIcon(move: string): string {
  const [side, path] = move.split(":") as [string, string];
  const [from, to] = path.includes(">") ? path.split(">") : ["", path];
  const half = to!.endsWith("½");
  const end = AT[to!.replace("½", "")]!;
  const start = from ? AT[from]! : ([0, 0] as const);
  const R = 12;
  const p = (v: readonly [number, number], k = 1): [number, number] => [20 + v[0] * R * k, 20 + v[1] * R * k];
  const [x0, y0] = p(start);
  const [x1, y1] = p(end, half ? 0.6 : 1);
  // The arrow head points the way the path arrives: from the middle
  const a = Math.atan2(y1 - 20, x1 - 20);
  const wing = (turn: number): string => `${(x1 - Math.cos(a + turn) * 7).toFixed(1)} ${(y1 - Math.sin(a + turn) * 7).toFixed(1)}`;
  return `<svg class="tk-stick" viewBox="0 0 40 40" role="img" aria-label="${side === "L" ? "linker" : "rechter"} Stick"><circle cx="20" cy="20" r="18.5"/>`
    + `${from ? `<circle class="s" cx="${x0}" cy="${y0}" r="4"/>` : `<circle class="s" cx="20" cy="20" r="4"/>`}`
    + `<path d="M${x0} ${y0}Q20 20 ${x1} ${y1}M${wing(0.6)}L${x1} ${y1}L${wing(-0.6)}"/></svg><small>${side === "L" ? "links" : "rechts"}</small>`;
}

/** The way to do a trick as HTML: drawings of the sticks and words between. */
export function howHtml(trick: TrickEntry): string {
  return trick.how.map((part) => (/^[LR]:/.test(part) ? `<span class="tk-move">${stickIcon(part)}</span>` : `<span class="tk-word">${part}</span>`)).join("");
}
