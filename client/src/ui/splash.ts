/**
 * 0.137 (CIT-21): the splash in index.html shows instantly (inline, before any JS). Once the game
 * is built it fades out; while the server is still waking up (free hosting sleeps) the text says so.
 */
import * as THREE from "three";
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

/** Fill the bar of the splash (index.html). It never moves backwards. */
export function splashProgress(percent: number): void {
  const page = window as { __loadBar?: { set: (percent: number) => void }; __loadOk?: () => void };
  page.__loadBar?.set(percent);
  if (percent >= 50) page.__loadOk?.();
}

let covering = true;
/** True while the loading screen hides the city (false for good once it opens). */
export function splashCovers(): boolean {
  return covering && (covering = document.getElementById("splash") !== null);
}

/** Longest wait for the server and for slow model downloads; after that the lobby opens and the rest follows. */
const SERVER_WAIT_MS = 7000;
const MODELS_WAIT_MS = 25_000;

/** The game is built: count its models in, then open the lobby. 100 % means everything is there. */
export function finishSplash(models: () => Promise<unknown>): void {
  const splash = document.getElementById("splash");
  if (!splash) return;
  const status = splash.querySelector<HTMLElement>(".splash-status");
  let done = false;
  const hide = (): void => {
    if (done) return;
    done = true;
    window.clearInterval(reading);
    covering = false;
    stopTicker();
    playIntro(splash);
  };
  let reading = 0;
  /** Whoever is leafing through the pictures is not torn away: a button starts the game, or nothing touched for a while. */
  const offerStart = (touched: () => number): void => {
    if (status) status.hidden = true;
    splash.querySelectorAll<HTMLElement>(".splash-bar, .splash-pct").forEach((el) => (el.hidden = true));
    const go = document.createElement("button");
    go.type = "button";
    go.className = "ss-start";
    go.textContent = "Los geht’s";
    go.addEventListener("click", hide);
    splash.querySelector(".splash-show")?.after(go);
    reading = window.setInterval(() => {
      if (Date.now() - touched() > 9000) hide();
    }, 500);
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

  splashProgress(50);
  const manager = THREE.DefaultLoadingManager;
  const before = manager.onProgress;
  manager.onProgress = (url, loaded, total) => {
    before?.(url, loaded, total);
    // The total still grows while files name further files: the bar just waits then
    if (!done && total > 0) splashProgress(50 + 42 * (loaded / total));
  };
  const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
  const server = fetch(apiUrl("/health"), {
    cache: "no-store",
    ...(typeof AbortSignal.timeout === "function" ? { signal: AbortSignal.timeout(SERVER_WAIT_MS) } : {}),
  }).then(() => undefined, () => undefined);
  void Promise.race([Promise.allSettled([models(), server]).then(() => true), wait(MODELS_WAIT_MS).then(() => false)]).then(async (complete) => {
    manager.onProgress = before;
    if (done) return;
    if (complete) {
      splashProgress(100);
      if (status) status.textContent = "Bereit";
      // Let the bar arrive before the sign lights up
      await wait(480);
      const touched = (window as { __show?: { touched: () => number } }).__show?.touched;
      if (touched?.() && !done) {
        offerStart(touched);
        return;
      }
    }
    hide();
  });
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
  covering = false;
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
