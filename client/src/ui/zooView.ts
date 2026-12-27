/**
 * Zoo UI: overview of all habitats, habitat panel (animals, supplies, furniture), animal card and animal
 * shop. Everything happens in the Tierpark scene itself (no separate interior view): the panel drives the
 * park through a small ZooPark bridge (camera flight, grid, preview, selection, care reactions).
 * Pure view over city.progress.zoo; every change goes through the "zoo" command (server-authoritative in
 * coop). The markup lives in zooMarkup.ts, the look in zoo.css.
 */
import { drawn } from "./icons.ts";
import {
  HABITAT_SPACE,
  NAME_MAX,
  SPECIES,
  animalsIn,
  clashWith,
  cleanAnimalName,
  habitatAt,
  itemAt,
  refillCost,
  spaceUsed,
  speciesInfo,
  storyText,
  type CareAct,
  type CityState,
  type Habitat,
  type ItemKind,
  type OriginId,
  type ZooOp,
  type ZooState,
} from "../../../shared/src/index.ts";
import type { Cue } from "../audio/sfx.ts";
import { answerNow, setStableHtml } from "./stableHtml.ts";
import { animalCard, animalHead, animalsTab, buildTab, careTab, esc, habitatHead, shopMarkup, zooHead, zooOverview, type AnimalPage } from "./zooMarkup.ts";

export interface ZooHooks {
  command: (op: ZooOp) => void;
  sound: (cue: Cue) => void;
  flash: (text: string) => void;
  /** Close other panels when the zoo panel opens. */
  opened: () => void;
  closed: () => void;
}

/** Build-mode tool: a furniture kind to place, "remove", or null (just look). */
export type BuildTool = ItemKind | "remove" | null;
export interface BuildState {
  cell: number;
  tool: BuildTool;
  rot: number;
}

/** What the habitat panel needs from the Tierpark scene. */
export interface ZooPark {
  /** Camera flies to the habitat (or to an animal in it). */
  focusHabitat(cell: number): void;
  focusAnimal(id: number): void;
  /** Build mode on (grid, dimmed park, preview) or off. */
  setBuild(state: BuildState | null): void;
  /** Selected animal (ring, stands still), −1 = none. */
  select(id: number): void;
  /** Hearts / stars at the animal. */
  react(id: number, kind: CareAct): void;
  /** The panel changed size (keep the habitat centred beside it). */
  layout(): void;
  /** Screen position of an animal (name tags), or null. */
  animalScreen(id: number): { x: number; y: number } | null;
}

/** Only touch the DOM when the markup changed (keeps hover/focus and avoids detached buttons). */
function setHtml(el: HTMLElement, html: string): void {
  // 0.137: keeps scroll positions and waits while a strip is being scrolled.
  setStableHtml(el, html, drawn);
}
export class ZooView {
  private readonly panel: HTMLElement;
  private readonly head: HTMLElement;
  private readonly body: HTMLElement;
  private readonly shop: HTMLElement;
  private readonly tags: HTMLElement;
  private city: CityState | null = null;
  private cell = -1;
  private animal = -1;
  private shopSpecies: string | null = null;
  private shopOrigin: Exclude<OriginId, "born"> = "breeder";
  private building = false;
  private tab: "animals" | "care" = "animals";
  private page: AnimalPage = "story";
  private renaming = false;
  /** The list of all habitats is shown instead of one habitat. */
  private overview = false;
  private tool: BuildTool = null;
  private rot = 0;
  private releaseArm = -1;
  /** Bought, but the shared city has not answered yet: ids from `seq` on are new. */
  private expected: { cell: number; species: string; seq: number } | null = null;
  private readonly seenReact = new Map<number, number>();
  /** Tierpark scene bridge (null while the park is closed). */
  private parkBridge: ZooPark | null = null;

