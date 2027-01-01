import { BASE_URL } from "../base.ts";
function setHtml(el: HTMLElement, html: string): void {
  if (el.dataset.lastHtml === html) return;
  el.dataset.lastHtml = html;
  el.innerHTML = html;
}

/**
 * 0.198: Unified placement-preview & confirmation controller + UI bar shared by Stadt & Erlebnispark.
 * Single-placement tools show a preview on first tap, move on subsequent taps, and commit only on "Bauen".
 * Line / brush tools (roads, utility lines, paths, terrain, bulldoze) keep direct dragging without a bar.
 */

export interface PlacementState<TAnchor> {
  anchor: TAnchor | null;
  rot: number;
  rotatable: boolean;
}

/** Pure, DOM-free state machine for tap-preview -> move/rotate -> confirm/cancel placement. */
export class PlacementController<TAnchor> {
  private _anchor: TAnchor | null = null;
  private _rot = 0;
  private _rotatable = false;

  get anchor(): TAnchor | null {
    return this._anchor;
  }

  get rot(): number {
    return this._rot;
  }

  get rotatable(): boolean {
    return this._rotatable;
  }

  get hasPending(): boolean {
    return this._anchor !== null;
  }

  /** Switch tool or reset for a new placement session. */
  setTool(rotatable: boolean, defaultRot = 0): void {
    this._anchor = null;
    this._rotatable = rotatable;
    this._rot = ((defaultRot % 4) + 4) % 4;
  }

  /** First tap places preview; subsequent tap moves preview to the new spot. */
  tap(anchor: TAnchor, autoRot?: number): void {
    const first = this._anchor === null;
    this._anchor = anchor;
    if (first && typeof autoRot === "number") {
      this._rot = ((autoRot % 4) + 4) % 4;
    }
  }

  /** Rotate preview 90° clockwise (0 -> 1 -> 2 -> 3 -> 0). */
  rotate(): number {
    if (!this._rotatable) return this._rot;
    this._rot = (this._rot + 1) & 3;
    return this._rot;
  }

  /** Cancel pending preview without clearing the active tool. */
  cancel(): void {
    this._anchor = null;
  }

  /** Confirm placement when valid; returns { anchor, rot } and clears pending preview. */
  confirm(ok: boolean): { anchor: TAnchor; rot: number } | null {
    if (!ok || this._anchor === null) return null;
    const result = { anchor: this._anchor, rot: this._rot };
    this._anchor = null;
    return result;
  }

  snapshot(): PlacementState<TAnchor> {
    return { anchor: this._anchor, rot: this._rot, rotatable: this._rotatable };
  }
}

let asks: boolean | null = null;
/** Show a preview with "Bauen" first (as always), or build right where the player taps? */
export function buildAsks(): boolean {
  return (asks ??= localStorage.getItem("cityline.bauen-sofort") !== "1");
}
export function setBuildAsks(on: boolean): void {
  asks = on;
  localStorage.setItem("cityline.bauen-sofort", on ? "0" : "1");
  const box = document.querySelector<HTMLInputElement>("#opt-direct-build");
  if (box) box.checked = !on;
}
export const BUILD_ASK_OFF = "Ab jetzt baut ein Tippen sofort. Zurückstellen: Menü, „Sofort bauen“.";

const DIRECT_CITY_TOOLS = new Set([
  "inspect",
  "road",
  "dirt",
  "avenue",
  "bridge",
  "line",
  "pipe",
  "bulldoze",
  "fill",
  "flatten",
  "raise",
]);

const NON_ROTATABLE_CITY_TOOLS = new Set([
  "lamp",
  "harbor",
  "tierpark",
  "skatepark",
  "seaworld",
  "airport",
]);

/** True when a city tool uses the unified preview -> rotate -> confirm bar instead of direct drag/paint. */
export function isCityConfirmTool(tool: string): boolean {
  return !DIRECT_CITY_TOOLS.has(tool);
}

/** True when a single-placement city tool supports 90° rotation in preview and after placement. */
export function isCityToolRotatable(tool: string): boolean {
  return isCityConfirmTool(tool) && !NON_ROTATABLE_CITY_TOOLS.has(tool);
}

export interface BuildConfirmView {
  ok: boolean;
  size: string;
  name: string;
  /** Primary confirm button label, e.g. "Bauen · 120 €" or "Hier hin". */
  confirmLabel: string;
  /** Paid with own money: always asks. */
  asks?: boolean;
  /** Status text under the name (green when valid, amber hint, red reason). */
  line: string;
  tone: "good" | "warn" | "bad";
  canRotate: boolean;
  /** Variants to pick from, each with a card picture. */
  /** Two or more parts of one building that can be moved one by one. */
  parts?: { id: string; name: string; active: boolean }[];
  choices?: { id: number; name: string; note: string; picture: string; active: boolean }[];
}

export interface BuildConfirmBar {
  update: (view: BuildConfirmView | null) => void;
  hide: () => void;
  readonly element: HTMLElement;
}

const ICON_CANCEL = '<svg class="bcb-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const ICON_ROTATE = '<svg class="bcb-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>';
const ICON_CHECK = '<svg class="bcb-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 9.5 17 19 7.5"/></svg>';

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) =>
    ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === '"' ? "&quot;" : "&#39;",
  );
}

