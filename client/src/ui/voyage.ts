/**
 * 0.139: Übergang vom Ticket ins Spiel. The lobby panels slide away (poster free again), the camera
 * leans into the poster, a Parkschild sea chart crossfades in, zooms onto the island with a pin sign
 * "<Stadt>", and hands over to the arrival sign and the build-up wave. Pure CSS/SVG (cheap on an
 * iPhone 11), ~2.1 s, a tap skips, "Bewegung reduzieren" only fades.
 */
let node: HTMLElement | null = null;
let active = false;
let timers: number[] = [];
let onDone: (() => void) | null = null;

export function voyageActive(): boolean {
  return active;
}

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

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
  <g transform="translate(-44 -14)">
  <g class="vg-rings" fill="none" stroke="#f3e9d2" stroke-opacity="0.22">
    <path d="M232 152c34-6 70 14 74 48s-16 70-52 78-74-6-84-40 28-80 62-86z"/>
    <path d="M230 136c44-8 90 18 94 62s-22 90-68 100-94-8-106-52 36-102 80-110z"/>
  </g>
  <path class="vg-island" d="M236 170c22-4 46 8 50 30 4 18-6 30-2 44 4 16-12 28-30 26-14-2-20 8-36 4-18-4-26-20-22-36 3-12-10-18-6-34 5-20 24-30 46-34z" fill="#f3e9d2"/>
  <path d="M236 170c22-4 46 8 50 30 4 18-6 30-2 44 4 16-12 28-30 26-14-2-20 8-36 4-18-4-26-20-22-36 3-12-10-18-6-34 5-20 24-30 46-34z" fill="none" stroke="#c9b98f" stroke-width="3"/>
  <g fill="#7fae6a" opacity="0.8"><circle cx="232" cy="200" r="7"/><circle cx="246" cy="214" r="6"/><circle cx="262" cy="196" r="5"/><circle cx="226" cy="232" r="6"/></g>
  <path d="M60 350 C110 320 120 280 170 270 S 210 250 236 232" fill="none" stroke="#e2452b" stroke-width="3" stroke-dasharray="7 7" class="vg-route"/>
  <g class="vg-compass" transform="translate(78 92)" fill="none" stroke="#f3e9d2" stroke-opacity="0.75">
    <circle r="28"/><circle r="20" stroke-opacity="0.4"/>
    <path d="M0-34L6 0 0 34-6 0Z" fill="#f2b33d" stroke="none"/><path d="M-34 0L0 5 34 0 0-5Z" fill="#f3e9d2" fill-opacity="0.5" stroke="none"/>
    <text y="-40" fill="#f3e9d2" stroke="none" font-size="12" text-anchor="middle" font-family="CL Sign, Arial Black, sans-serif">N</text>
  </g>
  <g class="vg-pin" transform="translate(244 214)">
    <path d="M0 0c-8-12-12-18-12-24a12 12 0 0 1 24 0c0 6-4 12-12 24z" fill="#e2452b" stroke="#9c2a17" stroke-width="2"/>
    <circle cy="-24" r="4.5" fill="#f3e9d2"/>
    <g transform="translate(${-w / 2} -76)">
      <rect width="${w}" height="34" rx="5" fill="#10201b" stroke="#f2b33d" stroke-width="2"/>
      <text x="${w / 2}" y="23" fill="#f3e9d2" font-size="16" text-anchor="middle" font-family="CL Sign, Arial Black, sans-serif">${label}</text>
    </g>
  </g>
  </g>
</svg>`;
}

export function stopVoyage(): void {
  finish();
}

function finish(): void {
  if (!active) return;
  active = false;
  for (const t of timers) window.clearTimeout(t);
  timers = [];
  delete document.body.dataset.voyage;
  if (node) {
    node.classList.add("vg-end");
    const n = node;
    window.setTimeout(() => {
      n.hidden = true;
      n.className = "";
    }, 260);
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
    node.addEventListener("pointerdown", () => finish());
    document.body.append(node);
  }
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  node.innerHTML = `<div class="vg-chart">${chart(name)}</div>`;
  node.className = reduced ? "vg-reduced" : "";
  node.hidden = false;
  active = true;
  onDone = done;
  // Tap anywhere (also on the poster) skips.
  const skip = () => finish();
  document.addEventListener("pointerdown", skip, { once: true, capture: true });
  // e2e only: stretch the timeline so screenshots can follow it (CSS rate is slowed via CDP).
  const slow = Number((window as unknown as { __voyageSlow?: number }).__voyageSlow) || 1;
  const at = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms * slow));
  if (reduced) {
    document.body.dataset.voyage = "fade";
    at(() => node!.classList.add("vg-in"), 20);
    at(finish, 650);
    return;
  }
  document.body.dataset.voyage = "out";
  at(() => { document.body.dataset.voyage = "lean"; }, 320);
  at(() => node!.classList.add("vg-in"), 700);
  at(() => node!.classList.add("vg-zoom"), 1150);
  at(finish, 2150);
}
