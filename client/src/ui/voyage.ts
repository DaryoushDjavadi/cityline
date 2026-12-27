/**
 * 0.139: Übergang vom Ticket ins Spiel. 0.140: the island on the sea chart is the real outline of the
 * city being loaded (from its land mask), the chart holds on a Parkschild "wird geladen" sign until the
 * city is ready and its first frames have rendered, then crossfades into the real island.
 * The whole timeline is one set of CSS animations started at once (compositor-driven, so a long main
 * thread task while the city is built or shaders compile does not make it jump). A tap skips.
 */
let node: HTMLElement | null = null;
let active = false;
let phase: "play" | "hold" | "arrive" | "out" = "play";
let hasIsland = false;
let framesAfterArrive = 0;
let ready = false;
let played = false;
let timers: number[] = [];
let stopLoading: (() => void) | null = null;
let onDone: (() => void) | null = null;
import { coastPath } from "./coastPath.ts";
import { startLoadingTicker } from "./loadingTips.ts";

let skipListener: ((event: Event) => void) | null = null;
/** 0.141.1: when the real outline appeared, and whether the city outline already replaced an early one. */
let islandAt = 0;
let islandFinal = false;
let outTimer = 0;
const MIN_ISLAND_MS = 2000;

export function voyageIslandShown(): boolean {
  return active && hasIsland;
}

export function voyageActive(): boolean {
  return active;
}

/** True while the chart still covers the game and waits for the city. */
export function voyageHolding(): boolean {
  // 0.141.1: holds until the crossfade really starts (it may wait for the minimum island time).
  return active && phase !== "out";
}

export function voyageNeedsIsland(): boolean {
  return active && !islandFinal;
}

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const PLACEHOLDER = "M200 132c30-6 62 10 68 40 5 24-8 40-3 58 5 22-16 38-40 35-18-3-27 10-48 5-24-5-35-27-29-48 4-16-13-24-8-45 7-27 32-40 60-45z";

function chart(name: string): string {
  const label = esc(name.slice(0, 22));
  const w = Math.max(84, Math.min(168, label.length * 9.5 + 30));
  return `<svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
  <defs>
    <pattern id="vg-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="8" stroke="#2a7f82" stroke-width="1.2"/></pattern>
    <pattern id="vg-grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" fill="none" stroke="#f3e9d2" stroke-opacity="0.12" stroke-width="1"/></pattern>
  </defs>
  <rect x="-600" y="-600" width="1600" height="1600" fill="#22696e"/>
  <rect x="-600" y="-600" width="1600" height="1600" fill="url(#vg-hatch)" opacity="0.5"/>
  <rect x="-600" y="-600" width="1600" height="1600" fill="url(#vg-grid)"/>
  <g class="vg-rings" fill="none" stroke="#f3e9d2" stroke-opacity="0.2">
    <circle cx="200" cy="200" r="112"/><circle cx="200" cy="200" r="138"/>
  </g>
  <g class="vg-ph">
    <path d="${PLACEHOLDER}" fill="#f3e9d2" stroke="#c9b98f" stroke-width="3"/>
  </g>
  <g class="vg-real" transform="translate(100 100) scale(2)">
    <path class="vg-coast-glow" d="" fill="none" stroke="#f3e9d2" stroke-width="7" stroke-opacity="0.16" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    <path class="vg-coast-sand" d="" fill="none" stroke="#c9b98f" stroke-width="5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    <path class="vg-coast-land" d="" fill="#f3e9d2" fill-rule="evenodd" stroke="none"/>
    <path class="vg-coast-line" d="" fill="none" stroke="#e9dcb8" stroke-width="1.2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    <path class="vg-coast-shine" d="" fill="none" stroke="#fffaf0" stroke-width="2.2" stroke-linecap="round" pathLength="100" vector-effect="non-scaling-stroke"/>
  </g>
  <path d="M30 380 C80 340 96 300 140 290 S 180 262 194 238" fill="none" stroke="#e2452b" stroke-width="3" stroke-dasharray="7 7" class="vg-route" pathLength="300"/>
  <g transform="translate(200 206) scale(0.72)"><g class="vg-pin">
    <path d="M0 0c-8-12-12-18-12-24a12 12 0 0 1 24 0c0 6-4 12-12 24z" fill="#e2452b" stroke="#9c2a17" stroke-width="2"/>
    <circle cy="-24" r="4.5" fill="#f3e9d2"/>
    <g transform="translate(${-w / 2} -76)">
      <rect width="${w}" height="34" rx="5" fill="#4a3a46"/>
      <text x="${w / 2}" y="23" fill="#f3e9d2" font-size="16" text-anchor="middle" font-family="CL Sign, Arial Black, sans-serif">${label}</text>
    </g>
  </g></g>
</svg>`;
}

/** Draw the real coastline of the city (once per voyage). Returns false while there is no land yet. */
export function setVoyageIsland(land: (x: number, y: number) => boolean, width: number, height: number): boolean {
  if (!active || !node) return true;
  if (islandFinal) return true;
  const d = coastPath(land, width, height);
  if (!d) return hasIsland;
  return showVoyagePath(d, true);
}

/**
 * 0.141.1: show an outline — early from the cached outline / local save of this city, or the final one
 * from the loaded city (which may correct an early outline, e.g. after land was filled in).
 * Returns the path so the caller can cache it.
 */
export function showVoyagePath(d: string, final = false): boolean {
  if (!active || !node) return false;
  if (final) islandFinal = true;
  const changed = !hasIsland || node.querySelector<SVGPathElement>(".vg-coast-land")?.getAttribute("d") !== d;
  if (!changed) return true;
  hasIsland = true;
  if (!islandAt) islandAt = performance.now();
  node.classList.remove("vg-has-real");
  void node.offsetWidth;
  for (const path of node.querySelectorAll<SVGPathElement>(".vg-real path")) path.setAttribute("d", d);
  node.classList.add("vg-has-real");
  return true;
}

