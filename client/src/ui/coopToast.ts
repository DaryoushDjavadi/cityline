import { playSfx } from "../audio/sfx.ts";

/** What teammates do and write, shown in every view (city, on foot, sports, park): who came, who left, chat and markers. */
const LEAVE_AFTER_MS = 9000;
const SHOW_MS = 7000;

/** Everything also goes into the bell's list. */
export const coopLog: { add: ((name: string, text: string, onTap?: () => void) => void) | null } = { add: null };

let card: HTMLButtonElement | null = null;
let hideTimer = 0;
let known: Map<string, string> | null = null;
const leaving = new Map<string, number>();

function show(name: string, text: string, onTap?: () => void): void {
  coopLog.add?.(name, text, onTap);
  if (!card) {
    card = document.createElement("button");
    card.type = "button";
    card.id = "coop-toast";
    card.append(document.createElement("b"), document.createElement("span"));
    document.body.append(card);
  }
  card.children[0]!.textContent = name;
  card.children[1]!.textContent = text;
  card.onclick = () => {
    card!.hidden = true;
    onTap?.();
  };
  card.hidden = false;
  window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => { if (card) card.hidden = true; }, SHOW_MS);
}

export function coopSays(name: string, text: string, onTap?: () => void): void {
  playSfx("event");
  show(name, text, onTap);
}

/** Everybody else in the room right now. The first list after joining is a greeting, later ones are arrivals and goodbyes. */
export function coopPresence(others: readonly { id: string; name: string }[]): void {
  const now = new Map(others.map((player) => [player.id, player.name]));
  if (known === null) {
    known = now;
    if (now.size > 0) show([...now.values()].join(", "), now.size > 1 ? "spielen hier mit dir" : "spielt hier mit dir");
    return;
  }
  for (const [id, name] of now) {
    const timer = leaving.get(name);
    if (timer !== undefined) {
      // Only a short gap in the connection: no goodbye and no second hello
      window.clearTimeout(timer);
      leaving.delete(name);
    } else if (!known.has(id)) coopSays(name, "ist da");
  }
  for (const [id, name] of known) {
    if (now.has(id) || leaving.has(name)) continue;
    leaving.set(name, window.setTimeout(() => {
      leaving.delete(name);
      show(name, "ist gegangen");
    }, LEAVE_AFTER_MS));
  }
  known = now;
}

/** Left the room: no more goodbyes, and the next room starts with a greeting. */
export function coopReset(): void {
  known = null;
  for (const timer of leaving.values()) window.clearTimeout(timer);
  leaving.clear();
  if (card) card.hidden = true;
}
