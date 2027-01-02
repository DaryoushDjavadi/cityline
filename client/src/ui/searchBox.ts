/** The magnifier: a slim search bar with suggestions, on touch screens with its own small keyboard so the map stays in view. */
import { BASE_URL } from "../base.ts";
import { DOES, HIT_KINDS, browse, completion, search, type HitKind, type SearchHit } from "../game/searchIndex.ts";
import "./searchBox.css";

export interface SearchHooks {
  /** Everything that can be found right now; asked once per opening. */
  collect(): SearchHit[];
  /** The people are many: only asked for when something was typed. */
  people(): SearchHit[];
  pick(hit: SearchHit): void;
  sound(): void;
  touch(): boolean;
}

const LAST = "cityline.search.last";
const LAST_MAX = 12;
const ROWS = ["qwertzuiopü", "asdfghjklöä", "yxcvbnmß"];
const IDEAS = ["Rathaus", "Surfen", "Angeln", "Handel", "Haustiere", "Strom"];
const DOES_SIGN: Record<HitKind, string> = {
  place: "M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21ZM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z",
  person: "M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21ZM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z",
  build: "M12 5v14M5 12h14",
  action: "M8 5.500v13l11-6.500Z",
  help: "M9 9a3 3 0 1 1 4.500 2.600c-1 .6-1.500 1.200-1.500 2.400M12 18v.1",
};
const LETTER: Record<HitKind, string> = { place: "", build: "+", person: "", action: "›", help: "?" };

const esc = (text: string): string => text.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);

function readLast(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(LAST) ?? "[]");
    return Array.isArray(list) ? list.filter((v): v is string => typeof v === "string").slice(0, LAST_MAX) : [];
  } catch {
    return [];
  }
}

function keepLast(words: readonly string[]): void {
  try {
    localStorage.setItem(LAST, JSON.stringify(words.slice(0, LAST_MAX)));
  } catch { /* storage off */ }
}

export class SearchBox {
  private readonly el = document.createElement("div");
  private readonly input: HTMLInputElement;
  private readonly ghost: HTMLElement;
  private readonly list: HTMLElement;
  private readonly chips: HTMLElement;
  private readonly keys: HTMLElement;
  private all: SearchHit[] = [];
  private withPeople = false;
  private hits: SearchHit[] = [];
  private only: HitKind | null = null;
  private at = 0;
  private folded = "";
  /** The list of the last searches is folded out. */
  private lastOpen = false;
  private repeat = 0;

