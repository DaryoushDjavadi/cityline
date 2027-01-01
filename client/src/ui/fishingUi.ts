/**
 * UI for Player Fishing ("Angeln") and Tackle Shop ("Angelladen"):
 * - Bait Picker modal before casting
 * - Angelladen modal (buy better baits with Taler + Fangliste & Rekorde)
 * - Compact mobile-first active Fishing HUD (status, Reel button, Catch card)
 */
import "./fishingUi.css";
import {
  baitById,
  DEFAULT_BAIT_ID,
  FISH_SPECIES,
  FISHING_BAITS,
  ownedBaitIds,
  RARITY_LABEL,
  type FishRarity,
  type FishingOrigin,
  type FishingState,
} from "../../../shared/src/index.ts";
import { playSfx } from "../audio/sfx.ts";
import { wallet } from "../game/wallet.ts";
import type { FishingSnapshot } from "../walk/fishingMode.ts";
import { toolSvg } from "./buildMenu.ts";

const TACKLE_MARK = toolSvg("tackle_shop", "fish-head-icon");

export interface FishingUiHooks {
  getState: () => FishingState | undefined;
  hasTackleShop: () => boolean;
  onBuyBait: (baitId: string) => boolean;
  onCastWithBait: (baitId: string) => void;
  onRecast: (baitId: string) => void;
  onOpenBaitPicker: () => void;
  onReelHeld: (held: boolean) => void;
  onReelTap: () => void;
  onExit: () => void;
}

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const hexCss = (c: number): string => "#" + c.toString(16).padStart(6, "0");
const rarityClass = (r: FishRarity): string => (r === "legendary" ? "gold" : r === "rare" ? "red" : r === "uncommon" ? "teal" : "");

export class FishingUi {
  private readonly modal = document.createElement("div");
  private readonly hud = document.createElement("div");
  private selectedBait = DEFAULT_BAIT_ID;
  private modalKind: "none" | "picker" | "shop" = "none";
  private shopTab: "baits" | "records" = "baits";
  private pendingOrigin: FishingOrigin | null = null;
  private lastSnap: FishingSnapshot | null = null;
  private hudHtml = "";
  private hudPhase: FishingSnapshot["phase"] | null = null;
  private lastCatchFlags: { newSpecies: boolean; newRecord: boolean } = { newSpecies: false, newRecord: false };

  constructor(private readonly hooks: FishingUiHooks) {
    this.modal.className = "fish-modal";
    this.modal.hidden = true;
    this.modal.addEventListener("pointerdown", (e) => {
      if (e.target === this.modal) this.closeModal();
    });
    document.body.append(this.modal);

    this.hud.className = "fish-hud";
    this.hud.hidden = true;
    document.body.append(this.hud);
    const actionOf = (e: Event, selector: string): HTMLElement | null =>
      e.target instanceof Element ? e.target.closest<HTMLElement>(selector) : null;
    const release = () => {
      this.hud.querySelector("[data-act='reel']")?.classList.remove("held");
      this.hooks.onReelHeld(false);
    };
    this.hud.addEventListener("pointerdown", (e) => {
      const reel = actionOf(e, "[data-act='reel']");
      if (!reel) return;
      e.preventDefault();
      this.hooks.onReelTap();
      this.hooks.onReelHeld(true);
      this.hud.querySelector("[data-act='reel']")?.classList.add("held");
    });
    this.hud.addEventListener("pointerup", (e) => {
      if (actionOf(e, "[data-act='reel']")) release();
    });
    this.hud.addEventListener("pointercancel", (e) => {
      if (actionOf(e, "[data-act='reel']")) release();
    });
    this.hud.addEventListener("pointerout", (e) => {
      const reel = actionOf(e, "[data-act='reel']");
      if (reel && !(e.relatedTarget instanceof Node && reel.contains(e.relatedTarget))) release();
    });
    this.hud.addEventListener("click", (e) => {
      const act = actionOf(e, "[data-act]")?.dataset.act;
      if (act === "recast") {
        // Every new cast starts with the bait picker.
        if (this.lastSnap) this.openBaitPicker(this.lastSnap.origin);
      } else if (act === "picker") {
        this.hooks.onOpenBaitPicker();
      } else if (act === "records") {
        this.openShop("records");
      } else if (act === "exit") {
        this.hooks.onExit();
      }
    });
  }

