/**
 * 0.137 (CIT-21): the splash in index.html shows instantly (inline, before any JS). Once the game
 * is built it fades out; while the server is still waking up (free hosting sleeps) the text says so.
 */
import { apiUrl } from "../game/serverUrl.ts";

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
    window.clearInterval(hintTimer);
    playIntro(splash);
  };
  if (status) status.textContent = "Spiel geladen · Server wacht kurz auf …";
  // 0.162: wechselnde, atmosphärische Lade-Hinweise auf der Eintrittskarte.
  const hints = [
    "Das Riesenrad wird beleuchtet …",
    "Die Karussellpferde werden poliert …",
    "Die Straßen der Stadt werden gefegt …",
    "Die Parktore öffnen gleich …",
  ];
  let hintIndex = 0;
  const hintTimer = window.setInterval(() => {
    if (done || !status) return;
    status.textContent = hints[hintIndex % hints.length]!;
    hintIndex += 1;
  }, 1400);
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
