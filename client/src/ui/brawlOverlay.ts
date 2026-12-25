import {
  otherSide,
  type BrawlAction,
  type BrawlMatchState,
  type BrawlSide,
  type BrawlSnapshot,
} from "../../../shared/src/brawl.ts";

export interface BrawlChoiceInfo {
  brawlId: number;
  x: number;
  z: number;
  participants: number;
  hasPoliceStation: boolean;
  policeOverloaded: boolean;
  policeDispatched: boolean;
  policeArrived: boolean;
  pvpJoinable: boolean;
  pvpHostName?: string;
}

export interface BrawlOverlayHooks {
  onCalm: (brawlId: number) => void;
  onPolice: (brawlId: number) => void;
  onFight: (info: BrawlChoiceInfo) => void;
  onAction: (action: BrawlAction) => void;
  onExit: () => void;
  onJoinRemotePvP: (snap: BrawlSnapshot) => void;
}

const SVG_SHIELD = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/></svg>';
const SVG_FIST = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M7 11V7a2 2 0 1 1 4 0v3"/><path d="M11 10V6a2 2 0 1 1 4 0v4"/><path d="M15 10V7.5a2 2 0 1 1 4 0V14a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6v-2.5a2 2 0 1 1 4 0"/></svg>';
const SVG_SIREN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18v-5a5 5 0 0 1 10 0v5"/><path d="M5 18h14v2H5z"/><path d="M12 3v2M4.5 7.5l1.5 1.5M19.5 7.5L18 9"/></svg>';
const SVG_LEFT = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>';
const SVG_RIGHT = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
const SVG_BOLT = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>';

/**
 * 0.177: Parkschild choice modal ("Schlichten / Polizei rufen" vs "Kämpfen!"),
 * First-Person boxing HUD (mobile-first touch & desktop controls), and Multiplayer PvP invite banner.
 */
export class BrawlOverlay {
  private readonly hooks: BrawlOverlayHooks;
  private readonly choiceEl: HTMLDivElement;
  private readonly fightEl: HTMLDivElement;
  private readonly inviteEl: HTMLDivElement;

  private choiceInfo: BrawlChoiceInfo | null = null;
  private fightActive = false;
  private jabNext: "jabL" | "jabR" = "jabL";
  private blockHeld = false;
  private lastEventSeq = 0;
  private calloutTimer = 0;
  private calloutText = "";
  private calloutTone: "gold" | "red" | "blue" = "gold";
  private comboCount = 0;
  private comboTimer = 0;
  private flashAlpha = 0;
  private flashTone: "red" | "gold" | "blue" = "red";
  private remoteInvite: BrawlSnapshot | null = null;
  private dismissedInviteKey: string | null = null;
  private lastInviteHtml = "";

  private readonly onKeyDown: (e: KeyboardEvent) => void;
  private readonly onKeyUp: (e: KeyboardEvent) => void;

  constructor(parkOverlay: HTMLElement, hooks: BrawlOverlayHooks) {
    this.hooks = hooks;

    // 1. Choice Modal (Parkschild style)
    this.choiceEl = document.createElement("div");
    this.choiceEl.className = "brawl-choice-backdrop hidden";
    this.choiceEl.addEventListener("click", (e) => {
      if (e.target === this.choiceEl) {
        this.hideChoice();
        return;
      }
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-brawl-act]");
      if (!btn || !this.choiceInfo) return;
      const act = btn.dataset.brawlAct;
      const info = this.choiceInfo;
      if (act === "close") this.hideChoice();
      else if (act === "calm") {
        this.hideChoice();
        this.hooks.onCalm(info.brawlId);
      } else if (act === "police") {
        this.hideChoice();
        this.hooks.onPolice(info.brawlId);
      } else if (act === "fight") {
        this.hideChoice();
        this.hooks.onFight(info);
      }
    });
    parkOverlay.appendChild(this.choiceEl);

