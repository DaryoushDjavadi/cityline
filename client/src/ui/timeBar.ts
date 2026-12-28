/**
 * 0.137: Zeitleiste — a toggle icon (city and park) that opens the speed bar
 * (Pause, 0,5×, 1×, 2×). The bar stays open until the toggle is tapped again.
 */
import type { GameSpeed } from "../../../shared/src/protocol.ts";
import { gameSpeed, onSpeedChange, requestSpeed, speedLabel } from "../game/gameSpeed.ts";

const OPEN_KEY = "cityline.timebar.open";

const ICON_CLOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6.5v11M15 6.5v11"/></svg>';

function readOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) === "1";
  } catch {
    return false;
  }
}

function saveOpen(open: boolean): void {
  try {
    localStorage.setItem(OPEN_KEY, open ? "1" : "0");
  } catch {
    /* private mode */
  }
}

export function mountTimeBar(toast?: (text: string) => void): { setVisible: (visible: boolean) => void } {
  const root = document.createElement("div");
  root.id = "timebar";
  root.innerHTML = `
    <button type="button" class="tb-toggle" aria-expanded="false" aria-controls="tb-bar" aria-label="Zeitleiste" title="Zeitleiste (Spielgeschwindigkeit)">
      <span class="tb-ic">${ICON_CLOCK}</span><b class="tb-now">1×</b>
    </button>
    <div class="tb-bar" id="tb-bar" role="group" aria-label="Spielgeschwindigkeit" hidden>
      <button type="button" data-speed="0" aria-label="Pause" title="Pause">${ICON_PAUSE}</button>
      <button type="button" data-speed="0.5" aria-label="Halbe Geschwindigkeit" title="0,5×">0,5×</button>
      <button type="button" data-speed="1" aria-label="Normale Geschwindigkeit" title="1×">1×</button>
      <button type="button" data-speed="2" aria-label="Doppelte Geschwindigkeit" title="2×">2×</button>
    </div>`;
  document.body.appendChild(root);
  const toggle = root.querySelector(".tb-toggle") as HTMLButtonElement;
  const bar = root.querySelector(".tb-bar") as HTMLElement;
  const now = root.querySelector(".tb-now") as HTMLElement;
  const icon = root.querySelector(".tb-ic") as HTMLElement;

  const paintOpen = (open: boolean): void => {
    bar.hidden = !open;
    root.dataset.open = open ? "on" : "off";
    toggle.setAttribute("aria-expanded", String(open));
    toggle.classList.toggle("active", open);
  };
  const paintSpeed = (speed: GameSpeed): void => {
    root.dataset.speed = String(speed);
    now.textContent = speed === 0 ? "Pause" : speedLabel(speed);
    icon.innerHTML = speed === 0 ? ICON_PAUSE : ICON_CLOCK;
    for (const button of bar.querySelectorAll<HTMLButtonElement>("[data-speed]")) {
      const on = Number(button.dataset.speed) === speed;
      button.classList.toggle("active", on);
      button.setAttribute("aria-pressed", String(on));
    }
    document.body.dataset.speed = String(speed);
  };

  // Only the toggle icon opens/closes; picking a speed never closes the bar.
  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    const open = bar.hidden;
    paintOpen(open);
    saveOpen(open);
  });
  bar.addEventListener("click", (event) => {
    event.stopPropagation();
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-speed]");
    if (!button) return;
    requestSpeed(Number(button.dataset.speed) as GameSpeed);
  });
  for (const el of [toggle, bar]) el.addEventListener("pointerdown", (event) => event.stopPropagation());

  // 0.138.1: co-op speed changes get their own chip next to the clock (the status line was often
  // overwritten by the next message); identical repeats within 2 s are dropped.
  let chip: HTMLElement | null = null;
  let chipTimer = 0;
  let lastKey = "";
  let lastAt = 0;
  const showChip = (text: string): void => {
    if (!chip) {
      chip = document.createElement("div");
      chip.className = "speed-chip";
      chip.setAttribute("role", "status");
      chip.setAttribute("aria-live", "polite");
      document.body.appendChild(chip);
    }
    chip.textContent = text;
    const anchor = toggle.getBoundingClientRect();
    if (anchor.width > 0) {
      chip.style.top = `${Math.round(anchor.top + anchor.height / 2)}px`;
      chip.style.left = `${Math.round(anchor.right + 8)}px`;
    }
    chip.classList.remove("on");
    void chip.offsetWidth;
    chip.classList.add("on");
    window.clearTimeout(chipTimer);
    chipTimer = window.setTimeout(() => chip?.classList.remove("on"), 2600);
  };
  onSpeedChange((speed, by) => {
    paintSpeed(speed);
    if (!by) return;
    const key = `${by}|${speed}`;
    const now = performance.now();
    if (key === lastKey && now - lastAt < 2000) return;
    lastKey = key;
    lastAt = now;
    const text = `${by}: Geschwindigkeit ${speedLabel(speed)}`;
    // Not over the open buttons: they show the new speed themselves
    if (bar.hidden) showChip(speed === 0 ? `${by} hat pausiert` : text);
    else toast?.(text);
  });
  paintOpen(readOpen());
  paintSpeed(gameSpeed());
  return {
    setVisible(visible: boolean) {
      root.hidden = !visible;
    },
  };
}
