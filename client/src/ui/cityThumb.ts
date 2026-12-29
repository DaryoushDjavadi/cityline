/** The photo on a city card. Loaded once, shown only when it is ready, and never swapped for something else in between. */
import { apiUrl } from "../game/serverUrl.ts";
import { islandPicture } from "./islandPicture.ts";

interface Shown { url: string; image: HTMLImageElement }
/** Finished photo per city: a rebuilt list shows it in the same moment. */
const ready = new Map<string, Shown>();
const loading = new Map<string, string>();

const address = (thumb: string): string => (thumb.startsWith("/api/") ? apiUrl(thumb) : thumb);

function island(code: string, population: number): HTMLElement {
  const picture = document.createElement("div");
  picture.className = "city-thumb placeholder";
  picture.setAttribute("aria-hidden", "true");
  picture.innerHTML = islandPicture(code, population);
  return picture;
}

export function cityThumb(entry: { code: string; population: number; thumb?: string }): HTMLElement {
  const { code, population, thumb } = entry;
  if (!thumb) return island(code, population);
  const url = address(thumb);
  const box = document.createElement("div");
  box.className = "city-thumb photo";
  box.dataset.thumbOf = code;
  const known = ready.get(code);
  if (known) box.append(known.image);
  if (known?.url !== url) load(code, url, population);
  return box;
}

function load(code: string, url: string, population: number): void {
  if (loading.get(code) === url) return;
  loading.set(code, url);
  const image = new Image();
  image.alt = "";
  image.src = url;
  // The list may have been rebuilt meanwhile: look for the card that is there now
  const boxes = (): NodeListOf<HTMLElement> => document.querySelectorAll<HTMLElement>(`.city-thumb.photo[data-thumb-of="${CSS.escape(code)}"]`);
  image.decode().then(() => {
    if (loading.get(code) !== url) return;
    loading.delete(code);
    const first = !ready.has(code);
    ready.set(code, { url, image });
    for (const box of boxes()) {
      if (first) image.classList.add("fresh");
      box.replaceChildren(image);
    }
  }, () => {
    if (loading.get(code) !== url) return;
    loading.delete(code);
    if (!ready.has(code)) for (const box of boxes()) box.replaceWith(island(code, population));
  });
}

const LAST = "cityline.lobby";

export interface LobbyRow { code: string; name?: string; players: number; population: number; funds: number; level?: number | null; savedAt?: string; thumb?: string }

/** The list of the last visit: the menu is full at once, before the server has answered. */
export function lastLobby(): LobbyRow[] {
  try {
    const rows = JSON.parse(localStorage.getItem(LAST) ?? "[]") as LobbyRow[];
    return Array.isArray(rows) ? rows.filter((row) => typeof row?.code === "string").map((row) => ({ ...row, players: 0, population: Number(row.population) || 0, funds: Number(row.funds) || 0 })) : [];
  } catch {
    return [];
  }
}

export function keepLobby(rows: readonly LobbyRow[]): void {
  try {
    localStorage.setItem(LAST, JSON.stringify(rows.slice(0, 40).map(({ code, name, population, funds, level, savedAt, thumb }) => ({ code, name, population, funds, level, savedAt, ...(thumb && thumb.length < 200 ? { thumb } : {}) }))));
  } catch {
    /* storage full or blocked */
  }
}