    // 2. First-Person Combat HUD
    this.fightEl = document.createElement("div");
    this.fightEl.className = "brawl-hud hidden";
    this.fightEl.innerHTML = `
      <div class="brawl-vignette"></div>
      <div class="brawl-top">
        <div class="brawl-card local">
          <div class="brawl-card-head">
            <span class="brawl-name" data-slot="local-name">Du</span>
            <span class="brawl-counter-tag hidden" data-slot="local-counter">KONTER!</span>
          </div>
          <div class="brawl-bar hp"><i data-slot="local-hp" style="width:100%"></i></div>
          <div class="brawl-bar sta"><i data-slot="local-sta" style="width:100%"></i></div>
        </div>
        <div class="brawl-center-pill">
          <span class="brawl-mode" data-slot="mode">VS KI</span>
          <button type="button" class="brawl-exit-btn" data-brawl-btn="exit">Aufgeben</button>
        </div>
        <div class="brawl-card opp">
          <div class="brawl-card-head">
            <span class="brawl-counter-tag hidden" data-slot="opp-counter">KONTER!</span>
            <span class="brawl-name" data-slot="opp-name">Park-Raufbold</span>
          </div>
          <div class="brawl-bar hp"><i data-slot="opp-hp" style="width:100%"></i></div>
          <div class="brawl-bar sta"><i data-slot="opp-sta" style="width:100%"></i></div>
        </div>
      </div>
      <div class="brawl-combo hidden" data-slot="combo"></div>
      <div class="brawl-callout hidden" data-slot="callout"></div>
      <div class="brawl-result hidden" data-slot="result"></div>
      <div class="brawl-controls" data-slot="controls">
        <div class="brawl-pad left">
          <button type="button" class="brawl-btn dodge" data-brawl-btn="dodgeL" aria-label="Links ausweichen">${SVG_LEFT}<span class="brawl-btn-lbl">Links</span><kbd>A</kbd></button>
          <button type="button" class="brawl-btn block" data-brawl-btn="block" aria-label="Blocken">${SVG_SHIELD}<span class="brawl-btn-lbl">Block</span><kbd>Space</kbd></button>
          <button type="button" class="brawl-btn dodge" data-brawl-btn="dodgeR" aria-label="Rechts ausweichen">${SVG_RIGHT}<span class="brawl-btn-lbl">Rechts</span><kbd>D</kbd></button>
        </div>
        <div class="brawl-pad right">
          <button type="button" class="brawl-btn jab" data-brawl-btn="jab" aria-label="Jab">${SVG_FIST}<span class="brawl-btn-lbl">Jab</span><kbd>J / Klick</kbd></button>
          <button type="button" class="brawl-btn heavy" data-brawl-btn="heavy" aria-label="Power-Haken">${SVG_BOLT}<span class="brawl-btn-lbl">Haken</span><kbd>K / R-Klick</kbd></button>
        </div>
      </div>
    `;

