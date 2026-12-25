/**
 * 0.138.1 + 0.199: arrival sign between start screen and game. Shows clear loading state,
 * rotating charming Cityline status lines, compact gameplay tip & progress bar.
 */
import { startLoadingTicker } from "./loadingTips.ts";

let el: HTMLElement | null = null;
let hideTimer = 0;
let stopTicker: (() => void) | null = null;

function ensure(): HTMLElement {
  if (el) return el;
  el = document.createElement("div");
  el.id = "arrival";
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  el.hidden = true;
  el.innerHTML =
    '<div class="ar-head"><em class="ar-badge">Lädt …</em><b class="ar-title"></b></div>' +
    '<p class="ar-flavor"></p>' +
    '<span class="ar-bar"><i></i></span>' +
    '<ol class="ar-steps"><li>Spielstand</li><li>Stadt</li><li>Modelle</li></ol>' +
    '<p class="ar-tip"></p>';
  el.addEventListener("pointerdown", () => endArrival());
  document.body.appendChild(el);
  return el;
}

/** step: 1 = connecting / save, 2 = city state received, 3 = meshes built. */
export function showArrival(name: string, step: 1 | 2 | 3): void {
  const node = ensure();
  window.clearTimeout(hideTimer);
  node.classList.remove("out");
  node.hidden = false;
  const title = node.querySelector<HTMLElement>(".ar-title");
  const badge = node.querySelector<HTMLElement>(".ar-badge");
  if (title) title.textContent = step >= 3 ? `${name} ist da` : `${name} wird geladen …`;
  if (badge) badge.textContent = step >= 3 ? "Bereit" : "Lädt …";
  node.dataset.step = String(step);
  const bar = node.querySelector<HTMLElement>(".ar-bar i");
  if (bar) bar.style.width = `${Math.round((step / 3) * 100)}%`;
  node.querySelectorAll("li").forEach((li, index) => li.classList.toggle("on", index < step));

  if (step < 3 && !stopTicker) {
    const flavor = node.querySelector<HTMLElement>(".ar-flavor");
    const tip = node.querySelector<HTMLElement>(".ar-tip");
    stopTicker = startLoadingTicker((frame) => {
      if (flavor) flavor.textContent = frame.message;
      if (tip) tip.textContent = frame.tip;
    });
  } else if (step >= 3 && stopTicker) {
    stopTicker();
    stopTicker = null;
  }
}

export function arrivalOpen(): boolean {
  return !!el && !el.hidden && !el.classList.contains("out");
}

export function endArrival(delay = 0): void {
  if (stopTicker) {
    stopTicker();
    stopTicker = null;
  }
  if (!el || el.hidden) return;
  const node = el;
  window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => {
    node.classList.add("out");
    hideTimer = window.setTimeout(() => {
      node.hidden = true;
      node.classList.remove("out");
    }, 260);
  }, delay);
}
