/**
 * HUD, scope overlay, touch aim stick, fire/scope/sneak buttons and catch card
 * for Phase 1 Hunting ("Jagen").
 */

import "./huntingUi.css";
import type { HuntingCatch } from "../walk/huntingStore.ts";

export interface HuntingHudSnapshot {
  windDeg: number;
  windPower: number;
  noiseLevel: "quiet" | "mid" | "loud";
  stockPct: number;
  period: "day" | "dusk" | "night";
  scoped: boolean;
  sneaking: boolean;
  chasingPredator: string | null;
}

export interface HuntingUiHooks {
  onFire: () => void;
  onToggleScope: () => void;
  onToggleSneak: () => void;
  onAimDelta: (dx: number, dy: number) => void;
}

export class HuntingUi {
  readonly root: HTMLElement;
  private readonly scopeEl: HTMLElement;
  private readonly windArrowEl: HTMLElement;
  private readonly noiseDotEl: HTMLElement;
  private readonly noiseTextEl: HTMLElement;
  private readonly stockTextEl: HTMLElement;
  private readonly periodTextEl: HTMLElement;
  private readonly scopeBtn: HTMLButtonElement;
  private readonly sneakBtn: HTMLButtonElement;
  private readonly fireBtn: HTMLButtonElement;
  private readonly alertEl: HTMLElement;
  private readonly cardEl: HTMLElement;
  private readonly flashEl: HTMLElement;
  private readonly aimStickEl: HTMLElement;
  private readonly aimKnobEl: HTMLElement;

