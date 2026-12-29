/** The card of one line of the monorail and the list of all lines. */
import "./train.css";
import { TRAIN_COLORS, TRAIN_MAX_LINES, TRAIN_MODELS, type LineBooks, type TrainTrack } from "../../../shared/src/index.ts";

export interface TrainCardHooks {
  tracks: () => readonly TrainTrack[];
  books: (track: TrainTrack) => LineBooks;
  /** Somebody else drives it by hand. */
  taken: (id: number) => boolean;
  ride: (id: number, stop: number, drive: boolean) => void;
  edit: (id: number | null) => void;
  drop: (id: number) => void;
  fly: (id: number) => void;
}

const escape = (text: string): string => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const dot = (color: number): string => `<i class="tc-dot" style="background:#${TRAIN_COLORS[color]!.toString(16).padStart(6, "0")}"></i>`;

export class TrainCard {
  private readonly root = document.createElement("div");
  private id: number | null = null;
  private stop = -1;
  private sure = false;
  private from: Element | null = null;

  constructor(private readonly hooks: TrainCardHooks) {
    this.root.className = "tc-back";
    this.root.hidden = true;
    this.root.innerHTML = `<section class="rc" role="dialog" aria-modal="true" aria-labelledby="tc-title" tabindex="-1"><header><button type="button" class="rc-back" data-act="back" aria-label="Alle Linien">‹</button><h2 id="tc-title"></h2><button type="button" class="rc-x" data-act="close" aria-label="Schließen">×</button></header><div class="rc-body"></div></section>`;
    document.body.append(this.root);
    this.root.addEventListener("click", (event) => (event.target === this.root ? this.close() : this.click((event.target as HTMLElement).closest("button"))));
    this.root.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Escape") this.close();
    });
  }

  get open(): boolean { return !this.root.hidden; }

  show(id: number | null, stop = -1): void {
    if (document.pointerLockElement) document.exitPointerLock();
    this.from = document.activeElement;
    this.id = id;
    this.stop = stop;
    this.sure = false;
    this.root.hidden = false;
    this.paint();
    this.root.querySelector<HTMLElement>(".rc")!.focus({ preventScroll: true });
  }

  close(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    (this.from as HTMLElement | null)?.focus?.({ preventScroll: true });
  }

  private paint(): void {
    const tracks = this.hooks.tracks();
    const track = tracks.find((entry) => entry.line.id === this.id);
    const title = this.root.querySelector("h2")!;
    const body = this.root.querySelector(".rc-body")!;
    this.root.querySelector<HTMLElement>(".rc-back")!.hidden = !track;
    if (!track) {
      title.textContent = "Einschienenbahn";
      body.innerHTML = `${tracks.length ? `<div class="rc-rows">${tracks.map((entry) => `<button type="button" class="rc-row" data-act="line" data-id="${entry.line.id}"><b>${dot(entry.line.color)}${escape(entry.line.name)}</b><small>${entry.stops.length} Halte</small><span>${TRAIN_MODELS[entry.line.model]!.name}, ${Math.round(entry.path.length)} m</span></button>`).join("")}</div>` : "<p>Noch fährt hier keine Bahn. Eine Linie läuft auf Stelzen über Häuser, Straßen und Wasser. Ab zwei Haltestellen kommt der Zug.</p>"}
        ${tracks.length < TRAIN_MAX_LINES ? '<button type="button" class="rc-main" data-act="new">Neue Linie bauen</button>' : ""}`;
      return;
    }
    const { line } = track;
    const books = this.hooks.books(track);
    const plus = books.income - books.upkeep;
    const taken = this.hooks.taken(line.id);
    title.textContent = line.name;
    body.innerHTML = `
      <p>${dot(line.color)}${TRAIN_MODELS[line.model]!.name}, ${track.stops.length} Haltestellen, ${track.trains} ${track.trains === 1 ? "Zug" : "Züge"}. ${books.riders} Leute fahren mit, das bringt der Stadt ${plus < 0 ? "−" : ""}${Math.abs(plus).toLocaleString("de-DE")} €.</p>
      <button type="button" class="rc-main" data-act="ride">Mitfahren</button>
      ${taken ? "<p>Ein Freund sitzt am Steuer.</p>" : '<button type="button" class="rc-second" data-act="drive">Selbst fahren</button><p>Wer genau an der Markierung hält, bekommt Taler.</p>'}
      <div class="rc-foot"><button type="button" class="tc-small" data-act="fly">Zeigen</button><button type="button" class="tc-small" data-act="edit">Ändern</button><button type="button" class="tc-small tc-bad" data-act="drop">${this.sure ? "Wirklich abreißen?" : "Abreißen"}</button></div>`;
  }

  private click(button: HTMLButtonElement | null): void {
    const act = button?.dataset.act;
    if (!act) return;
    const { hooks, id, stop } = this;
    if (act === "close") return this.close();
    if (act === "back") return this.show(null);
    if (act === "line") return this.show(Number(button!.dataset.id));
    if (act === "drop" && !this.sure) {
      this.sure = true;
      return this.paint();
    }
    this.close();
    if (act === "new") hooks.edit(null);
    else if (id === null) return;
    else if (act === "ride" || act === "drive") hooks.ride(id, stop, act === "drive");
    else if (act === "edit") hooks.edit(id);
    else if (act === "drop") hooks.drop(id);
    else if (act === "fly") hooks.fly(id);
  }
}
