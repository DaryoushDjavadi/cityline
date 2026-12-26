/**
 * 0.137 (CIT-21): the splash in index.html shows instantly (inline, before any JS). Once the game
 * is built it fades out; while the server is still waking up (free hosting sleeps) the text says so.
 */
import { apiUrl } from "../game/serverUrl.ts";
import { startLoadingTicker } from "./loadingTips.ts";

/**
 * 0.138.1: start-screen intro (pure CSS on top of the poster). The moon rises behind the turning wheel,
 * the light chain switches on, the logo sign lights up bulb by bulb, then the lobby slides in.
 * Second visit in the same session: short version. Any tap skips. Reduced motion: plain fade.
 */
function playIntro(splash: HTMLElement): void {
  const body = document.body;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  let seen = false;
  try {
    seen = sessionStorage.getItem("cityline-intro") === "1";
    sessionStorage.setItem("cityline-intro", "1");
  } catch {
    /* private mode */
  }
  const gone = (): void => {
    splash.classList.add("is-gone");
    body.classList.add("cl-intro-in");
    window.setTimeout(() => splash.remove(), 600);
    window.setTimeout(() => body.classList.remove("cl-intro", "cl-intro-short", "cl-intro-in"), 1100);
  };
  if (reduced) {
    gone();
    return;
  }
  body.classList.add("cl-intro");
  if (seen) body.classList.add("cl-intro-short");
  splash.classList.add("is-intro");
  let ended = false;
  const end = (): void => {
    if (ended) return;
    ended = true;
    window.removeEventListener("pointerdown", end, true);
    window.removeEventListener("keydown", end, true);
    gone();
  };
  window.addEventListener("pointerdown", end, true);
  window.addEventListener("keydown", end, true);
  window.setTimeout(end, seen ? 650 : 1700);
}

export function finishSplash(maxWaitMs = 7000): void {
  const splash = document.getElementById("splash");
  if (!splash) return;
  const status = splash.querySelector<HTMLElement>(".splash-status");
  let done = false;
  const hide = (): void => {
    if (done) return;
    done = true;
    stopTicker();
    playIntro(splash);
  };
  let tipEl = splash.querySelector<HTMLElement>(".splash-tip");
  if (!tipEl && status?.parentElement) {
    tipEl = document.createElement("p");
    tipEl.className = "splash-tip";
    status.after(tipEl);
  }
  const stopTicker = startLoadingTicker((frame) => {
    if (done) return;
    if (status) status.textContent = `Lädt · ${frame.message}`;
    if (tipEl) tipEl.textContent = frame.tip;
  });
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

/** three.js needs WebGL 2. Only called after a failed start, so a normal start creates no extra context. */
function hasWebGl2(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
}

/** The game could not be built: replace the endless loading bar with the reason and a reload button. */
export function failSplash(): void {
  const splash = document.getElementById("splash");
  if (!splash) return;
  const noWebGl = !hasWebGl2();
  splash.classList.add("is-failed");
  splash.setAttribute("role", "alert");
  const status = splash.querySelector<HTMLElement>(".splash-status");
  if (status) status.textContent = noWebGl ? "3D-Grafik nicht verfügbar" : "Cityline konnte nicht starten";
  const foot = splash.querySelector<HTMLElement>(".splash-foot");
  if (foot) {
    foot.textContent = noWebGl
      ? "Cityline braucht WebGL 2. Aktiviere die Hardwarebeschleunigung oder nimm einen anderen Browser."
      : "Lade die Seite neu. Hilft das nicht, probiere einen anderen Browser.";
  }
  if (!splash.querySelector(".splash-retry")) {
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "splash-retry";
    retry.textContent = "Neu laden";
    retry.addEventListener("click", () => window.location.reload());
    if (foot) foot.after(retry);
    else (splash.querySelector(".splash-ticket") ?? splash).appendChild(retry);
  }
}
