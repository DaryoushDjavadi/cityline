/**
 * Track-editor style builder for Custom Rails:
 * - Click/tap on map to add anchor points; drag any anchor to reposition it.
 * - Raise/lower the selected anchor's height via +/- buttons, slider, or Q/E keys.
 * - Choose rail profile (Vierkant, Rund, Schmal, Handrail, Dicke Tube, Riffeltube, Box), paint colour, and smooth curve mode.
 * Shares Cityline's build-mode UI classes (.sk-build, .sk-tool, .sk-ok, .sk-swatches) for PC and phone portrait (375x812).
 */
import {
  CUSTOM_RAIL_MAX_H,
  CUSTOM_RAIL_MAX_POINTS,
  CUSTOM_RAIL_MIN_H,
  CUSTOM_RAIL_MIN_POINTS,
  RAIL_PROFILE_INFO,
  RAIL_PROFILES,
  SKATE_PAINTS,
  type CustomRail,
  type CustomRailPoint,
  type RailProfile,
} from "../../../shared/src/index.ts";

/** 0.303.44: Auf dem Handy gibt es keine Q/E-Tasten – dort heben die +/−-Knöpfe an. */
function railHeightKeys(): string {
  return window.matchMedia("(pointer: coarse)").matches ? "+/− = Höhe" : "Q/E = Höhe";
}

export interface CustomRailBuilderHost {
  canvas: HTMLCanvasElement;
  pick: (clientX: number, clientY: number) => { x: number; z: number } | null;
  /** Pull an anchor onto the end of a Manual Pad nearby. */
  snapAnchor?: (x: number, z: number, h: number) => { x: number; z: number; h: number };
  screen: (points: readonly CustomRailPoint[]) => ({ x: number; y: number } | null)[];
  draft: (rail: CustomRail | null, hideId: number | null, activeIdx: number) => void;
  save: (rail: CustomRail) => boolean;
  remove: (id: number) => void;
  onClose: () => void;
}

const hex = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const round2 = (v: number): number => Math.round(v * 100) / 100;

export class CustomRailBuilder {
  private host: CustomRailBuilderHost | null = null;
  private root: HTMLElement | null = null;
  private id = 1;
  private editingExisting = false;
  private profile: RailProfile = "square";
  private color = 0;
  private smooth = false;
  private points: CustomRailPoint[] = [];
  private activeIdx = -1;
  private draggingIdx = -1;
  private downPos = { x: 0, y: 0 };

  get active(): boolean {
    return this.root !== null;
  }

  open(existing: CustomRail | null, id: number, host: CustomRailBuilderHost, initialAnchor?: { x: number; z: number }): void {
    this.close(false);
    this.host = host;
    this.id = existing?.id ?? id;
    this.editingExisting = existing !== null;
    this.profile = existing?.profile ?? "square";
    this.color = existing?.color ?? 0;
    this.smooth = existing?.smooth ?? false;
    this.points = existing
      ? existing.points.map((p) => ({ ...p }))
      : initialAnchor
        ? [
            { x: round2(initialAnchor.x - 5), z: round2(initialAnchor.z), h: 0.75 },
            { x: round2(initialAnchor.x + 5), z: round2(initialAnchor.z), h: 0.75 },
          ]
        : [];
    this.activeIdx = this.points.length - 1;
    this.draggingIdx = -1;

    const root = document.createElement("div");
    root.className = "sk-build cr-build";
    root.innerHTML = `
      <div class="sk-build-top">
        <div class="sk-build-title">
          <b>Custom Rail</b>
          <span data-r="hint">Tippe auf die Karte für Ankerpunkte · ziehe Punkte zum Verschieben</span>
        </div>
        ${this.editingExisting ? '<button type="button" class="sk-btn sk-del" data-a="delete">Löschen</button>' : ""}
        <button type="button" class="sk-btn" data-a="cancel">Abbrechen</button>
      </div>
      <div class="sk-build-low cr-low">
        <div class="sk-piece cr-panel">
          <div class="cr-profiles" data-r="profiles" role="group" aria-label="Rail-Profil"></div>
          <div class="cr-controls">
            <div class="cr-height" data-r="heightBox">
              <span class="cr-label">Höhe</span>
              <button type="button" class="sk-tool cr-step" data-a="hdown" title="Tiefer (Q)">−0,2</button>
              <input type="range" class="cr-slider" data-r="hslider" min="${CUSTOM_RAIL_MIN_H}" max="${CUSTOM_RAIL_MAX_H}" step="0.05" value="0.75" aria-label="Ankerhöhe" />
              <button type="button" class="sk-tool cr-step" data-a="hup" title="Höher (E)">+0,2</button>
              <b class="cr-hval" data-r="hval">0,75 m</b>
            </div>
            <div class="cr-meta">
              <button type="button" class="sk-tool" data-a="smooth" data-r="smoothBtn">Gerade</button>
              <button type="button" class="sk-tool" data-a="delpt" data-r="delptBtn">Punkt weg</button>
              <div class="sk-swatches cr-swatches" data-r="swatches"></div>
            </div>
          </div>
        </div>
        <div class="sk-build-bar">
          <p data-r="sum">Mindestens 2 Punkte setzen</p>
          <button type="button" class="sk-tool" data-a="cancel">Abbrechen</button>
          <button type="button" class="sk-tool sk-ok" data-a="save">Speichern</button>
        </div>
      </div>`;

    document.body.classList.add("skate-mode");
    document.body.append(root);
    this.root = root;

    this.part("profiles").innerHTML = RAIL_PROFILES.map((p) => {
      const info = RAIL_PROFILE_INFO[p];
      return `<button type="button" class="sk-tool cr-prof" data-prof="${p}">${info.short}</button>`;
    }).join("");
    this.part("swatches").innerHTML = SKATE_PAINTS.map(
      (p, i) => `<button type="button" data-c="${i}" aria-label="${p.name}" style="--c:${hex(p.hex)}"></button>`,
    ).join("");

    root.addEventListener("click", this.onClick);
    this.part("hslider").addEventListener("input", this.onSlider);
    host.canvas.addEventListener("pointerdown", this.onDown, true);
    window.addEventListener("pointermove", this.onMove, true);
    window.addEventListener("pointerup", this.onUp, true);
    window.addEventListener("pointercancel", this.onUp, true);
    window.addEventListener("keydown", this.onKey, true);

    this.syncUi();
    this.pushDraft();
  }

