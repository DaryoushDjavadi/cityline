/**
 * 0.138.1: arrival sign between start screen and game. "<Stadt> wird geladen …" with a progress bar
 * that follows the real loading steps (Spielstand → Stadt → Modelle). Tap hides it; it never waits on
 * its own — the game hides it as soon as the city is drawn.
 */
let el: HTMLElement | null = null;
let hideTimer = 0;

function ensure(): HTMLElement {
  if (el) return el;
  el = document.createElement("div");
  el.id = "arrival";
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  el.hidden = true;
  el.innerHTML = '<b class="ar-title"></b><span class="ar-bar"><i></i></span><ol class="ar-steps"><li>Spielstand</li><li>Stadt</li><li>Modelle</li></ol>';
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
  if (title) title.textContent = step >= 3 ? `${name} ist da` : `${name} wird geladen …`;
  node.dataset.step = String(step);
  const bar = node.querySelector<HTMLElement>(".ar-bar i");
  if (bar) bar.style.width = `${Math.round((step / 3) * 100)}%`;
  node.querySelectorAll("li").forEach((li, index) => li.classList.toggle("on", index < step));
}

export function arrivalOpen(): boolean {
  return !!el && !el.hidden && !el.classList.contains("out");
}

export function endArrival(delay = 0): void {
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
