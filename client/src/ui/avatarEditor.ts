/** 0.197 / 0.202: Parkschild-styled modular expressive Character Editor (mobile-first for iPhone 11 375x812). */

import { AvatarPreviewStage } from "../render/avatarBuilder.ts";
import {
  AVATAR_ACCESSORIES,
  AVATAR_BACKDROPS,
  AVATAR_BOTTOM_STYLES,
  AVATAR_BUILDS,
  AVATAR_HEIGHTS,
  AVATAR_SHOE_STYLES,
  AVATAR_EXPRESSIONS,
  AVATAR_FACIAL_DETAILS,
  AVATAR_HAIR_COLORS,
  AVATAR_HAIR_STYLES,
  AVATAR_PANTS_COLORS,
  AVATAR_SHIRT_COLORS,
  AVATAR_SHIRT_STYLES,
  AVATAR_SKINS,
  randomizeAvatar,
  type AvatarConfig,
  type SwatchOption,
} from "./avatarConfig.ts";

type EditorTab = "head" | "outfit" | "extras";

export interface AvatarEditorOptions {
  title: string;
  subtitle: string;
  confirmLabel: string;
  initial: AvatarConfig;
  onConfirm: (config: AvatarConfig) => void;
  onCancel: () => void;
}

const SVG_DICE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/></svg>';

export class AvatarEditor {
  private readonly root: HTMLDivElement;
  private stage: AvatarPreviewStage | null = null;
  private config: AvatarConfig | null = null;
  private tab: EditorTab = "head";
  private opts: AvatarEditorOptions | null = null;
  private readonly titleEl: HTMLElement;
  private readonly subEl: HTMLElement;
  private readonly stageHost: HTMLDivElement;
  private readonly tabsEl: HTMLDivElement;
  private readonly bodyEl: HTMLDivElement;
  private readonly confirmBtn: HTMLButtonElement;
  /** Again a moment later: phones report the size before they have finished turning. */
  private readonly onResize = () => {
    this.stage?.resize();
    window.setTimeout(() => this.stage?.resize(), 350);
  };

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "avatar-editor";
    this.root.className = "av-backdrop";
    this.root.hidden = true;
    this.root.innerHTML = `
      <section class="av-modal" role="dialog" aria-modal="true" aria-labelledby="av-title">
        <header class="av-head">
          <div class="av-head-copy">
            <p class="av-kicker" id="av-sub">Charakter</p>
            <h2 id="av-title">Dein Charakter</h2>
          </div>
          <button type="button" class="av-close" data-av-act="cancel" aria-label="Abbrechen">&times;</button>
        </header>
        <div class="av-stage-wrap">
          <div class="av-stage" id="av-stage"></div>
          <button type="button" class="av-rand-btn" data-av-act="random">${SVG_DICE}<span>Zufällig</span></button>
          <span class="av-drag-hint">Zum Drehen ziehen</span>
        </div>
        <div class="av-tabs" role="tablist">
          <button type="button" role="tab" class="av-tab on" data-av-tab="head" aria-selected="true">Gesicht &amp; Haare</button>
          <button type="button" role="tab" class="av-tab" data-av-tab="outfit" aria-selected="false">Kleidung</button>
          <button type="button" role="tab" class="av-tab" data-av-tab="extras" aria-selected="false">Extras</button>
        </div>
        <div class="av-body"></div>
        <div class="av-foot">
          <button type="button" class="av-btn-secondary" data-av-act="cancel">Zurück</button>
          <button type="button" class="av-btn-primary" data-av-act="confirm">Speichern</button>
        </div>
      </section>
    `;
    parent.append(this.root);

    this.titleEl = this.root.querySelector("#av-title")!;
    this.subEl = this.root.querySelector("#av-sub")!;
    this.stageHost = this.root.querySelector("#av-stage")!;
    this.tabsEl = this.root.querySelector(".av-tabs")!;
    this.bodyEl = this.root.querySelector(".av-body")!;
    this.confirmBtn = this.root.querySelector('button[data-av-act="confirm"]')!;

