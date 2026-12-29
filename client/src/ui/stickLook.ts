/** How the touch sticks look on this device (sheet: stickSettings.ts). No page parts, the sport modules read it. */
export interface StickLook { size: 0 | 1 | 2; lift: 0 | 1 | 2; ink: 0 | 1 | 2; swap: boolean }

const KEY = "cityline-sticks";
const SIZE = [0.82, 1, 1.22] as const;
const LIFT = [0, 34, 68] as const;
const INK = [0.5, 1, 1] as const;
const PLAIN: StickLook = { size: 1, lift: 0, ink: 1, swap: false };

export function cleanSticks(raw: unknown): StickLook {
  const from = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof StickLook, unknown>>;
  const step = (value: unknown, plain: 0 | 1 | 2): 0 | 1 | 2 => (value === 0 || value === 1 || value === 2 ? value : plain);
  return { size: step(from.size, PLAIN.size), lift: step(from.lift, PLAIN.lift), ink: step(from.ink, PLAIN.ink), swap: from.swap === true };
}

export let look: StickLook = PLAIN;

/** How much bigger than drawn; knobs that move in pixels divide by it. */
export const stickSize = (): number => SIZE[look.size];

export function setSticks(to: StickLook): void {
  look = to;
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch {
    // Private mode: it holds until the page is closed
  }
  apply();
}

function apply(): void {
  const root = document.documentElement;
  root.style.setProperty("--stick-size", String(SIZE[look.size]));
  root.style.setProperty("--stick-lift", `${LIFT[look.lift]}px`);
  root.style.setProperty("--stick-ink", String(INK[look.ink]));
  root.dataset.stickInk = String(look.ink);
  root.dataset.stickSwap = look.swap ? "on" : "off";
}

export function loadSticks(): void {
  try {
    look = cleanSticks(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    look = PLAIN;
  }
  apply();
}