    // Pointer controls on HUD buttons & canvas click-to-punch
    this.fightEl.addEventListener("pointerdown", (e) => {
      if (!this.fightActive) return;
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-brawl-btn]");
      if (btn) {
        e.preventDefault();
        e.stopPropagation();
        const kind = btn.dataset.brawlBtn;
        if (kind === "exit") { this.hooks.onExit(); return; }
        if (kind === "dodgeL") { this.hooks.onAction("dodgeL"); return; }
        if (kind === "dodgeR") { this.hooks.onAction("dodgeR"); return; }
        if (kind === "jab") { this.triggerJab(); return; }
        if (kind === "heavy") { this.hooks.onAction("heavy"); return; }
        if (kind === "block") {
          this.blockHeld = true;
          btn.classList.add("active");
          this.hooks.onAction("blockStart");
        }
        return;
      }
      // Result card button
      const resBtn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-brawl-done]");
      if (resBtn) {
        e.stopPropagation();
        this.hooks.onExit();
        return;
      }
      // Desktop direct mouse punch on open viewport area
      if (e.pointerType === "mouse") {
        if (e.button === 0) this.triggerJab();
        else if (e.button === 2) this.hooks.onAction("heavy");
      }
    });

    const releaseBlock = () => {
      if (!this.blockHeld) return;
      this.blockHeld = false;
      this.fightEl.querySelector('button[data-brawl-btn="block"]')?.classList.remove("active");
      if (this.fightActive) this.hooks.onAction("blockEnd");
    };
    this.fightEl.addEventListener("pointerup", releaseBlock);
    this.fightEl.addEventListener("pointercancel", releaseBlock);
    this.fightEl.addEventListener("contextmenu", (e) => {
      if (this.fightActive) e.preventDefault();
    });
    parkOverlay.appendChild(this.fightEl);

    // 3. Global Multiplayer PvP Invite Banner (attached to document.body so it shows in City AND Park!)
    this.inviteEl = document.createElement("div");
    this.inviteEl.className = "brawl-pvp-invite hidden";
    this.inviteEl.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-invite-act]");
      if (!btn || !this.remoteInvite) return;
      if (btn.dataset.inviteAct === "join") {
        const snap = this.remoteInvite;
        this.setRemoteInvite(null);
        this.hooks.onJoinRemotePvP(snap);
      } else if (btn.dataset.inviteAct === "dismiss") {
        this.dismissedInviteKey = `${this.remoteInvite.brawlId}:${this.remoteInvite.fighters.A.playerId ?? ""}`;
        this.inviteEl.classList.add("hidden");
      }
    });
    document.body.appendChild(this.inviteEl);

    // Keyboard controls while fighting (and Escape for choice modal)
    this.onKeyDown = (e: KeyboardEvent) => {
      if (!this.fightActive) {
        if (e.code === "Escape" && this.choiceInfo) {
          e.preventDefault();
          this.hideChoice();
        }
        return;
      }
      if (e.repeat && (e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight")) return;
      if (e.code === "KeyA" || e.code === "ArrowLeft") { e.preventDefault(); this.hooks.onAction("dodgeL"); }
      else if (e.code === "KeyD" || e.code === "ArrowRight") { e.preventDefault(); this.hooks.onAction("dodgeR"); }
      else if (e.code === "KeyJ") { e.preventDefault(); this.triggerJab(); }
      else if (e.code === "KeyK") { e.preventDefault(); this.hooks.onAction("heavy"); }
      else if (e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight") {
        e.preventDefault();
        if (!this.blockHeld) {
          this.blockHeld = true;
          this.fightEl.querySelector('button[data-brawl-btn="block"]')?.classList.add("active");
          this.hooks.onAction("blockStart");
        }
      } else if (e.code === "Escape") {
        e.preventDefault();
        this.hooks.onExit();
      }
    };
    this.onKeyUp = (e: KeyboardEvent) => {
      if (!this.fightActive) return;
      if (e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight") {
        releaseBlock();
      }
    };
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
  }

  private triggerJab(): void {
    const move = this.jabNext;
    this.jabNext = move === "jabL" ? "jabR" : "jabL";
    this.hooks.onAction(move);
  }

  showChoice(info: BrawlChoiceInfo): void {
    this.choiceInfo = info;
    const policeDisabled = !info.hasPoliceStation || info.policeOverloaded || info.policeDispatched;
    const policeLabel = info.policeDispatched
      ? (info.policeArrived ? "Polizei schlichtet" : "Polizei unterwegs")
      : !info.hasPoliceStation
        ? "Keine Polizeiwache"
        : info.policeOverloaded
          ? "Polizei überlastet"
          : "Polizei rufen";
    const fightSub = info.pvpJoinable && info.pvpHostName
      ? `Als Gegner gegen ${escapeHtml(info.pvpHostName)} einsteigen (PvP)`
      : "First-Person-Prügelei (Solo vs. KI oder Koop-PvP)";

    this.choiceEl.innerHTML = `
      <div class="brawl-choice-card" role="dialog" aria-label="Streit im Park">
        <div class="brawl-choice-head">
          <div>
            <span class="brawl-choice-kicker">STREIT IM PARK</span>
            <h3>${info.participants} Besucher geraten aneinander</h3>
          </div>
          <button type="button" class="brawl-choice-x" data-brawl-act="close" aria-label="Schließen">&times;</button>
        </div>
        <p class="brawl-choice-desc">Friedlich eingreifen oder selbst in der Ego-Perspektive in den Ring steigen?</p>
        <div class="brawl-choice-options">
          <div class="brawl-choice-peace">
            <div class="brawl-opt-title">${SVG_SIREN}<span>Schlichten / Polizei rufen</span></div>
            <div class="brawl-peace-row">
              <button type="button" class="brawl-opt-btn calm" data-brawl-act="calm">${SVG_SHIELD}<span>Sofort schlichten</span></button>
              <button type="button" class="brawl-opt-btn police" data-brawl-act="police"${policeDisabled ? " disabled" : ""}>${SVG_SIREN}<span>${policeLabel}</span></button>
            </div>
          </div>
          <button type="button" class="brawl-opt-btn fight" data-brawl-act="fight">
            <span class="brawl-fight-top">${SVG_FIST}<strong>Kämpfen!</strong></span>
            <small>${fightSub}</small>
          </button>
        </div>
      </div>
    `;
    this.choiceEl.classList.remove("hidden");
  }

  hideChoice(): void {
    this.choiceInfo = null;
    this.choiceEl.classList.add("hidden");
  }

  isChoiceOpen(): boolean {
    return this.choiceInfo !== null;
  }

  showFight(): void {
    this.hideChoice();
    this.setRemoteInvite(null);
    this.fightActive = true;
    this.blockHeld = false;
    this.lastEventSeq = 0;
    this.calloutTimer = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.flashAlpha = 0;
    this.fightEl.querySelector<HTMLElement>('[data-slot="combo"]')?.classList.add("hidden");
    this.fightEl.querySelector<HTMLElement>('[data-slot="result"]')?.classList.add("hidden");
    this.fightEl.querySelector<HTMLElement>('[data-slot="controls"]')?.classList.remove("hidden");
    this.fightEl.classList.remove("hidden");
  }

  hideFight(): void {
    this.fightActive = false;
    this.blockHeld = false;
    this.fightEl.classList.add("hidden");
  }

  isFightActive(): boolean {
    return this.fightActive;
  }

  updateFight(match: BrawlMatchState, localSide: BrawlSide, dt: number): void {
    if (!this.fightActive) return;
    const local = match.fighters[localSide];
    const opp = match.fighters[otherSide(localSide)];

    const setText = (slot: string, text: string) => {
      const el = this.fightEl.querySelector<HTMLElement>(`[data-slot="${slot}"]`);
      if (el && el.textContent !== text) el.textContent = text;
    };
    const setBar = (slot: string, pct: number, lowWarn = false) => {
      const el = this.fightEl.querySelector<HTMLElement>(`[data-slot="${slot}"]`);
      if (!el) return;
      const clamped = Math.max(0, Math.min(100, Math.round(pct)));
      el.style.width = `${clamped}%`;
      el.classList.toggle("low", lowWarn && clamped <= 28);
    };

    setText("local-name", local.name);
    setText("opp-name", opp.name);
    setBar("local-hp", (local.hp / local.maxHp) * 100, true);
    setBar("local-sta", (local.stamina / local.maxStamina) * 100);
    setBar("opp-hp", (opp.hp / opp.maxHp) * 100, true);
    setBar("opp-sta", (opp.stamina / opp.maxStamina) * 100);

    const isPvp = match.fighters.A.playerId !== null && match.fighters.B.playerId !== null;
    setText("mode", isPvp ? "PVP 1v1" : "VS KI");

    this.fightEl.querySelector('[data-slot="local-counter"]')?.classList.toggle("hidden", local.counterWindow <= 0);
    this.fightEl.querySelector('[data-slot="opp-counter"]')?.classList.toggle("hidden", opp.counterWindow <= 0);

    // Combo decay
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer <= 0) this.comboCount = 0;
    }

    // React to combat events with combo tracking, vignette flash & crisp callouts
    if (match.lastEvent && match.lastEvent.seq !== this.lastEventSeq) {
      this.lastEventSeq = match.lastEvent.seq;
      const ev = match.lastEvent;
      if (ev.kind === "perfectDodge" && ev.actor === localSide) {
        this.showCallout("AUSGEWICHEN! KONTER!", "gold", 1.0);
        this.flashTone = "gold";
        this.flashAlpha = 0.52;
      } else if (ev.kind === "counterHit" && ev.actor === localSide) {
        this.comboCount += 1;
        this.comboTimer = 2.8;
        this.showCallout(`KONTER! -${ev.dmg}`, "gold", 0.95);
        this.flashTone = "gold";
        this.flashAlpha = 0.58;
      } else if ((ev.kind === "hit" || ev.kind === "heavyHit") && ev.actor === localSide) {
        this.comboCount += 1;
        this.comboTimer = 2.6;
        if (ev.kind === "heavyHit") {
          this.showCallout(`VOLLTREFFER! -${ev.dmg}`, "gold", 0.8);
          this.flashTone = "gold";
          this.flashAlpha = 0.34;
        }
      } else if (ev.kind === "block") {
        if (ev.target === localSide) {
          this.flashTone = "blue";
          this.flashAlpha = 0.45;
          this.showCallout("GEBLOCKT!", "blue", 0.55);
        } else {
          this.comboCount = 0;
        }
      } else if (ev.kind === "guardBreak") {
        if (ev.target === localSide) {
          this.comboCount = 0;
          this.flashTone = "red";
          this.flashAlpha = 0.85;
          this.showCallout("DECKUNG GEBROCHEN!", "red", 0.95);
        } else {
          this.comboCount += 1;
          this.comboTimer = 2.8;
          this.flashTone = "gold";
          this.flashAlpha = 0.55;
          this.showCallout("DECKUNG DURCHBROCHEN!", "gold", 0.95);
        }
      } else if ((ev.kind === "hit" || ev.kind === "heavyHit" || ev.kind === "counterHit") && ev.target === localSide) {
        this.comboCount = 0;
        this.flashTone = "red";
        this.flashAlpha = ev.kind === "hit" ? 0.62 : 0.88;
      } else if (ev.kind === "ko") {
        this.showCallout("K.O.!", "gold", 1.3);
        this.flashTone = ev.target === localSide ? "red" : "gold";
        this.flashAlpha = 0.72;
      }
    }

    // Multi-tone vignette flash (red hit / gold counter / blue block)
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.6);
    const vig = this.fightEl.querySelector<HTMLElement>(".brawl-vignette");
    if (vig) {
      const hitOp = Math.min(0.85, local.hitFlash * 0.85);
      const useHit = hitOp > this.flashAlpha;
      vig.dataset.tone = useHit ? "red" : this.flashTone;
      vig.style.opacity = String(Math.max(hitOp, this.flashAlpha));
    }

    // Combo badge (2x+)
    const comboEl = this.fightEl.querySelector<HTMLElement>('[data-slot="combo"]');
    if (comboEl) {
      if (this.comboCount >= 2 && match.phase === "fighting") {
        const label = `${this.comboCount}× COMBO${this.comboCount >= 4 ? "!" : ""}`;
        if (comboEl.textContent !== label) comboEl.textContent = label;
        comboEl.className = `brawl-combo${this.comboCount >= 4 ? " hot" : ""}`;
      } else {
        comboEl.className = "brawl-combo hidden";
      }
    }

    // Countdown or active callout
    const callEl = this.fightEl.querySelector<HTMLElement>('[data-slot="callout"]');
    if (callEl) {
      if (match.phase === "countdown") {
        const n = Math.max(1, Math.ceil(match.countdown * 2.5));
        callEl.textContent = n <= 3 ? String(n) : "BEREIT";
        callEl.className = "brawl-callout gold";
      } else if (this.calloutTimer > 0) {
        this.calloutTimer = Math.max(0, this.calloutTimer - dt);
        callEl.textContent = this.calloutText;
        callEl.className = `brawl-callout ${this.calloutTone}`;
      } else {
        callEl.className = "brawl-callout hidden";
      }
    }

    // Finished result card
    const resEl = this.fightEl.querySelector<HTMLElement>('[data-slot="result"]');
    const ctrlEl = this.fightEl.querySelector<HTMLElement>('[data-slot="controls"]');
    if (match.phase === "finished" && resEl && resEl.classList.contains("hidden")) {
      const won = match.winner === localSide;
      const title =
        match.endReason === "forfeit"
          ? (won ? "GEGNER HAT AUFGEGEBEN!" : "KAMPF BEENDET")
          : (won ? "K.O.! DU GEWINNST!" : "K.O.! NIEDERLAGE");
      const sub = won
        ? "Die Parkbesucher applaudieren – der Streit ist geklärt!"
        : "Du taumelst benommen mit Sternchen – der Streit löst sich auf.";
      resEl.innerHTML = `
        <div class="brawl-result-card ${won ? "win" : "lose"}">
          <span class="brawl-choice-kicker">${isPvp ? "PVP-ERGEBNIS" : "PARK-PRÜGELEI"}</span>
          <h2>${title}</h2>
          <p>${sub}</p>
          <div class="brawl-stats">
            <div><span>Treffer</span><strong>${local.hitsLanded}</strong></div>
            <div><span>Perfekt ausgewichen</span><strong>${local.perfectDodges}</strong></div>
            <div><span>Rest-HP</span><strong>${Math.round(local.hp)}</strong></div>
          </div>
          <button type="button" class="brawl-opt-btn calm" data-brawl-done="1">Zurück zum Park</button>
        </div>
      `;
      resEl.classList.remove("hidden");
      ctrlEl?.classList.add("hidden");
    }
  }

  private showCallout(text: string, tone: "gold" | "red" | "blue", dur: number): void {
    this.calloutText = text;
    this.calloutTone = tone;
    this.calloutTimer = dur;
  }

  setRemoteInvite(snap: BrawlSnapshot | null): void {
    if (!snap) {
      this.remoteInvite = null;
      this.dismissedInviteKey = null;
      this.inviteEl.classList.add("hidden");
      return;
    }
    const key = `${snap.brawlId}:${snap.fighters.A.playerId ?? ""}`;
    this.remoteInvite = snap;
    if (this.fightActive || this.dismissedInviteKey === key) {
      this.inviteEl.classList.add("hidden");
      return;
    }
    const host = escapeHtml(snap.fighters.A.name || "Freund");
    const html = `
      <span class="brawl-invite-dot"></span>
      <span class="brawl-invite-text"><strong>${host}</strong> prügelt sich im Park!</span>
      <button type="button" class="brawl-invite-join" data-invite-act="join">Einsteigen (PvP)</button>
      <button type="button" class="brawl-invite-x" data-invite-act="dismiss" aria-label="Schließen">&times;</button>
    `;
    if (html !== this.lastInviteHtml) {
      this.lastInviteHtml = html;
      this.inviteEl.innerHTML = html;
    }
    this.inviteEl.classList.remove("hidden");
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.choiceEl.remove();
    this.fightEl.remove();
    this.inviteEl.remove();
  }
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => (
    ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === '"' ? "&quot;" : "&#39;"
  ));
}