  constructor(private readonly hooks: ZooHooks) {
    this.panel = document.createElement("aside");
    this.panel.id = "zoo-panel";
    this.panel.hidden = true;
    this.panel.setAttribute("aria-label", "Tiergehege");
    this.panel.innerHTML = `<div id="zoo-head"></div><div id="zoo-body"></div>`;
    this.head = this.panel.querySelector("#zoo-head") as HTMLElement;
    this.body = this.panel.querySelector("#zoo-body") as HTMLElement;
    this.panel.addEventListener("click", (event) => this.onAction(event));
    this.panel.addEventListener("keydown", (event) => {
      if ((event.target as HTMLElement).id !== "zoo-name") return;
      if (event.key === "Enter") this.rename();
      else if (event.key === "Escape") {
        (event.target as HTMLElement).blur();
        this.renaming = false;
        this.render();
        event.stopPropagation();
      }
    });

    this.shop = document.createElement("section");
    this.shop.id = "zoo-shop";
    this.shop.hidden = true;
    this.shop.setAttribute("role", "dialog");
    this.shop.setAttribute("aria-label", "Tier aufnehmen");
    this.shop.addEventListener("click", (event) => this.onAction(event));

    // Name tags over the animals of the open habitat (inside the park view).
    this.tags = document.createElement("div");
    this.tags.id = "zoo-tags";
    document.body.append(this.panel, this.shop, this.tags);
    window.addEventListener("keydown", (event) => {
      if ((event.target as HTMLElement)?.tagName === "INPUT") return;
      if (this.building && (event.code === "KeyR" || event.key === "r" || event.key === "R")) {
        this.turn();
        event.stopImmediatePropagation();
        event.preventDefault();
        return;
      }
      if (event.key !== "Escape") return;
      // One step per press: shop → tool → build mode → animal card; the park handles the rest.
      if (!this.shop.hidden) this.closeShop();
      else if (this.building && this.tool) this.setTool(null);
      else if (this.building) this.setBuilding(false);
      else if (!this.panel.hidden && this.animal >= 0) this.selectAnimal(-1);
      else return;
      event.stopImmediatePropagation();
      event.preventDefault();
    });
  }

  get open(): boolean {
    return !this.panel.hidden;
  }

  get habitatCell(): number {
    return this.cell;
  }

  get buildMode(): BuildState | null {
    return this.building && this.cell >= 0 ? { cell: this.cell, tool: this.tool, rot: this.rot } : null;
  }

  /** Connect the Tierpark scene (or disconnect with null when the park closes). */
  set park(bridge: ZooPark | null) {
    this.parkBridge = bridge;
    // Do not replay old reactions when the park opens.
    for (const animal of this.zoo()?.animals ?? []) this.seenReact.set(animal.id, animal.react?.tick ?? -1);
    if (!bridge) {
      this.tags.replaceChildren();
      this.tags.dataset.key = "";
    }
  }

  private zoo(): ZooState | null {
    return this.city?.progress?.zoo ?? null;
  }

  private habitat(): Habitat | null {
    const zoo = this.zoo();
    return zoo && this.cell >= 0 ? habitatAt(zoo, this.cell) : null;
  }

  /** Habitat clicked in the park: camera flies there, panel opens. */
  showHabitat(city: CityState, cell: number): void {
    this.city = city;
    if (this.cell !== cell || this.overview) {
      if (this.building) this.setBuilding(false);
      this.selectAnimal(-1, false);
      this.tab = "animals";
      this.body.scrollTop = 0;
    }
    this.overview = false;
    this.cell = cell;
    this.panel.hidden = false;
    document.body.dataset.zoo = "on";
    this.hooks.opened();
    this.render();
    this.parkBridge?.focusHabitat(cell);
    this.parkBridge?.layout();
  }

  /** All habitats at a glance, plus the album of species. */
  showZoo(city: CityState): void {
    this.city = city;
    if (this.building) this.setBuilding(false);
    this.closeShop();
    this.selectAnimal(-1, false);
    this.overview = true;
    this.cell = -1;
    this.body.scrollTop = 0;
    this.panel.hidden = false;
    document.body.dataset.zoo = "on";
    this.hooks.opened();
    this.render();
    this.parkBridge?.layout();
  }

