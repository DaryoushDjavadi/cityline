/** "Bug melden" in the settings (or F8 anywhere): short form plus the list of everything reported so far. */
import { BUG_CATEGORIES, BUG_SEVERITIES, type BugReport } from "../../../shared/src/bugReport.ts";
import { apiUrl } from "../game/serverUrl.ts";
import { recentErrors } from "./errorLog.ts";

export interface BugScene {
  /** One line for the list, e.g. "Zu Fuß · 2 Spieler". */
  label: string;
  version: string;
  /** Details for whoever fixes it: camera, mode, players … */
  details: Record<string, unknown>;
  city: unknown;
}

interface Hooks {
  playerName: () => string;
  scene: () => BugScene;
}

const WAITING_KEY = "cityline-bugs-waiting-v1";
/** The server accepts 2 MB per request. */
const MAX_BODY = 1_900_000;

/** Picture of what is on screen right now. Runs right behind the game's own frame, while its canvas is still filled. */
function capturePicture(): Promise<string | null> {
  return new Promise((resolve) => {
    const giveUp = window.setTimeout(() => resolve(null), 1200);
    requestAnimationFrame(() => {
      window.clearTimeout(giveUp);
      try {
        const source = [...document.querySelectorAll("canvas")]
          .map((canvas) => ({ canvas, box: canvas.getBoundingClientRect() }))
          .filter(({ canvas, box }) => canvas.width > 200 && box.width * box.height > 0 && getComputedStyle(canvas).visibility !== "hidden")
          .sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height)[0]?.canvas;
        if (!source) return resolve(null);
        const scale = Math.min(1, 960 / source.width);
        const picture = document.createElement("canvas");
        picture.width = Math.round(source.width * scale);
        picture.height = Math.round(source.height * scale);
        picture.getContext("2d")!.drawImage(source, 0, 0, picture.width, picture.height);
        resolve(picture.toDataURL("image/jpeg", 0.7));
      } catch {
        resolve(null);
      }
    });
  });
}