  get modalOpen(): boolean {
    return !this.modal.hidden;
  }

  get currentBait(): string {
    const owned = ownedBaitIds(this.hooks.getState(), (id) => wallet.owns(id));
    if (!owned.includes(this.selectedBait)) this.selectedBait = owned[owned.length - 1] ?? DEFAULT_BAIT_ID;
    return this.selectedBait;
  }

  setCatchFlags(newSpecies: boolean, newRecord: boolean): void {
    this.lastCatchFlags = { newSpecies, newRecord };
    if (this.lastSnap?.phase === "caught") this.renderHud(this.lastSnap);
  }

  openBaitPicker(origin: FishingOrigin): void {
    this.pendingOrigin = origin;
    this.modalKind = "picker";
    const owned = ownedBaitIds(this.hooks.getState(), (id) => wallet.owns(id));
    if (!owned.includes(this.selectedBait)) this.selectedBait = owned[owned.length - 1] ?? DEFAULT_BAIT_ID;
    this.modal.hidden = false;
    this.renderModal();
  }

  openShop(tab: "baits" | "records" = "baits"): void {
    this.modalKind = "shop";
    this.shopTab = tab;
    this.modal.hidden = false;
    this.renderModal();
  }

  closeModal(): void {
    this.modalKind = "none";
    this.modal.hidden = true;
    this.modal.replaceChildren();
  }

  showHud(snap: FishingSnapshot): void {
    this.lastSnap = snap;
    this.hud.hidden = false;
    this.renderHud(snap);
  }

  hideHud(): void {
    this.lastSnap = null;
    this.hud.hidden = true;
    this.hud.replaceChildren();
    this.hudHtml = "";
    this.hudPhase = null;
  }

  private renderModal(): void {
    if (this.modalKind === "picker") this.renderPicker();
    else if (this.modalKind === "shop") this.renderShop();
  }

