/** Start a feast near a point of the city, see what is going on, take part in a contest. */
import { bigFest, contestRivals, DAY_TICKS, FEST_INFO, FEST_KINDS, festProblem, type CityState, type Fest, type FestKind } from "../../../shared/src/index.ts";
import { Sheet } from "./sheet.ts";
import "./photo.css";

export interface FestHooks {
  city: () => CityState;
  start: (kind: FestKind, x: number, z: number) => boolean;
  stop: (id: number) => void;
  fly: (fest: Fest) => void;
}

export class FestCard extends Sheet {
  private at = { x: 0, z: 0 };

  constructor(private readonly hooks: FestHooks) { super("Feste"); }

  show(x: number, z: number): void {
    this.at = { x, z };
    this.reveal();
    this.paint();
  }

  private paint(): void {
    const city = this.hooks.city();
    const big = bigFest(city);
    const hours = big ? Math.max(1, Math.round(((big.until - city.tick) / DAY_TICKS) * 24)) : 0;
    const contest = big && (big.kind === "skate" || big.kind === "surf") ? `<ol class="fe-list">${contestRivals(big).map((rival) => `<li><b>${rival.name}</b><span>${rival.score.toLocaleString("de-DE")} Punkte</span></li>`).join("")}</ol><p>Fahr eine Runde ${big.kind === "skate" ? "im Skatepark" : "auf der Welle"}. Deine Punkte zählen, wenn du aufhörst.</p>` : "";
    const now = big ? `<div class="fe-now"><b>${FEST_INFO[big.kind].name}</b><small>Noch ${hours} Stunden</small>${contest}<div><button type="button" class="tc-small" data-act="fly">Hinfliegen</button><button type="button" class="tc-small" data-act="stop">Beenden</button></div></div>` : "";
    const rows = FEST_KINDS.filter((kind) => !big || kind === "fire").map((kind) => {
      const info = FEST_INFO[kind];
      const problem = festProblem(city, kind, this.at.x, this.at.z);
      return `<button type="button" class="fe-row" data-act="start" data-kind="${kind}"${problem ? " disabled" : ""}><b>${info.name}</b><strong>${info.cost ? `${info.cost.toLocaleString("de-DE")} €` : "Kostenlos"}</strong><small>${problem ?? info.text}</small></button>`;
    });
    this.fill("Feste", false, now + rows.join(""));
  }

  protected act(name: string, button: HTMLButtonElement): void {
    const big = bigFest(this.hooks.city());
    if (name === "start") {
      if (this.hooks.start(button.dataset.kind as FestKind, this.at.x, this.at.z)) this.close();
      else this.paint();
    } else if (name === "fly" && big) {
      this.close();
      this.hooks.fly(big);
    } else if (name === "stop" && big) {
      this.hooks.stop(big.id);
      this.paint();
    }
  }
}
