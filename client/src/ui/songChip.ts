/** Says for a moment which song is on, with "next" and "off". */
import "./songChip.css";

let el: HTMLElement | null = null;
let timer = 0;

export function hideSong(): void {
  window.clearTimeout(timer);
  el?.remove();
  el = null;
}

export function showSong(name: string, on: { next(): void; off(): void }): void {
  hideSong();
  el = document.createElement("div");
  el.id = "song-chip";
  el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"/></svg><b></b><button type="button" data-a="next" title="Nächstes Lied" aria-label="Nächstes Lied"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l10 7-10 7ZM19 5v14"/></svg></button><button type="button" data-a="off" title="Lieder aus" aria-label="Lieder aus"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
  el.querySelector("b")!.textContent = name;
  el.addEventListener("click", (event) => {
    const act = (event.target as HTMLElement).closest("button")?.dataset.a;
    if (act === "next") on.next();
    if (act === "off") on.off();
    (document.activeElement as HTMLElement | null)?.blur();
  });
  document.body.append(el);
  timer = window.setTimeout(hideSong, 6000);
}
