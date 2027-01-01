/**
 * Hunting ("Jagen") HUD, scope overlay, catch card & Jagdladen (shop).
 * Mobile-first (375x812 touch buttons + aim stick) & PC keyboard/mouse.
 * Styled in Cityline Modellbau palette (docs/STYLE.md).
 */
import "./huntingUi.css";
import {
  HUNTING_CAMOS,
  HUNTING_LURES,
  HUNTING_SCOPES,
  HUNTING_SPECIES,
  HUNTING_WEAPONS,
  type HuntingCamoId,
  type HuntingCatch,
  type HuntingGearDef,
  type HuntingGearId,
  type HuntingLureId,
  type HuntingScopeId,
  type ForesterJobState,
  type HuntingRecord,
  type HuntingWeaponId,
} from "../walk/huntingStore.ts";

export interface HuntingTrack {
  /** Known only with the dog. */
  name: string | null;
  distM: number;
  /** Place on the screen in pixels, just above the animal. Null: outside the picture. */
  at: { x: number; y: number } | null;
  /** Shortest way to turn: negative is left, in radians. */
  turn: number;
  inRange: boolean;
}

export interface HuntingHudSnapshot {
  windDeg: number;
  windStrength: number;
  noiseLevel: "quiet" | "mid" | "loud";
  stockPct: number;
  scoped: boolean;
  sneaking: boolean;
  weaponShortName: string;
  scopeZoomLabel: string;
  camoActive: boolean;
  hasLure: boolean;
  lureActive: boolean;
  lureCooldownSec: number;
  chasingPredator: string | null;
  dogActive: boolean;
  /** The nearest animal, null when none is close enough to be noticed. */
  track: HuntingTrack | null;
  nearStand: boolean;
  onStand: boolean;
}

export interface HuntingShopSnapshot {
  coins: number;
  owned: readonly HuntingGearId[];
  weaponId: HuntingWeaponId;
  scopeId: HuntingScopeId;
  lureId: HuntingLureId;
  camoId: HuntingCamoId;
  records: Partial<Record<string, HuntingRecord>>;
  totalCaught: number;
  hasButcher: boolean;
  jobs: readonly ForesterJobState[];
  boarRaidActive: boolean;
  boarRaidLeft: number;
}

export interface HuntingUiHooks {
  onFire: () => void;
  onToggleScope: () => void;
  onToggleSneak: () => void;
  onCycleWeapon: () => void;
  onUseLure: () => void;
  onToggleDog: () => void;
  onToggleStand: () => void;
  onBuyGear: (id: HuntingGearId) => { ok: boolean; reason?: string };
  onEquipGear: (id: HuntingGearId) => boolean;
  getShopSnapshot: () => HuntingShopSnapshot;
  /** The view keeps turning, in radians. */
  onAimDelta: (dxRad: number, dyRad: number) => void;
  /** The finger moved by this many pixels. */
  onAimDrag: (dx: number, dy: number) => void;
}

/** How far the finger may pull before the view keeps turning, in pixels. */
const AIM_RIM = 44;

type ShopTab = "weapons" | "scopes" | "stealth" | "records";

export class HuntingUi {
  private readonly root: HTMLDivElement;
  private readonly scopeEl: HTMLDivElement;
  private readonly scopeZoomEl: HTMLSpanElement;
  private readonly windArrowEl: HTMLSpanElement;
  private readonly windTextEl: HTMLSpanElement;
  private readonly noiseDotEl: HTMLSpanElement;
  private readonly noiseTextEl: HTMLSpanElement;
  private readonly gearTextEl: HTMLSpanElement;
  private readonly stockTextEl: HTMLSpanElement;
  private readonly scopeBtn: HTMLButtonElement;
  private readonly bagBtn: HTMLButtonElement;
  private readonly sneakBtn: HTMLButtonElement;
  private readonly weaponBtn: HTMLButtonElement;
  private readonly lureBtn: HTMLButtonElement;
  private readonly dogBtn: HTMLButtonElement;
  private readonly standBtn: HTMLButtonElement;
  private readonly trackEl: HTMLDivElement;
  private trackText = "";
  private trackHalf = 70;
  private readonly shopBtn: HTMLButtonElement;
  private readonly fireBtn: HTMLButtonElement;
  private readonly alertEl: HTMLDivElement;
  private readonly cardEl: HTMLDivElement;
  private readonly flashEl: HTMLDivElement;
  private readonly crossEl: HTMLDivElement;
  private readonly aimStickEl: HTMLDivElement;
  private readonly aimKnobEl: HTMLDivElement;
  private readonly shopBackdropEl: HTMLDivElement;
  private readonly shopCoinsEl: HTMLSpanElement;
  private readonly shopListEl: HTMLDivElement;
  private readonly shopMsgEl: HTMLDivElement;
  private readonly shopTabs: Record<ShopTab, HTMLButtonElement>;

