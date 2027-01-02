/** The friends in the card "Freunde": who is there, what they do, calling them over and writing to them. */
import type { AskKind, FriendOnline } from "../../../shared/src/index.ts";

export interface FriendRow extends FriendOnline {
  following?: boolean;
  /** May build along or not yet, and I could change that. */
  build?: "give" | "take" | null;
}

export interface FriendsHost {
  rows(): FriendRow[];
  /** What one can call a friend to right now, the best first. */
  choices(): { kind: AskKind; label: string }[];
  invite(id: string, kind: AskKind, label: string): void;
  write(id: string, text: string): void;
  words(id: string): readonly { mine: boolean; text: string }[];
  jump(row: FriendRow): void;
  follow(id: string): void;
  allow(id: string, on: boolean): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ""): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), { className, textContent: text });

export class FriendsList {
  private open = "";
  private pane: "ask" | "write" = "ask";
  private drawn = "";

  constructor(private readonly root: HTMLElement, private readonly host: FriendsHost) {
    root.classList.add("fr-list");
    root.addEventListener("click", (event) => this.click((event.target as HTMLElement).closest("button")));
    root.addEventListener("submit", (event) => {
      event.preventDefault();
      const input = root.querySelector<HTMLInputElement>(".fr-write input");
      const text = input?.value.trim();
      if (!text || !this.open) return;
      input!.value = "";
      this.host.write(this.open, text);
      this.paint(true);
      root.querySelector<HTMLInputElement>(".fr-write input")?.focus();
    });
  }

  /** Straight to the words with this friend. */
  talk(id: string): void {
    this.open = id;
    this.pane = "write";
    this.paint(true);
  }

  private click(button: HTMLButtonElement | null): void {
    if (!button) return;
    const row = this.host.rows().find((one) => one.id === (button.closest<HTMLElement>("[data-id]")?.dataset.id ?? ""));
    if (!row) return;
    const { act, kind } = button.dataset;
    if (act === "ask" || act === "write") {
      const same = this.open === row.id && this.pane === act;
      this.open = same ? "" : row.id;
      this.pane = act;
    } else if (kind) {
      this.host.invite(row.id, kind as AskKind, button.textContent ?? "");
      this.open = "";
    } else if (act === "jump") this.host.jump(row);
    else if (act === "follow") this.host.follow(row.id);
    else if (act === "allow") this.host.allow(row.id, row.build === "give");
    this.paint(true);
  }

  paint(force = false): void {
    const rows = this.host.rows();
    if (this.open && !rows.some((row) => row.id === this.open)) this.open = "";
    const key = JSON.stringify([rows, this.open, this.pane, this.open ? this.host.words(this.open).length : 0, this.open && this.pane === "ask" ? this.host.choices() : 0]);
    if (!force && key === this.drawn) return;
    this.drawn = key;
    const typed = this.root.querySelector<HTMLInputElement>(".fr-write input");
    const [draft, typing] = [typed?.value ?? "", typed !== null && document.activeElement === typed];
    this.root.replaceChildren(...(rows.length ? rows.map((row) => this.row(row)) : [el("p", "fr-none", "Gerade ist sonst niemand online.")]));
    const now = this.root.querySelector<HTMLInputElement>(".fr-write input");
    if (now && draft && !now.value) now.value = draft;
    if (now && typing) now.focus();
    const log = this.root.querySelector(".fr-log");
    if (log) log.scrollTop = log.scrollHeight;
  }

  private row(row: FriendRow): HTMLElement {
    const box = el("section", "fr-row");
    box.dataset.id = row.id;
    const head = el("div", "fr-head");
    const sign = el("i", "fr-sign", row.name.slice(0, 1).toUpperCase());
    sign.setAttribute("aria-hidden", "true");
    const who = el("div", "fr-who");
    who.append(el("b", "", row.name), el("span", "", [row.doing || "Online", row.here ? "" : row.city].filter(Boolean).join(" · ")));
    const button = (act: string, text: string, on?: boolean): HTMLButtonElement => {
      const one = el("button", "", text);
      one.type = "button";
      one.dataset.act = act;
      if (on !== undefined) one.setAttribute("aria-pressed", String(on));
      return one;
    };
    const mine = this.open === row.id;
    head.append(sign, who, button("ask", "Einladen", mine && this.pane === "ask"), button("write", "Schreiben", mine && this.pane === "write"));
    box.append(head);
    if (!mine) return box;
    if (this.pane === "ask") {
      const list = el("div", "fr-kinds");
      for (const { kind, label } of this.host.choices()) {
        const one = el("button", "", label);
        one.type = "button";
        one.dataset.kind = kind;
        list.append(one);
      }
      const more = el("div", "fr-more");
      if (!row.shut) more.append(button("jump", row.here ? "Hinspringen" : "Besuchen"));
      if (row.here) more.append(button("follow", row.following ? "Folgst du" : "Zuschauen", row.following === true));
      if (row.build) more.append(button("allow", row.build === "give" ? "Mitbauen erlauben" : "Mitbauen beenden"));
      box.append(list, more);
    } else {
      const log = el("div", "fr-log");
      for (const word of this.host.words(row.id)) log.append(el("p", word.mine ? "mine" : "", word.text));
      const form = el("form", "fr-write");
      const input = Object.assign(el("input", ""), { maxLength: 160, placeholder: `Nachricht an ${row.name}`, autocomplete: "off", enterKeyHint: "send" });
      const send = el("button", "", "Senden");
      send.type = "submit";
      form.append(input, send);
      box.append(log, form);
    }
    return box;
  }
}
