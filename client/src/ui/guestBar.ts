/** Small bar for a visit on another island: ask to build along, sail home. On the other side: allow it. */
import "./guestBar.css";

export interface GuestBarAct { label: string; act: () => void; main?: boolean }

let bar: HTMLElement | null = null;
let shown = "";

export function showGuestBar(text: string, acts: GuestBarAct[] = []): void {
  const key = text + acts.map((a) => a.label).join("|");
  if (key === shown) return;
  shown = key;
  bar?.remove();
  bar = null;
  if (!key) return;
  bar = document.createElement("div");
  bar.id = "guest-bar";
  bar.setAttribute("role", "status");
  if (text) bar.append(Object.assign(document.createElement("p"), { textContent: text }));
  for (const { label, act, main } of acts) {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: label, className: main ? "main" : "" });
    button.addEventListener("click", act);
    bar.append(button);
  }
  document.body.append(bar);
}