  private activeTab: ShopTab = "weapons";
  private aimPointerId: number | null = null;
  private aimFromX = 0;
  private aimFromY = 0;
  private aimLastX = 0;
  private aimLastY = 0;
  private aimVecX = 0;
  private aimVecY = 0;
  private alertTimer: ReturnType<typeof setTimeout> | null = null;
  private cardTimer: ReturnType<typeof setTimeout> | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | null = null;
  private shopMsgTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly hooks: HuntingUiHooks) {
    this.root = document.createElement("div");
    this.root.className = "hunt-hud";
    this.root.hidden = true;
    this.root.innerHTML = [
      '<div class="hunt-scope" hidden><div class="hunt-scope-ring"><span class="hunt-scope-zoom">4×</span></div></div>',
      '<div class="hunt-crosshair"><span class="hunt-crosshair-dot"></span><i class="hunt-hitmark"></i></div>',
      '<div class="hunt-flash"></div>',
      '<div class="hunt-pill" aria-live="polite">',
      '  <span class="hunt-pill-item"><span class="hunt-wind-arrow">↑</span><span class="hunt-wind-text">Wind</span></span>',
      '  <span class="hunt-pill-item"><span class="hunt-noise-dot"></span><span class="hunt-noise-text">Leise</span></span>',
      '  <span class="hunt-pill-item hunt-gear-text">Gewehr · 4×</span>',
      '  <span class="hunt-pill-item">Wild: <span class="hunt-stock-text">100%</span></span>',
      "</div>",
      '<div class="hunt-track" hidden><i></i><b></b><span></span></div>',
      '<div class="hunt-alert" hidden></div>',
      '<div class="hunt-catch-card" hidden></div>',
      '<div class="hunt-hint"><b>Linke Maustaste: Schießen</b> · Rechte Maustaste oder Q: Zielfernrohr · C: Schleichen · L: Locken · H: Hund · E: Hochsitz · 1-4: Waffe · J: Wegstecken</div>',
      '<div class="hunt-controls">',
      '  <div class="hunt-btn-row hunt-btn-row-sub">',
      '    <button type="button" class="hunt-btn hunt-btn-sm hunt-btn-weapon" title="Waffe wechseln (1-4)">Gewehr</button>',
      '    <button type="button" class="hunt-btn hunt-btn-sm hunt-btn-dog" title="Jagdhund rufen (H)">Hund</button>',
      '    <button type="button" class="hunt-btn hunt-btn-sm hunt-btn-lure" hidden title="Lockmittel auslösen (L)">Locken</button>',
      '    <button type="button" class="hunt-btn hunt-btn-sm hunt-btn-shop" title="Jagdladen (Taler)">Jagdladen</button>',
      "  </div>",
      '  <div class="hunt-btn-row hunt-btn-row-main">',
      '    <button type="button" class="hunt-btn hunt-btn-stand" hidden title="Auf Hochsitz klettern / absteigen (E)">Hochsitz</button>',
      '    <button type="button" class="hunt-btn hunt-btn-bag" aria-expanded="false">Tasche</button>',
      '    <button type="button" class="hunt-btn hunt-btn-sneak" aria-pressed="false">Schleichen</button>',
      '    <button type="button" class="hunt-btn hunt-btn-scope" aria-pressed="false">Optik</button>',
      "  </div>",
      '  <div class="hunt-btn-row hunt-aim-row">',
      '    <button type="button" class="hunt-btn hunt-btn-fire">Schuss</button>',
      '    <div class="hunt-aim-stick" aria-label="Zielen"><div class="hunt-aim-knob"></div><span class="hunt-aim-label">Zielen</span></div>',
      "  </div>",
      "</div>",
      '<div class="hunt-shop-backdrop" hidden>',
      '  <div class="hunt-shop-panel" role="dialog" aria-label="Jagdladen">',
      '    <div class="hunt-shop-head">',
      '      <div>',
      '        <h3 class="hunt-shop-title">Jagdladen</h3>',
      '        <div class="hunt-shop-sub">Nur mit Talern · wird mit der Stadt gespeichert</div>',
      "      </div>",
      '      <div class="hunt-shop-head-right">',
      '        <span class="hunt-shop-coins">0 Taler</span>',
      '        <button type="button" class="hunt-shop-close" aria-label="Schließen">✕</button>',
      "      </div>",
      "    </div>",
      '    <div class="hunt-shop-tabs">',
      '      <button type="button" class="hunt-shop-tab active" data-tab="weapons">Waffen</button>',
      '      <button type="button" class="hunt-shop-tab" data-tab="scopes">Optik</button>',
      '      <button type="button" class="hunt-shop-tab" data-tab="stealth">Tarn &amp; Lock</button>',
      '      <button type="button" class="hunt-shop-tab" data-tab="records">Rekorde</button>',
      "    </div>",
      '    <div class="hunt-shop-msg" hidden></div>',
      '    <div class="hunt-shop-list"></div>',
      "  </div>",
      "</div>",
    ].join("");
    document.body.appendChild(this.root);

    this.scopeEl = this.root.querySelector(".hunt-scope")!;
    this.scopeZoomEl = this.root.querySelector(".hunt-scope-zoom")!;
    this.windArrowEl = this.root.querySelector(".hunt-wind-arrow")!;
    this.windTextEl = this.root.querySelector(".hunt-wind-text")!;
    this.noiseDotEl = this.root.querySelector(".hunt-noise-dot")!;
    this.noiseTextEl = this.root.querySelector(".hunt-noise-text")!;
    this.gearTextEl = this.root.querySelector(".hunt-gear-text")!;
    this.stockTextEl = this.root.querySelector(".hunt-stock-text")!;
    this.scopeBtn = this.root.querySelector(".hunt-btn-scope")!;
    this.bagBtn = this.root.querySelector(".hunt-btn-bag")!;
    this.sneakBtn = this.root.querySelector(".hunt-btn-sneak")!;
    this.weaponBtn = this.root.querySelector(".hunt-btn-weapon")!;
    this.lureBtn = this.root.querySelector(".hunt-btn-lure")!;
    this.dogBtn = this.root.querySelector(".hunt-btn-dog")!;
    this.standBtn = this.root.querySelector(".hunt-btn-stand")!;
    this.trackEl = this.root.querySelector(".hunt-track")!;
    this.shopBtn = this.root.querySelector(".hunt-btn-shop")!;
    this.fireBtn = this.root.querySelector(".hunt-btn-fire")!;
    this.alertEl = this.root.querySelector(".hunt-alert")!;
    this.cardEl = this.root.querySelector(".hunt-catch-card")!;
    this.flashEl = this.root.querySelector(".hunt-flash")!;
    this.crossEl = this.root.querySelector(".hunt-crosshair")!;
    this.aimStickEl = this.root.querySelector(".hunt-aim-stick")!;
    this.aimKnobEl = this.root.querySelector(".hunt-aim-knob")!;
    this.shopBackdropEl = this.root.querySelector(".hunt-shop-backdrop")!;
    this.shopCoinsEl = this.root.querySelector(".hunt-shop-coins")!;
    this.shopListEl = this.root.querySelector(".hunt-shop-list")!;
    this.shopMsgEl = this.root.querySelector(".hunt-shop-msg")!;
    this.shopTabs = {
      weapons: this.root.querySelector('.hunt-shop-tab[data-tab="weapons"]')!,
      scopes: this.root.querySelector('.hunt-shop-tab[data-tab="scopes"]')!,
      stealth: this.root.querySelector('.hunt-shop-tab[data-tab="stealth"]')!,
      records: this.root.querySelector('.hunt-shop-tab[data-tab="records"]')!,
    };

    this.fireBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      // A finger has already fired on the way down
      if (e.detail > 0 && (e as PointerEvent).pointerType !== "mouse") return;
      this.hooks.onFire();
    });
    this.scopeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.hooks.onToggleScope();
    });
    this.sneakBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.hooks.onToggleSneak();
    });
    this.weaponBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.hooks.onCycleWeapon();
    });
    this.lureBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.hooks.onUseLure();
    });
    this.dogBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.hooks.onToggleDog();
    });
    this.standBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.hooks.onToggleStand();
    });
    this.shopBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.openBag(false);
      this.openShop();
    });
    this.bagBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.openBag(!this.root.classList.contains("bag-open"));
    });
    this.root.querySelector(".hunt-shop-close")!.addEventListener("click", (e) => {
      e.stopPropagation();
      this.closeShop();
    });
    this.shopBackdropEl.addEventListener("click", (e) => {
      if (e.target === this.shopBackdropEl) this.closeShop();
    });
    for (const [tab, btn] of Object.entries(this.shopTabs) as [ShopTab, HTMLButtonElement][]) {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.activeTab = tab;
        this.renderShop();
      });
    }

    this.wireAimStick();
  }

  /**
   * The view follows the finger one to one and stands still as soon as the finger does. Only a finger pushed past the
   * rim keeps the view turning. The trigger aims too, so nobody has to change fingers for the shot.
   */
  private wireAimStick(): void {
    for (const pad of [this.aimStickEl, this.fireBtn] as HTMLElement[]) {
      pad.addEventListener("pointerdown", (e) => {
        if (pad === this.fireBtn && e.pointerType === "mouse") return;
        e.stopPropagation();
        e.preventDefault();
        if (pad === this.fireBtn) this.hooks.onFire();
        if (this.aimPointerId !== null) return;
        this.aimPointerId = e.pointerId;
        this.aimFromX = this.aimLastX = e.clientX;
        this.aimFromY = this.aimLastY = e.clientY;
        try {
          pad.setPointerCapture(e.pointerId);
        } catch {
          // not capturable (synthetic)
        }
      });
      pad.addEventListener("pointermove", (e) => {
        if (this.aimPointerId !== e.pointerId) return;
        e.stopPropagation();
        this.hooks.onAimDrag(e.clientX - this.aimLastX, e.clientY - this.aimLastY);
        this.aimLastX = e.clientX;
        this.aimLastY = e.clientY;
        const dx = e.clientX - this.aimFromX;
        const dy = e.clientY - this.aimFromY;
        const len = Math.hypot(dx, dy) || 1;
        const over = Math.min(1, Math.max(0, len - AIM_RIM) / 30);
        this.aimVecX = (dx / len) * over;
        this.aimVecY = (dy / len) * over;
        const shown = Math.min(len, AIM_RIM) / len;
        if (pad === this.aimStickEl) this.aimKnobEl.style.transform = `translate(${dx * shown}px, ${dy * shown}px)`;
      });
      for (const end of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
        pad.addEventListener(end, (e) => {
          if (this.aimPointerId === e.pointerId) this.releaseAim();
        });
      }
    }
  }

  private releaseAim(): void {
    this.aimPointerId = null;
    this.aimVecX = 0;
    this.aimVecY = 0;
    this.aimKnobEl.style.transform = "";
  }

  private openBag(open: boolean): void {
    this.root.classList.toggle("bag-open", open);
    this.bagBtn.setAttribute("aria-expanded", String(open));
  }

  get isShopOpen(): boolean {
    return !this.shopBackdropEl.hidden;
  }

  openShop(tab?: ShopTab): void {
    if (tab) this.activeTab = tab;
    this.root.classList.add("shop-open");
    this.shopBackdropEl.hidden = false;
    this.shopMsgEl.hidden = true;
    this.renderShop();
  }

  closeShop(): void {
    this.root.classList.remove("shop-open");
    this.shopBackdropEl.hidden = true;
  }

  private flashShopMsg(text: string, isError = false): void {
    this.shopMsgEl.textContent = text;
    this.shopMsgEl.classList.toggle("err", isError);
    this.shopMsgEl.hidden = false;
    if (this.shopMsgTimer) clearTimeout(this.shopMsgTimer);
    this.shopMsgTimer = setTimeout(() => {
      this.shopMsgEl.hidden = true;
    }, 2600);
  }

  renderShop(): void {
    const snap = this.hooks.getShopSnapshot();
    const ownedSet = new Set<HuntingGearId>(snap.owned);
    this.shopCoinsEl.textContent = snap.coins.toLocaleString("de-DE") + " Taler";
    for (const [tab, btn] of Object.entries(this.shopTabs) as [ShopTab, HTMLButtonElement][]) {
      btn.classList.toggle("active", tab === this.activeTab);
    }

    if (this.activeTab === "records") {
      this.shopListEl.innerHTML = "";
      const summary = document.createElement("div");
      summary.className = "hunt-shop-meta";
      summary.style.padding = "2px 4px 4px";
      const speciesDone = Object.values(snap.records).filter((r) => r && r.count > 0).length;
      summary.textContent =
        "Erlegt gesamt: " +
        snap.totalCaught +
        " · Arten: " +
        speciesDone +
        "/" +
        HUNTING_SPECIES.length +
        (snap.hasButcher ? " · Metzgerei aktiv (Wild → Nahrung)" : " · Tipp: Bau eine Metzgerei für Nahrung");
      this.shopListEl.append(summary);

      // Daily Forester Jobs card
      if (snap.jobs.length > 0) {
        const jobHead = document.createElement("div");
        jobHead.className = "hunt-shop-meta";
        jobHead.style.padding = "4px 4px 2px";
        jobHead.textContent = "Förster-Tagesaufträge";
        this.shopListEl.append(jobHead);
        for (const j of snap.jobs) {
          const jRow = document.createElement("div");
          jRow.className = "hunt-shop-item" + (j.done ? " equipped" : "");
          jRow.innerHTML =
            '<div class="hunt-shop-info">' +
            '<div class="hunt-shop-name">' +
            j.def.title +
            (j.done ? ' <span class="hunt-badge new">Erledigt</span>' : "") +
            "</div>" +
            '<div class="hunt-shop-meta">Fortschritt: ' +
            j.progress +
            "/" +
            j.def.target +
            " · Belohnung: +" +
            j.def.rewardCoins +
            " Taler</div>" +
            "</div>";
          this.shopListEl.append(jRow);
        }
      }

      if (snap.boarRaidActive) {
        const raidRow = document.createElement("div");
        raidRow.className = "hunt-shop-item equipped";
        raidRow.innerHTML =
          '<div class="hunt-shop-info"><div class="hunt-shop-name">Flurschaden-Alarm! <span class="hunt-badge">Aktiv</span></div><div class="hunt-shop-desc">Noch ' +
          snap.boarRaidLeft +
          " Wildschwein(e) auf den Feldern — vertreib sie für +90 Taler!</div></div>";
        this.shopListEl.append(raidRow);
      }

      for (const sp of HUNTING_SPECIES) {
        const rec = snap.records[sp.kind];
        const row = document.createElement("div");
        row.className = "hunt-shop-item" + (rec ? " equipped" : "");
        const pct = rec ? (rec.maxWeightKg - sp.minWeightKg) / Math.max(0.1, sp.maxWeightKg - sp.minWeightKg) : -1;
        const trophy = !rec ? "—" : pct >= 0.75 ? "Gold" : pct >= 0.4 ? "Silber" : "Bronze";
        const info = document.createElement("div");
        info.className = "hunt-shop-info";
        info.innerHTML =
          '<div class="hunt-shop-name">' +
          sp.name +
          (rec ? ' <span class="hunt-badge' + (trophy === "Gold" ? "" : " new") + '">' + trophy + "</span>" : "") +
          "</div>" +
          '<div class="hunt-shop-desc">' +
          (rec
            ? "Rekord: " + rec.maxWeightKg.toFixed(1) + " kg · " + rec.maxSizeCm + " cm · " + rec.count + "× erlegt"
            : "Noch nicht erlegt (" + sp.minWeightKg + "–" + sp.maxWeightKg + " kg)") +
          "</div>";
        row.append(info);
        this.shopListEl.append(row);
      }
      return;
    }

    let items: readonly HuntingGearDef[] = [];
    if (this.activeTab === "weapons") items = HUNTING_WEAPONS;
    else if (this.activeTab === "scopes") items = HUNTING_SCOPES;
    else items = [...HUNTING_LURES.filter((l) => l.id !== "lure_none"), ...HUNTING_CAMOS];

    const isEquipped = (g: HuntingGearDef): boolean => {
      if (g.category === "weapon") return snap.weaponId === g.id;
      if (g.category === "scope") return snap.scopeId === g.id;
      if (g.category === "lure") return snap.lureId === g.id;
      return snap.camoId === g.id;
    };

    const statsLine = (g: HuntingGearDef): string => {
      if (g.category === "weapon") {
        return `Reichweite ${g.maxRange} m · Lautstärke ${g.noiseRadius} m`;
      }
      if (g.category === "scope") {
        return `Vergrößerung ${g.zoomLabel} · Sichtfeld ${g.fov}°`;
      }
      if (g.category === "lure") {
        return `Radius ${g.radius} m · ${g.durationSec} s aktiv · ${g.cooldownSec} s Pause`;
      }
      const pct = Math.round((1 - g.senseMult) * 100);
      return pct > 0 ? `−${pct} % Hör- &amp; Witterungsradius` : "Standard-Tarnung";
    };

    this.shopListEl.innerHTML = "";
    for (const g of items) {
      const owned = ownedSet.has(g.id);
      const active = isEquipped(g);
      const row = document.createElement("div");
      row.className = "hunt-shop-item" + (active ? " equipped" : "");
      const info = document.createElement("div");
      info.className = "hunt-shop-info";
      info.innerHTML =
        '<div class="hunt-shop-name">' +
        g.name +
        (active ? ' <span class="hunt-badge new">Aktiv</span>' : owned ? ' <span class="hunt-badge">Besitz</span>' : "") +
        "</div>" +
        '<div class="hunt-shop-desc">' + g.desc + "</div>" +
        '<div class="hunt-shop-meta">' + statsLine(g) + "</div>";

      const action = document.createElement("button");
      action.type = "button";
      action.className = "hunt-shop-act";
      if (active) {
        action.textContent = "Aktiv";
        action.disabled = true;
      } else if (owned) {
        action.textContent = "Ausrüsten";
        action.classList.add("equip");
        action.addEventListener("click", (e) => {
          e.stopPropagation();
          if (this.hooks.onEquipGear(g.id)) {
            this.flashShopMsg(g.name + " ausgerüstet.");
            this.renderShop();
          }
        });
      } else {
        const canAfford = snap.coins >= g.price;
        action.textContent = g.price + " Taler";
        if (!canAfford) action.classList.add("poor");
        action.addEventListener("click", (e) => {
          e.stopPropagation();
          const res = this.hooks.onBuyGear(g.id);
          if (res.ok) {
            this.flashShopMsg(g.name + " gekauft & ausgerüstet!");
            this.renderShop();
          } else {
            this.flashShopMsg(res.reason || "Nicht genug Taler.", true);
          }
        });
      }
      row.append(info, action);
      this.shopListEl.append(row);
    }
  }

  /** Keeps turning while the finger is past the rim. Runs before the camera is set, so nothing trails behind. */
  stepAimStick(dt: number, scoped: boolean, scopeSens = 0.42): void {
    if (this.root.hidden || (this.aimVecX === 0 && this.aimVecY === 0)) return;
    const speed = 2.4 * (scoped ? scopeSens : 1);
    this.hooks.onAimDelta(this.aimVecX * speed * dt, this.aimVecY * speed * 0.72 * dt);
  }

  show(): void {
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
    this.scopeEl.hidden = true;
    this.cardEl.hidden = true;
    this.alertEl.hidden = true;
    this.root.classList.remove("shop-open");
    this.shopBackdropEl.hidden = true;
    this.releaseAim();
    this.openBag(false);
  }

  update(snap: HuntingHudSnapshot): void {
    if (this.root.hidden) return;
    this.root.classList.toggle("scoped", snap.scoped);
    this.scopeEl.hidden = !snap.scoped;
    this.scopeZoomEl.textContent = snap.scopeZoomLabel;
    this.scopeBtn.classList.toggle("active", snap.scoped);
    this.scopeBtn.setAttribute("aria-pressed", String(snap.scoped));
    this.sneakBtn.classList.toggle("active", snap.sneaking);
    this.sneakBtn.setAttribute("aria-pressed", String(snap.sneaking));

    this.weaponBtn.textContent = snap.weaponShortName;
    this.gearTextEl.textContent =
      snap.weaponShortName + " · " + snap.scopeZoomLabel + (snap.camoActive ? " · Tarn" : "");

    this.dogBtn.classList.toggle("active", snap.dogActive);
    this.dogBtn.textContent = snap.dogActive ? "Hund ✓" : "Hund";
    this.standBtn.hidden = !snap.nearStand && !snap.onStand;
    this.standBtn.classList.toggle("active", snap.onStand);
    this.standBtn.textContent = snap.onStand ? "Absteigen" : "Hochsitz";
    this.paintTrack(snap.track);
    this.lureBtn.hidden = !snap.hasLure;
    if (snap.hasLure) {
      this.lureBtn.classList.toggle("active", snap.lureActive);
      this.lureBtn.disabled = snap.lureCooldownSec > 0 && !snap.lureActive;
      this.lureBtn.textContent = snap.lureActive
        ? "Lockt…"
        : snap.lureCooldownSec > 0
          ? "Lock " + Math.ceil(snap.lureCooldownSec) + "s"
          : "Locken";
    }

    this.windArrowEl.style.transform = `rotate(${Math.round(snap.windDeg)}deg)`;
    this.windTextEl.textContent = snap.windStrength > 0.7 ? "Stark" : snap.windStrength > 0.35 ? "Mäßig" : "Leicht";

    this.noiseDotEl.className = "hunt-noise-dot" + (snap.noiseLevel === "quiet" ? "" : " " + snap.noiseLevel);
    this.noiseTextEl.textContent = snap.noiseLevel === "loud" ? "Laut" : snap.noiseLevel === "mid" ? "Normal" : "Leise";
    this.stockTextEl.textContent = Math.round(snap.stockPct) + "%";

    if (snap.chasingPredator && this.alertEl.hidden) {
      this.showAlert(snap.chasingPredator + " greift an! Ausweichen oder schießen!", 2400);
    }
  }

  /** The sign hangs above the animal; if it is out of sight, it waits at the side to turn to. */
  private paintTrack(track: HuntingTrack | null): void {
    this.trackEl.hidden = !track;
    if (!track) return;
    const left = track.turn < 0;
    const side = track.at ? "on" : left ? "left" : "right";
    const text = `${track.name ?? "Wild"}|${track.distM}|${side}`;
    if (text !== this.trackText) {
      this.trackText = text;
      this.trackEl.querySelector("b")!.textContent = track.name ?? "Wild";
      this.trackEl.querySelector("span")!.textContent = `${track.distM} m`;
      this.trackEl.dataset.side = side;
      this.trackHalf = this.trackEl.offsetWidth / 2 + 10;
    }
    this.trackEl.classList.toggle("near", track.inRange);
    // Pushed down from the top edge the tip would point past the animal
    this.trackEl.classList.toggle("loose", track.at !== null && track.at.y < 150);
    const w = innerWidth;
    const h = innerHeight;
    const half = this.trackHalf;
    // On a low screen the small map is on the left above, the buttons on the right below
    const x = track.at ? Math.max(half, Math.min(w - half, track.at.x)) : left ? half : w - half;
    const y = track.at ? Math.max(150, Math.min(h - 40, track.at.y)) : h < 500 ? (left ? h * 0.57 : h * 0.36) : h * 0.42;
    this.trackEl.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
  }

  pulseFlash(): void {
    this.flashEl.classList.add("on");
    if (this.flashTimer) clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => this.flashEl.classList.remove("on"), 120);
  }

  /** The crosshair jumps apart with every shot; a hit shows four strokes. */
  pulseCross(hit: boolean): void {
    for (const name of ["fired", "hit"]) this.crossEl.classList.remove(name);
    void this.crossEl.offsetWidth; // Start the animation again
    this.crossEl.classList.add("fired");
    this.crossEl.classList.toggle("hit", hit);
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
    if (entry.kind === "white_stag") badges.push('<span class="hunt-badge">Legendär · Gold-Trophäe!</span>');
    if (entry.isNewRecord) badges.push('<span class="hunt-badge">Rekord!</span>');
    const bonus = entry.bonusCoins ?? 0;
    const bonusHtml =
      bonus > 0
        ? '<div class="hunt-catch-bonus">+' +
          bonus +
          " Taler Ziele/Rang · gesamt +" +
          (entry.coins + bonus) +
          " Taler</div>"
        : "";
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
      bonusHtml + (entry.meatFood && entry.meatFood > 0 ? '<div class="hunt-catch-food">+' + entry.meatFood + " Nahrung an Metzgerei geliefert</div>" : "") +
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
    }, 5600);
  }
}
