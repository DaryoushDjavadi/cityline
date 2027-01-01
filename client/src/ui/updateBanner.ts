/**
 * After a release, tabs that stay open keep playing the old build next to people on the new one.
 * Asks (on joining a room, on coming back to the tab and every three minutes while playing) which build the
 * server hands out now, and offers to reload when it is another one. Just before a release the server says so
 * itself; then it is asked more often, until the new build is there.
 */
import { newer, VERSION } from "../version.ts";

const GAP_MS = 120_000;
const BUILD = /assets\/index-[\w-]+\.js/;

let askedAt = -GAP_MS;
let shown = false;
let banner: HTMLElement | null = null;
let soon = 0;

/** Also while somebody just plays on: looks again every three minutes, as long as the tab is seen. */
export function watchForUpdate(): void {
  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    show();
  });
  window.setInterval(() => {
    if (!document.hidden) void checkForUpdate();
  }, 180_000);
}

export function buildOf(html: string): string | null {
  return BUILD.exec(html)?.[0] ?? null;
}

export async function checkForUpdate(now = false): Promise<void> {
  if (shown || (!now && performance.now() - askedAt < GAP_MS)) return;
  const mine = buildOf([...document.scripts].map((script) => script.src).join(" "));
  if (!mine) return; // Dev server: no built files
  askedAt = performance.now();
  try {
    const reply = await fetch("/", { cache: "no-store" });
    const live = reply.ok ? buildOf(await reply.text()) : null;
    if (live && live !== mine) show();
  } catch {
    // Offline: the net banner already says so
  }
}

/** The server says that a new version is being installed. */
export function updateComing(payload: unknown): void {
  const { version, ms } = (payload ?? {}) as { version?: unknown; ms?: unknown };
  if (shown || soon || typeof version !== "string" || !/^[\d.]{5,12}$/.test(version) || !newer(version, VERSION)) return;
  put(`<span><b>Gleich kommt ein Update: Version ${version}.</b> Eure Stadt wird gespeichert. Wartet bitte 2 bis 3 Minuten und ladet die Seite dann neu.</span><i class="ub-wait" aria-hidden="true"></i>`, "ub-soon");
  const until = performance.now() + (typeof ms === "number" && ms > 0 ? Math.min(ms, 900_000) : 360_000);
  soon = window.setInterval(() => {
    if (performance.now() < until) return void checkForUpdate(true);
    // Nothing came after all
    window.clearInterval(soon);
    soon = 0;
    if (!shown) banner?.remove();
  }, 8000);
}

function put(html: string, kind = ""): HTMLElement {
  banner?.remove();
  const el = (banner = document.createElement("div"));
  el.id = "update-banner";
  el.className = `cl-note ${kind}`;
  el.setAttribute("role", "status");
  el.innerHTML = `${html}<button type="button" class="ub-later" aria-label="Schließen">×</button>`;
  el.querySelector(".ub-later")!.addEventListener("click", () => el.remove());
  document.body.appendChild(el);
  return el;
}

function show(): void {
  shown = true;
  window.clearInterval(soon);
  const el = put('<span><b>Neue Version ist da.</b> Deine Stadt bleibt gespeichert.</span><button type="button" class="ub-load">Neu laden</button>');
  el.querySelector(".ub-load")!.addEventListener("click", () => location.reload());
}