  constructor(private readonly hooks: SearchHooks) {
    this.el.id = "search-box";
    this.el.hidden = true;
    this.el.setAttribute("role", "dialog");
    this.el.setAttribute("aria-label", "Suche");
    this.el.innerHTML = `
      <div class="sb-field">
        <img src="${BASE_URL}karten/rad_search.webp" alt="" width="34" height="34" draggable="false">
        <label class="sb-type"><span class="sb-ghost" aria-hidden="true"></span><input type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" maxlength="40" placeholder="Was suchst du?" aria-label="Was suchst du?"></label>
        <button type="button" class="sb-x" aria-label="Schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
      </div>
      <div class="sb-chips"></div>
      <div class="sb-list" role="listbox"></div>
      <div class="sb-keys" aria-hidden="true">${ROWS.map((row, i) => `<div>${[...row].map((k) => `<button type="button" tabindex="-1" data-k="${k}">${k}</button>`).join("")}${i === 2 ? '<button type="button" tabindex="-1" data-k="back" class="wide"><svg viewBox="0 0 24 24"><path d="M9 6h12v12H9l-6-6Z"/><path d="m12.500 9.500 5 5M17.500 9.500l-5 5"/></svg></button>' : ""}</div>`).join("")}<div><button type="button" tabindex="-1" data-k="done" class="sb-done"></button><button type="button" tabindex="-1" data-k=" " class="sb-space">Leerzeichen</button></div></div>`;
    document.body.append(this.el);
    this.input = this.el.querySelector("input")!;
    this.ghost = this.el.querySelector(".sb-ghost")!;
    this.list = this.el.querySelector(".sb-list")!;
    this.chips = this.el.querySelector(".sb-chips")!;
    this.keys = this.el.querySelector(".sb-keys")!;
    this.input.addEventListener("input", () => this.typed());
    this.input.addEventListener("keydown", (event) => this.key(event));
    this.el.querySelector(".sb-x")!.addEventListener("click", () => (this.input.value || this.only ? this.put("") : this.hide()));
    this.chips.addEventListener("click", (event) => {
      const chip = (event.target as HTMLElement).closest<HTMLElement>("button");
      if (!chip) return;
      this.hooks.sound();
      if (chip.dataset.word !== undefined) return this.put(chip.dataset.word);
      this.only = (chip.dataset.kind || null) as HitKind | null;
      this.at = 0;
      this.paint();
    });
    this.list.addEventListener("click", (event) => {
      const last = (event.target as HTMLElement).closest<HTMLElement>("[data-last]");
      if (last) {
        this.hooks.sound();
        const act = last.dataset.last!;
        const word = last.dataset.word ?? "";
        if (act === "use") return this.put(word);
        if (act === "fold") this.lastOpen = !this.lastOpen;
        else keepLast(act === "drop" ? readLast().filter((one) => one !== word) : []);
        return this.paint();
      }
      if ((event.target as HTMLElement).closest("[data-browse]")) {
        this.put("");
        this.only = "help";
        return this.paint();
      }
      const row = (event.target as HTMLElement).closest<HTMLElement>("[data-at]");
      if (row) this.take(Number(row.dataset.at));
    });
    this.keys.addEventListener("pointerdown", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>("button");
      event.preventDefault();
      if (!button) return;
      const key = button.dataset.k!;
      button.classList.add("down");
      const up = (): void => {
        button.classList.remove("down");
        window.clearInterval(this.repeat);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
      };
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
      if (key === "done") return this.take(this.at);
      this.press(key);
      if (key === "back") {
        window.clearInterval(this.repeat);
        const start = performance.now();
        this.repeat = window.setInterval(() => { if (performance.now() - start > 380) this.press(key); }, 70);
      }
    });
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  show(): void {
    if (this.open) return;
    this.all = this.hooks.collect();
    this.withPeople = false;
    this.only = null;
    this.lastOpen = false;
    const touch = this.hooks.touch();
    // The own keyboard stands in for the one of the phone, that covers half the picture
    this.input.inputMode = touch ? "none" : "text";
    this.input.readOnly = touch;
    this.keys.hidden = !touch;
    this.el.hidden = false;
    document.body.dataset.search = "on";
    this.put("");
    if (!touch) this.input.focus();
  }

  hide(): void {
    if (!this.open) return;
    window.clearInterval(this.repeat);
    this.el.hidden = true;
    delete document.body.dataset.search;
    this.input.blur();
    this.all = [];
    this.hits = [];
  }

  private press(key: string): void {
    const value = this.input.value;
    this.put(key === "back" ? value.slice(0, -1) : value.length < 40 ? value + (value === "" ? key.toUpperCase() : key) : value);
  }

  private put(value: string): void {
    if (value === "") this.only = null;
    this.input.value = value;
    this.typed();
  }

  private typed(): void {
    const query = this.input.value;
    if (!this.withPeople && query.trim().length > 1) {
      this.withPeople = true;
      this.all.push(...this.hooks.people());
    }
    this.at = 0;
    this.folded = "";
    this.paint();
  }

  private key(event: KeyboardEvent): void {
    event.stopPropagation();
    if (event.key === "Escape") {
      this.hide();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const n = this.hits.length;
      if (n > 0) this.at = (this.at + (event.key === "ArrowDown" ? 1 : n - 1)) % n;
      this.mark(true);
    } else if (event.key === "Enter") {
      this.take(this.at);
    } else if ((event.key === "Tab" || event.key === "ArrowRight") && this.ghost.dataset.rest && this.input.selectionStart === this.input.value.length) {
      this.put(this.input.value + this.ghost.dataset.rest);
    } else return;
    event.preventDefault();
  }

