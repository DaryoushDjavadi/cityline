/** Paint and change one building. The card stays small, every tap shows on the building itself. */
import "./lookCard.css";
import { cleanLook, cleanLookSign, LOOK_PAINTS, LOOK_ROOFS, LOOK_SIGN_MAX, type BuildLook } from "../../../shared/src/looks.ts";

export interface LookTarget {
  cell: number;
  title: string;
  /** Designs to choose from, 0 = only paint. */
  /** Names of the designs; none for homes of the players. */
  forms: readonly string[];
  /** Design it stands in while none is chosen. */
  form: number;
  roof: boolean;
}
export interface LookHooks {
  read: (cell: number) => BuildLook | undefined;
  /** Is the building still there? */
  stands: (cell: number) => boolean;
  save: (cell: number, look: BuildLook | null) => void;
  /** Same look for the row next to it; how many got it. */
  share: (cell: number, look: BuildLook) => number;
  closed: () => void;
}
type Tab = "form" | "wall" | "roof" | "trim" | "awning" | "sign";
const TABS: readonly [Tab, string][] = [["form", "Bauart"], ["wall", "Wand"], ["roof", "Dach"], ["trim", "Rahmen"], ["awning", "Markise"], ["sign", "Schild"]];
const hex = (value: number): string => `#${value.toString(16).padStart(6, "0")}`;

export class LookCard {
  private readonly root = document.createElement("section");
  private target: LookTarget | null = null;
  private look: BuildLook = {};
  private tab: Tab = "wall";
  private typing = 0;

