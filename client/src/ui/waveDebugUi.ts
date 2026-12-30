/**
 * Compact floating UI for Wave Debug & Test Overlays.
 * Hidden by default; appears in surf/water mode or whenever any overlay is enabled (e.g. from Dev-Menü).
 */
import "./waveDebugUi.css";
import type { WaveDebugConfig, WaveDebugReadout } from "../render/waveDebug.ts";

export interface WaveDebugUiHooks {
  getConfig: () => Readonly<WaveDebugConfig>;
  setConfig: (patch: Partial<WaveDebugConfig>) => void;
  toggleAll: (on: boolean) => void;
  clearBuoys: () => void;
  readout: () => WaveDebugReadout | null;
}

let root: HTMLElement | null = null;
let toggleBtn: HTMLButtonElement | null = null;
let pop: HTMLElement | null = null;
let readoutEl: HTMLElement | null = null;
let hintEl: HTMLElement | null = null;
let clearBtn: HTMLButtonElement | null = null;
let hooksRef: WaveDebugUiHooks | null = null;
let surfVisible = false;
let popOpen = false;
let lastReadoutAt = 0;
let lastReadoutHtml = "";

export function mountWaveDebugUi(hooks: WaveDebugUiHooks): void {
  if (root) return;
  hooksRef = hooks;
  root = document.createElement("aside");
  root.id = "wave-debug-bar";
  root.hidden = true;
  root.setAttribute("aria-label", "Wellen-Helfer");
  root.innerHTML = `
    <button type="button" class="wd-toggle" data-wd="open" aria-expanded="false">Wellen-Helfer</button>
    <div class="wd-readout" data-wd="readout" hidden></div>
    <div class="wd-pop" data-wd="pop" hidden>
      <div class="wd-pop-head">
        <b>Wellen-Helfer</b>
        <div class="wd-chips">
          <button type="button" data-wd="all-on">Alle an</button>
          <button type="button" data-wd="all-off">Aus</button>
        </div>
      </div>
      <div class="wd-chips">
        <button type="button" data-wd-key="grid">Gitter</button>
        <button type="button" data-wd-key="buoys">Bojen</button>
        <button type="button" data-wd-key="markers">Sektionen</button>
        <button type="button" data-wd-key="splines">Splines</button>
      </div>
      <div class="wd-chips">
        <button type="button" class="primary" data-wd-key="placeBuoy">Boje setzen</button>
        <button type="button" data-wd="clear-buoys">Bojen leeren</button>
      </div>
      <p class="wd-hint" data-wd="hint">Tippe aufs Wasser, um eine eigene Test-Boje zu setzen.</p>
    </div>
  `;
  document.body.appendChild(root);

  toggleBtn = root.querySelector<HTMLButtonElement>('[data-wd="open"]');
  pop = root.querySelector<HTMLElement>('[data-wd="pop"]');
  readoutEl = root.querySelector<HTMLElement>('[data-wd="readout"]');
  hintEl = root.querySelector<HTMLElement>('[data-wd="hint"]');
  clearBtn = root.querySelector<HTMLButtonElement>('[data-wd="clear-buoys"]');

  root.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest("button");
    if (!btn || !hooksRef) return;
    e.stopPropagation();
    const act = btn.dataset.wd;
    const key = btn.dataset.wdKey as keyof WaveDebugConfig | undefined;
    if (act === "open") {
      popOpen = !popOpen;
      if (pop) pop.hidden = !popOpen;
      toggleBtn?.setAttribute("aria-expanded", String(popOpen));
    } else if (act === "all-on") {
      hooksRef.toggleAll(true);
    } else if (act === "all-off") {
      hooksRef.toggleAll(false);
    } else if (act === "clear-buoys") {
      hooksRef.clearBuoys();
    } else if (key) {
      const cur = hooksRef.getConfig();
      hooksRef.setConfig({ [key]: !cur[key] });
    }
    paintWaveDebugUi();
  });
}

export function setWaveDebugSurfMode(inWaterMode: boolean): void {
  if (surfVisible === inWaterMode) return;
  surfVisible = inWaterMode;
  if (!inWaterMode) {
    popOpen = false;
    if (pop) pop.hidden = true;
    toggleBtn?.setAttribute("aria-expanded", "false");
  }
  paintWaveDebugUi();
}

export function paintWaveDebugUi(): void {
  if (!root || !hooksRef) return;
  const cfg = hooksRef.getConfig();
  const r = hooksRef.readout();
  const anyOn = cfg.grid || cfg.buoys || cfg.markers || cfg.splines || cfg.placeBuoy || (r?.customBuoys ?? 0) > 0;
  root.hidden = !surfVisible && !anyOn;
  if (toggleBtn) toggleBtn.classList.toggle("on", anyOn);
  for (const btn of root.querySelectorAll<HTMLButtonElement>("[data-wd-key]")) {
    const key = btn.dataset.wdKey as keyof WaveDebugConfig;
    btn.classList.toggle("on", cfg[key]);
  }
  if (hintEl) hintEl.hidden = !cfg.placeBuoy;
  if (clearBtn) {
    const count = r?.customBuoys ?? 0;
    clearBtn.textContent = count > 0 ? `Bojen leeren (${count})` : "Bojen leeren";
    clearBtn.disabled = count === 0;
  }
  updateWaveDebugReadout(true);
}

export function updateWaveDebugReadout(force = false): void {
  if (!readoutEl || !hooksRef || !root || root.hidden) return;
  const now = performance.now();
  if (!force && now - lastReadoutAt < 200) return;
  lastReadoutAt = now;
  const cfg = hooksRef.getConfig();
  const anyOn = cfg.grid || cfg.buoys || cfg.markers || cfg.splines;
  if (!anyOn) {
    readoutEl.hidden = true;
    return;
  }
  const r = hooksRef.readout();
  if (!r) {
    readoutEl.hidden = true;
    return;
  }
  readoutEl.hidden = false;
  const h = r.height.toFixed(1).replace(".", ",");
  const peel = r.peelSpeed.toFixed(1).replace(".", ",");
  const tube = Math.round(r.thrown * 100);
  const html = `<b>${r.reef}</b> · ${r.phaseLabel} · ${h} m · ${r.sectionLabel} · Tube ${tube}% · Peel ${peel} m/s`;
  if (html !== lastReadoutHtml) { lastReadoutHtml = html; readoutEl.innerHTML = html; }
}