    this.root.addEventListener("click", (ev) => {
      const target = ev.target as HTMLElement;
      const actBtn = target.closest<HTMLButtonElement>("button[data-av-act]");
      if (actBtn) {
        const act = actBtn.dataset.avAct;
        if (act === "cancel") this.cancel();
        else if (act === "confirm") this.confirm();
        else if (act === "random" && this.config) {
          this.config = randomizeAvatar();
          this.stage?.setConfig(this.config);
          this.renderOptions();
        }
        return;
      }
      const tabBtn = target.closest<HTMLButtonElement>("button[data-av-tab]");
      if (tabBtn && tabBtn.dataset.avTab) {
        this.tab = tabBtn.dataset.avTab as EditorTab;
        this.updateTabs();
        this.renderOptions();
      }
    });
  }

  open(options: AvatarEditorOptions): void {
    this.closeInternal();
    this.opts = options;
    this.config = { ...options.initial };
    this.tab = "head";
    this.titleEl.textContent = options.title;
    this.subEl.textContent = options.subtitle;
    this.confirmBtn.textContent = options.confirmLabel;
    this.root.hidden = false;
    this.updateTabs();
    this.renderOptions();
    this.stage = new AvatarPreviewStage(this.stageHost, this.config);
    window.addEventListener("resize", this.onResize);
    requestAnimationFrame(() => this.stage?.resize());
  }

  isOpen(): boolean {
    return !this.root.hidden;
  }

  close(): void {
    this.closeInternal();
  }

  private cancel(): void {
    const cb = this.opts?.onCancel;
    this.closeInternal();
    cb?.();
  }

  private confirm(): void {
    const cb = this.opts?.onConfirm;
    const result = this.config ? { ...this.config } : null;
    this.closeInternal();
    if (result) cb?.(result);
  }

  private closeInternal(): void {
    window.removeEventListener("resize", this.onResize);
    this.stage?.dispose();
    this.stage = null;
    this.root.hidden = true;
    this.opts = null;
  }

  private updateTabs(): void {
    for (const btn of this.tabsEl.querySelectorAll<HTMLButtonElement>("button[data-av-tab]")) {
      const on = btn.dataset.avTab === this.tab;
      btn.classList.toggle("on", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    }
  }

  private renderOptions(): void {
    const cfg = this.config;
    if (!cfg) return;
    const nodes: HTMLElement[] = [];

    const makeSwatchGroup = (label: string, options: readonly SwatchOption[], selected: number, onPick: (idx: number) => void) => {
      const group = document.createElement("div");
      group.className = "av-group";
      const h = document.createElement("span");
      h.className = "av-group-label";
      h.textContent = label;
      const row = document.createElement("div");
      row.className = "av-swatches";
      options.forEach((opt, idx) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = idx === selected ? "av-swatch on" : "av-swatch";
        b.style.setProperty("--sw", opt.hex);
        b.setAttribute("aria-label", `${label}: ${opt.label}`);
        b.setAttribute("aria-pressed", idx === selected ? "true" : "false");
        b.title = opt.label;
        b.addEventListener("click", () => {
          onPick(idx);
          this.stage?.setConfig(cfg);
          this.renderOptions();
        });
        row.append(b);
      });
      group.append(h, row);
      return group;
    };

    const makePillGroup = <T extends string>(label: string, options: readonly { id: T; label: string }[], selected: T, onPick: (id: T) => void) => {
      const group = document.createElement("div");
      group.className = "av-group";
      const h = document.createElement("span");
      h.className = "av-group-label";
      h.textContent = label;
      const row = document.createElement("div");
      row.className = "av-pills";
      for (const opt of options) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = opt.id === selected ? "av-pill on" : "av-pill";
        b.textContent = opt.label;
        b.setAttribute("aria-pressed", opt.id === selected ? "true" : "false");
        b.addEventListener("click", () => {
          onPick(opt.id);
          this.stage?.setConfig(cfg);
          this.renderOptions();
        });
        row.append(b);
      }
      group.append(h, row);
      return group;
    };

    if (this.tab === "head") {
      nodes.push(
        makePillGroup("Ausdruck", AVATAR_EXPRESSIONS, cfg.expression, (id) => { cfg.expression = id; }),
        makePillGroup("Gesichtsdetail", AVATAR_FACIAL_DETAILS, cfg.facialDetail, (id) => { cfg.facialDetail = id; }),
        makeSwatchGroup("Hautton", AVATAR_SKINS, cfg.skin, (i) => { cfg.skin = i; }),
        makePillGroup("Frisur", AVATAR_HAIR_STYLES, cfg.hairStyle, (id) => { cfg.hairStyle = id; }),
        makeSwatchGroup("Haarfarbe", AVATAR_HAIR_COLORS, cfg.hairColor, (i) => { cfg.hairColor = i; }),
      );
    } else if (this.tab === "outfit") {
      nodes.push(
        makePillGroup("Oberteil", AVATAR_SHIRT_STYLES, cfg.shirtStyle, (id) => { cfg.shirtStyle = id; }),
        makeSwatchGroup("Oberteil-Farbe", AVATAR_SHIRT_COLORS, cfg.shirtColor, (i) => { cfg.shirtColor = i; }),
        makePillGroup("Unterteil", AVATAR_BOTTOM_STYLES, cfg.bottomStyle, (id) => { cfg.bottomStyle = id; }),
        makeSwatchGroup("Hosenfarbe", AVATAR_PANTS_COLORS, cfg.pantsColor, (i) => { cfg.pantsColor = i; }),
        makePillGroup("Schuhe", AVATAR_SHOE_STYLES, cfg.shoeStyle, (id) => { cfg.shoeStyle = id; }),
      );
    } else {
      nodes.push(
        makePillGroup("Statur", AVATAR_BUILDS, cfg.build, (id) => { cfg.build = id; }),
        makePillGroup("Größe", AVATAR_HEIGHTS, cfg.height, (id) => { cfg.height = id; }),
        makePillGroup("Accessoire", AVATAR_ACCESSORIES, cfg.accessory, (id) => { cfg.accessory = id; }),
        makeSwatchGroup("Portrait-Hintergrund", AVATAR_BACKDROPS, cfg.backdrop, (i) => { cfg.backdrop = i; }),
      );
    }

    this.bodyEl.replaceChildren(...nodes);
  }
}
