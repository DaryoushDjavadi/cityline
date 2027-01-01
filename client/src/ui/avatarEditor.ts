/** Character editor: the living figure on one side, picture tiles of the own character on the other. Styles: `figur.css`. */
import { drawAvatarThumb, type AvatarView } from "../render/avatarBuilder.ts";
import { AvatarPreviewStage, type AvatarMove } from "../render/avatarStage.ts";
import {
  AVATAR_ACCESSORIES,
  SHOP_WEAR,
  AVATAR_BACKDROPS,
  AVATAR_BOTTOM_STYLES,
  AVATAR_BUILDS,
  AVATAR_EXPRESSIONS,
  AVATAR_FACIAL_DETAILS,
  AVATAR_HAIR_COLORS,
  AVATAR_HAIR_STYLES,
  AVATAR_HEIGHTS,
  AVATAR_PANTS_COLORS,
  AVATAR_SHIRT_COLORS,
  AVATAR_SHIRT_STYLES,
  AVATAR_SHOE_STYLES,
  AVATAR_SKINS,
  avatarKey,
  randomizeAvatar,
  type AvatarConfig,
  type SwatchOption,
} from "./avatarConfig.ts";
import { shopItem } from "../../../shared/src/wallet.ts";
import { playSfx } from "../audio/sfx.ts";
import { wallet } from "../game/wallet.ts";
import { coins, wearView } from "./shop.ts";

export interface AvatarEditorOptions {
  title: string;
  subtitle: string;
  confirmLabel: string;
  initial: AvatarConfig;
  onConfirm: (config: AvatarConfig) => void;
  onCancel: () => void;
  /** A brand-new character: first seen from head to toe, then the camera rides up to the face. */
  reveal?: boolean;
}

type Field = keyof AvatarConfig;
interface TileGroup {
  kind: "tiles";
  label: string;
  field: Field;
  options: readonly { id: string; label: string }[];
  view: AvatarView | ((id: string) => AvatarView);
  /** What the tile pictures leave out, so that the choice itself can be seen. */
  hide?: Partial<AvatarConfig>;
}
interface SwatchGroup {
  kind: "swatches";
  label: string;
  field: Field;
  options: readonly SwatchOption[];
}
interface Topic {
  id: string;
  label: string;
  icon: string;
  view: AvatarView;
  groups: readonly (TileGroup | SwatchGroup)[];
  /** Words on the button that rolls the dice for this topic only. */
  roll: string;
  clothes?: true;
}

