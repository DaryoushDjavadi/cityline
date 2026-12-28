/**
 * The on-screen keyboard of a phone covers the lower part of the page without telling the layout.
 * Windows that hold the text field are moved into the part that is still visible, and back afterwards.
 */
const OPEN = 90;
const GAP = 8;

/** Text fields that bring up a keyboard. */
export function typesText(target: EventTarget | null): target is HTMLElement {
  if (target instanceof HTMLTextAreaElement) return true;
  return target instanceof HTMLInputElement && !/^(range|checkbox|radio|button|submit|color|file)$/.test(target.type);
}

/** How far a window has to go up: whole if it fits, else far enough for the field. Pure logic. */
export function liftFor(box: { top: number; bottom: number }, field: { bottom: number }, seen: { top: number; bottom: number }): number {
  const whole = Math.min(box.bottom + GAP - seen.bottom, box.top - seen.top - GAP);
  return Math.max(0, whole, field.bottom + GAP - seen.bottom);
}

export function installSoftKeyboard(): void {
  const view = window.visualViewport;
  if (!view) return;
  let box: HTMLElement | null = null;
  let filled = false;

  const release = () => {
    if (!box) return;
    box.classList.remove("kb-open");
    for (const name of ["top", "bottom", "height", "translate"]) box.style.removeProperty(name);
    box = null;
  };
  /** The window around the field: the nearest fixed one, or the outermost one laid over the game. */
  const frameOf = (field: HTMLElement): HTMLElement | null => {
    let over: HTMLElement | null = null;
    for (let at: HTMLElement | null = field.parentElement; at && at !== document.body; at = at.parentElement) {
      const { position } = getComputedStyle(at);
      if (position === "fixed") return at;
      if (position === "absolute") over = at;
    }
    return over;
  };
  const fit = () => {
    const field = document.activeElement;
    // Zoomed in with two fingers: the page is meant to be larger than the screen
    if (!typesText(field) || view.scale > 1.05 || window.innerHeight - view.height < OPEN) return release();
    const frame = frameOf(field);
    if (frame !== box) {
      release();
      if (!frame) return;
      box = frame;
      filled = frame.getBoundingClientRect().height > window.innerHeight * 0.9;
    }
    if (!box) return;
    if (filled) {
      box.classList.add("kb-open");
      box.style.top = `${view.offsetTop}px`;
      box.style.bottom = "auto";
      box.style.height = `${view.height}px`;
      field.scrollIntoView({ block: "nearest" });
      return;
    }
    box.style.removeProperty("translate");
    const lift = liftFor(box.getBoundingClientRect(), field.getBoundingClientRect(), { top: view.offsetTop, bottom: view.offsetTop + view.height });
    if (lift > 0) box.style.setProperty("translate", `0 ${-Math.round(lift)}px`);
  };

  view.addEventListener("resize", fit);
  view.addEventListener("scroll", fit);
  // Straight from one field to the next: the keyboard stays, the window may not
  document.addEventListener("focusin", fit);
}