  /** Animal clicked in the park: its card in the panel, the camera comes closer. */
  showAnimal(city: CityState, id: number): void {
    const animal = city.progress?.zoo?.animals.find((entry) => entry.id === id);
    if (!animal || animal.cell < 0) return;
    this.city = city;
    if (this.cell !== animal.cell && this.building) this.setBuilding(false);
    this.overview = false;
    this.cell = animal.cell;
    this.panel.hidden = false;
    document.body.dataset.zoo = "on";
    this.hooks.opened();
    this.selectAnimal(id);
    this.parkBridge?.focusAnimal(id);
    this.parkBridge?.layout();
  }

  hide(): void {
    if (this.panel.hidden) return;
    if (this.building) this.setBuilding(false);
    this.closeShop();
    this.panel.hidden = true;
    document.body.dataset.zoo = "off";
    this.selectAnimal(-1, false);
    this.overview = false;
    this.tags.replaceChildren();
    this.tags.dataset.key = "";
    this.hooks.closed();
    this.parkBridge?.layout();
  }

  update(city: CityState): void {
    this.city = city;
    if (this.cell >= 0 && !this.habitat() && city.progress?.zoo) {
      // habitat bulldozed
      this.closeShop();
      this.hide();
      this.cell = -1;
      return;
    }
    if (this.animal >= 0 && !city.progress?.zoo?.animals.some((entry) => entry.id === this.animal && entry.cell === this.cell)) this.selectAnimal(-1, false);
    if (!this.panel.hidden) this.render();
    if (this.expected) this.welcome();
    if (!this.shop.hidden) this.renderShop();
    this.replayReactions();
    if (this.building) this.parkBridge?.setBuild(this.buildMode);
  }

  /** Care reactions (also from coop partners) play once at the animal in the park. */
  private replayReactions(): void {
    const zoo = this.zoo();
    if (!zoo) return;
    for (const animal of zoo.animals) {
      const seen = this.seenReact.get(animal.id);
      if (seen !== undefined && animal.react && animal.react.tick > seen) this.parkBridge?.react(animal.id, animal.react.kind);
      this.seenReact.set(animal.id, animal.react?.tick ?? seen ?? -1);
    }
  }

  private selectAnimal(id: number, render = true): void {
    if (id !== this.animal) {
      this.renaming = false;
      this.body.scrollTop = 0;
    }
    this.animal = id;
    if (id >= 0) this.tab = "animals";
    this.releaseArm = -1;
    this.parkBridge?.select(id);
    if (render && !this.panel.hidden) this.render();
  }

  // ------------------------------------------------------------ habitat panel

  private render(): void {
    const zoo = this.zoo();
    const city = this.city;
    this.panel.classList.toggle("building", this.building);
    if (city && zoo && this.overview) {
      setHtml(this.head, zooHead(zoo));
      setHtml(this.body, zooOverview(city, zoo));
      return;
    }
    const habitat = this.habitat();
    if (!city || !zoo || !habitat) {
      setHtml(this.body, `<p class="zk-note">Das Gehege wird eingerichtet …</p>`);
      return;
    }
    // Typing a new name: do not rebuild the card.
    if (this.renaming && this.panel.contains(document.activeElement) && document.activeElement?.tagName === "INPUT") return;
    const animal = this.building || this.animal < 0 ? undefined : zoo.animals.find((entry) => entry.id === this.animal);
    if (animal) {
      setHtml(this.head, animalHead(zoo, habitat, animal));
      setHtml(this.body, animalCard(city, zoo, habitat, animal, this.page, { renaming: this.renaming, release: this.releaseArm === animal.id }));
      return;
    }
    this.animal = -1;
    setHtml(this.head, habitatHead(zoo, habitat, this.tab, this.building));
    setHtml(this.body, this.building ? buildTab(city, habitat, this.tool) : this.tab === "care" ? careTab(city, zoo, habitat) : animalsTab(city, zoo, habitat));
  }

