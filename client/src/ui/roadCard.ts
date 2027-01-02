/** Trees, lanterns and surface of a street. Every tap shows at once. */
import "./roadCard.css";
import { packRoad, readRoad, ROAD_LAMPS, ROAD_MUCH, ROAD_TOPS, ROAD_TREES, type RoadStyle } from "../../../shared/src/roadStyle.ts";

export interface RoadHooks {
  /** Packed look of a cell. */
  read(cell: number): number;
  stands(cell: number): boolean;
  /** The cells of its street and of the square around it. */
  street(cell: number): number[];
  square(cell: number): number[];
  save(cells: number[], style: number): void;
  closed(): void;
}
type Scope = "cell" | "street" | "square";
/** On the phone only the rows of one tab are shown, so that the street stays in sight. */
type Tab = "top" | "trees" | "lamps" | "scope";
const TABS: readonly [Tab, string][] = [["trees", "Bäume"], ["lamps", "Laternen"], ["top", "Belag"], ["scope", "Bereich"]];
const ROWS: readonly [keyof RoadStyle, string, readonly string[], Tab][] = [["top", "Belag", ROAD_TOPS, "top"], ["trees", "Bäume", ROAD_TREES, "trees"], ["treeMuch", "Wie viele Bäume", ROAD_MUCH, "trees"], ["lamps", "Laternen", ROAD_LAMPS, "lamps"], ["lampMuch", "Wie viele Laternen", ROAD_MUCH, "lamps"]];

export class RoadCard {
  private readonly root = document.createElement("section");
  private at = -1;
  private scope: Scope = "street";
  private tab: Tab = "trees";

  constructor(private readonly hooks: RoadHooks) {
    this.root.className = "road-card";
    this.root.hidden = true;
    this.root.setAttribute("aria-label", "Straße gestalten");
    document.body.append(this.root);
    this.root.addEventListener("click", (event) => this.act((event.target as HTMLElement).closest("button")));
    this.root.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Escape") this.close();
    });
  }

  get open(): boolean { return !this.root.hidden; }
  get cell(): number { return this.at; }
  bounds(): DOMRect { return this.root.getBoundingClientRect(); }
  private cells(): number[] { return this.scope === "cell" ? [this.at] : this.scope === "square" ? this.hooks.square(this.at) : this.hooks.street(this.at); }

  show(cell: number): void {
    this.at = cell;
    this.scope = this.hooks.square(cell).length ? "square" : "street";
    this.root.hidden = false;
    this.paint();
    this.root.scrollTop = 0;
  }

  close(): void {
    if (!this.open) return;
    this.root.hidden = true;
    this.at = -1;
    this.hooks.closed();
  }

  /** Somebody else may have changed or removed it. */
  refresh(): void {
    if (!this.open) return;
    if (!this.hooks.stands(this.at)) this.close();
    else this.paint();
  }

  private key = "";
  private paint(): void {
    const style = readRoad(this.hooks.read(this.at));
    const count = this.cells().length;
    const key = `${this.tab}|${this.at}|${this.scope}|${count}|${packRoad(style)}`;
    if (key === this.key) return;
    this.key = key;
    const scopes: [Scope, string][] = [["cell", "Dieses Feld"], ["street", "Ganze Straße"], ...(this.hooks.square(this.at).length ? [["square", "Ganzer Platz"] as [Scope, string]] : [])];
    const bar = (name: string, buttons: string, tab: Tab): string => `<div class="rc-row${tab === this.tab ? " on" : ""}"><b>${name}</b><div>${buttons}</div></div>`;
    this.root.innerHTML = `<header><h2>Straße gestalten</h2><nav>${TABS.map(([id, name]) => `<button type="button" data-tab="${id}" aria-pressed="${id === this.tab}">${name}</button>`).join("")}</nav><button type="button" data-do="close" aria-label="Schließen">×</button></header>
      ${bar(`Gilt für ${count === 1 ? "1 Feld" : `${count} Felder`}`, scopes.map(([id, name]) => `<button type="button" data-scope="${id}" aria-pressed="${id === this.scope}">${name}</button>`).join(""), "scope")}
      ${ROWS.filter(([part]) => !(part === "treeMuch" && style.trees === 1) && !(part === "lampMuch" && style.lamps === 1)).map(([part, name, kinds, tab]) => bar(name, kinds.map((kind, i) => `<button type="button" data-part="${part}" data-value="${i}" aria-pressed="${style[part] === i}">${kind}</button>`).join(""), tab)).join("")}`;
    // What is chosen stays in sight in a row that scrolls
    for (const row of this.root.querySelectorAll<HTMLElement>(".rc-row > div")) {
      const on = row.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (on) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
    }
  }

  private act(button: HTMLButtonElement | null): void {
    if (!button) return;
    const { scope, part, value } = button.dataset;
    if (button.dataset.do === "close") return this.close();
    if (button.dataset.tab) this.tab = button.dataset.tab as Tab;
    else if (scope) this.scope = scope as Scope;
    else if (part) this.hooks.save(this.cells(), packRoad({ ...readRoad(this.hooks.read(this.at)), [part]: Number(value) }));
    this.key = "";
    this.paint();
  }
}
