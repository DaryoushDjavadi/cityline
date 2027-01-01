/** Small readout for the wave helpers. They are switched in the dev menu only; nothing shows while all are off. */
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
let readoutEl: HTMLElement | null = null;
let hooksRef: WaveDebugUiHooks | null = null;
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
    <div class="wd-readout" data-wd="readout" hidden></div>
  `;
  document.body.appendChild(root);

  readoutEl = root.querySelector<HTMLElement>('[data-wd="readout"]');
}

export function paintWaveDebugUi(): void {
  if (!root || !hooksRef) return;
  const cfg = hooksRef.getConfig();
  root.hidden = !(cfg.grid || cfg.buoys || cfg.markers || cfg.splines);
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