  setBuilding(on: boolean): void {
    if (on === this.building) return;
    if (on && !this.habitat()) return;
    this.building = on;
    this.tool = null;
    document.body.dataset.zooBuild = on ? "on" : "off";
    if (on) {
      this.closeShop();
      this.selectAnimal(-1, false);
      this.parkBridge?.focusHabitat(this.cell);
    }
    this.parkBridge?.setBuild(this.buildMode);
    this.hooks.sound("toggle");
    this.render();
    this.parkBridge?.layout();
  }

  private setTool(tool: BuildTool): void {
    this.tool = this.tool === tool ? null : tool;
    this.parkBridge?.setBuild(this.buildMode);
    this.render();
  }

  private turn(): void {
    this.rot = (this.rot + 1) % 4;
    this.parkBridge?.setBuild(this.buildMode);
    this.hooks.sound("click");
  }

  /** Click on a grid spot of the habitat in build mode (from the park). */
  buildAt(x: number, y: number): void {
    const habitat = this.habitat();
    if (!habitat || !this.building) return;
    if (this.tool === "remove") {
      const item = itemAt(habitat, x, y);
      if (!item) return;
      this.hooks.command({ op: "take", cell: habitat.cell, item: item.id });
      this.hooks.sound("demolish");
    } else if (this.tool) {
      this.hooks.command({ op: "place", cell: habitat.cell, item: this.tool, x, y, ...(this.rot ? { rot: this.rot } : {}) });
      this.hooks.sound("place");
    }
    this.render();
  }

  /** Next or previous entry of a list, round and round. */
  private neighbour<T>(list: T[], at: number, step: number): T | undefined {
    return list[(at + step + list.length) % list.length];
  }

  private onAction(event: Event): void {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (!target || (target as HTMLButtonElement).disabled) return;
    const act = target.dataset.act;
    const habitat = this.habitat();
    const zoo = this.zoo();
    const city = this.city;
    for (const el of [this.head, this.body, this.shop]) answerNow(el);
    if (act === "animal") {
      const id = Number(target.dataset.id);
      this.selectAnimal(id);
      this.parkBridge?.focusAnimal(id);
      this.hooks.sound("click");
    } else if (act === "close") this.hide();
    else if (act === "list") {
      this.selectAnimal(-1);
      this.parkBridge?.focusHabitat(this.cell);
      this.hooks.sound("click");
    } else if (act === "zoo" && city) {
      this.showZoo(city);
      this.hooks.sound("click");
    } else if (act === "habitat" && city) {
      this.showHabitat(city, Number(target.dataset.id));
      this.hooks.sound("click");
    } else if (act === "step-habitat" && city && zoo && habitat) {
      const next = this.neighbour(zoo.habitats, zoo.habitats.indexOf(habitat), Number(target.dataset.id));
      const tab = this.tab;
      if (next) this.showHabitat(city, next.cell);
      this.tab = tab;
      this.render();
      this.hooks.sound("click");
    } else if (act === "step-animal" && zoo && habitat) {
      const list = animalsIn(zoo, habitat.cell);
      const next = this.neighbour(list, list.findIndex((entry) => entry.id === this.animal), Number(target.dataset.id));
      if (next) {
        this.selectAnimal(next.id);
        this.parkBridge?.focusAnimal(next.id);
      }
      this.hooks.sound("click");
    } else if (act === "find" && city && zoo) {
      // Album: walk through the animals of this species with every tap.
      const list = zoo.animals.filter((entry) => entry.cell >= 0 && entry.species === target.dataset.id);
      if (list[0]) this.showAnimal(city, list[0].id);
      this.hooks.sound("click");
    } else if (act === "page") {
      this.page = target.dataset.id as AnimalPage;
      this.render();
      this.hooks.sound("click");
    } else if (act === "rename-open") {
      this.renaming = true;
      this.render();
      this.body.querySelector<HTMLInputElement>("#zoo-name")?.select();
    } else if (act === "furnish") {
      if (this.animal >= 0) this.selectAnimal(-1, false);
      this.setBuilding(true);
      this.tool = null;
      this.setTool(target.dataset.id as ItemKind);
    } else if (act === "refill-all" && zoo) {
      for (const entry of [...zoo.habitats]) if (refillCost(entry) > 0) this.hooks.command({ op: "refill", cell: entry.cell });
      this.hooks.sound("cash");
      this.render();
    } else if (act === "keeper-all" && zoo) {
      for (const entry of [...zoo.habitats]) if (!entry.keeper && animalsIn(zoo, entry.cell).length) this.hooks.command({ op: "keeper", cell: entry.cell, on: true });
      this.hooks.sound("toggle");
      this.render();
    }
    else if (act === "ztab") {
      const tab = target.dataset.tab;
      this.hooks.sound("click");
      if (tab === "build") {
        if (this.animal >= 0) this.selectAnimal(-1, false);
        this.setBuilding(true);
      } else {
        if (this.building) this.setBuilding(false);
        this.animal = -1;
        this.parkBridge?.select(-1);
        this.tab = tab === "care" ? "care" : "animals";
        this.body.scrollTop = 0;
        this.render();
      }
    } else if (act === "build") this.setBuilding(!this.building);
    else if (act === "build-done") this.setBuilding(false);
    else if (act === "turn") this.turn();
    else if (act === "shop") this.openShop();
    else if (act === "shop-close") this.closeShop();
    else if (act === "show" && habitat) {
      this.hooks.command({ op: "show", cell: habitat.cell });
      this.hooks.sound("cash");
      this.render();
    } else if (act === "refill" && habitat) {
      this.hooks.command({ op: "refill", cell: habitat.cell });
      this.hooks.sound("cash");
      this.render();
    } else if (act === "keeper" && habitat) {
      this.hooks.command({ op: "keeper", cell: habitat.cell, on: !habitat.keeper });
      this.hooks.sound("toggle");
      this.render();
    } else if (act === "care") {
      const care = target.dataset.care as CareAct;
      this.care(care);
    } else if (act === "rename") this.rename();
    else if (act === "release") {
      if (this.releaseArm !== this.animal) {
        this.releaseArm = this.animal;
      } else {
        this.hooks.command({ op: "release", animal: this.animal });
        this.selectAnimal(-1, false);
      }
      this.render();
    } else if (act === "species") {
      this.shopSpecies = target.dataset.id ?? null;
      this.renderShop();
    } else if (act === "origin") {
      this.shopOrigin = target.dataset.id as Exclude<OriginId, "born">;
      this.renderShop();
    } else if (act === "buy") this.buy();
    else if (act === "tool") {
      this.setTool((target.dataset.id as BuildTool) || null);
      this.hooks.sound("click");
    }
  }

