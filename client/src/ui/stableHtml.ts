/**
 * 0.137: re-render a panel only when its markup changed, keep every scroll position, and never
 * swap the DOM while the player is scrolling a strip (that snapped horizontal lists back to the start
 * in the Gehege / Park build mode on phones).
 */
const scrolledAt = new WeakMap<HTMLElement, number>();
const watched = new WeakSet<HTMLElement>();
const timers = new WeakMap<HTMLElement, number>();
const SCROLL_QUIET_MS = 450;
/** Panels with a finger or mouse button down: swapping the button now would swallow the click. */
const pressed = new Map<HTMLElement, (html: string) => string>();
/** On touch screens the click follows the release a little later. */
const RELEASE_MS = 60;

function released(): void {
  if (pressed.size === 0) return;
  const held = [...pressed];
  window.setTimeout(() => {
    for (const [el, render] of held) {
      if (pressed.get(el) !== render) continue;
      pressed.delete(el);
      const next = el.dataset.pendingHtml;
      if (next !== undefined) setStableHtml(el, next, render);
    }
  }, RELEASE_MS);
}
for (const type of ["pointerup", "pointercancel"]) window.addEventListener(type, released, true);

function keyOf(node: HTMLElement): string {
  if (node.id) return `#${node.id}`;
  const cls = typeof node.className === "string" ? node.className.trim().split(/\s+/)[0] ?? "" : "";
  return `${node.tagName}.${cls}`;
}

/** The player just pressed something in here: show the answer at once, even right after scrolling. */
export function answerNow(el: HTMLElement): void {
  scrolledAt.delete(el);
  pressed.delete(el);
}

export function setStableHtml(el: HTMLElement, html: string, render: (html: string) => string): void {
  if (!watched.has(el)) {
    watched.add(el);
    el.addEventListener("scroll", () => scrolledAt.set(el, performance.now()), { capture: true, passive: true });
    el.addEventListener("pointerdown", () => pressed.set(el, render), { capture: true, passive: true });
  }
  if (el.dataset.html === html) {
    delete el.dataset.pendingHtml;
    return;
  }
  if (pressed.has(el)) {
    el.dataset.pendingHtml = html;
    return;
  }
  const since = performance.now() - (scrolledAt.get(el) ?? -1e9);
  if (since < SCROLL_QUIET_MS) {
    // Still scrolling (or momentum): apply the newest markup once the strip is at rest.
    el.dataset.pendingHtml = html;
    if (!timers.has(el)) {
      timers.set(el, window.setTimeout(() => {
        timers.delete(el);
        const next = el.dataset.pendingHtml;
        delete el.dataset.pendingHtml;
        if (next !== undefined) setStableHtml(el, next, render);
      }, SCROLL_QUIET_MS - since + 20));
    }
    return;
  }
  const saved: { key: string; n: number; left: number; top: number }[] = [];
  const seen = new Map<string, number>();
  for (const node of el.querySelectorAll<HTMLElement>("*")) {
    if (node.scrollLeft === 0 && node.scrollTop === 0) continue;
    const key = keyOf(node);
    const n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    saved.push({ key, n, left: node.scrollLeft, top: node.scrollTop });
  }
  el.dataset.html = html;
  delete el.dataset.pendingHtml;
  el.innerHTML = render(html);
  if (saved.length === 0) return;
  const found = new Map<string, HTMLElement[]>();
  for (const node of el.querySelectorAll<HTMLElement>("*")) {
    const key = keyOf(node);
    const list = found.get(key);
    if (list) list.push(node);
    else found.set(key, [node]);
  }
  for (const entry of saved) {
    const node = found.get(entry.key)?.[entry.n];
    if (!node) continue;
    node.scrollLeft = entry.left;
    node.scrollTop = entry.top;
  }
}