  close(tell = true): void {
    const host = this.host;
    if (!this.root || !host) return;
    this.root.removeEventListener("click", this.onClick);
    host.canvas.removeEventListener("pointerdown", this.onDown, true);
    window.removeEventListener("pointermove", this.onMove, true);
    window.removeEventListener("pointerup", this.onUp, true);
    window.removeEventListener("pointercancel", this.onUp, true);
    window.removeEventListener("keydown", this.onKey, true);
    document.body.classList.remove("skate-mode");
    this.root.remove();
    this.root = null;
    this.host = null;
    host.draft(null, null, -1);
    if (tell) host.onClose();
  }

  private part(name: string): HTMLElement {
    return this.root!.querySelector<HTMLElement>(`[data-r="${name}"]`)!;
  }

  private currentRail(): CustomRail | null {
    if (this.points.length === 0) return null;
    return {
      id: this.id,
      profile: this.profile,
      color: this.color,
      ...(this.smooth ? { smooth: true } : {}),
      points: this.points.map((p) => ({ ...p })),
    };
  }

  private pushDraft(): void {
    this.host?.draft(this.currentRail(), this.editingExisting ? this.id : null, this.activeIdx);
  }

  private syncUi(): void {
    if (!this.root) return;
    for (const btn of this.root.querySelectorAll<HTMLElement>("[data-prof]")) {
      btn.classList.toggle("sk-ok", btn.dataset.prof === this.profile);
    }
    for (const btn of this.root.querySelectorAll<HTMLElement>("[data-c]")) {
      btn.classList.toggle("on", Number(btn.dataset.c) === this.color);
    }
    const smoothBtn = this.part("smoothBtn");
    smoothBtn.textContent = this.smooth ? "Kurve" : "Gerade";
    smoothBtn.classList.toggle("sk-ok", this.smooth);

    const pt = this.points[this.activeIdx];
    const slider = this.part("hslider") as HTMLInputElement;
    const hval = this.part("hval");
    if (pt) {
      slider.disabled = false;
      slider.value = String(pt.h);
      hval.textContent = `${pt.h.toFixed(2).replace(".", ",")} m`;
    } else {
      slider.disabled = true;
      hval.textContent = "–";
    }
    (this.part("delptBtn") as HTMLButtonElement).disabled = this.points.length <= 0 || this.activeIdx < 0;
    const saveBtn = this.root.querySelector<HTMLButtonElement>('[data-a="save"]');
    if (saveBtn) saveBtn.disabled = this.points.length < CUSTOM_RAIL_MIN_POINTS;
    if (this.points.length === 0) {
      this.part("hint").textContent = "Tippe für den ersten Ankerpunkt";
      this.part("sum").textContent = "Tippe für den ersten Ankerpunkt";
    } else if (this.points.length === 1) {
      this.part("hint").textContent = `Tippe für den zweiten Ankerpunkt · Ziehen = verschieben · ${railHeightKeys()}`;
      this.part("sum").textContent = `${RAIL_PROFILE_INFO[this.profile].name} · 1/${CUSTOM_RAIL_MAX_POINTS} Ankerpunkt (noch 1 nötig)`;
    } else {
      this.part("hint").textContent = `Tippen = neuer Anker · Ziehen = verschieben · ${railHeightKeys()}`;
      this.part("sum").textContent = `${RAIL_PROFILE_INFO[this.profile].name} · ${this.points.length}/${CUSTOM_RAIL_MAX_POINTS} Ankerpunkte`;
    }
  }

  private setHeight(h: number): void {
    const pt = this.points[this.activeIdx];
    if (!pt) return;
    pt.h = round2(clamp(h, CUSTOM_RAIL_MIN_H, CUSTOM_RAIL_MAX_H));
    this.syncUi();
    this.pushDraft();
  }

