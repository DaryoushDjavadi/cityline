/**
 * Compact floating menu for map long-press (mobile "Zu Fuß" and similar).
 */
export interface MapContextItem {
  id: string;
  label: string;
  iconHtml?: string;
  disabled?: boolean;
  onPick: () => void;
}

export class MapContextMenu {
  readonly el: HTMLElement;
  private readonly list: HTMLElement;
  private closer: ((event: PointerEvent) => void) | null = null;

  constructor() {
    this.el = document.createElement("div");
    this.el.className = "map-ctx";
    this.el.hidden = true;
    this.el.setAttribute("role", "menu");
    this.list = document.createElement("div");
    this.list.className = "map-ctx-list";
    this.el.append(this.list);
    document.body.append(this.el);
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  show(clientX: number, clientY: number, items: MapContextItem[]): void {
    this.hide();
    this.list.replaceChildren();
    for (const item of items) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "map-ctx-item";
      button.setAttribute("role", "menuitem");
      button.disabled = !!item.disabled;
      button.innerHTML = `${item.iconHtml ?? ""}<span>${item.label}</span>`;
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.hide();
        if (!item.disabled) item.onPick();
      });
      this.list.append(button);
    }
    this.el.hidden = false;
    const pad = 10;
    const width = this.el.offsetWidth || 180;
    const height = this.el.offsetHeight || 52;
    const x = Math.max(pad, Math.min(clientX - width / 2, window.innerWidth - width - pad));
    // Sit above the finger so the lift and next tap land on the option.
    const y = Math.max(pad, Math.min(clientY - height - 18, window.innerHeight - height - pad));
    this.el.style.left = `${Math.round(x)}px`;
    this.el.style.top = `${Math.round(y)}px`;

    this.closer = (event: PointerEvent) => {
      if (this.el.contains(event.target as Node)) return;
      this.hide();
    };
    // Defer so the releasing finger that opened the menu does not dismiss it.
    window.setTimeout(() => {
      if (this.closer) window.addEventListener("pointerdown", this.closer, true);
    }, 0);
  }

  hide(): void {
    if (this.el.hidden && !this.closer) return;
    this.el.hidden = true;
    this.list.replaceChildren();
    if (this.closer) {
      window.removeEventListener("pointerdown", this.closer, true);
      this.closer = null;
    }
  }
}

/** Touch long-press delay used for the map context menu. */
export const MAP_LONG_PRESS_MS = 480;
/** Cancel the hold once the finger moves this far (same ballpark as pan arming). */
export const MAP_LONG_PRESS_SLOP = 10;