  private aimPointer = -1;
  private aimX = 0;
  private aimY = 0;
  private cardTimer: ReturnType<typeof setTimeout> | null = null;
  private alertTimer: ReturnType<typeof setTimeout> | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly hooks: HuntingUiHooks) {
    this.root = document.createElement("div");
    this.root.id = "hunting-hud";
    this.root.className = "hunt-hud";
    this.root.hidden = true;
    this.root.innerHTML = [
      '<div class="hunt-scope" hidden><div class="hunt-scope-ring"></div></div>',
      '<div class="hunt-crosshair" aria-hidden="true"><i class="hunt-crosshair-dot"></i></div>',
      '<div class="hunt-flash" aria-hidden="true"></div>',
      '<div class="hunt-pill" role="status" aria-label="Jagd-Status">',
      '  <span class="hunt-pill-item" title="Windrichtung (Witterung)"><i class="hunt-wind-arrow">➤</i><span class="hunt-wind-label">Wind</span></span>',
      '  <span class="hunt-pill-item"><i class="hunt-noise-dot"></i><span class="hunt-noise-text">Leise</span></span>',
      '  <span class="hunt-pill-item"><span class="hunt-period-text">Tag</span></span>',
      '  <span class="hunt-pill-item"><span class="hunt-stock-text">Wild 100 %</span></span>',
      '</div>',
      '<div class="hunt-alert" hidden role="alert"></div>',
      '<div class="hunt-catch-card" hidden role="dialog" aria-label="Jagd-Fang"></div>',
      '<div class="hunt-controls">',
      '  <div class="hunt-btn-row">',
      '    <button type="button" class="hunt-btn hunt-btn-sneak" aria-pressed="false" title="Schleichen (C)">Schleichen</button>',
      '    <button type="button" class="hunt-btn hunt-btn-scope" aria-pressed="false" title="Zielfernrohr (Q / Rechtsklick)">Zielfernrohr</button>',
      '    <button type="button" class="hunt-btn hunt-btn-fire" title="Schuss (Klick)">Schuss</button>',
      '  </div>',
      '  <div class="hunt-aim-stick" aria-label="Zielen">',
      '    <i class="hunt-aim-knob"></i>',
      '    <span class="hunt-aim-label">Zielen</span>',
      '  </div>',
      '</div>',
      '<div class="hunt-hint">WASD: Gehen · Maus: Zielen · Klick: Schuss · Q / Rechtsklick: Zielfernrohr · C: Schleichen · J: Gewehr wegstecken</div>',
    ].join("\n");

    this.scopeEl = this.root.querySelector(".hunt-scope") as HTMLElement;
    this.windArrowEl = this.root.querySelector(".hunt-wind-arrow") as HTMLElement;
    this.noiseDotEl = this.root.querySelector(".hunt-noise-dot") as HTMLElement;
    this.noiseTextEl = this.root.querySelector(".hunt-noise-text") as HTMLElement;
    this.stockTextEl = this.root.querySelector(".hunt-stock-text") as HTMLElement;
    this.periodTextEl = this.root.querySelector(".hunt-period-text") as HTMLElement;
    this.scopeBtn = this.root.querySelector(".hunt-btn-scope") as HTMLButtonElement;
    this.sneakBtn = this.root.querySelector(".hunt-btn-sneak") as HTMLButtonElement;
    this.fireBtn = this.root.querySelector(".hunt-btn-fire") as HTMLButtonElement;
    this.alertEl = this.root.querySelector(".hunt-alert") as HTMLElement;
    this.cardEl = this.root.querySelector(".hunt-catch-card") as HTMLElement;
    this.flashEl = this.root.querySelector(".hunt-flash") as HTMLElement;
    this.aimStickEl = this.root.querySelector(".hunt-aim-stick") as HTMLElement;
    this.aimKnobEl = this.root.querySelector(".hunt-aim-knob") as HTMLElement;

    const stop = (e: Event) => e.stopPropagation();
    for (const el of [this.scopeBtn, this.sneakBtn, this.fireBtn, this.aimStickEl, this.cardEl]) {
      el.addEventListener("pointerdown", stop);
    }

    this.fireBtn.addEventListener("click", () => {
      this.fireBtn.blur();
      this.hooks.onFire();
    });
    this.scopeBtn.addEventListener("click", () => {
      this.scopeBtn.blur();
      this.hooks.onToggleScope();
    });
    this.sneakBtn.addEventListener("click", () => {
      this.sneakBtn.blur();
      this.hooks.onToggleSneak();
    });

    this.aimStickEl.addEventListener("pointerdown", (e: PointerEvent) => {
      this.aimPointer = e.pointerId;
      this.aimStickEl.setPointerCapture(e.pointerId);
      this.moveAimStick(e);
      e.preventDefault();
    });
    this.aimStickEl.addEventListener("pointermove", (e: PointerEvent) => {
      if (e.pointerId === this.aimPointer) this.moveAimStick(e);
    });
    const releaseAim = (e: PointerEvent) => {
      if (e.pointerId !== this.aimPointer) return;
      this.aimPointer = -1;
      this.aimX = 0;
      this.aimY = 0;
      this.aimKnobEl.style.transform = "";
    };
    this.aimStickEl.addEventListener("pointerup", releaseAim);
    this.aimStickEl.addEventListener("pointercancel", releaseAim);
    this.aimStickEl.addEventListener("lostpointercapture", releaseAim);

    document.body.append(this.root);
  }

  private moveAimStick(e: PointerEvent): void {
    const rect = this.aimStickEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > maxR && len > 0) {
      dx = (dx / len) * maxR;
      dy = (dy / len) * maxR;
    }
    this.aimX = dx / maxR;
    this.aimY = dy / maxR;
    this.aimKnobEl.style.transform = "translate(" + dx.toFixed(1) + "px, " + dy.toFixed(1) + "px)";
  }

  stepAimStick(dt: number, scoped: boolean): void {
    if (Math.abs(this.aimX) < 0.04 && Math.abs(this.aimY) < 0.04) return;
    const rate = scoped ? 1.15 : 2.35;
    this.hooks.onAimDelta(this.aimX * rate * dt, this.aimY * rate * dt);
  }

  show(): void {
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
    this.root.classList.remove("scoped");
    this.scopeEl.hidden = true;
    this.cardEl.hidden = true;
    this.alertEl.hidden = true;
    this.aimPointer = -1;
    this.aimX = 0;
    this.aimY = 0;
    this.aimKnobEl.style.transform = "";
  }

  update(snap: HuntingHudSnapshot): void {
    if (this.root.hidden) return;
    this.root.classList.toggle("scoped", snap.scoped);
    this.scopeEl.hidden = !snap.scoped;
    this.scopeBtn.classList.toggle("active", snap.scoped);
    this.scopeBtn.setAttribute("aria-pressed", String(snap.scoped));
    this.sneakBtn.classList.toggle("active", snap.sneaking);
    this.sneakBtn.setAttribute("aria-pressed", String(snap.sneaking));

    this.windArrowEl.style.transform = "rotate(" + Math.round(snap.windDeg) + "deg)";
    this.noiseDotEl.className = "hunt-noise-dot" + (snap.noiseLevel === "mid" ? " mid" : snap.noiseLevel === "loud" ? " loud" : "");
    this.noiseTextEl.textContent =
      snap.noiseLevel === "quiet" ? (snap.sneaking ? "Schleichen" : "Leise") : snap.noiseLevel === "mid" ? "Hörbar" : "Laut!";
    this.periodTextEl.textContent =
      snap.period === "dusk" ? "Dämmerung" : snap.period === "night" ? "Nacht" : "Tag";
    this.stockTextEl.textContent = "Wild " + Math.round(snap.stockPct) + " %";

    if (snap.chasingPredator && this.alertEl.hidden) {
      this.showAlert(snap.chasingPredator + " greift an! Ausweichen oder schießen!", 2400);
    }
  }

  pulseFlash(): void {
    this.flashEl.classList.add("on");
    if (this.flashTimer) clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => this.flashEl.classList.remove("on"), 120);
  }

  showAlert(text: string, ms = 3200): void {
    this.alertEl.textContent = text;
    this.alertEl.hidden = false;
    if (this.alertTimer) clearTimeout(this.alertTimer);
    this.alertTimer = setTimeout(() => {
      this.alertEl.hidden = true;
    }, ms);
  }

  showCatchCard(entry: HuntingCatch, totalOfSpecies: number): void {
    const badges: string[] = [];
    if (entry.isNewSpecies) badges.push('<span class="hunt-badge new">Neue Art!</span>');
    if (entry.isNewRecord) badges.push('<span class="hunt-badge">Rekord!</span>');
    this.cardEl.innerHTML =
      '<div class="hunt-catch-head">' +
      '<h3 class="hunt-catch-title">' + entry.name + "</h3>" +
      '<div class="hunt-catch-badges">' + badges.join("") + "</div>" +
      "</div>" +
      '<div class="hunt-catch-stats">' +
      '<div class="hunt-stat"><b>' + entry.weightKg.toFixed(1) + " kg</b><span>Gewicht</span></div>" +
      '<div class="hunt-stat"><b>' + entry.sizeCm + " cm</b><span>Größe</span></div>" +
      '<div class="hunt-stat"><b>' + entry.distanceM + " m</b><span>Distanz</span></div>" +
      "</div>" +
      '<div class="hunt-catch-foot">' +
      "<span>+" + entry.coins + " Taler · +" + entry.points + " Pkt. · #" + totalOfSpecies + "</span>" +
      '<button type="button" class="hunt-catch-close">OK</button>' +
      "</div>";
    this.cardEl.hidden = false;
    this.cardEl.querySelector(".hunt-catch-close")?.addEventListener("click", () => {
      this.cardEl.hidden = true;
    });
    if (this.cardTimer) clearTimeout(this.cardTimer);
    this.cardTimer = setTimeout(() => {
      this.cardEl.hidden = true;
    }, 5200);
  }
}
