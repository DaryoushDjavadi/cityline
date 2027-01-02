/** The house of the day: whose home got the most hearts on all islands, and the way there. */
import { HOME_KINDS } from "../../../shared/src/home.ts";
import type { HouseBoard, LikedHouse } from "../../../shared/src/houseStar.ts";

export interface HouseBoardHost {
  load(): Promise<HouseBoard>;
  visit(house: LikedHouse): void;
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
};
const button = (cls: string, text: string, act: () => void): HTMLButtonElement => {
  const el = make("button", cls, text);
  el.type = "button";
  el.addEventListener("click", act);
  return el;
};
export const heartsText = (n: number): string => `${n} ${n === 1 ? "Herz" : "Herzen"}`;

export class HouseBoardView {
  private readonly root = make("div", "vy-map mk-board");

  constructor(private readonly host: HouseBoardHost) {
    this.root.hidden = true;
    this.root.id = "house-board";
    this.root.addEventListener("click", (event) => { if (event.target === this.root) this.close(); });
    document.body.append(this.root);
    window.addEventListener("keydown", (event) => {
      if (this.root.hidden) return;
      event.stopImmediatePropagation();
      if (event.key === "Escape") this.close();
    }, true);
  }

  show(): void {
    this.root.hidden = false;
    this.paint("Einen Moment …");
    this.host.load().then((board) => this.paint("", board), () => this.paint("Gerade keine Verbindung. Versuch es gleich noch einmal."));
  }
  close(): void { this.root.hidden = true; }

  private paint(word: string, board?: HouseBoard): void {
    const sheet = make("section", "vy-sheet mk-sheet");
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-label", "Haus des Tages");
    const head = make("header");
    const close = button("vy-x", "×", () => this.close());
    close.setAttribute("aria-label", "Schließen");
    head.append(make("h2", "", "Haus des Tages"), close);
    sheet.append(head);
    const [first, ...rest] = board?.houses ?? [];
    if (!first) sheet.append(make("p", "mk-none", word || "Noch hat niemand ein Herz bekommen. Besuch ein Haus und tippe dort auf „Herz geben“."));
    else {
      const part = (title: string, houses: readonly LikedHouse[], top: boolean): void => {
        const el = make("section", "mk-part");
        if (title) el.append(make("h3", "", title));
        for (const house of houses) {
          const row = make("div", top ? "mk-row hb-top" : "mk-row");
          const words = make("div");
          words.append(make("b", "", `${HOME_KINDS[house.kind]!.name} von ${house.name}`), make("small", "", `${heartsText(house.hearts)} · ${house.town}`));
          row.append(words, button("mk-go", "Besuchen", () => {
            this.close();
            this.host.visit(house);
          }));
          el.append(row);
        }
        sheet.append(el);
      };
      part(board!.today ? "Heute vorn" : "Zuletzt gewonnen", [first], true);
      if (rest.length) part("Auch beliebt", rest, false);
      sheet.append(make("p", "mk-none", "Besuch andere zu Hause und gib ihnen ein Herz. Jeden Tag zählt neu."));
    }
    this.root.replaceChildren(sheet);
  }
}
