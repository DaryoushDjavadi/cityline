/** A centred card with title, back and close: album and places build theirs on it. */
import "../train/train.css";

export abstract class Sheet {
  protected readonly root = document.createElement("div");
  private from: Element | null = null;
  private shownAt = 0;

  constructor(label: string) {
    this.root.className = "tc-back";
    this.root.hidden = true;
    this.root.innerHTML = `<section class="rc" role="dialog" aria-modal="true" aria-label="${label}" tabindex="-1"><header><button type="button" class="rc-back" data-act="back" aria-label="Zurück">‹</button><h2></h2><button type="button" class="rc-x" data-act="close" aria-label="Schließen">×</button></header><div class="rc-body"></div></section>`;
    document.body.append(this.root);
    this.root.addEventListener("click", (event) => {
      // The second half of a double tap that opened the card must not close it again
      if (event.target === this.root) return performance.now() - this.shownAt > 600 ? this.close() : undefined;
      const button = (event.target as HTMLElement).closest("button");
      const act = button?.dataset.act;
      if (act === "close") this.close();
      else if (act) this.act(act, button!);
    });
    this.root.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Escape") this.close();
    });
  }

  protected abstract act(name: string, button: HTMLButtonElement): void;

  get open(): boolean { return !this.root.hidden; }

  protected reveal(): void {
    if (this.root.hidden) {
      if (document.pointerLockElement) document.exitPointerLock();
      this.from = document.activeElement;
      this.shownAt = performance.now();
    }
    this.root.hidden = false;
    this.root.querySelector<HTMLElement>(".rc")!.focus({ preventScroll: true });
  }

  close(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    (this.from as HTMLElement | null)?.focus?.({ preventScroll: true });
  }

  protected fill(title: string, back: boolean, html: string): HTMLElement {
    this.root.querySelector("h2")!.textContent = title;
    this.root.querySelector<HTMLElement>(".rc-back")!.hidden = !back;
    const body = this.root.querySelector<HTMLElement>(".rc-body")!;
    body.innerHTML = html;
    return body;
  }
}

export const escapeText = (text: string): string => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