  private care(act: CareAct): void {
    if (this.animal < 0) return;
    this.hooks.command({ op: "care", animal: this.animal, act });
    this.hooks.sound(act === "pet" ? "goal" : act === "play" ? "event" : act === "vet" ? "toggle" : "click");
    // Solo: the state is already updated; coop: the reaction comes back with the server state.
    this.replayReactions();
    this.render();
  }

  private rename(): void {
    const input = this.body.querySelector<HTMLInputElement>("#zoo-name");
    const error = this.body.querySelector<HTMLElement>("#zoo-name-error");
    if (!input || this.animal < 0) return;
    const clean = cleanAnimalName(input.value);
    if (!clean) {
      if (error) {
        error.hidden = false;
        error.textContent = `Name: 1–${NAME_MAX} Zeichen, nur Buchstaben, Ziffern, Leerzeichen und . ' - &.`;
      }
      this.hooks.sound("reject");
      return;
    }
    input.blur();
    this.renaming = false;
    this.hooks.command({ op: "rename", animal: this.animal, name: clean });
    this.hooks.sound("click");
    this.render();
  }

  // ------------------------------------------------------------ shop

  openShop(): void {
    const habitat = this.habitat();
    if (!habitat) return;
    const zoo = this.zoo();
    if (!this.shopSpecies || speciesInfo(this.shopSpecies)?.habitat !== habitat.type) {
      // Start with something that may move in here.
      const fits = SPECIES.filter((entry) => entry.habitat === habitat.type);
      const free = zoo ? HABITAT_SPACE - spaceUsed(zoo, habitat.cell) : HABITAT_SPACE;
      this.shopSpecies = (fits.find((entry) => entry.space <= free && (!zoo || !clashWith(zoo, habitat.cell, entry.id))) ?? fits[0])?.id ?? null;
    }
    this.shop.hidden = false;
    document.body.dataset.zooShop = "on";
    this.renderShop();
  }

