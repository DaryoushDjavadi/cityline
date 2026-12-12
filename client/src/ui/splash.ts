/**
 * 0.137 (CIT-21): the splash in index.html shows instantly (inline, before any JS). Once the game
 * is built it fades out; while the server is still waking up (free hosting sleeps) the text says so.
 */
import { apiUrl } from "../game/serverUrl.ts";

export function finishSplash(maxWaitMs = 7000): void {
  const splash = document.getElementById("splash");
  if (!splash) return;
  const status = splash.querySelector<HTMLElement>(".splash-status");
  let done = false;
  const hide = (): void => {
    if (done) return;
    done = true;
    splash.classList.add("is-gone");
    window.setTimeout(() => splash.remove(), 600);
  };
  if (status) status.textContent = "Spiel geladen · Server wacht kurz auf …";
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  window.setTimeout(() => {
    controller?.abort();
    hide();
  }, maxWaitMs);
  fetch(apiUrl("/health"), { cache: "no-store", signal: controller?.signal })
    .then(() => {
      if (status) status.textContent = "Bereit";
      hide();
    })
    .catch(() => hide());
  // Tap to skip waiting (solo play works without the server).
  splash.addEventListener("pointerdown", hide, { once: true });
}