export function mountBuildConfirmBar(
  host: HTMLElement,
  options: {
    id: string;
    theme: "city" | "park";
    onConfirm: () => void;
    onCancel: () => void;
    onRotate: () => void;
    /** Player chose to build without asking from now on. */
    onAlways?: () => void;
    onChoice?: (id: number) => void;
    onPart?: (id: string) => void;
    /** Optional function returning the bottom offset in px above the build menu. */
    bottomOffset?: () => number;
  },
): BuildConfirmBar {
  const bar = document.createElement("div");
  bar.id = options.id;
  bar.className = "build-confirm-bar bcb--" + options.theme;
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Bau-Bestätigung");
  bar.hidden = true;

  const stop = (event: Event) => event.stopPropagation();
  bar.addEventListener("pointerdown", stop);
  bar.addEventListener("touchstart", stop, { passive: true });
  bar.addEventListener("click", (event) => {
    event.stopPropagation();
    const button = (event.target as HTMLElement).closest<HTMLElement>("[data-bcb]");
    const act = button?.dataset.bcb;
    if (act === "choice") options.onChoice?.(Number(button!.dataset.id));
    if (act === "part") options.onPart?.(button!.dataset.id!);
    if (act === "always") {
      setBuildAsks(false);
      options.onConfirm();
      options.onAlways?.();
    }
    if (act === "confirm") options.onConfirm();
    else if (act === "cancel") options.onCancel();
    else if (act === "rotate") options.onRotate();
  });

  host.append(bar);

  let draftObserver: ResizeObserver | null = null;
  const stopDraftObserver = (): void => {
    draftObserver?.disconnect();
    draftObserver = null;
  };
  const hide = () => {
    bar.hidden = true;
    stopDraftObserver();
  };

  const update = (view: BuildConfirmView | null) => {
    if (!view) {
      bar.hidden = true;
      return;
    }
    const rotBtn = view.canRotate
      ? '<button type="button" class="bcb-btn bcb-rotate" data-bcb="rotate" aria-label="Drehen" title="Um 90° drehen (R)">' + ICON_ROTATE + '<span class="bcb-key">Drehen <kbd>R</kbd></span></button>'
      : "";
    const html =
      '<div class="bcb-info">'
      + '<b class="bcb-size">' + escapeHtml(view.size) + '</b>'
      + '<span class="bcb-name">' + escapeHtml(view.name) + '</span>'
      + '<small class="bcb-line ' + view.tone + '">' + escapeHtml(view.line) + '</small>'
      + '</div>'
      + (view.parts ? '<div class="bcb-parts" role="group" aria-label="Station zum Verschieben">' + view.parts.map((p) =>
        '<button type="button" data-bcb="part" data-id="' + p.id + '" aria-pressed="' + p.active + '">' + escapeHtml(p.name) + '</button>').join("") + '</div>' : "")
      + (view.choices ? '<div class="bcb-choices">' + view.choices.map((c) =>
        '<button type="button" data-bcb="choice" data-id="' + c.id + '" aria-pressed="' + c.active + '"><img src="' + BASE_URL + 'karten/' + c.picture + '.webp" alt="" /><b>' + escapeHtml(c.name) + '</b><small>' + escapeHtml(c.note) + '</small></button>').join("") + '</div>' : "")
      + '<div class="bcb-actions">'
      + '<button type="button" class="bcb-btn bcb-cancel" data-bcb="cancel" aria-label="Abbrechen" title="Abbrechen (Esc)">' + ICON_CANCEL + '</button>'
      + rotBtn
      + '<button type="button" class="bcb-btn bcb-ok" data-bcb="confirm"' + (view.ok ? "" : " disabled") + '>' + ICON_CHECK + '<span>' + escapeHtml(view.confirmLabel) + '</span></button>'
      + (options.onAlways && !view.parts && !view.asks && view.ok ? '<button type="button" class="bcb-always" data-bcb="always" title="Ab jetzt ohne Nachfrage bauen">Immer sofort</button>' : "")
      + '</div>';
    setHtml(bar, html);
    bar.dataset.state = view.ok ? "ok" : "bad";
    bar.classList.toggle("bcb--aside", !!view.parts);
    bar.hidden = false;
    const low = document.querySelector<HTMLElement>(".run-build[data-pending-lift] .sk-build-low");
    const wasDraft = bar.classList.contains("bcb--piste-draft");
    bar.classList.toggle("bcb--piste-draft", !!low);
    stopDraftObserver();
    if (low) {
      const place = (): void => {
        if (!low.isConnected) { stopDraftObserver(); return; }
        bar.style.bottom = Math.max(12, Math.round(window.innerHeight - low.getBoundingClientRect().top + 10)) + "px";
      };
      place();
      if (typeof ResizeObserver !== "undefined") {
        draftObserver = new ResizeObserver(place);
        draftObserver.observe(low);
      }
    } else if (wasDraft && !options.bottomOffset) {
      bar.style.removeProperty("bottom");
    } else if (options.bottomOffset) {
      bar.style.bottom = Math.max(12, Math.round(options.bottomOffset())) + "px";
    }
  };

  return { update, hide, element: bar };
}
