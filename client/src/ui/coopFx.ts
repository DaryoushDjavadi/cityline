/**
 * 0.140: Koop-Extras. Short Parkschild reactions and milestone notes ("Wendi hat Schule gebaut") as
 * small chips at the lower left, coloured by the player's slot. Milestones are throttled here too, so
 * a busy room never turns into a toast storm.
 */
export const REACTIONS = ["Super", "Danke", "Hilfe?", "Hierher", "Moment", "Los geht's"] as const;

/** Player slot colours (Parkschild palette). */
const SLOT_COLORS = [0xf2b33d, 0x4fb3d9, 0xe2452b, 0x7fae6a, 0xb48ad6, 0xf3e9d2];

export function slotColor(slot: number): number {
  const index = Number.isInteger(slot) && slot >= 0 ? slot % SLOT_COLORS.length : 0;
  return SLOT_COLORS[index];
}

let box: HTMLElement | null = null;
let lastMilestone = 0;

function ensure(): HTMLElement {
  if (box) return box;
  box = document.createElement("div");
  box.id = "coop-fx";
  box.setAttribute("aria-live", "polite");
  document.body.append(box);
  return box;
}

export function showCoopChip(name: string, text: string, slot: number, kind: "react" | "mile"): void {
  if (kind === "mile") {
    const now = performance.now();
    if (now - lastMilestone < 6000) return;
    lastMilestone = now;
  }
  const host = ensure();
  const chip = document.createElement("div");
  chip.className = "coop-chip coop-" + kind;
  chip.style.setProperty("--who", "#" + slotColor(slot).toString(16).padStart(6, "0"));
  const who = document.createElement("b");
  who.textContent = name.slice(0, 20);
  const what = document.createElement("span");
  what.textContent = text;
  chip.append(who, what);
  host.append(chip);
  while (host.children.length > 3) host.firstElementChild?.remove();
  window.setTimeout(() => {
    chip.classList.add("out");
    window.setTimeout(() => chip.remove(), 260);
  }, kind === "mile" ? 4200 : 2600);
}