  constructor(private readonly hooks: LookHooks) {
    this.root.className = "look-card";
    this.root.hidden = true;
    this.root.setAttribute("aria-label", "Gebäude gestalten");
    document.body.append(this.root);
    this.root.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest("button");
      if (button) this.act(button);
    });
    this.root.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Escape") this.close();
    });
  }

  get open(): boolean { return !this.root.hidden; }
  get cell(): number { return this.target?.cell ?? -1; }
  bounds(): DOMRect { return this.root.getBoundingClientRect(); }

  show(target: LookTarget): void {
    this.target = target;
    this.look = { ...this.hooks.read(target.cell) };
    this.known.clear();
    this.known.add(JSON.stringify(this.look));
    if (!this.tabs().some(([id]) => id === this.tab)) this.tab = "wall";
    this.root.hidden = false;
    this.paint();
  }

  /** Someone tore the building down, or changed it too. */
  sync(): void {
    if (!this.target || this.typing) return;
    if (!this.hooks.stands(this.target.cell)) return this.close();
    const now = this.hooks.read(this.target.cell);
    // An answer of the server may still show an earlier choice of ours: only something new came from a friend
    const seen = JSON.stringify(now ?? {});
    if (this.known.has(seen)) return;
    this.known.add(seen);
    this.look = { ...now };
    this.paint();
  }
  private readonly known = new Set<string>();

  close(): void {
    if (!this.open) return;
    if (this.typing) this.commit();
    this.root.hidden = true;
    this.target = null;
    this.hooks.closed();
  }

  private tabs(): readonly [Tab, string][] {
    const { forms, roof } = this.target!;
    return TABS.filter(([id]) => forms.length > 0 || id === "wall" || (id === "roof" && roof));
  }

  private commit(): void {
    window.clearTimeout(this.typing);
    this.typing = 0;
    // The shape it has now stays, whatever would stand here by itself
    if (this.target!.forms.length > 0 && this.look.form === undefined && cleanLook(this.look)) this.look.form = this.target!.form;
    const look = cleanLook(this.look);
    this.known.add(JSON.stringify(look ?? {}));
    this.hooks.save(this.target!.cell, look);
  }

  private change(next: Partial<BuildLook>): void {
    this.look = { ...this.look, ...next };
    for (const key of Object.keys(next) as (keyof BuildLook)[]) if (next[key] === undefined) delete this.look[key];
    this.commit();
    this.paint();
  }

  private act(button: HTMLButtonElement): void {
    const { act, value } = button.dataset;
    const { target, look } = this;
    if (!target) return;
    if (act === "tab") {
      this.tab = value as Tab;
      this.paint();
    } else if (act === "paint") this.change({ [this.tab]: value === "" ? undefined : Number(value) });
    else if (act === "form") this.change({ form: Number(value) });
    else if (act === "top") this.change({ top: look.top === Number(value) ? undefined : Number(value) });
    else if (act === "balcony") this.change({ balcony: button.getAttribute("aria-pressed") !== "true" });
    else if (act === "random") {
      const pick = (n: number): number => Math.floor(Math.random() * n);
      const some = pick(LOOK_PAINTS.length);
      this.look = {
        wall: some, roof: (some + 3 + pick(LOOK_PAINTS.length - 6)) % LOOK_PAINTS.length,
        ...(target.forms.length > 0 ? { form: pick(target.forms.length), trim: Math.random() < 0.7 ? pick(2) : 7, top: pick(LOOK_ROOFS.length), awning: Math.random() < 0.5 ? pick(LOOK_PAINTS.length) : -1, balcony: Math.random() < 0.6, ...(look.sign ? { sign: look.sign } : {}) } : {}),
      };
      this.commit();
      this.paint();
    } else if (act === "reset") {
      this.look = {};
      this.commit();
      this.paint();
    } else if (act === "share") {
      const clean = cleanLook(look);
      if (!clean) return;
      const { sign: _, form, ...rest } = clean;
      const count = this.hooks.share(target.cell, form === undefined || form === target.form ? rest : { ...rest, form });
      button.textContent = count > 0 ? `${count} ${count === 1 ? "Haus" : "Häuser"} gestaltet` : "Keine Nachbarn";
      button.disabled = true;
    } else if (act === "close") this.close();
  }

  private swatches(now: number | undefined, first: string, none = false): string {
    const one = (value: string, label: string, on: boolean, style: string, kind = ""): string => `<button type="button" class="fp-swatch${kind}" data-act="paint" data-value="${value}" aria-label="${label}" title="${label}" aria-pressed="${on}"${style}></button>`;
    return `<div class="fp-swatches">${one("", first, now === undefined, "", " original")}${none ? one("-1", "Keine", now === -1, "", " none") : ""}${LOOK_PAINTS.map((paint, i) => one(String(i), paint.name, now === i, ` style="--c:${hex(paint.hex)}"`)).join("")}</div>`;
  }

  /** First the kind of house, then the ones there are of it. */
  private shapes(chips: (items: readonly { act: string; value: string | number; label: string; on: boolean }[]) => string): string {
    const names = this.target!.forms;
    const now = this.look.form ?? this.target!.form;
    const kindOf = (name: string): string => { const kind = name.replace(/ \d+$/, ""); return kind === "Form" ? "Klassisch" : kind; };
    const kinds = [...new Set(names.map(kindOf))];
    const kind = kindOf(names[now] ?? names[0]!);
    const same = names.flatMap((name, i) => (kindOf(name) === kind ? [i] : []));
    const first = kinds.length > 1 ? chips(kinds.map((label) => ({ act: "form", value: label === kind ? now : names.findIndex((name) => kindOf(name) === label), label, on: label === kind }))) : "";
    return `${first}${same.length > 1 ? chips(same.map((i, n) => ({ act: "form", value: i, label: String(n + 1), on: i === now }))) : ""}`;
  }

  private paint(): void {
    const { target, look, tab } = this;
    if (!target) return;
    const chips = (items: readonly { act: string; value: string | number; label: string; on: boolean }[]): string => `<div class="look-chips">${items.map((item) => `<button type="button" data-act="${item.act}" data-value="${item.value}" aria-pressed="${item.on}">${item.label}</button>`).join("")}</div>`;
    const body = tab === "form"
      ? `${this.shapes(chips)}${chips([{ act: "balcony", value: "", label: "Balkone", on: look.balcony === true }])}`
      : tab === "roof"
        ? `${target.forms.length > 0 ? chips(LOOK_ROOFS.map((label, i) => ({ act: "top", value: i, label, on: look.top === i }))) : ""}${this.swatches(look.roof, "Wie gebaut")}`
        : tab === "sign"
          ? `<label class="look-sign"><b>Text auf dem Schild</b><input type="text" maxlength="${LOOK_SIGN_MAX}" autocomplete="off" enterkeyhint="done" placeholder="z. B. EISDIELE"></label>`
          : this.swatches(look[tab], "Wie gebaut", tab === "awning");
    const changed = cleanLook(look) !== null;
    this.root.innerHTML = `<header><h2></h2><button type="button" class="look-done" data-act="close">Fertig</button></header>
      <div class="look-tabs" role="tablist">${this.tabs().map(([id, label]) => `<button type="button" role="tab" data-act="tab" data-value="${id}" aria-selected="${id === tab}">${label}</button>`).join("")}</div>
      <div class="look-body">${body}</div>
      <div class="look-foot"><button type="button" data-act="random">Zufall</button><button type="button" data-act="share"${changed ? "" : " disabled"}>Auch für Nachbarn</button><button type="button" data-act="reset"${changed ? "" : " disabled"}>Original</button></div>`;
    this.root.querySelector("h2")!.textContent = target.title;
    const input = this.root.querySelector("input");
    if (!input) return;
    input.value = look.sign ?? "";
    input.addEventListener("input", () => {
      const at = input.selectionStart;
      const text = cleanLookSign(input.value);
      if (text !== input.value) {
        input.value = text;
        input.setSelectionRange(at, at);
      }
      if (text.trim()) this.look.sign = text;
      else delete this.look.sign;
      window.clearTimeout(this.typing);
      this.typing = window.setTimeout(() => this.commit(), 350);
    });
    input.addEventListener("keydown", (event) => { if (event.key === "Enter") input.blur(); });
  }
}