const HEAD: AvatarView = { y: 1.37, d: 1.16, yaw: 0.3 };
const HAIR: AvatarView = { y: 1.41, d: 1.5, yaw: 0.5 };
const BEHIND = new Set(["backpack", "guitar", "cape", "wings"]);
const FULL_BUILD = { build: "normal", height: "medium" } as const;
const CLOTHES: readonly Field[] = ["shirtColor", "shirtStyle", "pantsColor", "bottomStyle", "shoeStyle", "accessory"];
const WHOLE: AvatarView = { y: 0.86, d: 4, yaw: 0.2 };
const NO_HAT = { accessory: "none" } as const;
const svg = (body: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

const DICE = svg('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01"/>');

const TOPICS: readonly Topic[] = [
  {
    id: "face", roll: "Nur Gesicht", label: "Gesicht", icon: svg('<circle cx="12" cy="12" r="9"/><path d="M8.5 9.5v1M15.5 9.5v1M8 14.5c2 2.6 6 2.6 8 0"/>'), view: { y: 1.36, d: 1.7, yaw: 0.22 },
    groups: [
      { kind: "swatches", label: "Hautton", field: "skin", options: AVATAR_SKINS },
      { kind: "tiles", label: "Ausdruck", field: "expression", options: AVATAR_EXPRESSIONS, view: HEAD },
      { kind: "tiles", label: "Bart und Sommersprossen", field: "facialDetail", options: AVATAR_FACIAL_DETAILS, view: HEAD },
    ],
  },
  {
    id: "hair", roll: "Nur Haare", label: "Haare", icon: svg('<path d="M3 6h18v4H3zM5 10v8M8.5 10v8M12 10v8M15.5 10v8M19 10v8"/>'), view: { y: 1.38, d: 2, yaw: 0.45 },
    groups: [
      { kind: "swatches", label: "Haarfarbe", field: "hairColor", options: AVATAR_HAIR_COLORS },
      { kind: "tiles", label: "Frisur", field: "hairStyle", options: AVATAR_HAIR_STYLES, view: HAIR, hide: NO_HAT },
    ],
  },
  {
    id: "top", roll: "Nur Oberteil", clothes: true, label: "Oberteil", icon: svg('<path d="M8 4 3 7l2 4.5 2.5-1V20h9v-9.5l2.5 1L21 7l-5-3c-1 2.6-7 2.6-8 0z"/>'), view: { y: 0.98, d: 2.5, yaw: 0.28 },
    groups: [
      { kind: "swatches", label: "Farbe", field: "shirtColor", options: AVATAR_SHIRT_COLORS },
      { kind: "tiles", label: "Oberteil", field: "shirtStyle", options: AVATAR_SHIRT_STYLES, view: (id) => (id === "dress" ? { y: 0.76, d: 1.95, yaw: 0.3 } : { y: 0.9, d: 1.45, yaw: 0.3 }), hide: { ...NO_HAT } },
    ],
  },
  {
    id: "bottom", roll: "Hose & Schuhe", clothes: true, label: "Hose", icon: svg('<path d="M7 3h10l1.5 18h-4.5L12 10l-2 11H5.5z"/>'), view: { y: 0.46, d: 2.4, yaw: 0.4 },
    groups: [
      { kind: "swatches", label: "Farbe", field: "pantsColor", options: AVATAR_PANTS_COLORS },
      { kind: "tiles", label: "Hose oder Rock", field: "bottomStyle", options: AVATAR_BOTTOM_STYLES, view: { y: 0.39, d: 1.75, yaw: 0.4 } },
      { kind: "tiles", label: "Schuhe", field: "shoeStyle", options: AVATAR_SHOE_STYLES, view: { y: 0.13, d: 0.85, yaw: 0.6 } },
    ],
  },
  {
    id: "extras", roll: "Nur Extra", clothes: true, label: "Extras", icon: svg('<path d="M5 15a7 7 0 0 1 14 0M3 15h18c0 2-3 3.5-9 3.5S3 17 3 15zM12 8V6"/>'), view: { y: 1.2, d: 2.5, yaw: 0.35 },
    groups: [
      { kind: "tiles", label: "Dazu trägst du", field: "accessory", options: AVATAR_ACCESSORIES, view: (id) => (BEHIND.has(id) ? { y: 1, d: 1.7, yaw: 2.5 } : id === "scarf" ? { y: 1.14, d: 1.2, yaw: 0.3 } : { y: 1.44, d: 1.6, yaw: 0.4 }) },
      { kind: "tiles", label: "Aus dem Laden", field: "accessory", options: SHOP_WEAR, view: wearView },
    ],
  },
  {
    id: "figure", roll: "Nur Figur", label: "Figur", icon: svg('<circle cx="12" cy="5" r="2.5"/><path d="M12 8.5V15M6.5 11h11M12 15l-3.5 6M12 15l3.5 6"/>'), view: { y: 0.86, d: 3.9, yaw: 0.3 },
    groups: [
      { kind: "tiles", label: "Größe", field: "height", options: AVATAR_HEIGHTS, view: { y: 0.84, d: 3.45, yaw: 0.3 } },
      { kind: "tiles", label: "Statur", field: "build", options: AVATAR_BUILDS, view: { y: 0.84, d: 3.45, yaw: 0.3 } },
      { kind: "swatches", label: "Farbe hinter deinem Bild", field: "backdrop", options: AVATAR_BACKDROPS },
    ],
  },
];

const REACTIONS: Partial<Record<Field, readonly AvatarMove[]>> = {
  skin: ["wink", "look", "wave", "cheeks"],
  expression: ["wink", "tongue", "pout", "cheeks", "nod"],
  facialDetail: ["chin", "wink", "pout", "nod"],
  hairColor: ["shake", "comb", "wink", "tongue"],
  hairStyle: ["shake", "comb", "nod", "pout"],
  shirtColor: ["tug", "look", "flex", "shrug"],
  shirtStyle: ["tug", "flex", "dance", "shrug", "spin"],
  pantsColor: ["hitch", "dance", "look", "tongue"],
  bottomStyle: ["hitch", "dance", "spin", "hop"],
  shoeStyle: ["shoes", "tap", "hop"],
  accessory: ["nod", "wink", "shrug"],
  height: ["stretch", "hop", "shrug"],
  build: ["flex", "dance", "hop"],
  backdrop: ["wave", "wink", "tongue", "cheer"],
};
const HATS: readonly AvatarMove[] = ["hat", "wink", "nod"];
const WORN: Record<string, readonly AvatarMove[]> = {
  glasses: ["glasses", "wink", "nod"], sunglasses: ["glasses", "pout", "nod"], scarf: ["scarf", "wink"], backpack: ["behind", "hop"], headphones: ["dance", "nod"],
  cap: HATS, beanie: HATS, sunhat: HATS, tophat: HATS, crown: ["hat", "pout", "wink"], flower: ["comb", "wink", "cheeks"],
};

export class AvatarEditor {
  private readonly root = document.createElement("div");
  private readonly stageHost: HTMLElement;
  private readonly body: HTMLElement;
  private readonly undoButton: HTMLButtonElement;
  private stage: AvatarPreviewStage | null = null;
  private config: AvatarConfig | null = null;
  private lately: AvatarMove[] = [];
  private opts: AvatarEditorOptions | null = null;
  private topic: Topic = TOPICS[0]!;
  private past: AvatarConfig[] = [];
  private thumbTimer = 0;
  private cameFrom: Element | null = null;

  /** Again a moment later: phones report the size before they have finished turning. */
  private readonly onResize = (): void => {
    this.stage?.resize();
    window.setTimeout(() => this.stage?.resize(), 350);
  };

  constructor(parent: HTMLElement) {
    this.root.id = "avatar-editor";
    this.root.hidden = true;
    this.root.innerHTML = `
      <section class="fe" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="fe-title">
        <header class="fe-head">
          <div><h2 id="fe-title"></h2><p></p></div>
          <button type="button" class="fe-close" data-act="cancel" aria-label="Schließen, ohne zu speichern">${svg('<path d="M6 6l12 12M18 6L6 18"/>')}</button>
        </header>
        <div class="fe-show">
          <div class="fe-stage" aria-hidden="true"></div>
          <button type="button" class="fe-undo" data-act="undo" aria-label="Letzte Änderung zurücknehmen">${svg('<path d="M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11H9"/>')}</button>
          <button type="button" class="fe-dice" data-act="random" aria-label="Alles auswürfeln">${DICE}<b>Alles neu</b></button>
        </div>
        <div class="fe-tabs" role="tablist">${TOPICS.map((t) => `<button type="button" role="tab" id="fe-tab-${t.id}" aria-controls="fe-body" data-topic="${t.id}">${t.icon}<b>${t.label}</b></button>`).join("")}</div>
        <div class="fe-body" id="fe-body" role="tabpanel"></div>
        <div class="fe-foot">
          <button type="button" class="fe-plain" data-act="cancel">Abbrechen</button>
          <button type="button" class="fe-save" data-act="confirm"></button>
        </div>
      </section>`;
    parent.append(this.root);
    this.stageHost = this.root.querySelector(".fe-stage")!;
    this.body = this.root.querySelector(".fe-body")!;
    this.undoButton = this.root.querySelector(".fe-undo")!;
    this.root.addEventListener("click", (ev) => this.onClick(ev.target as HTMLElement));
    this.root.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Escape") this.cancel();
      const step = ev.key === "ArrowRight" ? 1 : ev.key === "ArrowLeft" ? -1 : 0;
      if (step && (ev.target as HTMLElement).dataset.topic) {
        this.openTopic(TOPICS[(TOPICS.indexOf(this.topic) + step + TOPICS.length) % TOPICS.length]!);
        this.root.querySelector<HTMLElement>(`#fe-tab-${this.topic.id}`)!.focus();
      }
    });
  }

  open(options: AvatarEditorOptions): void {
    this.closeInternal();
    this.opts = options;
    this.config = { ...options.initial };
    this.past = [];
    this.cameFrom = document.activeElement;
    this.root.querySelector("h2")!.textContent = options.title;
    this.root.querySelector(".fe-head p")!.textContent = options.subtitle;
    this.root.querySelector(".fe-save")!.textContent = options.confirmLabel;
    this.root.hidden = false;
    this.stage = new AvatarPreviewStage(this.stageHost, this.config);
    this.openTopic(TOPICS[0]!);
    this.stage.play("wave");
    if (options.reveal && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.stage.look(WHOLE);
      this.stageHost.addEventListener("pointerdown", this.stopReveal);
      this.revealTimer = window.setTimeout(() => {
        if (!this.stage) return;
        this.stage.pace = 2.6;
        this.stage.look(this.topic.view);
      }, 1900);
    }
    this.undoButton.disabled = true;
    window.addEventListener("resize", this.onResize);
    this.root.querySelector<HTMLElement>(".fe")!.focus({ preventScroll: true });
  }

  private revealTimer = 0;
  /** Whoever is already choosing or turning the figure need not wait for the camera. */
  private readonly stopReveal = (): void => {
    window.clearTimeout(this.revealTimer);
    this.stageHost.removeEventListener("pointerdown", this.stopReveal);
    if (this.stage) this.stage.pace = 7;
  };

  isOpen(): boolean {
    return !this.root.hidden;
  }

  close(): void {
    this.closeInternal();
  }

  private onClick(target: HTMLElement): void {
    const button = target.closest("button");
    const config = this.config;
    if (!button || !config) return;
    const { act, topic, field, value } = button.dataset;
    if (act === "cancel") this.cancel();
    else if (act === "confirm") this.confirm();
    else if (act === "random") this.roll(button.dataset.part);
    else if (act === "undo") {
      const before = this.past.pop();
      if (before) this.show(before, "nod");
    } else if (topic) this.openTopic(TOPICS.find((t) => t.id === topic)!);
    else if (field) {
      if (field === "accessory" && !this.mayWear(button, value!)) return;
      const group = this.topic.groups.find((g) => g.field === field)!;
      const next = group.kind === "tiles" ? value! : Number(value);
      if (config[field as Field] === next) return;
      this.change({ ...config, [field]: next }, this.reaction(field as Field, String(next)));
    }
  }

  /** New random choice for everything, for the open topic or for the clothes; never the same as before. */
  private roll(part?: string): void {
    const config = this.config!;
    const fields = part === "clothes" ? CLOTHES : this.topic.groups.map((g) => g.field);
    for (let i = 0; i < 12; i += 1) {
      const dice = randomizeAvatar();
      const next = part ? { ...config, ...Object.fromEntries(fields.map((f) => [f, dice[f]])) } : dice;
      if (avatarKey(next) === avatarKey(config)) continue;
      this.change(next, part === "topic" ? this.reaction(this.topic.groups[this.topic.groups.length - 1]!.field, "") : this.pick(["spin", "dance", "cheer"]));
      return;
    }
  }

  /** What the figure does about a new choice: it fits the choice and is never the same twice in a row. */
  private reaction(field: Field, value: string): AvatarMove {
    return this.pick((field === "accessory" && WORN[value]) || REACTIONS[field] || ["nod", "look"]);
  }

  private pick(list: readonly AvatarMove[]): AvatarMove {
    const rest = list.filter((move) => !this.lately.includes(move));
    const move = rest.length > 0 ? rest[Math.floor(Math.random() * rest.length)]! : list.find((m) => m !== this.lately[0]) ?? list[0]!;
    this.lately = [move, ...this.lately].slice(0, 3);
    return move;
  }

  private change(next: AvatarConfig, move: AvatarMove | null): void {
    this.past.push(this.config!);
    if (this.past.length > 40) this.past.shift();
    this.show(next, move);
  }

  private show(next: AvatarConfig, move: AvatarMove | null): void {
    this.config = next;
    this.undoButton.disabled = this.past.length === 0;
    this.dressStage();
    if (move) this.stage?.play(move);
    this.markChosen();
    this.queueThumbs(180);
  }

  /** Under a hat nobody sees the hairstyle being chosen, so it comes off meanwhile. */
  private dressStage(): void {
    this.stopReveal();
    this.stage?.setConfig(this.topic.id === "hair" ? { ...this.config!, ...NO_HAT } : this.config!);
    this.stage?.look(this.topic.id === "extras" && BEHIND.has(this.config!.accessory) ? { ...this.topic.view, yaw: 2.6 } : this.topic.view);
  }

  private openTopic(topic: Topic): void {
    this.topic = topic;
    for (const tab of this.root.querySelectorAll<HTMLElement>("[data-topic]")) {
      const on = tab.dataset.topic === topic.id;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
    }
    this.body.setAttribute("aria-labelledby", `fe-tab-${topic.id}`);
    const dice = (part: string, label: string): string => `<button type="button" data-act="random" data-part="${part}" aria-label="${label} auswürfeln">${DICE}<b>${label}</b></button>`;
    this.body.innerHTML = `<div class="fe-rolls">${dice("topic", topic.roll)}${topic.clothes ? dice("clothes", "Alle Klamotten") : ""}</div>` + topic.groups.map((group) => `<div class="fe-group" role="group" aria-label="${group.label}"><h3>${group.label}<span></span></h3><div class="fe-${group.kind}">${
      group.kind === "tiles"
        ? group.options.map((o) => `<button type="button" data-field="${group.field}" data-value="${o.id}"><canvas width="168" height="168" aria-hidden="true"></canvas><b>${o.label}</b>${this.priceOf(group.field, o.id)}</button>`).join("")
        : group.options.map((o, i) => `<button type="button" data-field="${group.field}" data-value="${i}" aria-label="${o.label}" title="${o.label}" style="--sw:${o.hex}"></button>`).join("")
    }</div></div>`).join("");
    this.body.scrollTop = 0;
    this.dressStage();
    this.markChosen();
    this.queueThumbs(0);
  }

  private sure = "";

  private priceOf(field: string, id: string): string {
    const item = field === "accessory" ? shopItem(`w_${id}`) : undefined;
    return item && !wallet.owns(item.id) ? coins(item.price) : "";
  }

  /** Something from the shop: the first tap asks, the second one buys. True when it may be worn. */
  private mayWear(button: HTMLElement, id: string): boolean {
    const item = shopItem(`w_${id}`);
    if (!item || wallet.owns(item.id)) return true;
    const label = button.querySelector(".coins")!;
    if (wallet.coins < item.price) {
      label.textContent = `Dir fehlen ${item.price - wallet.coins}`;
      playSfx("reject");
      return false;
    }
    if (this.sure !== id) {
      this.sure = id;
      for (const other of this.body.querySelectorAll<HTMLElement>("[data-state]")) delete other.dataset.state;
      button.dataset.state = "sure";
      label.textContent = "Kaufen?";
      return false;
    }
    this.sure = "";
    if (wallet.buy(item.id) !== "ok") return false;
    playSfx("cash");
    delete button.dataset.state;
    label.remove();
    return true;
  }

  private markChosen(): void {
    const config = this.config!;
    const dress = config.shirtStyle === "dress";
    for (const button of this.body.querySelectorAll<HTMLButtonElement>("[data-field]")) {
      const field = button.dataset.field as Field;
      button.setAttribute("aria-pressed", String(String(config[field]) === button.dataset.value));
      button.disabled = dress && (field === "bottomStyle" || field === "pantsColor");
    }
    this.topic.groups.forEach((group, i) => {
      const name = this.body.children[i + 1]?.querySelector("h3 span");
      if (!name) return;
      const off = dress && (group.field === "bottomStyle" || group.field === "pantsColor");
      name.textContent = off ? "Das Kleid hat schon einen Rock" : group.kind === "swatches" ? group.options[config[group.field] as number]?.label ?? "" : "";
    });
  }

  /** One picture per frame: figures take a few milliseconds each and the big one should keep moving. */
  private queueThumbs(wait: number): void {
    window.clearTimeout(this.thumbTimer);
    const next = (): void => {
      const config = this.config;
      if (!config || this.root.hidden) return;
      for (const group of this.topic.groups) {
        if (group.kind !== "tiles") continue;
        const plain = group.field === "height" || group.field === "build" ? {} : FULL_BUILD;
        for (const button of this.body.querySelectorAll<HTMLElement>(`[data-field="${group.field}"]`)) {
          const id = button.dataset.value!;
          const look: AvatarConfig = { ...config, ...plain, ...group.hide, backdrop: 0, [group.field]: id };
          const key = avatarKey(look);
          if (button.dataset.drawn === key) continue;
          button.dataset.drawn = key;
          drawAvatarThumb(button.querySelector("canvas")!, look, typeof group.view === "function" ? group.view(id) : group.view);
          this.thumbTimer = window.setTimeout(next, 12);
          return;
        }
      }
    };
    this.thumbTimer = window.setTimeout(next, wait);
  }

  private cancel(): void {
    const done = this.opts?.onCancel;
    this.closeInternal();
    done?.();
  }

  private confirm(): void {
    const done = this.opts?.onConfirm;
    const result = this.config;
    this.closeInternal();
    if (result) done?.({ ...result });
  }

  private closeInternal(): void {
    window.clearTimeout(this.thumbTimer);
    this.stopReveal();
    window.removeEventListener("resize", this.onResize);
    this.stage?.dispose();
    this.stage = null;
    this.opts = null;
    this.config = null;
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.body.replaceChildren();
    if (this.cameFrom instanceof HTMLElement) this.cameFrom.focus({ preventScroll: true });
    this.cameFrom = null;
  }
}
