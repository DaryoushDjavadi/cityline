/**
 * Banner for "Zu Fuß": the player first picks a start tile (city street or park path).
 */
export class WalkStartBanner {
  readonly el: HTMLElement;
  private readonly deny: HTMLElement;
  private denyTimer = 0;

  constructor(opts: { defaultLabel: string; onDefault: () => void; onCancel: () => void }) {
    this.el = document.createElement("div");
    this.el.className = "walk-pick";
    this.el.hidden = true;
    this.el.setAttribute("role", "status");
    this.el.innerHTML = `
      <p class="walk-pick-msg">Tippe auf einen Weg/eine Straße, um dort loszulaufen.</p>
      <p class="walk-pick-deny" hidden></p>
      <div class="walk-pick-actions">
        <button type="button" class="walk-pick-default">${opts.defaultLabel}</button>
        <button type="button" class="walk-pick-cancel">Abbrechen</button>
      </div>`;
    this.deny = this.el.querySelector(".walk-pick-deny") as HTMLElement;
    this.el.querySelector(".walk-pick-default")!.addEventListener("click", (event) => {
      event.stopPropagation();
      opts.onDefault();
    });
    this.el.querySelector(".walk-pick-cancel")!.addEventListener("click", (event) => {
      event.stopPropagation();
      opts.onCancel();
    });
    document.body.append(this.el);
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  show(): void {
    this.el.hidden = false;
    this.clearDeny();
    document.body.dataset.walkPick = "on";
  }

  hide(): void {
    if (this.el.hidden) return;
    this.el.hidden = true;
    this.clearDeny();
    delete document.body.dataset.walkPick;
  }

  /** Brief refusal; stays in pick mode. */
  bump(text: string): void {
    this.deny.textContent = text;
    this.deny.hidden = false;
    window.clearTimeout(this.denyTimer);
    this.denyTimer = window.setTimeout(() => {
      this.deny.hidden = true;
    }, 2200);
  }

  private clearDeny(): void {
    window.clearTimeout(this.denyTimer);
    this.deny.hidden = true;
    this.deny.textContent = "";
  }
}