  private readonly onSlider = (e: Event): void => {
    const val = Number((e.target as HTMLInputElement).value);
    if (Number.isFinite(val)) this.setHeight(val);
  };

  private readonly onClick = (e: MouseEvent): void => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>("button");
    if (!btn) return;
    if (btn.dataset.prof) {
      this.profile = btn.dataset.prof as RailProfile;
      this.syncUi();
      this.pushDraft();
      return;
    }
    if (btn.dataset.c !== undefined) {
      this.color = Number(btn.dataset.c);
      this.syncUi();
      this.pushDraft();
      return;
    }
    const act = btn.dataset.a;
    if (act === "hup") this.setHeight((this.points[this.activeIdx]?.h ?? 0.75) + 0.2);
    else if (act === "hdown") this.setHeight((this.points[this.activeIdx]?.h ?? 0.75) - 0.2);
    else if (act === "smooth") {
      this.smooth = !this.smooth;
      this.syncUi();
      this.pushDraft();
    } else if (act === "delpt" && this.activeIdx >= 0) {
      this.points.splice(this.activeIdx, 1);
      this.activeIdx = Math.min(this.activeIdx, this.points.length - 1);
      this.syncUi();
      this.pushDraft();
    } else if (act === "delete" && this.editingExisting) {
      const id = this.id;
      const host = this.host;
      this.close(false);
      host?.remove(id);
      host?.onClose();
    } else if (act === "cancel") {
      this.close(true);
    } else if (act === "save") {
      const rail = this.currentRail();
      if (rail && rail.points.length >= CUSTOM_RAIL_MIN_POINTS && this.host?.save(rail)) {
        this.close(true);
      }
    }
  };

  private hitAnchor(clientX: number, clientY: number): number {
    if (!this.host || this.points.length === 0) return -1;
    const projected = this.host.screen(this.points);
    let best = -1;
    let bestD = 32;
    for (let i = 0; i < projected.length; i += 1) {
      const p = projected[i];
      if (!p) continue;
      const d = Math.hypot(p.x - clientX, p.y - clientY);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  private readonly onDown = (e: PointerEvent): void => {
    if (e.button !== 0 || !this.host) return;
    this.downPos = { x: e.clientX, y: e.clientY };
    const hit = this.hitAnchor(e.clientX, e.clientY);
    if (hit >= 0) {
      e.preventDefault();
      e.stopPropagation();
      this.activeIdx = hit;
      this.draggingIdx = hit;
      this.syncUi();
      this.pushDraft();
    }
  };

  private readonly onMove = (e: PointerEvent): void => {
    if (this.draggingIdx < 0 || !this.host) return;
    const at = this.host.pick(e.clientX, e.clientY);
    if (!at) return;
    e.preventDefault();
    e.stopPropagation();
    const pt = this.points[this.draggingIdx]!;
    const snapped = this.host.snapAnchor?.(at.x, at.z, pt.h);
    pt.x = round2(snapped?.x ?? at.x);
    pt.z = round2(snapped?.z ?? at.z);
    if (snapped) pt.h = snapped.h;
    this.pushDraft();
  };

  private readonly onUp = (e: PointerEvent): void => {
    if (!this.host) return;
    if (this.draggingIdx >= 0) {
      this.draggingIdx = -1;
      e.stopPropagation();
      return;
    }
    if (e.button !== 0) return;
    // Ignore clicks on UI buttons or camera drags
    if (this.root?.contains(e.target as Node)) return;
    if (Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y) > 8) return;
    if (this.points.length >= CUSTOM_RAIL_MAX_POINTS) return;
    const at = this.host.pick(e.clientX, e.clientY);
    if (!at) return;
    const prevH = this.points[this.activeIdx]?.h ?? this.points[this.points.length - 1]?.h ?? 0.75;
    const snapped = this.host.snapAnchor?.(at.x, at.z, prevH);
    this.points.push({ x: round2(snapped?.x ?? at.x), z: round2(snapped?.z ?? at.z), h: snapped?.h ?? prevH });
    this.activeIdx = this.points.length - 1;
    this.syncUi();
    this.pushDraft();
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.code === "Escape") {
      e.preventDefault();
      this.close(true);
    } else if (e.code === "KeyE" || e.code === "Equal" || e.code === "NumpadAdd" || e.code === "PageUp") {
      e.preventDefault();
      this.setHeight((this.points[this.activeIdx]?.h ?? 0.75) + 0.2);
    } else if (e.code === "KeyQ" || e.code === "Minus" || e.code === "NumpadSubtract" || e.code === "PageDown") {
      e.preventDefault();
      this.setHeight((this.points[this.activeIdx]?.h ?? 0.75) - 0.2);
    } else if ((e.code === "Backspace" || e.code === "Delete") && this.activeIdx >= 0) {
      e.preventDefault();
      this.points.splice(this.activeIdx, 1);
      this.activeIdx = Math.min(this.activeIdx, this.points.length - 1);
      this.syncUi();
      this.pushDraft();
    }
  };
}
