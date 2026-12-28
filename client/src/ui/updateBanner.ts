/**
 * After a release, tabs that stay open keep playing the old build next to people on the new one.
 * Asks (on joining a room and on coming back to the tab, at most every two minutes) which build the
 * server hands out now, and offers to reload when it is another one.
 */
const GAP_MS = 120_000;
const BUILD = /assets\/index-[\w-]+\.js/;

let askedAt = -GAP_MS;
let shown = false;

export function buildOf(html: string): string | null {
  return BUILD.exec(html)?.[0] ?? null;
}

export async function checkForUpdate(): Promise<void> {
  if (shown || performance.now() - askedAt < GAP_MS) return;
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

function show(): void {
  shown = true;
  const el = document.createElement("div");
  el.id = "update-banner";
  el.className = "cl-note";
  el.setAttribute("role", "status");
  el.innerHTML = '<span>Neue Version da. Deine Stadt bleibt gespeichert.</span><button type="button">Neu laden</button><button type="button" class="ub-later" aria-label="Später">×</button>';
  const [reload, later] = el.querySelectorAll("button");
  reload!.addEventListener("click", () => location.reload());
  later!.addEventListener("click", () => el.remove());
  document.body.appendChild(el);
}