/** Path currently shown (for caching per city). */
export function voyageIslandPath(): string | null {
  if (!active || !node || !hasIsland) return null;
  return node.querySelector<SVGPathElement>(".vg-coast-land")?.getAttribute("d") || null;
}

export function voyageIslandIsFinal(): boolean {
  return active && islandFinal;
}

/** The city is ready: let the game render its first frames under the chart, then crossfade. */
export function voyageArrive(): void {
  if (!active || ready || phase === "out") return;
  ready = true;
  framesAfterArrive = 0;
}

/** Called by the game after each rendered frame. */
export function voyageFrame(): void {
  if (!active || phase === "out" || !ready || !played) return;
  framesAfterArrive += 1;
  if (framesAfterArrive < 3) return;
  // 0.141.1: never crossfade right after the island appeared — keep it on screen at least 2 s.
  // While the minimum-time timer runs, later frames must keep waiting (not fall through to the fade).
  if (outTimer) return;
  if (hasIsland) {
    const slowNow = Number((window as unknown as { __voyageSlow?: number }).__voyageSlow) || 1;
    const wait = islandAt + MIN_ISLAND_MS * slowNow - performance.now();
    if (wait > 0) {
      outTimer = window.setTimeout(() => {
        outTimer = 0;
        voyageFrame();
      }, wait);
      timers.push(outTimer);
      return;
    }
  }
  phase = "out";
  node?.classList.add("vg-out");
  // The poster stays behind the lobby only; the crossfade goes straight into the rendered island.
  if (document.body.dataset.voyage === "go") document.body.dataset.voyage = "land";
  const slow = Number((window as unknown as { __voyageSlow?: number }).__voyageSlow) || 1;
  timers.push(window.setTimeout(finish, 700 * slow));
}

export function stopVoyage(): void {
  finish();
}

function finish(): void {
  stopLoading?.();
  stopLoading = null;
  if (!active) return;
  active = false;
  phase = "out";
  for (const t of timers) window.clearTimeout(t);
  timers = [];
  if (skipListener) document.removeEventListener("pointerdown", skipListener, true);
  skipListener = null;
  delete document.body.dataset.voyage;
  if (node) {
    const n = node;
    if (!n.classList.contains("vg-out")) n.classList.add("vg-end");
    window.setTimeout(() => {
      if (active) return;
      n.hidden = true;
      n.className = "";
      n.innerHTML = "";
    }, 300);
  }
  const done = onDone;
  onDone = null;
  done?.();
}

export interface VoyageFact {
  label: string;
  value: string;
}

/**
 * 0.143: a few key facts of the city (rank, residents, funds, day) on the loading sign. Shown from the
 * first frame when cached, softly refreshed while the chart is open once the real city is in.
 */
export function setVoyageFacts(facts: VoyageFact[] | null): void {
  if (!active || !node) return;
  const list = node.querySelector<HTMLElement>(".vg-facts");
  if (!list) return;
  if (!facts || !facts.length) {
    list.hidden = true;
    list.innerHTML = "";
    return;
  }
  const html = facts.slice(0, 5).map((f) => f.label
    ? "<div><dt>" + esc(f.label) + "</dt><dd>" + esc(f.value) + "</dd></div>"
    : '<div class="vg-fact-solo"><dd>' + esc(f.value) + "</dd></div>").join("");
  if (list.innerHTML === html) return;
  const wasHidden = list.hidden;
  list.innerHTML = html;
  list.hidden = false;
  if (!wasHidden) {
    list.classList.remove("vg-facts-new");
    void list.offsetWidth;
  }
  list.classList.add("vg-facts-new");
}

/** Play the transition for a city name. Calls done() at the end (or when skipped). */
export function playVoyage(name: string, done: () => void): void {
  if (active) finish();
  if (!node) {
    node = document.createElement("div");
    node.id = "voyage";
    node.hidden = true;
    document.body.append(node);
  }
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  node.innerHTML = `<div class="vg-chart">${chart(name)}</div>
    <div class="vg-load" role="status">
      <em class="vg-load-badge">Lädt …</em>
      <i class="vg-bar"><em></em></i>
      <span class="vg-status">Insel wird geladen …</span>
      <p class="vg-tip"></p>
      <dl class="vg-facts" hidden></dl>
    </div>`;
  stopLoading?.();
  const statusEl = node.querySelector<HTMLElement>(".vg-status");
  const tipEl = node.querySelector<HTMLElement>(".vg-tip");
  stopLoading = startLoadingTicker((frame) => {
    if (statusEl) statusEl.textContent = frame.message;
    if (tipEl) tipEl.textContent = frame.tip;
  });
  node.className = reduced ? "vg-reduced" : "vg-play";
  node.hidden = false;
  active = true;
  phase = "play";
  hasIsland = false;
  islandAt = 0;
  islandFinal = false;
  outTimer = 0;
  ready = false;
  played = false;
  onDone = done;
  // Tap anywhere (also on the poster) skips.
  skipListener = () => finish();
  document.addEventListener("pointerdown", skipListener, { once: true, capture: true });
  const slow = Number((window as unknown as { __voyageSlow?: number }).__voyageSlow) || 1;
  document.documentElement.style.setProperty("--vg-slow", String(slow));
  document.body.dataset.voyage = reduced ? "fade" : "go";
  // Safety net: never hold the chart longer than 16 s (the lobby timeout reports errors at 15 s).
  timers.push(window.setTimeout(() => {
    phase = "hold";
    played = true;
  }, (reduced ? 650 : 2150) * slow));
  timers.push(window.setTimeout(finish, 16_000 * slow));
}