  closeShop(): void {
    this.expected = null;
    this.shop.hidden = true;
    document.body.dataset.zooShop = "off";
  }

  private renderShop(): void {
    const habitat = this.habitat();
    const zoo = this.zoo();
    const city = this.city;
    if (!habitat || !zoo || !city) return;
    const chosen = speciesInfo(this.shopSpecies ?? "") ?? SPECIES.find((entry) => entry.habitat === habitat.type);
    if (chosen) setHtml(this.shop, shopMarkup(city, zoo, habitat, chosen, this.shopOrigin));
  }

  private buy(): void {
    const habitat = this.habitat();
    const zoo = this.zoo();
    if (!habitat || !zoo || !this.shopSpecies) return;
    const before = zoo.seq;
    this.hooks.command({ op: "buy", cell: habitat.cell, species: this.shopSpecies, origin: this.shopOrigin });
    this.expected = { cell: habitat.cell, species: this.shopSpecies, seq: before };
    if (!this.welcome()) this.renderShop();
  }

  /** The bought animal has arrived (solo at once, coop with the next state): show it. */
  private welcome(): boolean {
    const wait = this.expected;
    const fresh = wait && this.zoo()?.animals.find((entry) => entry.id >= wait.seq && entry.cell === wait.cell && entry.species === wait.species);
    if (!fresh) return false;
    this.expected = null;
    if (this.cell === fresh.cell && !this.shop.hidden) {
      this.hooks.sound("cash");
      this.hooks.flash(`${fresh.name} ist eingezogen. ${storyText(fresh)}`);
      this.closeShop();
      this.selectAnimal(fresh.id);
      this.parkBridge?.focusAnimal(fresh.id);
    }
    return true;
  }

  // ------------------------------------------------------------ in the park

  /** Every park frame: name tags over the animals of the open habitat. */
  frame(): void {
    const park = this.parkBridge;
    const zoo = this.zoo();
    if (!park || !zoo || this.panel.hidden || this.cell < 0) {
      if (this.tags.childElementCount) {
        this.tags.replaceChildren();
        this.tags.dataset.key = "";
      }
      return;
    }
    const animals = this.building ? [] : animalsIn(zoo, this.cell);
    const key = animals.map((entry) => `${entry.id}:${entry.name}:${entry.id === this.animal ? 1 : 0}:${entry.health < 40 ? 1 : 0}:${entry.pregnantUntil ? 1 : 0}`).join("|");
    if (this.tags.dataset.key !== key) {
      this.tags.dataset.key = key;
      this.tags.innerHTML = drawn(animals.map((entry) => `<span class="zi-tag ${entry.id === this.animal ? "on" : ""}" data-tag="${entry.id}">${esc(entry.name)}${entry.health < 40 ? " 🤒" : ""}${entry.pregnantUntil ? " 🍼" : ""}</span>`).join(""));
    }
    for (const tag of this.tags.children as HTMLCollectionOf<HTMLElement>) {
      const at = park.animalScreen(Number(tag.dataset.tag));
      tag.hidden = !at;
      if (at) tag.style.transform = `translate(${at.x.toFixed(0)}px, ${(at.y - 18).toFixed(0)}px) translate(-50%, -100%)`;
    }
  }

  // ------------------------------------------------------------ e2e helpers

  e2e() {
    return {
      selected: () => this.animal,
      select: (id: number) => {
        if (this.city) this.showAnimal(this.city, id);
        return this.animal === id;
      },
      build: () => this.buildMode,
      setBuilding: (on: boolean) => this.setBuilding(on),
      setTool: (tool: BuildTool) => {
        this.tool = null;
        this.setTool(tool);
      },
      buildAt: (x: number, y: number) => this.buildAt(x, y),
      turn: () => this.turn(),
    };
  }
}
