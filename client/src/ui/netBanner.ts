/**
 * 0.138: a lost connection must never look like a frozen game. While the socket is gone (or the
 * browser reports offline) a small enamel sign at the top says so, retries on its own and offers
 * "Neu verbinden" for an immediate retry.
 */
let el: HTMLElement | null = null;
let retry: (() => void) | null = null;

function ensure(): HTMLElement {
  if (el) return el;
  el = document.createElement("div");
  el.id = "net-banner";
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  el.hidden = true;
  el.innerHTML = '<span class="nb-dot" aria-hidden="true"></span><span class="nb-text">Verbindung weg – verbinde neu …</span><button type="button" class="nb-retry">Neu verbinden</button>';
  el.querySelector("button")?.addEventListener("click", () => retry?.());
  document.body.appendChild(el);
  return el;
}

export function setNetLost(lost: boolean, onRetry?: () => void): void {
  if (onRetry) retry = onRetry;
  if (!lost && !el) return;
  ensure().hidden = !lost;
}
