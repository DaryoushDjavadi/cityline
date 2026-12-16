/**
 * 0.140: iPhone long press must move buildings, not select text or open Safari's "Kopieren" menu.
 * Text fields (chat, name, seed, notes) stay selectable and copyable.
 */
const EDITABLE = "input, textarea, select, [contenteditable=''], [contenteditable='true'], .selectable";

function editable(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest(EDITABLE);
}

export function installNoSelect(): void {
  document.addEventListener("contextmenu", (event) => {
    if (!editable(event.target)) event.preventDefault();
  });
  document.addEventListener("selectstart", (event) => {
    if (!editable(event.target)) event.preventDefault();
  });
  // Old iOS page pinch (the game has its own two-finger camera); double-tap zoom is off via touch-action.
  for (const type of ["gesturestart", "gesturechange"]) {
    document.addEventListener(type, (event) => {
      if (!editable(event.target)) event.preventDefault();
    }, { passive: false });
  }
}
