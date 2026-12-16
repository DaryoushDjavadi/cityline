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
let onDone: (() => void) | null = null;
let skipListener: ((event: Event) => void) | null = null;

export function voyageActive(): boolean {
  return active;
}

/** True while the chart still covers the game and waits for the city. */
export function voyageHolding(): boolean {
  return active && phase !== "out" && !(ready && played);
}

export function voyageNeedsIsland(): boolean {
  return active && !hasIsland;
}

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const PLACEHOLDER = "M200 132c30-6 62 10 68 40 5 24-8 40-3 58 5 22-16 38-40 35-18-3-27 10-48 5-24-5-35-27-29-48 4-16-13-24-8-45 7-27 32-40 60-45z";

function chart(name: string): string {
  const label = esc(name.slice(0, 22));
  const w = Math.max(84, Math.min(168, label.length * 9.5 + 30));
  return `<svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <pattern id="vg-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="8" stroke="#2c4c44" stroke-width="1.2"/></pattern>
    <pattern id="vg-grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" fill="none" stroke="#f3e9d2" stroke-opacity="0.12" stroke-width="1"/></pattern>
  </defs>
  <rect width="400" height="400" fill="#17332d"/>
  <rect width="400" height="400" fill="url(#vg-hatch)" opacity="0.5"/>
  <rect width="400" height="400" fill="url(#vg-grid)"/>
  <g class="vg-rings" fill="none" stroke="#f3e9d2" stroke-opacity="0.2">
    <circle cx="200" cy="200" r="112"/><circle cx="200" cy="200" r="138"/>
  </g>
  <g class="vg-ph">
    <path d="${PLACEHOLDER}" fill="#f3e9d2" stroke="#c9b98f" stroke-width="3"/>
  </g>
  <image class="vg-real" x="104" y="104" width="192" height="192" href="" preserveAspectRatio="xMidYMid meet"/>
  <path d="M30 380 C80 340 96 300 140 290 S 180 262 194 238" fill="none" stroke="#e2452b" stroke-width="3" stroke-dasharray="7 7" class="vg-route"/>
  <g class="vg-compass" transform="translate(52 72)" fill="none" stroke="#f3e9d2" stroke-opacity="0.75">
    <circle r="24"/><circle r="17" stroke-opacity="0.4"/>
    <path d="M0-30L5 0 0 30-5 0Z" fill="#f2b33d" stroke="none"/><path d="M-30 0L0 4 30 0 0-4Z" fill="#f3e9d2" fill-opacity="0.5" stroke="none"/>
    <text y="-35" fill="#f3e9d2" stroke="none" font-size="11" text-anchor="middle" font-family="CL Sign, Arial Black, sans-serif">N</text>
  </g>
  <g transform="translate(200 206) scale(0.72)"><g class="vg-pin">
    <path d="M0 0c-8-12-12-18-12-24a12 12 0 0 1 24 0c0 6-4 12-12 24z" fill="#e2452b" stroke="#9c2a17" stroke-width="2"/>
    <circle cy="-24" r="4.5" fill="#f3e9d2"/>
    <g transform="translate(${-w / 2} -76)">
      <rect width="${w}" height="34" rx="5" fill="#10201b" stroke="#f2b33d" stroke-width="2"/>
      <text x="${w / 2}" y="23" fill="#f3e9d2" font-size="16" text-anchor="middle" font-family="CL Sign, Arial Black, sans-serif">${label}</text>
    </g>
  </g></g>
</svg>`;
}

/**
 * Soft silhouette of the land (terrain != water) as a PNG data URL: one pixel per cell, upscaled with
 * smoothing, then thresholded into a paper fill with a sand rim. ~65k pixels, a few ms once per load.
 */
function islandImage(land: (x: number, y: number) => boolean, width: number, height: number): string | null {
  const small = document.createElement("canvas");
  small.width = width + 4;
  small.height = height + 4;
  const sctx = small.getContext("2d");
  if (!sctx) return null;
  const img = sctx.createImageData(small.width, small.height);
  let count = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!land(x, y)) continue;
      const o = ((y + 2) * small.width + x + 2) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = img.data[o + 3] = 255;
      count += 1;
    }
  }
  if (count === 0) return null;
  sctx.putImageData(img, 0, 0);
  const size = 512;
  const big = document.createElement("canvas");
  big.width = size;
  big.height = size;
  const ctx = big.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const scale = size / Math.max(small.width, small.height);
  const dw = small.width * scale;
  const dh = small.height * scale;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.filter = `blur(${Math.max(1.5, scale * 0.45)}px)`;
  ctx.drawImage(small, (size - dw) / 2, (size - dh) / 2, dw, dh);
  ctx.filter = "none";
  const data = ctx.getImageData(0, 0, size, size);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3];
    if (a > 132) {
      px[i] = 0xf3; px[i + 1] = 0xe9; px[i + 2] = 0xd2; px[i + 3] = 255;
    } else if (a > 92) {
      px[i] = 0xc9; px[i + 1] = 0xb9; px[i + 2] = 0x8f; px[i + 3] = 255;
    } else {
      px[i + 3] = 0;
    }
  }
  ctx.putImageData(data, 0, 0);
  return big.toDataURL("image/png");
}

/** Swap the placeholder island for the real outline of the city (once per voyage). */
export function setVoyageIsland(land: (x: number, y: number) => boolean, width: number, height: number): void {
  if (!active || hasIsland || !node) return;
  hasIsland = true;
  const url = islandImage(land, width, height);
  if (!url) return;
  const image = node.querySelector<SVGImageElement>(".vg-real");
  if (!image) return;
  image.setAttribute("href", url);
  node.classList.add("vg-has-real");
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
    <div class="vg-load" role="status"><b>${esc(name.slice(0, 22))}</b><span>wird geladen</span><i><em></em></i></div>`;
  node.className = reduced ? "vg-reduced" : "vg-play";
  node.hidden = false;
  active = true;
  phase = "play";
  hasIsland = false;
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
