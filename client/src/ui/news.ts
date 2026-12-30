/** "Neu im Update": after logging in, once for every version, a few pictures from the game with one line each. */
import "./news.css";
import { VERSION } from "../version.ts";
import { INTRO, missed, unseen, type News } from "./newsList.ts";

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

const picture = (one: Pick<News, "shot">): string => `/news/${one.shot}.webp`;

/** The full patch notes. */
export const allNews = (): void => document.querySelector<HTMLButtonElement>("#open-notes")?.click();

/** Nothing in the card is new to somebody who has just arrived. */
export function skipNews(): void {
  try {
    localStorage.setItem(KEY, VERSION);
  } catch {
    // Private mode
  }
}

const INTRO_KEY = "cityline-intro";

/** Nobody has ever played on this device: three pictures of the best there is, then on to the first profile (`start`). */
export function showIntro(start: () => void): void {
  try {
    if (localStorage.getItem(INTRO_KEY)) return;
    localStorage.setItem(INTRO_KEY, "1");
  } catch {
    // Private mode: shown every time
  }
  card(INTRO, { label: "Willkommen bei Cityline", badge: "Willkommen", next: "Los geht’s", side: (last) => [last ? "Profil wählen" : "Überspringen", "skip"], finish: start });
}

/** True when there was something to show. `more` opens the full patch notes. */
export function showNews(more: () => void, again?: News[]): boolean {
  const seen = seenVersion();
  const list = again ?? unseen(seen);
  // Away for a few updates: say how much there is, and what does not fit is in the notes
  const all = again ? 0 : missed(seen);
  skipNews();
  if (list.length === 0 || document.getElementById("news")) return false;
  card(list, {
    label: "Neu im Update",
    badge: all > 3 ? `${all} Neuheiten` : "Neu",
    next: "Los geht’s",
    // On the way past everything at once, at the end on to the full notes
    side: (last) => (!last ? ["Alle überspringen", "skip"] : [all > list.length ? `${all - list.length} weitere` : "Alle Änderungen", "all"]),
    more,
  });
  return true;
}

interface Deck {
  label: string;
  badge: string;
  /** The main button on the last picture. */
  next: string;
  /** Text and action of the quiet button. */
  side: (last: boolean) => readonly [string, "skip" | "all"];
  more?: () => void;
  /** After the main button on the last picture. */
  finish?: () => void;
}

function card(list: readonly Pick<News, "shot" | "title" | "text">[], deck: Deck): void {
  const root = document.createElement("div");
  root.id = "news";
  root.innerHTML = `<section role="dialog" aria-modal="true" aria-label="${deck.label}" tabindex="-1"><div class="nw-stage">${list.map((one, i) => `<img src="${picture(one)}" alt="" data-i="${i}"${i > 1 ? ' loading="lazy"' : ""}>`).join("")}<b class="nw-badge">${deck.badge}</b><button type="button" class="nw-x" data-act="close" aria-label="Schließen">×</button></div><div class="nw-text" aria-live="polite"><h2></h2><p></p></div><div class="nw-foot"><span class="nw-dots">${list.length > 1 ? list.map((_, i) => `<button type="button" data-i="${i}" aria-label="Neuigkeit ${i + 1}"></button>`).join("") : ""}</span><button type="button" class="nw-all"></button><button type="button" class="nw-next" data-act="next"></button></div></section>`;
  document.body.append(root);
  const [title, text] = [root.querySelector("h2")!, root.querySelector("p")!];
  const next = root.querySelector<HTMLButtonElement>(".nw-next")!;
  const side = root.querySelector<HTMLButtonElement>(".nw-all")!;
  let at = 0;
  const go = (to: number): void => {
    at = Math.max(0, Math.min(list.length - 1, to));
    title.textContent = list[at]!.title;
    text.textContent = list[at]!.text;
    next.textContent = at < list.length - 1 ? "Weiter" : deck.next;
    const [say, act] = deck.side(at === list.length - 1);
    side.textContent = say;
    side.dataset.act = act;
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
      if (button.dataset.act === "all") deck.more?.();
      else if (button.dataset.act === "next") deck.finish?.();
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
}
