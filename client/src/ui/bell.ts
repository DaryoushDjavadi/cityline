/** The bell: what happened, kept in one list instead of one card after the other over the picture. */
import "./bell.css";
import { agoText } from "./lastPlayed.ts";
import { escapeText, Sheet } from "./sheet.ts";

const ICONS = {
  warn: '<path d="M12 4 2.500 20h19L12 4Z"/><path d="M12 10v4.500M12 17.200v.1"/>',
  good: '<path d="M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4c0 3 1.300 4.500 3.300 4.800M17 6h3c0 3-1.300 4.500-3.300 4.800M12 14v3.500M8 20h8"/>',
  city: '<path d="M4 20V10l5-3v13M9 20V4h7v16M16 20v-9h4v9M2.500 20h19M12 8h1M12 12h1M12 16h1"/>',
  friend: '<circle cx="12" cy="8" r="3.600"/><path d="M4.500 20c.6-4.300 3.500-6.400 7.500-6.400s6.900 2.100 7.500 6.400"/>',
  gift: '<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C9 7 7 5.800 7.500 4.200S11 3.500 12 7c1-3.500 4-4.300 4.500-2.800S15 7 12 7Z"/>',
} as const;

export interface BellNote {
  icon: keyof typeof ICONS;
  title: string;
  text?: string;
  /** The same thing again replaces its older line. */
  key?: string;
  /** Where tapping the line leads. */
  open?: () => void;
}
interface Kept extends BellNote { at: number; isNew: boolean }

const MOST = 40;
const svg = (body: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const RING = '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15l1.500-2Z"/><path d="M10 21h4M12 5V3"/>';

export class Bell extends Sheet {
  private notes: Kept[] = [];
  private readonly button = document.createElement("button");
  private readonly row = document.createElement("button");

  constructor() {
    super("Hinweise");
    this.root.classList.add("bell");
    this.button.id = "bell";
    this.button.type = "button";
    this.button.hidden = true;
    this.button.innerHTML = `${svg(RING)}<b></b>`;
    this.button.addEventListener("click", () => this.show());
    document.querySelector(".top-right")?.prepend(this.button);
    this.row.className = "hud-btn";
    this.row.type = "button";
    this.row.id = "open-bell";
    this.row.innerHTML = `<svg class="hud-icon" viewBox="0 0 24 24" aria-hidden="true">${RING}</svg><span class="hud-text">Hinweise</span>`;
    this.row.addEventListener("click", () => this.show());
    document.querySelector("#open-chat")?.before(this.row);
  }

  add(note: BellNote): void {
    if (note.key) this.notes = this.notes.filter((old) => old.key !== note.key);
    this.notes.unshift({ ...note, at: Date.now(), isNew: !this.open });
    if (this.notes.length > MOST) this.notes.length = MOST;
    if (this.open) this.paint();
    this.mark(true);
  }

  /** Over and done: a supply that is fine again, a gift that was opened. */
  drop(key: string): void {
    const left = this.notes.filter((note) => note.key !== key);
    if (left.length === this.notes.length) return;
    this.notes = left;
    if (this.open) this.paint();
    this.mark(false);
  }

  reset(): void {
    this.notes = [];
    this.close();
    this.mark(false);
  }

  show(): void {
    this.paint();
    this.reveal();
    for (const note of this.notes) note.isNew = false;
    this.mark(false);
  }

  protected act(name: string, button: HTMLButtonElement): void {
    if (name === "clear") {
      this.reset();
      return;
    }
    if (name !== "go") return;
    const note = this.notes[Number(button.dataset.i)];
    this.close();
    note?.open?.();
  }

  private paint(): void {
    const line = (note: Kept, i: number): string => {
      const inner = `<i data-icon="${note.icon}">${svg(ICONS[note.icon])}</i><span><b>${escapeText(note.title)}</b>${note.text ? `<span>${escapeText(note.text)}</span>` : ""}</span><time>${agoText(note.at)}</time>`;
      return note.open ? `<button type="button" class="bl-row${note.isNew ? " new" : ""}" data-act="go" data-i="${i}">${inner}</button>` : `<div class="bl-row${note.isNew ? " new" : ""}">${inner}</div>`;
    };
    this.fill("Hinweise", false, this.notes.length === 0
      ? "<p>Alles ruhig. Hier sammelt sich, was in deiner Stadt passiert.</p>"
      : `<div class="bl-list">${this.notes.map(line).join("")}</div><button type="button" class="rc-second" data-act="clear">Liste leeren</button>`);
  }

  private mark(ring: boolean): void {
    const fresh = this.notes.reduce((sum, note) => sum + (note.isNew ? 1 : 0), 0);
    this.button.hidden = fresh === 0;
    this.button.querySelector("b")!.textContent = String(Math.min(99, fresh));
    this.button.setAttribute("aria-label", fresh === 1 ? "1 neuer Hinweis" : `${fresh} neue Hinweise`);
    if (!ring || fresh === 0) return;
    this.button.classList.remove("ring");
    void this.button.offsetWidth;
    this.button.classList.add("ring");
  }
}