  private renderPicker(): void {
    const state = this.hooks.getState();
    const owned = new Set(ownedBaitIds(state, (id) => wallet.owns(id)));
    const hasShop = this.hooks.hasTackleShop();
    const origin = this.pendingOrigin;
    const sub = origin ? `Wurf: ${origin.dist} m (${origin.fromLabel})` : "Wähle deinen Köder";

    const rows = FISHING_BAITS.map((b) => {
      const isOwned = owned.has(b.id);
      const picked = isOwned && this.selectedBait === b.id;
      const luckPct = Math.round((b.luck - 1) * 100);
      return `
        <button type="button" class="fish-bait-row ${picked ? "picked" : ""} ${isOwned ? "" : "locked"}" data-bait="${b.id}" ${isOwned ? "" : "disabled"}>
          <span class="fish-bait-dot" style="background:${b.color}"></span>
          <span class="fish-bait-info">
            <span class="fish-bait-name">
              ${esc(b.name)}
              ${luckPct > 0 ? `<span class="fish-pill teal">+${luckPct}% Glück</span>` : `<span class="fish-pill">Basis</span>`}
            </span>
            <span class="fish-bait-meta">${esc(b.note)}</span>
          </span>
          <span>
            ${isOwned
              ? (picked ? `<span class="fish-pill red">Gewählt</span>` : `<span class="fish-pill">Wählen</span>`)
              : `<span class="fish-pill gold">${b.price} Taler</span>`}
          </span>
        </button>`;
    }).join("");

    this.modal.innerHTML = `
      <div class="fish-card" role="dialog" aria-label="Köder wählen">
        <div class="fish-head">
          <div class="fish-head-title">
            <h2 class="fish-head-mark">${TACKLE_MARK}<span>Köder wählen</span></h2>
            <span class="fish-head-sub">${esc(sub)}</span>
          </div>
          <div class="fish-head-right">
            <span class="fish-coins">${wallet.coins.toLocaleString("de-DE")} T</span>
            <button type="button" class="fish-x" data-act="close" aria-label="Schließen">×</button>
          </div>
        </div>
        <div class="fish-body">
          ${rows}
          ${!hasShop ? `<div class="fish-summary"><span>Tipp: Baue unter <b>Freizeit → Angelladen</b> ein Angelgeschäft für bessere Köder!</span></div>` : ""}
        </div>
        <div class="fish-foot">
          ${hasShop
            ? `<button type="button" class="fish-btn soft" data-act="shop">Angelladen</button>`
            : `<button type="button" class="fish-btn soft" data-act="records">Fangliste</button>`}
          <button type="button" class="fish-btn primary" data-act="cast">Auswerfen!</button>
        </div>
      </div>`;

    this.modal.querySelectorAll<HTMLButtonElement>("[data-bait]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.bait!;
        if (!owned.has(id)) return;
        this.selectedBait = id;
        playSfx("click");
        this.renderPicker();
      });
    });
    this.modal.querySelector("[data-act='close']")?.addEventListener("click", () => this.closeModal());
    this.modal.querySelector("[data-act='shop']")?.addEventListener("click", () => {
      playSfx("click");
      this.openShop("baits");
    });
    this.modal.querySelector("[data-act='records']")?.addEventListener("click", () => {
      playSfx("click");
      this.openShop("records");
    });
    this.modal.querySelector("[data-act='cast']")?.addEventListener("click", () => {
      const bait = this.currentBait;
      this.closeModal();
      this.hooks.onCastWithBait(bait);
    });
  }

  private renderShop(): void {
    const state = this.hooks.getState();
    const owned = new Set(ownedBaitIds(state, (id) => wallet.owns(id)));
    const caughtSpeciesCount = Object.keys(state?.records ?? {}).length;
    const totalCatches = state?.total ?? 0;

    let bodyHtml = "";
    if (this.shopTab === "baits") {
      bodyHtml = FISHING_BAITS.map((b) => {
        const isOwned = owned.has(b.id);
        const canAfford = wallet.coins >= b.price;
        const luckPct = Math.round((b.luck - 1) * 100);
        const speedPct = Math.round((b.biteSpeed - 1) * 100);
        return `
          <div class="fish-bait-row ${isOwned ? "picked" : ""}">
            <span class="fish-bait-dot" style="background:${b.color}"></span>
            <div class="fish-bait-info">
              <div class="fish-bait-name">
                ${esc(b.name)}
                ${luckPct > 0 ? `<span class="fish-pill teal">+${luckPct}% Glück</span>` : ""}
                ${speedPct > 0 ? `<span class="fish-pill gold">+${speedPct}% Biss</span>` : ""}
              </div>
              <div class="fish-bait-meta">${esc(b.note)}</div>
            </div>
            ${isOwned
              ? `<span class="fish-pill teal">Im Besitz ✓</span>`
              : `<button type="button" class="fish-btn primary" data-buy="${b.id}" ${canAfford ? "" : "disabled"}>${b.price} Taler</button>`}
          </div>`;
      }).join("");
    } else {
      const spRows = FISH_SPECIES.map((sp) => {
        const rec = state?.records[sp.id];
        return `
          <div class="fish-sp-row ${rec ? "" : "unseen"}">
            <span class="fish-sp-swatch" style="background:linear-gradient(135deg, ${hexCss(sp.color)}, ${hexCss(sp.accent)})"></span>
            <div class="fish-bait-info">
              <div class="fish-bait-name">
                ${esc(sp.name)}
                <span class="fish-pill ${rarityClass(sp.rarity)}">${RARITY_LABEL[sp.rarity]}</span>
              </div>
              <div class="fish-bait-meta">
                ${rec ? `Gefangen: ${rec.count}× · Wert ca. ${sp.coins} Taler` : `Noch nicht gefangen (${sp.minCm}–${sp.maxCm} cm)`}
              </div>
            </div>
            <div class="fish-sp-stats">
              ${rec ? `<div>${rec.maxCm.toFixed(1)} cm</div><div>${rec.maxKg.toFixed(2)} kg</div>` : "—"}
            </div>
          </div>`;
      }).join("");

      bodyHtml = `
        <div class="fish-summary">
          <span>Arten: ${caughtSpeciesCount} / ${FISH_SPECIES.length}</span>
          <span>Gesamt: ${totalCatches} Fische</span>
        </div>
        <div class="fish-species-grid">${spRows}</div>`;
    }

    this.modal.innerHTML = `
      <div class="fish-card" role="dialog" aria-label="Angelladen">
        <div class="fish-head">
          <div class="fish-head-title">
            <h2 class="fish-head-mark">${TACKLE_MARK}<span>Angelladen</span></h2>
            <span class="fish-head-sub">Bessere Köder für Taler & Fangliste</span>
          </div>
          <div class="fish-head-right">
            <span class="fish-coins">${wallet.coins.toLocaleString("de-DE")} T</span>
            <button type="button" class="fish-x" data-act="close" aria-label="Schließen">×</button>
          </div>
        </div>
        <div class="fish-tabs">
          <button type="button" class="fish-tab ${this.shopTab === "baits" ? "on" : ""}" data-tab="baits">Köder-Laden</button>
          <button type="button" class="fish-tab ${this.shopTab === "records" ? "on" : ""}" data-tab="records">Fangliste (${caughtSpeciesCount}/${FISH_SPECIES.length})</button>
        </div>
        <div class="fish-body">${bodyHtml}</div>
        <div class="fish-foot">
          <span class="fish-bait-meta">Fische fangen bringt dir Taler!</span>
          <button type="button" class="fish-btn soft" data-act="close">Schließen</button>
        </div>
      </div>`;

    this.modal.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.shopTab = btn.dataset.tab as "baits" | "records";
        playSfx("click");
        this.renderShop();
      });
    });
    this.modal.querySelectorAll<HTMLButtonElement>("[data-buy]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.buy!;
        if (this.hooks.onBuyBait(id)) {
          this.selectedBait = id;
          playSfx("cash");
          this.renderShop();
        } else {
          playSfx("reject");
        }
      });
    });
    this.modal.querySelectorAll("[data-act='close']").forEach((btn) => {
      btn.addEventListener("click", () => this.closeModal());
    });
  }

  private renderHud(snap: FishingSnapshot): void {
    const baitName = baitById(snap.baitId)?.name ?? "Regenwurm";
    let statusClass = "";
    let statusMain = "Warte auf Fische…";
    let statusSub = `${baitName} · ${snap.origin.dist} m (${snap.origin.fromLabel})`;

    if (snap.phase === "casting") {
      statusMain = "🎣 Wirft aus…";
    } else if (snap.phase === "bubbles") {
      statusClass = "bubbles";
      statusMain = "🫧 Luftblasen! Ein Fisch nähert sich…";
      statusSub = "Gleich beißt er an – mach dich bereit!";
    } else if (snap.phase === "bite") {
      statusClass = "bite";
      statusMain = "🎣 ANBISS! Jetzt einholen!";
      statusSub = "Tippe oder halte „Einholen!“ (oder Leertaste)";
    } else if (snap.phase === "reeling") {
      statusClass = snap.fishPulling ? "bite" : "bubbles";
      statusMain = snap.fishPulling ? "⚡ Fisch zieht! Kurz lockerlassen" : `🎣 Einholen… ${Math.round(snap.reelProgress * 100)} %`;
      statusSub = "Halten oder tippen (Leertaste / Button)";
    } else if (snap.phase === "caught") {
      statusMain = "🏆 Gefangen!";
    } else if (snap.phase === "escaped") {
      statusMain = "💨 Der Fisch ist entkommen!";
      statusSub = "Kein Problem – einfach nochmal auswerfen.";
    }

    let bottomHtml = "";
    if (snap.phase === "bite" || snap.phase === "reeling") {
      const pct = Math.round(snap.reelProgress * 100);
      const tens = Math.round(snap.tension * 100);
      bottomHtml = `
        <div class="fish-reel-box">
          ${snap.phase === "reeling" ? `
            <div class="fish-bar-track"><div class="fish-bar-fill" style="width:${pct}%"></div></div>
            <div class="fish-tension-track"><div class="fish-tension-fill ${tens > 70 ? "hot" : ""}" style="width:${tens}%"></div></div>
          ` : ""}
          <button type="button" class="fish-reel-btn" data-act="reel">
            ${snap.phase === "bite" ? "🎣 JETZT EINHOLEN!" : snap.fishPulling ? "⚡ Kurz lockerlassen…" : `🎣 Einholen (${pct}%)`}
          </button>
        </div>`;
    } else if (snap.phase === "caught" && snap.lastCatch) {
      const c = snap.lastCatch;
      const flags = [
        this.lastCatchFlags.newSpecies ? `<span class="fish-pill teal">✨ Neue Art!</span>` : "",
        this.lastCatchFlags.newRecord ? `<span class="fish-pill gold">🏆 Neuer Rekord!</span>` : "",
      ].filter(Boolean).join(" ");
      bottomHtml = `
        <div class="fish-catch-card">
          <div class="fish-catch-title">${esc(c.species.name)}</div>
          <div><span class="fish-pill ${rarityClass(c.species.rarity)}">${RARITY_LABEL[c.species.rarity]}</span> ${flags}</div>
          <div class="fish-catch-stats">
            <span>📏 ${c.cm.toFixed(1)} cm</span>
            <span>⚖️ ${c.kg.toFixed(2)} kg</span>
            <span class="fish-coins">+${c.coins} Taler</span>
          </div>
          <div class="fish-catch-actions">
            <button type="button" class="fish-btn primary" data-act="recast">Nochmal werfen</button>
            <button type="button" class="fish-btn teal" data-act="picker">Köder wechseln</button>
            <button type="button" class="fish-btn soft" data-act="records">Fangliste</button>
            <button type="button" class="fish-btn soft" data-act="exit">Beenden</button>
          </div>
        </div>`;
    } else {
      bottomHtml = `
        <div class="fish-bar">
          <button type="button" class="fish-btn primary" data-act="recast">Neu werfen</button>
          <button type="button" class="fish-btn teal" data-act="picker">Köder</button>
          <button type="button" class="fish-btn soft" data-act="records">Fangliste</button>
          <button type="button" class="fish-btn soft" data-act="exit">Beenden</button>
        </div>`;
    }

    const html = `
      <div class="fish-status ${statusClass}">
        <div class="fish-status-main">${statusMain}</div>
        <div class="fish-status-sub">${esc(statusSub)}</div>
      </div>
      <div class="fish-bottom">${bottomHtml}</div>`;

    if (html === this.hudHtml) return;
    this.hudHtml = html;
    const held = !!this.hud.querySelector("[data-act='reel'].held");
    if ((snap.phase === "bite" || snap.phase === "reeling") && this.hudPhase === snap.phase) {
      // Keep the reel button under the finger while progress changes.
      const setText = (selector: string, value: string) => {
        const el = this.hud.querySelector(selector);
        if (el && el.textContent !== value) el.textContent = value;
      };
      const pct = Math.round(snap.reelProgress * 100);
      const tens = Math.round(snap.tension * 100);
      this.hud.querySelector(".fish-status")!.className = ("fish-status " + statusClass).trimEnd();
      setText(".fish-status-main", statusMain);
      setText(".fish-status-sub", statusSub);
      const fill = this.hud.querySelector<HTMLElement>(".fish-bar-fill");
      const tension = this.hud.querySelector<HTMLElement>(".fish-tension-fill");
      if (fill) fill.style.width = pct + "%";
      if (tension) {
        tension.style.width = tens + "%";
        tension.classList.toggle("hot", tens > 70);
      }
      setText("[data-act='reel']", snap.phase === "bite" ? "🎣 JETZT EINHOLEN!" : snap.fishPulling ? "⚡ Kurz lockerlassen…" : "🎣 Einholen (" + pct + "%)");
      return;
    }
    this.hudPhase = snap.phase;
    this.hud.innerHTML = html;
    if (held) this.hud.querySelector("[data-act='reel']")?.classList.add("held");
  }
}
