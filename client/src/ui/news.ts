/** "Neu im Update": after logging in, once for every version, a few pictures from the game with one line each. */
import "./news.css";
import { VERSION } from "../version.ts";
import { missed, unseen, type News } from "./newsList.ts";

const KEY = "cityline-news";

function seenVersion(): string | null {
  try {
    const seen = localStorage.getItem(KEY);
    return seen && /^\d+\.\d+\.\d+$/.test(seen) ? seen : null;
  } catch {
    // Nothing can be remembered here: do not show it at every start
    return VERSION;
  }
}

const picture = (one: News): string => `/news/${one.shot}.webp`;

/** The full patch notes. */
export const allNews = (): void => document.querySelector<HTMLButtonElement>("#open-notes")?.click();

/** True when there was something to show. `more` opens the full patch notes. */
export function showNews(more: () => void, again?: News[]): boolean {
  const seen = seenVersion();
  const list = again ?? unseen(seen);
  // Away for a few updates: say how much there is, and what does not fit is in the notes
  const all = again ? 0 : missed(seen);
  try {
    localStorage.setItem(KEY, VERSION);
  } catch {
    // Private mode
  }
  if (list.length === 0 || document.getElementById("news")) return false;
  const root = document.createElement("div");
  root.id = "news";
  root.innerHTML = `<section role="dialog" aria-modal="true" aria-label="Neu im Update" tabindex="-1"><div class="nw-stage">${list.map((one, i) => `<img src="${picture(one)}" alt="" data-i="${i}"${i > 1 ? ' loading="lazy"' : ""}>`).join("")}<b class="nw-badge">${all > 3 ? `${all} Neuheiten` : "Neu"}</b><button type="button" class="nw-x" data-act="close" aria-label="Schließen">×</button></div><div class="nw-text" aria-live="polite"><h2></h2><p></p></div><div class="nw-foot"><span class="nw-dots">${list.length > 1 ? list.map((_, i) => `<button type="button" data-i="${i}" aria-label="Neuigkeit ${i + 1}"></button>`).join("") : ""}</span><button type="button" class="nw-all"></button><button type="button" class="nw-next" data-act="next"></button></div></section>`;
  document.body.append(root);
  const [title, text] = [root.querySelector("h2")!, root.querySelector("p")!];
  const next = root.querySelector<HTMLButtonElement>(".nw-next")!;
  const side = root.querySelector<HTMLButtonElement>(".nw-all")!;
  let at = 0;
  const go = (to: number): void => {
    at = Math.max(0, Math.min(list.length - 1, to));
    title.textContent = list[at]!.title;
    text.textContent = list[at]!.text;
    next.textContent = at < list.length - 1 ? "Weiter" : "Los geht’s";
    // On the way past everything at once, at the end on to the full notes
    const last = at === list.length - 1;
    side.dataset.act = last ? "all" : "skip";
    side.textContent = !last ? "Alle überspringen" : all > list.length ? `${all - list.length} weitere` : "Alle Änderungen";
    for (const part of root.querySelectorAll<HTMLElement>("[data-i]")) part.classList.toggle("on", Number(part.dataset.i) === at);
  };
  const close = (): void => {
    window.removeEventListener("keydown", key, true);
    root.classList.add("out");
    window.setTimeout(() => root.remove(), 220);
  };
  const key = (event: KeyboardEvent): void => {
    event.stopPropagation();
    if (event.key === "Escape") close();
    else if (event.key === "ArrowRight") go(at + 1);
    else if (event.key === "ArrowLeft") go(at - 1);
  };
  window.addEventListener("keydown", key, true);
  root.addEventListener("click", (event) => {
    if (event.target === root) return close();
    const button = (event.target as HTMLElement).closest("button");
    if (!button) return;
    if (button.dataset.i) go(Number(button.dataset.i));
    else if (button.dataset.act === "next" && at < list.length - 1) go(at + 1);
    else {
      close();
      if (button.dataset.act === "all") more();
    }
  });
  // Swiping
  let from: number | null = null;
  const stage = root.querySelector<HTMLElement>(".nw-stage")!;
  stage.addEventListener("pointerdown", (event) => (from = event.clientX));
  stage.addEventListener("pointerup", (event) => {
    if (from !== null && Math.abs(event.clientX - from) > 40) go(at + (event.clientX < from ? 1 : -1));
    from = null;
  });
  go(0);
  root.querySelector<HTMLElement>("section")!.focus({ preventScroll: true });
  return true;
}