function when(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.toLocaleDateString("de-DE", { day: "numeric", month: "short" })}, ${date.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export class BugReporter {
  private readonly root: HTMLElement;
  private readonly form: HTMLFormElement;
  private readonly list: HTMLElement;
  private readonly text: HTMLTextAreaElement;
  private readonly place: HTMLInputElement;
  private readonly withSnapshot: HTMLInputElement;
  private readonly send: HTMLButtonElement;
  private readonly status: HTMLElement;
  private readonly picks: Record<"severity" | "category", string | null> = { severity: null, category: null };
  private picture: string | null = null;
  private scene: BugScene | null = null;
  private before: HTMLElement | null = null;
  private opening = false;

  constructor(private readonly hooks: Hooks) {
    this.root = el("div", "bug-sheet");
    this.root.id = "bug-report";
    this.root.hidden = true;
    this.root.innerHTML = `
      <section class="bug-card" role="dialog" aria-modal="true" aria-labelledby="bug-title">
        <header class="bug-head"><h2 id="bug-title">Bug melden</h2><button type="button" class="bug-close" aria-label="Schließen">×</button></header>
        <nav class="bug-tabs"><button type="button" data-tab="form" aria-pressed="true">Neu melden</button><button type="button" data-tab="list" aria-pressed="false">Gemeldet</button></nav>
        <form class="bug-form">
          <label class="bug-field">Was ist los?<textarea name="text" rows="4" maxlength="2000" required placeholder="z. B. Nach dem Lift hängt das Spiel. Oder: macht noch nicht so richtig Spaß."></textarea></label>
          <label class="bug-field">Wo war das? <small>optional</small><input name="place" type="text" maxlength="160" autocomplete="off" placeholder="z. B. beim Surfen, am Hafen"></label>
          <fieldset class="bug-picks" data-pick="severity"><legend>Wie schlimm? <small>optional</small></legend></fieldset>
          <fieldset class="bug-picks" data-pick="category"><legend>Worum geht’s? <small>optional</small></legend></fieldset>
          <label class="bug-snap"><input name="snapshot" type="checkbox" checked><span>Spielstand, Bild und Gerätedaten mitschicken<small>Hilft beim Nachstellen. Meldungen kann jeder sehen, der hier spielt.</small></span></label>
          <p class="bug-status" role="status"></p>
          <button type="submit" class="bug-send">Abschicken</button>
        </form>
        <div class="bug-list" hidden></div>
      </section>`;
    this.form = this.root.querySelector("form")!;
    this.list = this.root.querySelector(".bug-list")!;
    this.text = this.root.querySelector("textarea")!;
    this.place = this.root.querySelector<HTMLInputElement>("[name=place]")!;
    this.withSnapshot = this.root.querySelector<HTMLInputElement>("[name=snapshot]")!;
    this.send = this.root.querySelector<HTMLButtonElement>(".bug-send")!;
    this.status = this.root.querySelector<HTMLElement>(".bug-status")!;
    this.fillPicks("severity", BUG_SEVERITIES);
    this.fillPicks("category", BUG_CATEGORIES);
    document.body.appendChild(this.root);

    this.root.querySelector(".bug-close")!.addEventListener("click", () => this.close());
    this.root.addEventListener("pointerdown", (event) => {
      if (event.target === this.root) this.close();
    });
    this.root.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((tab) =>
      tab.addEventListener("click", () => this.showTab(tab.dataset.tab === "list")),
    );
    this.form.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.submit();
    });
    // Typing must not steer the board or trigger build shortcuts underneath
    for (const type of ["keydown", "keyup", "keypress"] as const) {
      window.addEventListener(type, (event) => {
        if (type === "keydown" && event.key === "F8") {
          event.preventDefault();
          if (this.root.hidden) void this.open();
          else this.close();
          return;
        }
        if (this.root.hidden) return;
        event.stopPropagation();
        if (type === "keydown" && event.key === "Escape") this.close();
      }, true);
    }
    window.setTimeout(() => void this.sendWaiting(), 4000);
  }

  async open(): Promise<void> {
    if (!this.root.hidden || this.opening) return;
    this.opening = true;
    // Picture and state first: the moment the player saw the bug, not the moment they finished typing
    this.picture = await capturePicture();
    try {
      this.scene = this.hooks.scene();
    } catch (error) {
      console.warn("Spielstand für die Meldung fehlt", error);
      this.scene = null;
    }
    this.opening = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.root.hidden = false;
    this.status.textContent = "";
    this.showTab(false);
    this.text.focus();
  }

  close(): void {
    this.root.hidden = true;
    this.before?.focus();
  }

  private showTab(list: boolean): void {
    this.form.hidden = list;
    this.list.hidden = !list;
    this.root.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((tab) =>
      tab.setAttribute("aria-pressed", String((tab.dataset.tab === "list") === list)),
    );
    if (list) void this.loadList();
  }

  private fillPicks(kind: "severity" | "category", options: readonly { id: string; label: string }[]): void {
    const field = this.root.querySelector(`[data-pick="${kind}"]`)!;
    const buttons = options.map((option) => {
      const button = el("button", "bug-pick", option.label);
      button.type = "button";
      button.dataset.id = option.id;
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("click", () => {
        this.picks[kind] = this.picks[kind] === option.id ? null : option.id;
        for (const other of buttons) other.setAttribute("aria-pressed", String(other.dataset.id === this.picks[kind]));
      });
      return button;
    });
    field.append(...buttons);
  }

  private async submit(): Promise<void> {
    const text = this.text.value.trim();
    if (!text) {
      this.status.textContent = "Schreib kurz, was los ist.";
      this.text.focus();
      return;
    }
    const report = {
      text,
      place: this.place.value.trim(),
      severity: this.picks.severity,
      category: this.picks.category,
      player: this.hooks.playerName(),
      version: this.scene?.version ?? "",
      scene: this.scene?.label ?? "",
    };
    let body = JSON.stringify(report);
    if (this.withSnapshot.checked) {
      const extra = { ...this.scene?.details, errors: recentErrors(), picture: this.picture };
      const full = JSON.stringify({ ...report, snapshot: { ...extra, city: this.scene?.city ?? null } });
      body = full.length < MAX_BODY ? full : JSON.stringify({ ...report, snapshot: extra });
    }
    this.send.disabled = true;
    this.status.textContent = "Wird gesendet …";
    const sent = await this.post(body);
    this.send.disabled = false;
    if (sent === "refused") {
      this.status.textContent = "Der Server hat die Meldung nicht angenommen. Versuch es gleich noch mal.";
      return;
    }
    if (sent === "offline") this.keepForLater(report);
    this.form.reset();
    this.picks.severity = this.picks.category = null;
    this.root.querySelectorAll(".bug-pick").forEach((pick) => pick.setAttribute("aria-pressed", "false"));
    if (sent === "offline") this.status.textContent = "Kein Netz. Der Text ist gespeichert und geht beim nächsten Start raus.";
    else this.showTab(true);
  }

  private async post(body: string): Promise<"ok" | "refused" | "offline"> {
    try {
      const response = await fetch(apiUrl("/api/bugs"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(20_000),
      });
      return response.ok ? "ok" : "refused";
    } catch {
      return "offline";
    }
  }

  private waiting(): unknown[] {
    try {
      const kept = JSON.parse(localStorage.getItem(WAITING_KEY) ?? "[]") as unknown;
      return Array.isArray(kept) ? kept : [];
    } catch {
      return [];
    }
  }

  private setWaiting(reports: unknown[]): void {
    try {
      if (reports.length === 0) localStorage.removeItem(WAITING_KEY);
      else localStorage.setItem(WAITING_KEY, JSON.stringify(reports.slice(-20)));
    } catch {
      /* private mode */
    }
  }

  private keepForLater(report: unknown): void {
    this.setWaiting([...this.waiting(), report]);
  }

  private async sendWaiting(): Promise<void> {
    const open = this.waiting();
    while (open.length > 0) {
      if ((await this.post(JSON.stringify(open[0]))) === "offline") break;
      open.shift();
      this.setWaiting(open);
    }
  }

  private async loadList(): Promise<void> {
    this.list.replaceChildren(el("p", "bug-empty", "Wird geladen …"));
    try {
      const response = await fetch(apiUrl("/api/bugs"), { cache: "no-store", signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error(String(response.status));
      const data = (await response.json()) as { reports?: BugReport[] };
      const reports = data.reports ?? [];
      if (reports.length === 0) {
        this.list.replaceChildren(el("p", "bug-empty", "Noch nichts gemeldet."));
        return;
      }
      const sorted = [...reports].sort((a, b) => Number(a.done) - Number(b.done));
      this.list.replaceChildren(...sorted.map((report) => this.item(report)));
    } catch {
      this.list.replaceChildren(el("p", "bug-empty", "Die Liste ist gerade nicht erreichbar."));
    }
  }

  private item(report: BugReport): HTMLElement {
    const item = el("article", `bug-item${report.done ? " is-done" : ""}`);
    if (report.severity) item.dataset.severity = report.severity;
    const tags = [
      BUG_SEVERITIES.find((s) => s.id === report.severity)?.label,
      BUG_CATEGORIES.find((c) => c.id === report.category)?.label,
      report.place,
    ].filter((tag): tag is string => Boolean(tag));
    const done = el("button", "bug-done", report.done ? "Wieder öffnen" : "Erledigt");
    done.type = "button";
    done.addEventListener("click", async () => {
      done.disabled = true;
      await fetch(apiUrl(`/api/bugs/${report.id}/done`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done: !report.done }),
      }).catch(() => undefined);
      void this.loadList();
    });
    item.append(el("p", "bug-item-text", report.text));
    if (tags.length > 0) item.append(el("p", "bug-item-tags", tags.join(" · ")));
    const foot = el("p", "bug-item-foot");
    foot.append(el("span", "", `${report.player}, ${when(report.sentAt)}${report.snapshot ? " · mit Spielstand" : ""}`), done);
    item.append(foot);
    return item;
  }
}
