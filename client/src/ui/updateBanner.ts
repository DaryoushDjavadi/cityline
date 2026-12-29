/**
 * After a release, tabs that stay open keep playing the old build next to people on the new one.
 * Asks (on joining a room, on coming back to the tab and every three minutes while playing) which build the
 * server hands out now, and offers to reload when it is another one.
 */
const GAP_MS = 120_000;
const BUILD = /assets\/index-[\w-]+\.js/;

let askedAt = -GAP_MS;
let shown = false;

/** Also while somebody just plays on: looks again every three minutes, as long as the tab is seen. */
export function watchForUpdate(): void {
  window.setInterval(() => {
    if (!document.hidden) void checkForUpdate();
  }, 180_000);
}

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
  el.innerHTML = '<span><b>Neue Version ist da.</b> Deine Stadt bleibt gespeichert.</span><button type="button">Neu laden</button><button type="button" class="ub-later" aria-label="Später">×</button>';
  const [reload, later] = el.querySelectorAll("button");
  reload!.addEventListener("click", () => location.reload());
  later!.addEventListener("click", () => el.remove());
  document.body.appendChild(el);
}
