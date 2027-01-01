/**
 * HUD layout rules — panels must not overlap.
 *
 * Anchors (exclusive rectangles):
 *   1. TOPBAR  — Marken links, Uhr und Menü rechts, dazwischen freie Sicht
 *   2. DOCK    — unten: Wege, Karten (#rail) und Bauen in einer Reihe
 *
 * Float regions (never enter anchors; keep GAP between siblings):
 *   LEFT STACK  — Auftrag (#quest), then #brief / #toast under it
 *   RIGHT SLOT  — one of inspector | demand | roster | chat | life | orders | zoo
 *                 (mutual exclusion stays in CSS body[data-*])
 *
 * Compact viewports keep #quest in the topbar flow; only safe-edge CSS vars update.
 */

import "./hochkant.css";

/** Narrow or short viewports get the collapsible HUD. Wide desktops stay unchanged. */
export const COMPACT_HUD = "(max-width: 1100px), (max-height: 520px)";

export const HUD_GAP = 10;

export function isCompactHud(): boolean {
  return window.matchMedia(COMPACT_HUD).matches;
}

export function onCompactHudChange(fn: (compact: boolean) => void): () => void {
  const mq = window.matchMedia(COMPACT_HUD);
  const handler = () => fn(mq.matches);
  mq.addEventListener("change", handler);
  return () => mq.removeEventListener("change", handler);
}

function shown(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement) || el.hidden) return false;
  const style = getComputedStyle(el);
  return style.display !== "none" && style.visibility !== "hidden";
}

export interface HudLayoutHandles {
  topbar: HTMLElement;
  dock: HTMLElement;
  quest: HTMLElement;
  rail?: HTMLElement | null;
  brief?: HTMLElement | null;
  toast?: HTMLElement | null;
}

const published = new Map<string, string>();

/** Every write restyles the whole page, so only real changes are written. */
function publishVar(name: string, value: string): void {
  if (published.get(name) === value) return;
  published.set(name, value);
  document.documentElement.style.setProperty(name, value);
}

/** Measure anchors and publish CSS safe-area + left-stack variables. */
export function syncHudLayout(handles: HudLayoutHandles): void {
  const { topbar, dock, quest } = handles;
  const root = { setProperty: publishVar };
  const gap = HUD_GAP;
  const top = topbar.getBoundingClientRect();
  const dockBox = dock.getBoundingClientRect();
  // Upright phones hang the yellow hint under the bar without making the bar taller
  const hint = document.querySelector("#coach");
  const topEnd = Math.round(Math.max(top.bottom, shown(hint) ? hint.getBoundingClientRect().bottom : 0));
  const safeTop = topEnd + gap;
  const safeLeft = Math.round(top.left);
  const safeRight = 14;
  const safeBottom = shown(dock) && dockBox.height > 0 ? Math.max(gap, Math.round(window.innerHeight - dockBox.top) + gap) : 24;

  root.setProperty("--hud-gap", `${gap}px`);
  root.setProperty("--safe-top", `${safeTop}px`);
  root.setProperty("--safe-left", `${safeLeft}px`);
  root.setProperty("--safe-right", `${safeRight}px`);
  root.setProperty("--safe-bottom", `${safeBottom}px`);
  root.setProperty("--bottom-ui", `${safeBottom}px`);
  // Legacy aliases used across style.css
  root.setProperty("--hud-bottom", `${topEnd}px`);
  root.setProperty("--topbar-left", `${Math.round(top.left)}px`);

  const questVisible = shown(quest);
  const questRect = questVisible ? quest.getBoundingClientRect() : null;

  if (isCompactHud()) {
    // Quest lives in the topbar flex flow; publish its true bottom + stack-top so #toast never collides with #quest.
    const compactQuestBottom = questRect ? Math.max(safeTop, Math.round(questRect.bottom)) : safeTop;
    root.setProperty("--float-left", `${Math.round(top.left + gap)}px`);
    root.setProperty("--float-top", `${safeTop}px`);
    root.setProperty("--quest-bottom", `${compactQuestBottom}px`);
    root.setProperty("--stack-top", `${questVisible ? compactQuestBottom + gap : safeTop}px`);
    return;
  }

  // Desktop left stack: quest card under the coins.
  root.setProperty("--float-left", `${safeLeft}px`);
  root.setProperty("--float-top", `${safeTop}px`);

  const questHeight = questVisible ? Math.max(quest.offsetHeight, questRect?.height ?? 0) : 0;
  const questBottom = questVisible
    ? Math.max(safeTop + questHeight, Math.round(questRect?.bottom ?? 0))
    : safeTop;
  root.setProperty("--quest-bottom", `${Math.round(questBottom)}px`);

  // Stack cursor strictly under quest for brief/toast (CSS consumes --stack-top).
  root.setProperty("--stack-top", `${Math.round(questVisible ? questBottom + gap : safeTop)}px`);
}

/** Observe anchors/panels and keep safe-area vars fresh. */
export function mountHudLayout(handles: HudLayoutHandles): () => void {
  let queued = 0;
  // Many observers fire together: measure once, in the next frame
  const run = () => {
    if (queued) return;
    queued = requestAnimationFrame(() => {
      queued = 0;
      syncHudLayout(handles);
    });
  };
  const observers: ResizeObserver[] = [];
  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(run);
    observer.observe(handles.topbar);
    observer.observe(handles.dock);
    observer.observe(handles.quest);
    if (handles.rail) observer.observe(handles.rail);
    if (handles.brief) observer.observe(handles.brief);
    if (handles.toast) observer.observe(handles.toast);
    observers.push(observer);
  }
  const onCompact = onCompactHudChange(run);
  window.addEventListener("resize", run);
  // Right-slot / brief visibility flips via body data-* or [hidden]; the dock keeps its size while it is only invisible.
  const mo = new MutationObserver(run);
  mo.observe(document.body, { attributes: true, attributeFilter: ["data-brief", "data-inspect", "data-roster", "data-chat", "data-demand", "data-life", "data-orders", "data-zoo", "data-menu", "data-lobby", "data-dive", "data-sonar", "data-walk", "class"] });
  if (handles.toast) mo.observe(handles.toast, { attributes: true, attributeFilter: ["hidden"] });
  if (handles.brief) mo.observe(handles.brief, { attributes: true, attributeFilter: ["hidden", "style"] });
  syncHudLayout(handles);
  // Second pass after fonts/layout settle so quest height is final.
  requestAnimationFrame(run);
  return () => {
    cancelAnimationFrame(queued);
    for (const observer of observers) observer.disconnect();
    mo.disconnect();
    onCompact();
    window.removeEventListener("resize", run);
  };
}