  private paint(): void {
    const query = this.input.value;
    const empty = query.trim() === "";
    const found = search(this.all, query, this.only);
    if (empty && this.only) found.hits = browse(this.all, this.only);
    if (!empty && this.only && found.count[this.only] === 0) {
      this.only = null;
      return this.paint();
    }
    this.hits = found.hits;
    const rest = empty ? "" : completion(query, found.hits);
    this.ghost.dataset.rest = rest;
    this.ghost.innerHTML = rest ? `<i>${esc(query)}</i>${esc(rest)}` : "";
    this.keys.querySelector(".sb-done")!.textContent = rest ? query.trimStart() + rest : this.hits.length > 0 ? "Los" : "…";
    if (empty && !this.only) {
      const last = readLast();
      this.chips.innerHTML = `<button type="button" data-kind="help">Alle Erklärungen</button><button type="button" data-kind="action">Alles zum Loslegen</button>${IDEAS.map((word) => `<button type="button" data-word="${esc(word)}">${esc(word)}</button>`).join("")}`;
      this.list.innerHTML = last.length === 0 ? "" : `<button type="button" class="sb-fold" data-last="fold" aria-expanded="${this.lastOpen}">Letzte Suchen <b>${last.length}</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>${this.lastOpen ? `${last.map((word) => `<div class="sb-last"><button type="button" data-last="use" data-word="${esc(word)}">${esc(word)}</button><button type="button" data-last="drop" data-word="${esc(word)}" aria-label="${esc(word)} löschen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg></button></div>`).join("")}<button type="button" class="sb-clear" data-last="clear">Alle löschen</button>` : ""}`;
      return;
    }
    if (empty) found.count[this.only!] = found.hits.length;
    const kinds = HIT_KINDS.filter((kind) => found.count[kind.id] > 0);
    this.chips.innerHTML = empty ? `<button type="button" data-kind="">Zurück</button><span>${this.only === "help" ? "Alle Erklärungen" : "Alles zum Loslegen"}</span>` : kinds.length > 1 ? `<button type="button" data-kind="" aria-pressed="${this.only === null}">Alles</button>${kinds.map((kind) => `<button type="button" data-kind="${kind.id}" aria-pressed="${this.only === kind.id}">${kind.label} <b>${found.count[kind.id]}</b></button>`).join("")}` : "";
    const total = kinds.reduce((sum, kind) => sum + (this.only && this.only !== kind.id ? 0 : found.count[kind.id]), 0);
    this.list.innerHTML = this.hits.length === 0
      ? '<p class="sb-none">Nichts gefunden. Probier ein anderes oder kürzeres Wort, oder blättere durch:</p><button type="button" class="sb-clear" data-browse>Alle Erklärungen</button>'
      : this.hits.map((hit, i) => `<button type="button" role="option" class="sb-hit" data-at="${i}" data-kind="${hit.kind}">
          ${hit.image ? `<img src="${BASE_URL}karten/${hit.image}.webp" alt="" width="44" height="44" loading="lazy" decoding="async" draggable="false">` : `<span class="sb-sign">${LETTER[hit.kind] || esc(hit.title.replace(/^Familie /, "").slice(0, 1))}</span>`}
          <span class="sb-text"><strong>${esc(hit.title)}</strong>${hit.warn || hit.note ? `<small>${hit.warn ? `<em>${esc(hit.warn)}</em>` : ""}${esc(hit.note)}</small>` : ""}${hit.about ? `<small class="sb-about">${esc(hit.about)}</small>` : ""}${hit.text ? `<span class="sb-help">${esc(hit.text)}</span>` : ""}</span>
          <span class="sb-does"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${DOES_SIGN[hit.kind]}"/></svg>${hit.does ?? DOES[hit.kind]}</span></button>`).join("") + (total > this.hits.length ? `<p class="sb-none">Und ${total - this.hits.length} weitere. Tipp mehr ein.</p>` : "");
    this.list.scrollTop = 0;
    this.mark(false);
  }

  private mark(scroll: boolean): void {
    for (const row of this.list.querySelectorAll<HTMLElement>(".sb-hit")) {
      const on = Number(row.dataset.at) === this.at;
      row.setAttribute("aria-selected", String(on));
      if (on && scroll) row.scrollIntoView({ block: "nearest" });
    }
  }

  private take(at: number): void {
    const hit = this.hits[at];
    if (!hit) return;
    this.hooks.sound();
    this.at = at;
    this.mark(false);
    keepLast([hit.title, ...readLast().filter((word) => word !== hit.title)]);
    if (hit.text) {
      this.folded = this.folded === hit.id ? "" : hit.id;
      this.list.querySelectorAll<HTMLElement>(".sb-hit").forEach((row, i) => {
        const text = row.querySelector<HTMLElement>(".sb-help");
        text?.classList.toggle("open", this.hits[i]!.id === this.folded);
      });
      this.list.querySelector(`[data-at="${at}"]`)?.scrollIntoView({ block: "nearest" });
      return;
    }
    this.hide();
    this.hooks.pick(hit);
  }
}
