/**
 * 0.199: Reliable first-click + animated progress-bar state for purchase, upgrade & hire buttons.
 */

export interface PendingActionState {
  key: string;
  startedAt: number;
  durationMs: number;
  doneAt: number | null;
}

const DEFAULT_DURATION_MS = 520;
const DONE_FLASH_MS = 260;

const pending = new Map<string, PendingActionState>();

export function beginActionPending(key: string, durationMs = DEFAULT_DURATION_MS, now = Date.now()): boolean {
  const existing = pending.get(key);
  if (existing) {
    const expiresAt = existing.doneAt !== null ? existing.doneAt + DONE_FLASH_MS : existing.startedAt + existing.durationMs + 350;
    if (now < expiresAt) return false;
  }
  pending.set(key, { key, startedAt: now, durationMs, doneAt: null });
  return true;
}

export function finishActionPending(key: string, now = Date.now()): void {
  const state = pending.get(key);
  if (!state) return;
  if (state.doneAt === null) state.doneAt = now;
}

export function clearActionPending(key: string): void {
  pending.delete(key);
}

export function clearAllPendingActions(): void {
  pending.clear();
}

export function getActionPending(key: string, now = Date.now()): PendingActionState | null {
  const state = pending.get(key);
  if (!state) return null;
  const expiresAt = state.doneAt !== null ? state.doneAt + DONE_FLASH_MS : state.startedAt + state.durationMs + 400;
  if (now >= expiresAt) {
    pending.delete(key);
    return null;
  }
  return state;
}

export function isActionPending(key: string, now = Date.now()): boolean {
  return getActionPending(key, now) !== null;
}

export function actionProgressRatio(key: string, now = Date.now()): number {
  const state = getActionPending(key, now);
  if (!state) return 0;
  if (state.doneAt !== null) return 1;
  return Math.max(0.08, Math.min(1, (now - state.startedAt) / Math.max(120, state.durationMs)));
}

export function syncActionButtonVisual(button: HTMLButtonElement, key: string): void {
  button.classList.add("cl-act-btn");
  button.dataset.actionKey = key;
  const state = getActionPending(key);
  if (!state) {
    button.classList.remove("is-pending", "is-done");
    button.style.removeProperty("--act-dur");
    button.style.removeProperty("--act-delay");
    return;
  }
  const elapsed = Math.max(0, Date.now() - state.startedAt);
  button.style.setProperty("--act-dur", state.durationMs + "ms");
  button.style.setProperty("--act-delay", "-" + Math.min(elapsed, state.durationMs) + "ms");
  button.classList.add("is-pending");
  button.classList.toggle("is-done", state.doneAt !== null);
  if (!button.disabled) button.dataset.actWait = "";
  button.disabled = true;
}

/** Every button for this action: after the click the card may have been drawn anew with a fresh one. */
function eachButton(key: string, run: (button: HTMLButtonElement) => void): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-action-key]")) if (button.dataset.actionKey === key) run(button);
}

export function triggerActionWithProgress(
  button: HTMLButtonElement,
  key: string,
  onTrigger: () => void,
  options: { durationMs?: number } = {},
): boolean {
  const durationMs = options.durationMs ?? DEFAULT_DURATION_MS;
  if (button.disabled) return false;
  if (!beginActionPending(key, durationMs)) return false;
  syncActionButtonVisual(button, key);
  onTrigger();
  window.setTimeout(() => {
    finishActionPending(key);
    eachButton(key, (now) => syncActionButtonVisual(now, key));
    window.setTimeout(() => {
      clearActionPending(key);
      eachButton(key, (now) => {
        syncActionButtonVisual(now, key);
        // Closed only for the wait, not because it is full or too expensive
        if (now.dataset.actWait === undefined) return;
        delete now.dataset.actWait;
        now.disabled = false;
      });
    }, DONE_FLASH_MS);
  }, durationMs);
  return true;
}

export function wireActionButton(
  button: HTMLButtonElement,
  key: string,
  onTrigger: () => void,
  options: { durationMs?: number } = {},
): void {
  syncActionButtonVisual(button, key);
  let triggeredByPointer = false;
  let downX = 0;
  let downY = 0;
  let tracking = false;
  button.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    downX = e.clientX;
    downY = e.clientY;
    tracking = true;
  });
  button.addEventListener("pointerup", (e) => {
    if (!tracking) return;
    tracking = false;
    if (e.pointerType === "mouse") return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 14) return;
    triggeredByPointer = true;
    e.preventDefault();
    triggerActionWithProgress(button, key, onTrigger, options);
    window.setTimeout(() => { triggeredByPointer = false; }, 400);
  });
  button.addEventListener("pointercancel", () => { tracking = false; });
  button.addEventListener("click", (e) => {
    if (triggeredByPointer) {
      e.preventDefault();
      return;
    }
    triggerActionWithProgress(button, key, onTrigger, options);
  });
}
