/** Says for a moment which song is on: a small tag at the edge. Touching it brings "next" and "off". */
import "./songChip.css";

let el: HTMLElement | null = null;
let timer = 0;

export function hideSong(): void {
  window.clearTimeout(timer);
  el?.remove();
  el = null;
}
function leaveIn(ms: number): void {
  window.clearTimeout(timer);
  timer = window.setTimeout(hideSong, ms);
}

export function showSong(name: string, on: { next(): void; off(): void }): void {
  // Somebody is skipping through the songs: the buttons stay where they are
  const open = el?.classList.contains("open") ?? false;
  hideSong();
  el = document.createElement("div");
  el.id = "song-chip";
  el.innerHTML = '<button type="button" data-a="open" aria-expanded="false" title="Lied wechseln oder ausschalten"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"/></svg><b></b></button><button type="button" data-a="next" title="Nächstes Lied" aria-label="Nächstes Lied"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l10 7-10 7ZM19 5v14"/></svg></button><button type="button" data-a="off" title="Lieder aus" aria-label="Lieder aus"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
  el.querySelector("b")!.textContent = name;
  const unfold = (): void => {
    el?.classList.add("open");
    el?.querySelector("[data-a=open]")!.setAttribute("aria-expanded", "true");
    leaveIn(6000);
  };
  el.addEventListener("click", (event) => {
    const act = (event.target as HTMLElement).closest("button")?.dataset.a;
    if (act === "open") unfold();
    if (act === "next") on.next();
    if (act === "off") on.off();
    (document.activeElement as HTMLElement | null)?.blur();
  });
  document.body.append(el);
  if (open) unfold();
  else leaveIn(4000);
}
